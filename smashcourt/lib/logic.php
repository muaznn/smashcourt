<?php
/**
 * SmashCourt "brain" on the server side:
 *  - booking checks (is the court booked right now?)
 *  - the one-line reply the UNO reads on every sync
 *  - smart features: temperature prediction, current anomaly detection,
 *    energy + energy saved, Court Health score
 *  - the live status used by the dashboard and the public page
 */
require_once __DIR__ . '/helpers.php';

const PREDICT_WINDOW_S  = 600;   // use the last 10 min of readings…
const PREDICT_MAX_ROWS  = 60;    // …at most 60 of them
const PREDICT_HORIZON_S = 300;   // and predict 5 min ahead
const ANOMALY_WINDOW    = 30;    // rolling window of light-ON current readings
const ANOMALY_SIGMA     = 3.0;   // flag readings more than 3 standard deviations away
const ANOMALY_MIN_STD   = 0.015; // A – floor so a very steady strip isn't flagged for tiny noise
const NOMINAL_LIGHT_W   = 7.2;   // W – 0.6 A × 12 V, used if there is no data yet

/* =====================================================================
 * Bookings
 * ===================================================================*/

/** Mark bookings whose time has passed as COMPLETED. */
function complete_past_bookings(int $court = COURT_ID): void
{
    q("UPDATE bookings SET status = 'COMPLETED'
       WHERE court_id = ? AND status = 'CONFIRMED' AND TIMESTAMP(booking_date, end_time) <= ?",
      [$court, now()]);
}

