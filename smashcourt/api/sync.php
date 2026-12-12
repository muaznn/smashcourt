<?php
/**
 * DEVICE ENDPOINT – called by the Maker UNO + ESP-01 every ~5 s (and by the
 * virtual UNO simulator). One short GET in, one short text line out, so the
 * ESP-01 never has to parse JSON.
 *
 *   GET /smashcourt/api/sync.php?c=1&t=30.5&h=70&i=0.62&m=1&l=1&f=0&e=LIGHT_ON
 *     c = court id          t = temperature °C   h = humidity %
 *     i = light current A   m = motion 0/1       l = light relay 0/1
 *     f = fan relay 0/1     e = event(s), comma separated (optional)
 *     z = buzzer 0/1 (optional)   src = "sim" only for the simulator
 *
 *   Reply (text/plain):  B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0,PC0
 *     B  booked now (1/0)          LM/FM light/fan mode: 0 AUTO, 1 ON, 2 OFF
 *     TF fan-on temp °C            TW heat-warning temp °C
 *     TO no-motion timeout s       FC light-fault current mA
 *     AK alerts acknowledged (1 = stop the buzzer)
 *     PC pre-cool (1 = start the fan early; predicted temp will pass TF)
 */
require_once __DIR__ . '/../lib/logic.php';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

if (SYNC_KEY !== '' && !hash_equals(SYNC_KEY, (string)($_GET['key'] ?? '')) && !is_admin()) {
    http_response_code(403);
    exit('ERR,KEY');
}

const DEVICE_EVENTS =['LIGHT_ON', 'LIGHT_OFF', 'FAN_ON', 'FAN_OFF', 'HEAT_WARNING', 'LIGHT_FAULT', 'UNBOOKED_PRESENCE'];

function param_float(string $k): ?float
{
    if (!isset($_GET[$k]) || $_GET[$k] === '' || !is_numeric($_GET[$k])) return null; // "nan" from a failed DHT read → NULL
    return (float)$_GET[$k];
}
function param_bit(string $k): int
{
    return !empty($_GET[$k]) && $_GET[$k] !== '0' ? 1 : 0;
}

