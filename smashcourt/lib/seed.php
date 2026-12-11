<?php
/**
 * DEMO DATA – fills the last N days with realistic readings, events and
 * bookings so the charts are not empty before the hardware is ready.
 * Every row it writes is tagged source = 'seed', so "Reset demo data"
 * (Settings tab) removes it cleanly before real testing.
 *
 * The model follows the same rules as the UNO:
 *   light ON  = booked AND motion in the last timeout
 *   fan ON    = temp ≥ fan threshold (0.5 °C hysteresis to stop relay chatter)
 *   heat warn = temp ≥ warning threshold
 */
require_once __DIR__ . '/logic.php';

const SEED_NAMES = ['Aiman Hakimi', 'Nurul Izzah', 'Hafiz Rahman', 'Siti Aisyah', 'Tan Wei Jie', 'Priya Nair',
    'Arif Danial', 'Farah Nadhirah', 'Daniel Lim', 'Ong Mei Ling', 'Haziq Irfan', 'Kavitha Raj',
    'Amirul Syafiq', 'Lee Jia Hui', 'Syahmi Azman', 'Balqis Sofea', 'Ravi Kumar', 'Chong Kai Xin'];

function reset_demo(int $court = COURT_ID): array
{
    $a = q("DELETE FROM sensor_logs WHERE court_id = ? AND source IN ('sim','seed')", [$court])->rowCount();
    $b = q("DELETE FROM event_logs WHERE court_id = ? AND source IN ('sim','seed')", [$court])->rowCount();
    $c = q("DELETE FROM bookings WHERE court_id = ? AND source = 'seed'", [$court])->rowCount();
    q("UPDATE device_status SET last_seen = NULL, temperature = NULL, humidity = NULL, current_a = 0, power_w = 0,
       motion = 0, light_state = 0, fan_state = 0, buzzer = 0, precool = 0, last_reply = NULL, last_logged_at = NULL, offline_logged = 1
       WHERE court_id = ? AND source = 'sim'", [$court]);
    return ['deleted_readings' => $a, 'deleted_events' => $b, 'deleted_bookings' => $c];
}

function seed_rand(float $a, float $b): float
{
    return $a + (mt_rand() / mt_getrandmax()) * ($b - $a);
}

function seed_insert(string $table, array $cols, array &$rows): void
{
    if (!$rows) return;
    $ph = '(' . implode(',', array_fill(0, count($cols), '?')) . ')';
    foreach (array_chunk($rows, 400) as $chunk) {
        $sql = "INSERT IGNORE INTO $table (" . implode(',', $cols) . ') VALUES ' . implode(',', array_fill(0, count($chunk), $ph));
        q($sql, array_merge(...$chunk));
    }
    $rows = [];
}

function seed_demo(int $days = 7, int $court = COURT_ID): array
{
    @set_time_limit(120);
    $s = settings($court);
    // Remove old seed rows first so seeding twice doesn't double the data.
    q("DELETE FROM sensor_logs WHERE court_id = ? AND source = 'seed'", [$court]);
    q("DELETE FROM event_logs WHERE court_id = ? AND source = 'seed'", [$court]);
    q("DELETE FROM bookings WHERE court_id = ? AND source = 'seed'", [$court]);

    $start = strtotime('today -' . ($days - 1) . ' days');
    $end = time() - 20;
    // Never overlap real/simulated readings: stop where they begin.
    $firstReal = q("SELECT UNIX_TIMESTAMP(MIN(created_at)) FROM sensor_logs WHERE court_id = ? AND created_at >= ?",
                   [$court, date('Y-m-d H:i:s', $start)])->fetchColumn();
    if ($firstReal) $end = min($end, (int)$firstReal - 20);

    mt_srand(569 + $days);

    /* ---------- bookings: past days, today (all hours) and upcoming days (lighter) ---------- */
    $bookingRows = [];
    $slots = [];                                   // "Y-m-d H" → [arrive_ts, leave_ts]
    $lastDay = strtotime('today +' . ($s['booking_days_ahead'] - 1) . ' days');
    for ($d = $start; $d <= $lastDay; $d = strtotime('+1 day', $d)) {
        $date = date('Y-m-d', $d);
        $future = $d > strtotime('today');
        for ($h = $s['open_hour']; $h < $s['close_hour']; $h++) {
            $p = $h >= 20 ? 0.7 : ($h >= 17 ? 0.55 : ($h >= 12 ? 0.18 : 0.25));
            if ($future) $p *= 0.45;
            if ($d == strtotime('today') && $h >= (int)date('G')) continue; // leave today's upcoming slots free for the live demo
            if (seed_rand(0, 1) > $p) continue;
            $taken = q('SELECT 1 FROM bookings WHERE court_id = ? AND booking_date = ? AND start_time = ? AND active = 1',
                       [$court, $date, sprintf('%02d:00:00', $h)])->fetchColumn();
            if ($taken) continue;
            $name = SEED_NAMES[mt_rand(0, count(SEED_NAMES) - 1)];
            $phone = '01' . mt_rand(0, 9) . mt_rand(1000000, 9999999);
            $code = 'SC-' . strtoupper(substr(base_convert((string)mt_rand(50000, 1600000), 10, 36), 0, 4));
            $slotStart = strtotime(sprintf('%s %02d:00', $date, $h));
            $status = $slotStart + 3600 <= time() ? 'COMPLETED' : 'CONFIRMED';
            $bookingRows[] = [$court, $code, $name, $phone, $date, sprintf('%02d:00:00', $h), sprintf('%02d:00:00', $h + 1),
                              $status, 1, 'seed', date('Y-m-d H:i:s', $slotStart - mt_rand(3600, 86400 * 2))];
            $arrive = $slotStart + mt_rand(0, 360);
            $leave = $slotStart + 3600 - (seed_rand(0, 1) < 0.2 ? mt_rand(900, 1500) : mt_rand(0, 420));
            $slots[date('Y-m-d G', $slotStart)] = [$arrive, $leave];
        }
    }
    // Codes must be unique – regenerate any accidental duplicate.
    $seen = [];
    foreach ($bookingRows as &$br) {
        while (isset($seen[$br[1]]) || q('SELECT 1 FROM bookings WHERE code = ?', [$br[1]])->fetchColumn()) {
            $br[1] = 'SC-' . strtoupper(substr(base_convert((string)mt_rand(50000, 1600000), 10, 36), 0, 4));
        }
        $seen[$br[1]] = true;
    }
    unset($br);
    $nBookings = count($bookingRows);
    seed_insert('bookings', ['court_id', 'code', 'name', 'phone', 'booking_date', 'start_time', 'end_time', 'status', 'active', 'source', 'created_at'], $bookingRows);

    /* ---------- special moments to show every feature once ---------- */
    $hotDay = date('Y-m-d', strtotime('-2 days', strtotime('today')));       // afternoon heat warning
    $faultTs = null;                                                         // LED strip unplugged for ~2 min
    $cleanerTs = [];                                                         // unbooked presence
    for ($d = $start; $d < $end; $d = strtotime('+1 day', $d)) {
        $cleanerTs[] = $d + 7 * 3600 + mt_rand(0, 2400);                    // early-morning cleaner, before opening
        if (mt_rand(0, 1)) $cleanerTs[] = $d + 14 * 3600 + mt_rand(0, 3000); // someone wanders in at 2–3 pm
    }
    $faultDay = strtotime('-3 days', strtotime('today'));
    foreach ($slots as $k => [$a, $l]) {
        if ($a >= $faultDay + 19 * 3600 && $a < $faultDay + 24 * 3600) { $faultTs = $a + 1500; break; }
    }
    $overrideDay = strtotime('-1 day', strtotime('today'));
    $overrideFrom = $overrideDay + 10 * 3600;                               // admin forces light ON for cleaning
    $overrideTo = $overrideFrom + 25 * 60;

    /* ---------- walk through time in 10 s steps ---------- */
    $logs = [];
    $events = [];
    $temp = 27.5;
    $light = $fan = 0;
    $lastMotion = -9999;
    $warnActive = $faultActive = false;
    $faultCount = 0;
    $lastUnbooked = -9999;
    $heatGain = 0.0;
    $lastAnom = -9999;
    $n = 0;
    $ev = function (int $ts, string $type, string $desc) use (&$events, $court) {
        $events[] = [$court, $type, $desc, 1, 'seed', date('Y-m-d H:i:s', $ts)];
    };

    for ($ts = $start; $ts <= $end; $ts += LOG_EVERY_S) {
        $hourF = (int)date('G', $ts) + (int)date('i', $ts) / 60;
        $dayKey = date('Y-m-d', $ts);

        // who is on court?
        $slot = $slots[date('Y-m-d G', $ts)] ?? null;
        $booked = $slot !== null;
        $present = $booked && $ts >= $slot[0] && $ts <= $slot[1];
        $intruder = false;
        foreach ($cleanerTs as $c) if ($ts >= $c && $ts <= $c + 150) $intruder = true;
        $override = $ts >= $overrideFrom && $ts <= $overrideTo;
        $motion = ($present && seed_rand(0, 1) < 0.92) || ($intruder && seed_rand(0, 1) < 0.8) || ($override && seed_rand(0, 1) < 0.5) ? 1 : 0;
        if ($motion) $lastMotion = $ts;

        // temperature: daily curve (26 °C at 4 am → 31 °C at 4 pm) + body heat while playing − fan cooling
        $base = 28.5 + 2.5 * sin(2 * M_PI * ($hourF - 10) / 24);
        if ($dayKey === $hotDay && $hourF >= 13 && $hourF <= 17) $base += 3.2 * sin(M_PI * ($hourF - 13) / 4);
        $heatGain += $present ? 0.004 : -0.006;
        $heatGain = max(0, min(1.6, $heatGain));
        $target = $base + $heatGain - ($fan ? 0.9 : 0);
        $temp += ($target - $temp) * 0.02 + seed_rand(-0.04, 0.04);
        $hum = 74 - ($temp - 26) * 2.2 + 3 * sin(2 * M_PI * ($hourF - 4) / 24) + seed_rand(-0.6, 0.6);

        // light rule (AUTO, plus the cleaning override)
        $wantLight = $override || ($booked && ($ts - $lastMotion) <= $s['no_motion_timeout_s']) ? 1 : 0;
        if ($wantLight !== $light) {
            $light = $wantLight;
            $ev($ts, $light ? 'LIGHT_ON' : 'LIGHT_OFF', $override
                ? 'Court light switched ' . ($light ? 'ON' : 'OFF') . ' (manual override)'
                : ($light ? 'Court light switched ON (booked slot + motion)' : 'Court light switched OFF (no motion / slot ended)'));
        }
        if ($intruder && !$booked && $motion && $ts - $lastUnbooked > 300) {
            $ev($ts, 'UNBOOKED_PRESENCE', 'Motion detected with no active booking – light kept OFF');
            $lastUnbooked = $ts;
        }

        // light current: 0.60 A when ON (small noise), ~0.01 A sensor noise when OFF
        $unplugged = $faultTs && $ts >= $faultTs && $ts <= $faultTs + 120;
        if ($light && !$unplugged) {
            $i = 0.60 + seed_rand(-0.012, 0.012);
            if (seed_rand(0, 1) < 0.0009 && $ts - $lastAnom > 3600) {            // rare flicker spike
                $i = seed_rand(0, 1) < 0.5 ? 0.47 : 0.71;
                $lastAnom = $ts;
                $ev($ts, 'CURRENT_ANOMALY', sprintf('Light current %.3f A is outside the normal 0.600 ± 0.045 A (3σ) – possible flicker or ageing strip', $i));
            }
        } else {
            $i = $light ? seed_rand(0.01, 0.03) : seed_rand(0.0, 0.02);
        }

        // fault: relay ON but current below the fault level for 3 readings
        if ($light && $i < $s['fault_current_ma'] / 1000) {
            if (++$faultCount === 3 && !$faultActive) {
                $faultActive = true;
                $ev($ts, 'LIGHT_FAULT', sprintf('Light relay ON but current is %.2f A (below %.2f A) – check the LED strip', $i, $s['fault_current_ma'] / 1000));
                $ev($ts + 70, 'ALERT_ACK', '1 alert(s) acknowledged by admin – buzzer silenced');
            }
        } else {
            $faultCount = 0;
            $faultActive = false;
        }

        // fan rule with hysteresis
        $wantFan = $fan ? ($temp >= $s['temp_fan_on'] - 0.5 ? 1 : 0) : ($temp >= $s['temp_fan_on'] ? 1 : 0);
        if ($wantFan !== $fan) {
            $fan = $wantFan;
            $ev($ts, $fan ? 'FAN_ON' : 'FAN_OFF', sprintf('Fan %s at %s °C', $fan ? 'ON' : 'OFF', num_str($temp)));
        }

        // heat warning
        if ($temp >= $s['temp_warning'] && !$warnActive) {
            $warnActive = true;
            $ev($ts, 'HEAT_WARNING', sprintf('Temperature %s °C reached the warning level (%s °C)', num_str($temp), num_str($s['temp_warning'])));
            $ev($ts + 45, 'ALERT_ACK', '1 alert(s) acknowledged by admin – buzzer silenced');
        } elseif ($temp < $s['temp_warning'] - 0.5) {
            $warnActive = false;
        }

        if ($ts === $overrideFrom - ($overrideFrom - $start) % LOG_EVERY_S) {
            $ev($ts, 'OVERRIDE', 'Light mode AUTO → ON by admin (court cleaning)');
        }

        $logs[] = [$court, round($temp, 1), round($hum, 1), round($i, 3), round($i * SUPPLY_VOLTAGE, 2), $motion, $light, $fan, 'seed', date('Y-m-d H:i:s', $ts)];
        $n++;
        if (count($logs) >= 4000) seed_insert('sensor_logs', ['court_id', 'temperature', 'humidity', 'current_a', 'power_w', 'motion', 'light_state', 'fan_state', 'source', 'created_at'], $logs);
    }
    // the override ends
    $ev($overrideTo + 10, 'OVERRIDE', 'Light mode ON → AUTO by admin');

    seed_insert('sensor_logs', ['court_id', 'temperature', 'humidity', 'current_a', 'power_w', 'motion', 'light_state', 'fan_state', 'source', 'created_at'], $logs);
    $events = array_values(array_filter($events, fn($e) => strtotime($e[5]) >= $start && strtotime($e[5]) <= $end));
    $nEvents = count($events);
    seed_insert('event_logs', ['court_id', 'event_type', 'description', 'acknowledged', 'source', 'created_at'], $events);

    return ['readings' => $n, 'events' => $nEvents, 'bookings' => $nBookings, 'from' => date('Y-m-d H:i', $start), 'to' => date('Y-m-d H:i', $end)];
}