/** The booking that is running right now, or null. */
function booking_now(int $court = COURT_ID, ?int $ts = null): ?array
{
    $ts = $ts ?? time();
    $row = q("SELECT id, code, name, phone, booking_date, start_time, end_time FROM bookings
              WHERE court_id = ? AND active = 1 AND booking_date = ? AND start_time <= ? AND end_time > ?
              LIMIT 1", [$court, date('Y-m-d', $ts), date('H:i:s', $ts), date('H:i:s', $ts)])->fetch();
    return $row ?: null;
}

function booking_next(int $court = COURT_ID): ?array
{
    $row = q("SELECT id, code, name, phone, booking_date, start_time, end_time FROM bookings
              WHERE court_id = ? AND active = 1 AND TIMESTAMP(booking_date, start_time) > ?
              ORDER BY booking_date, start_time LIMIT 1", [$court, now()])->fetch();
    return $row ?: null;
}

/* =====================================================================
 * Device reply line
 * B=booked now, LM/FM=light/fan mode (0 AUTO, 1 ON, 2 OFF), TF=fan-on °C,
 * TW=warning °C, TO=no-motion timeout s, FC=fault current mA,
 * AK=alert acknowledged, PC=pre-cool (start the fan early, from prediction)
 * ===================================================================*/

function num_str(float $v): string
{
    return rtrim(rtrim(number_format($v, 1, '.', ''), '0'), '.');
}

function reply_line(array $s, bool $booked, bool $precool): string
{
    return sprintf('B%d,LM%d,FM%d,TF%s,TW%s,TO%d,FC%d,AK%d,PC%d',
        $booked ? 1 : 0, MODE_CODES[$s['light_mode']], MODE_CODES[$s['fan_mode']],
        num_str($s['temp_fan_on']), num_str($s['temp_warning']),
        $s['no_motion_timeout_s'], $s['fault_current_ma'], $s['alert_ack'], $precool ? 1 : 0);
}

/* =====================================================================
 * Smart feature 1 – temperature prediction (simple linear regression)
 * Fit  temp = a + b·x  over the last 10 min (x = seconds from now),
 * then predict x = +300 s. If the prediction reaches the fan threshold
 * while the room is still below it, the server tells the UNO to pre-cool.
 * ===================================================================*/

function predict_temperature(int $court = COURT_ID): ?array
{
    $rows = q("SELECT UNIX_TIMESTAMP(created_at) AS ts, temperature FROM sensor_logs
               WHERE court_id = ? AND temperature IS NOT NULL AND created_at >= ?
               ORDER BY created_at DESC LIMIT " . PREDICT_MAX_ROWS,
              [$court, date('Y-m-d H:i:s', time() - PREDICT_WINDOW_S)])->fetchAll();
    $n = count($rows);
    if ($n < 6) return null;

    $now = time();
    $sx = $sy = $sxx = $sxy = 0.0;
    foreach ($rows as $r) {
        $x = (float)$r['ts'] - $now;
        $y = (float)$r['temperature'];
        $sx += $x; $sy += $y; $sxx += $x * $x; $sxy += $x * $y;
    }
    $span = (float)$rows[0]['ts'] - (float)$rows[$n - 1]['ts'];
    $den  = $n * $sxx - $sx * $sx;
    if ($span < 60 || abs($den) < 1e-9) return null;

    $b = ($n * $sxy - $sx * $sy) / $den;     // °C per second
    $a = ($sy - $b * $sx) / $n;              // fitted value "now"
    $current = (float)$rows[0]['temperature'];
    $pred = $a + $b * PREDICT_HORIZON_S;
    $pred = max($current - 5, min($current + 5, $pred)); // keep it sane

    return [
        'current'       => round($current, 1),
        'predicted'     => round($pred, 1),
        'slope_per_min' => round($b * 60, 3),
        'samples'       => $n,
        'horizon_min'   => PREDICT_HORIZON_S / 60,
    ];
}

function should_precool(?array $pred, array $s): bool
{
    return $pred !== null && $s['fan_mode'] === 'AUTO'
        && $pred['current'] < $s['temp_fan_on']
        && $pred['predicted'] >= $s['temp_fan_on']
        && $pred['slope_per_min'] > 0;
}

/* =====================================================================
 * Smart feature 2 – current anomaly detection (rolling mean ± 3σ)
 * Only readings with the light ON and above the fault level are used,
 * so this catches flicker/degradation that the fixed <100 mA fault misses.
 * ===================================================================*/

function current_stats(float $faultA, int $court = COURT_ID): ?array
{
    $vals = q("SELECT current_a FROM sensor_logs
               WHERE court_id = ? AND light_state = 1 AND current_a >= ?
               ORDER BY created_at DESC LIMIT " . ANOMALY_WINDOW, [$court, $faultA])->fetchAll(PDO::FETCH_COLUMN);
    $n = count($vals);
    if ($n < 10) return null;
    $mean = array_sum($vals) / $n;
    $var = 0.0;
    foreach ($vals as $v) $var += ($v - $mean) ** 2;
    return ['mean' => $mean, 'std' => sqrt($var / $n), 'n' => $n];
}

function is_current_anomaly(float $i, ?array $stats): bool
{
    if ($stats === null) return false;
    return abs($i - $stats['mean']) > ANOMALY_SIGMA * max($stats['std'], ANOMALY_MIN_STD);
}

/* =====================================================================
 * Smart feature 3 – energy and energy saved
 * Energy (Wh) = Σ power × Δt / 3600, using the time between readings
 * (gaps longer than 30 s are capped so a pause doesn't inflate the total).
 * ===================================================================*/

/** Per-day energy, light-on and fan-on seconds between two datetimes. */
function energy_by_day(string $from, string $to, int $court = COURT_ID): array
{
    $gap = ENERGY_MAX_GAP_S;
    $rows = q("SELECT DATE(created_at) AS d,
                      SUM(prev_power * dt) / 3600 AS wh,
                      SUM(IF(prev_light = 1, dt, 0)) AS light_s,
                      SUM(IF(prev_fan = 1, dt, 0))   AS fan_s,
                      AVG(IF(prev_light = 1, prev_power, NULL)) AS avg_on_w
               FROM (
                 SELECT created_at,
                        LAG(power_w)     OVER (ORDER BY created_at) AS prev_power,
                        LAG(light_state) OVER (ORDER BY created_at) AS prev_light,
                        LAG(fan_state)   OVER (ORDER BY created_at) AS prev_fan,
                        LEAST(TIMESTAMPDIFF(SECOND, LAG(created_at) OVER (ORDER BY created_at), created_at), $gap) AS dt
                 FROM sensor_logs
                 WHERE court_id = ? AND created_at >= ? AND created_at < ?
               ) x
               WHERE dt IS NOT NULL
               GROUP BY d ORDER BY d", [$court, $from, $to])->fetchAll();
    $out = [];
    foreach ($rows as $r) $out[$r['d']] = $r;
    return $out;
}

/** Seconds the light was ON between two unix timestamps. */
function light_on_seconds(int $fromTs, int $toTs, int $court = COURT_ID): int
{
    $gap = ENERGY_MAX_GAP_S;
    return (int)q("SELECT COALESCE(SUM(IF(prev_light = 1, dt, 0)), 0) FROM (
                     SELECT LAG(light_state) OVER (ORDER BY created_at) AS prev_light,
                            LEAST(TIMESTAMPDIFF(SECOND, LAG(created_at) OVER (ORDER BY created_at), created_at), $gap) AS dt
                     FROM sensor_logs WHERE court_id = ? AND created_at >= ? AND created_at < ?
                   ) x WHERE dt IS NOT NULL",
                  [$court, date('Y-m-d H:i:s', $fromTs), date('Y-m-d H:i:s', $toTs)])->fetchColumn();
}

/** Booked time (so far) vs time the light was actually ON during those bookings. */
function booking_light_usage(string $date, int $court = COURT_ID): array
{
    $now = time();
    $bookedS = $onS = 0;
    $rows = q("SELECT start_time, end_time FROM bookings WHERE court_id = ? AND booking_date = ? AND active = 1",
              [$court, $date])->fetchAll();
    foreach ($rows as $b) {
        $s = strtotime("$date {$b['start_time']}");
        $e = min(strtotime("$date {$b['end_time']}"), $now);
        if ($e <= $s) continue;
        $bookedS += $e - $s;
        $onS += light_on_seconds($s, $e, $court);
    }
    return ['booked_s' => $bookedS, 'on_s' => min($onS, $bookedS), 'bookings' => count($rows)];
}

/** One summary row per day for the last $days days (today last). */
function daily_summary(int $days, array $s, int $court = COURT_ID): array
{
    $first = strtotime('today -' . ($days - 1) . ' days');
    $energy = energy_by_day(date('Y-m-d H:i:s', $first), date('Y-m-d H:i:s', strtotime('tomorrow')), $court);
    $alerts = [];
    foreach (q("SELECT DATE(created_at) d, event_type, COUNT(*) c FROM event_logs
                WHERE court_id = ? AND created_at >= ? AND event_type IN ('HEAT_WARNING','LIGHT_FAULT','CURRENT_ANOMALY','UNBOOKED_PRESENCE')
                GROUP BY d, event_type", [$court, date('Y-m-d H:i:s', $first)])->fetchAll() as $r) {
        $alerts[$r['d']][$r['event_type']] = (int)$r['c'];
    }

    $out = [];
    for ($i = 0; $i < $days; $i++) {
        $d = date('Y-m-d', strtotime("+$i days", $first));
        $e = $energy[$d] ?? null;
        $wh = $e ? (float)$e['wh'] : 0.0;
        $avgOn = ($e && $e['avg_on_w'] !== null) ? (float)$e['avg_on_w'] : NOMINAL_LIGHT_W;
        $u = booking_light_usage($d, $court);
        $savedS = $u['booked_s'] - $u['on_s'];
        $out[] = [
            'date'             => $d,
            'wh'               => round($wh, 2),
            'rm'               => round($wh / 1000 * $s['tariff_rm_kwh'], 4),
            'light_on_min'     => $e ? round($e['light_s'] / 60, 1) : 0,
            'fan_on_min'       => $e ? round($e['fan_s'] / 60, 1) : 0,
            'bookings'         => $u['bookings'],
            'booked_min'       => round($u['booked_s'] / 60, 1),
            'booked_light_min' => round($u['on_s'] / 60, 1),
            'saved_pct'        => $u['booked_s'] > 0 ? round(100 * $savedS / $u['booked_s'], 1) : null,
            'saved_wh'         => round($savedS * $avgOn / 3600, 2),
            'saved_rm'         => round($savedS * $avgOn / 3600 / 1000 * $s['tariff_rm_kwh'], 4),
            'heat_warnings'    => $alerts[$d]['HEAT_WARNING'] ?? 0,
            'light_faults'     => $alerts[$d]['LIGHT_FAULT'] ?? 0,
            'anomalies'        => $alerts[$d]['CURRENT_ANOMALY'] ?? 0,
            'unbooked'         => $alerts[$d]['UNBOOKED_PRESENCE'] ?? 0,
        ];
    }
    return $out;
}

/* =====================================================================
 * Alerts (anything the admin still has to acknowledge)
 * ===================================================================*/

function active_alerts(int $court = COURT_ID): array
{
    $in = "'" . implode("','", ALERT_TYPES) . "'";
    $rows = q("SELECT id, event_type, description, created_at FROM event_logs
               WHERE court_id = ? AND acknowledged = 0 AND event_type IN ($in) AND created_at >= ?
               ORDER BY created_at DESC LIMIT 50", [$court, date('Y-m-d H:i:s', time() - 86400)])->fetchAll();
    $byType = [];
    foreach ($rows as $r) {
        $t = $r['event_type'];
        if (!isset($byType[$t])) {
            $byType[$t] = [
                'type'        => $t,
                'severity'    => in_array($t, ['HEAT_WARNING', 'LIGHT_FAULT'], true) ? 'critical' : 'warning',
                'description' => $r['description'],
                'created_at'  => $r['created_at'],
                'count'       => 0,
            ];
        }
        $byType[$t]['count']++;
    }
    return array_values($byType);
}

/* =====================================================================
 * Smart feature 4 – Court Health score (0–100)
 *   40% climate comfort  · 30% device link  · 30% lighting health
 * ===================================================================*/

function health_score(array $dev, bool $online, array $s, array $alerts, int $court = COURT_ID): array
{
    // Climate: 100 up to the fan threshold, 50 at the warning threshold, 0 at warning + 3 °C.
    $t = $dev['temperature'] !== null ? (float)$dev['temperature'] : null;
    $hum = $dev['humidity'] !== null ? (float)$dev['humidity'] : null;
    if ($t === null) {
        $tempScore = 50;
    } elseif ($t <= $s['temp_fan_on']) {
        $tempScore = 100;
    } elseif ($t <= $s['temp_warning']) {
        $tempScore = 100 - 50 * ($t - $s['temp_fan_on']) / max(0.1, $s['temp_warning'] - $s['temp_fan_on']);
    } else {
        $tempScore = max(0, 50 - 50 * ($t - $s['temp_warning']) / 3);
    }
    $humScore = $hum === null ? 70 : max(0, 100 - 3 * max(0, $hum - 70, 40 - $hum));
    $climate = 0.75 * $tempScore + 0.25 * $humScore;

    // Device: offline = 0; online = 50 + 50 × share of expected readings in the last 10 min.
    $rows = (int)q('SELECT COUNT(*) FROM sensor_logs WHERE court_id = ? AND created_at >= ? AND source <> \'seed\'',
                   [$court, date('Y-m-d H:i:s', time() - 600)])->fetchColumn();
    $device = $online ? 50 + 50 * min(1, $rows / (600 / LOG_EVERY_S)) : 0;

    // Lighting: an open fault drops it to 20; each anomaly in the last hour costs 15 (min 40).
    $faultOpen = false;
    foreach ($alerts as $a) if ($a['type'] === 'LIGHT_FAULT') $faultOpen = true;
    if ($online && $dev['light_state'] && $dev['current_a'] < $s['fault_current_ma'] / 1000) $faultOpen = true;
    $anoms = (int)q("SELECT COUNT(*) FROM event_logs WHERE court_id = ? AND event_type = 'CURRENT_ANOMALY' AND created_at >= ?",
                    [$court, date('Y-m-d H:i:s', time() - 3600)])->fetchColumn();
    $lighting = $faultOpen ? 20 : max(40, 100 - 15 * $anoms);

    $score = (int)round(0.4 * $climate + 0.3 * $device + 0.3 * $lighting);
    $label = $score >= 85 ? 'Excellent' : ($score >= 70 ? 'Good' : ($score >= 50 ? 'Fair' : 'Needs attention'));
    return [
        'score'    => $score,
        'label'    => $label,
        'climate'  => (int)round($climate),
        'device'   => (int)round($device),
        'lighting' => (int)round($lighting),
    ];
}

/* =====================================================================
 * Live status (dashboard polls this every 3 s; the public page gets a subset)
 * ===================================================================*/

function device_snapshot(int $court = COURT_ID): array
{
    $d = q('SELECT * FROM device_status WHERE court_id = ?', [$court])->fetch();
    if (!$d) {
        q('INSERT INTO device_status (court_id) VALUES (?)', [$court]);
        $d = q('SELECT * FROM device_status WHERE court_id = ?', [$court])->fetch();
    }
    $age = $d['last_seen'] ? time() - strtotime($d['last_seen']) : null;
    $online = $age !== null && $age <= DEVICE_OFFLINE_AFTER_S;

    // First time we notice the device went quiet → log DEVICE_OFFLINE once.
    if (!$online && $d['last_seen'] && !$d['offline_logged']) {
        log_event('DEVICE_OFFLINE', 'No data from the court controller since ' . date('H:i:s', strtotime($d['last_seen'])), 'server');
        q('UPDATE device_status SET offline_logged = 1 WHERE court_id = ?', [$court]);
    }

    return [
        'online'      => $online,
        'last_seen'   => $d['last_seen'],
        'age_s'       => $age,
        'source'      => $d['source'],
        'ip'          => $d['ip'],
        'temperature' => $d['temperature'] !== null ? (float)$d['temperature'] : null,
        'humidity'    => $d['humidity'] !== null ? (float)$d['humidity'] : null,
        'current_a'   => (float)$d['current_a'],
        'power_w'     => (float)$d['power_w'],
        'motion'      => (int)$d['motion'],
        'light_state' => (int)$d['light_state'],
        'fan_state'   => (int)$d['fan_state'],
        'buzzer'      => (int)$d['buzzer'],
        'precool'     => (int)$d['precool'],
        'last_reply'  => $d['last_reply'],
    ];
}

function booking_public(?array $b): ?array
{
    if (!$b) return null;
    return [
        'date'  => $b['booking_date'],
        'start' => substr($b['start_time'], 0, 5),
        'end'   => substr($b['end_time'], 0, 5),
    ];
}

function live_status(bool $admin, int $court = COURT_ID): array
{
    complete_past_bookings($court);
    $s = settings($court);
    $dev = device_snapshot($court);
    $now = booking_now($court);
    $next = booking_next($court);

    $out = [
        'ok'     => true,
        'now'    => now(),
        'court'  => ['id' => $court, 'name' => $s['court_name'],
                     'open_hour' => $s['open_hour'], 'close_hour' => $s['close_hour']],
        'device' => [
            'online'    => $dev['online'],
            'age_s'     => $dev['age_s'],
            'last_seen' => $dev['last_seen'],
            'source'    => $dev['source'],
        ],
        'reading' => [
            'temperature' => $dev['temperature'],
            'humidity'    => $dev['humidity'],
            'motion'      => $dev['motion'],
            'light_state' => $dev['light_state'],
            'fan_state'   => $dev['fan_state'],
        ],
        'booking' => ['now' => booking_public($now), 'next' => booking_public($next)],
    ];
    if (!$admin) return $out;

    $alerts = active_alerts($court);
    $pred = predict_temperature($court);
    $today = daily_summary(1, $s, $court)[0];

    $out['device']['ip'] = $dev['ip'];
    $out['device']['last_reply'] = $dev['last_reply'];
    $out['reading'] += [
        'current_a' => $dev['current_a'],
        'power_w'   => $dev['power_w'],
        'buzzer'    => $dev['buzzer'],
        'precool'   => $dev['precool'],
    ];
    $out['booking']['now_detail']  = $now ? ['name' => $now['name'], 'code' => $now['code']] : null;
    $out['booking']['next_detail'] = $next ? ['name' => $next['name'], 'code' => $next['code']] : null;
    $out['booking']['today'] = array_map(fn($b) => ['name' => $b['name'], 'start' => substr($b['start_time'], 0, 5)],
        q('SELECT name, start_time FROM bookings WHERE court_id = ? AND booking_date = ? AND active = 1 ORDER BY start_time',
          [$court, date('Y-m-d')])->fetchAll());
    $out['booking']['today_count'] =(int)q("SELECT COUNT(*) FROM bookings WHERE court_id = ? AND booking_date = ? AND active = 1",
                                            [$court, date('Y-m-d')])->fetchColumn();
    $out['modes'] = ['light' => $s['light_mode'], 'fan' => $s['fan_mode']];
    $out['settings'] = [
        'temp_fan_on'         => $s['temp_fan_on'],
        'temp_warning'        => $s['temp_warning'],
        'no_motion_timeout_s' => $s['no_motion_timeout_s'],
        'fault_current_ma'    => $s['fault_current_ma'],
        'tariff_rm_kwh'       => $s['tariff_rm_kwh'],
        'court_name'          => $s['court_name'],
        'open_hour'           => $s['open_hour'],
        'close_hour'          => $s['close_hour'],
        'booking_days_ahead'  => $s['booking_days_ahead'],
        'alert_ack'           => $s['alert_ack'],
        'simulator_enabled'   => $s['simulator_enabled'],
    ];
    $out['alerts'] = $alerts;
    $out['prediction'] = $pred ? $pred + ['precool' => should_precool($pred, $s)] : null;
    $out['today'] = $today;
    $out['health'] = health_score($dev, $dev['online'], $s, $alerts, $court);
    $out['reply_preview'] = reply_line($s, $now !== null, $pred ? should_precool($pred, $s) : false);
    return $out;
}