try {
    $court = isset($_GET['c']) ? max(1, (int)$_GET['c']) : COURT_ID;
    $src = ($_GET['src'] ?? '') === 'sim' ? 'sim' : 'device';
    $s = settings($court);

    if ($src === 'sim' && !$s['simulator_enabled']) {
        echo "ERR,SIM_OFF";
        exit;
    }

    $t = param_float('t');
    $hum = param_float('h');
    if ($t !== null && ($t < -10 || $t > 80)) $t = null;          // outside DHT22 sensible range
    if ($hum !== null && ($hum < 0 || $hum > 100)) $hum = null;
    $i = max(0.0, min(5.0, param_float('i') ?? 0.0));
    $power = round($i * SUPPLY_VOLTAGE, 2);
    $m = param_bit('m');
    $l = param_bit('l');
    $f = param_bit('f');
    $z = param_bit('z');
    $now = now();

    $prev = q('SELECT * FROM device_status WHERE court_id = ?', [$court])->fetch();
    if (!$prev) {
        q('INSERT INTO device_status (court_id) VALUES (?)', [$court]);
        $prev = q('SELECT * FROM device_status WHERE court_id = ?', [$court])->fetch();
    }

    // Device back after a gap → DEVICE_ONLINE
    $wasOffline = !$prev['last_seen'] || (time() - strtotime($prev['last_seen'])) > DEVICE_OFFLINE_AFTER_S;
    if ($wasOffline) {
        log_event('DEVICE_ONLINE', ($src === 'sim' ? 'Virtual UNO' : 'Court controller') . ' connected from ' . ($_SERVER['REMOTE_ADDR'] ?? '?'), 'server', $now, $court);
    }

    // ---- events sent by the device ----
    $events = array_filter(array_map('trim', explode(',', strtoupper($_GET['e'] ?? ''))));
    $evSource = $src === 'sim' ? 'sim' : 'device';
    $tTxt = $t !== null ? num_str($t) . ' °C' : 'n/a';
    foreach (array_unique($events) as $ev) {
        if (!in_array($ev, DEVICE_EVENTS, true)) continue;
        switch ($ev) {
            case 'LIGHT_ON':
                $why = $s['light_mode'] === 'ON' ? 'manual override' : 'booked slot + motion';
                $desc = "Court light switched ON ($why)";
                break;
            case 'LIGHT_OFF':
                $why = $s['light_mode'] === 'OFF' ? 'manual override' : 'no motion / slot ended';
                $desc = "Court light switched OFF ($why)";
                break;
            case 'FAN_ON':
                $desc = $s['fan_mode'] === 'ON' ? 'Fan ON (manual override)' : "Fan ON at $tTxt";
                break;
            case 'FAN_OFF':
                $desc = $s['fan_mode'] === 'OFF' ? 'Fan OFF (manual override)' : "Fan OFF at $tTxt";
                break;
            case 'HEAT_WARNING':
                // events queued while offline arrive late, so only quote the reading if it still fits
                $desc = ($t !== null && $t >= $s['temp_warning'])
                    ? "Temperature $tTxt reached the warning level (" . num_str($s['temp_warning']) . ' °C)'
                    : 'Temperature reached the warning level (' . num_str($s['temp_warning']) . " °C) – reported late, now $tTxt";
                q('UPDATE settings SET alert_ack = 0 WHERE court_id = ?', [$court]); // new alert → buzzer may sound again
                $s['alert_ack'] = 0;
                break;
            case 'LIGHT_FAULT':
                $desc = $i < $s['fault_current_ma'] / 1000
                    ? sprintf('Light relay ON but current is %.2f A (below %.2f A) – check the LED strip', $i, $s['fault_current_ma'] / 1000)
                    : sprintf('Light relay ON but current dropped below %.2f A – reported late, now %.2f A', $s['fault_current_ma'] / 1000, $i);
                q('UPDATE settings SET alert_ack = 0 WHERE court_id = ?', [$court]);
                $s['alert_ack'] = 0;
                break;
            case 'UNBOOKED_PRESENCE':
                if (recent_event('UNBOOKED_PRESENCE', 60, $court)) continue 2; // at most one per minute
                $desc = 'Motion detected with no active booking – light kept OFF';
                break;
            default:
                $desc = '';
        }
        log_event($ev, $desc, $evSource, $now, $court);
    }

    // ---- smart feature: current anomaly (check before this reading is stored) ----
    $faultA = $s['fault_current_ma'] / 1000;
    if ($l && $i >= $faultA) {
        $stats = current_stats($faultA, $court);
        if (is_current_anomaly($i, $stats) && !recent_event('CURRENT_ANOMALY', 60, $court)) {
            log_event('CURRENT_ANOMALY', sprintf('Light current %.3f A is outside the normal %.3f ± %.3f A (3σ) – possible flicker or ageing strip',
                $i, $stats['mean'], ANOMALY_SIGMA * max($stats['std'], ANOMALY_MIN_STD)), 'server', $now, $court);
        }
    }

    // ---- store the reading (every ~10 s, or straight away if something changed) ----
    $changed = $events || (int)$prev['light_state'] !== $l || (int)$prev['fan_state'] !== $f || (int)$prev['motion'] !== $m;
    $due = !$prev['last_logged_at'] || (time() - strtotime($prev['last_logged_at'])) >= LOG_EVERY_S - 1;
    $logged = $prev['last_logged_at'];
    if ($changed || $due || $wasOffline) {
        q('INSERT INTO sensor_logs (court_id, temperature, humidity, current_a, power_w, motion, light_state, fan_state, source, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)', [$court, $t, $hum, $i, $power, $m, $l, $f, $src, $now]);
        $logged = $now;
    }

    // ---- what the UNO should do next ----
    $booked = booking_now($court) !== null;
    $pred = predict_temperature($court);
    $precool = should_precool($pred, $s);
    if ($precool && !$prev['precool']) {
        log_event('PRE_COOL', sprintf('Predicted %s °C in %d min (now %s °C) – fan started early',
            num_str($pred['predicted']), $pred['horizon_min'], num_str($pred['current'])), 'server', $now, $court);
    }
    $reply = reply_line($s, $booked, $precool);

    q('UPDATE device_status SET last_seen = ?, source = ?, ip = ?, temperature = ?, humidity = ?, current_a = ?, power_w = ?,
         motion = ?, light_state = ?, fan_state = ?, buzzer = ?, precool = ?, last_reply = ?, last_logged_at = ?, offline_logged = 0
       WHERE court_id = ?',
      [$now, $src, $_SERVER['REMOTE_ADDR'] ?? null, $t, $hum, $i, $power, $m, $l, $f, $z, $precool ? 1 : 0, $reply, $logged, $court]);

    echo $reply;
} catch (Throwable $e) {
    http_response_code(500);
    echo 'ERR,SERVER';
    error_log('[smashcourt sync] ' . $e->getMessage());
}
