<?php
/**
 * HISTORY FOR CHARTS (admin only, JSON)
 *  ?type=climate&range=1h|6h|24h|7d   temperature + humidity (+ fan state), averaged into ~240 points
 *  ?type=power&range=…                light current + power (+ light state)
 *  ?type=anomaly&range=1h|6h          raw light-ON current with the rolling mean ± 3σ band
 *  ?type=daily&days=7                 one row per day: Wh, RM, light/fan minutes, energy saved, alerts
 * Timestamps are returned in milliseconds (ready for JavaScript Date).
 */
require_once __DIR__ . '/../lib/logic.php';
require_admin_api();

$court = COURT_ID;
$ranges = ['15m' => 900, '1h' => 3600, '6h' => 21600, '24h' => 86400, '7d' => 604800];
$type = $_GET['type'] ?? 'climate';
$range = $ranges[$_GET['range'] ?? '1h'] ?? 3600;
$from = date('Y-m-d H:i:s', time() - $range);
$bucket = max(LOG_EVERY_S, (int)ceil($range / 240));
$s = settings($court);

try {
    switch ($type) {
        case 'climate':
            $rows = q("SELECT FLOOR(UNIX_TIMESTAMP(created_at) / $bucket) * $bucket AS b,
                              ROUND(AVG(temperature), 2) AS t, ROUND(AVG(humidity), 1) AS h, MAX(fan_state) AS fan
                       FROM sensor_logs WHERE court_id = ? AND created_at >= ? GROUP BY b ORDER BY b",
                      [$court, $from])->fetchAll(PDO::FETCH_NUM);
            json_out([
                'ok'         => true,
                'bucket_s'   => $bucket,
                'points'     => array_map(fn($r) => [(int)$r[0] * 1000, $r[1] !== null ? (float)$r[1] : null, $r[2] !== null ? (float)$r[2] : null, (int)$r[3]], $rows),
                'thresholds' => ['fan' => $s['temp_fan_on'], 'warning' => $s['temp_warning']],
                'prediction' => predict_temperature($court),
            ]);

        case 'power':
            $rows = q("SELECT FLOOR(UNIX_TIMESTAMP(created_at) / $bucket) * $bucket AS b,
                              ROUND(AVG(current_a), 3) AS i, ROUND(AVG(power_w), 2) AS p, MAX(light_state) AS l
                       FROM sensor_logs WHERE court_id = ? AND created_at >= ? GROUP BY b ORDER BY b",
                      [$court, $from])->fetchAll(PDO::FETCH_NUM);
            json_out([
                'ok'       => true,
                'bucket_s' => $bucket,
                'points'   => array_map(fn($r) => [(int)$r[0] * 1000, (float)$r[1], (float)$r[2], (int)$r[3]], $rows),
                'fault_a'  => $s['fault_current_ma'] / 1000,
            ]);

        case 'anomaly':
            $range = min($range, 21600);
            $faultA = $s['fault_current_ma'] / 1000;
            $rows = q('SELECT UNIX_TIMESTAMP(created_at) AS ts, current_a FROM sensor_logs
                       WHERE court_id = ? AND light_state = 1 AND current_a >= ? AND created_at >= ?
                       ORDER BY created_at DESC LIMIT 1500',
                      [$court, $faultA, date('Y-m-d H:i:s', time() - $range)])->fetchAll(PDO::FETCH_NUM);
            $rows = array_reverse($rows);
            $pts = [];
            $win = [];
            foreach ($rows as [$ts, $i]) {
                $i = (float)$i;
                $mean = $std = null;
                $flag = false;
                if (count($win) >= 10) {
                    $mean = array_sum($win) / count($win);
                    $var = 0;
                    foreach ($win as $v) $var += ($v - $mean) ** 2;
                    $std = sqrt($var / count($win));
                    $flag = abs($i - $mean) > ANOMALY_SIGMA * max($std, ANOMALY_MIN_STD);
                }
                $band = $std !== null ? ANOMALY_SIGMA * max($std, ANOMALY_MIN_STD) : null;
                $pts[] = [(int)$ts * 1000, $i, $mean !== null ? round($mean, 4) : null, $band !== null ? round($band, 4) : null, $flag ? 1 : 0];
                $win[] = $i;
                if (count($win) > ANOMALY_WINDOW) array_shift($win);
            }
            $events = q("SELECT UNIX_TIMESTAMP(created_at) * 1000 AS ts, description FROM event_logs
                         WHERE court_id = ? AND event_type = 'CURRENT_ANOMALY' AND created_at >= ? ORDER BY created_at",
                        [$court, date('Y-m-d H:i:s', time() - $range)])->fetchAll();
            json_out(['ok' => true, 'points' => $pts, 'events' => $events, 'sigma' => ANOMALY_SIGMA, 'window' => ANOMALY_WINDOW]);

        case 'daily':
            $days = max(1, min(31, (int)($_GET['days'] ?? 7)));
            json_out(['ok' => true, 'tariff_rm_kwh' => $s['tariff_rm_kwh'], 'days' => daily_summary($days, $s, $court)]);

        default:
            json_error('Unknown type');
    }
} catch (Throwable $e) {
    error_log('[smashcourt history] ' . $e->getMessage());
    json_error('Server error: ' . $e->getMessage(), 500);
}
