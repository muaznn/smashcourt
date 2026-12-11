<?php
/**
 * EVENT LOG (admin only)
 *  GET ?limit=50&type=HEAT_WARNING&before=<id>      → newest events first, plus counts for today
 *  GET ?export=events|sensors&from=YYYY-MM-DD&to=…  → CSV download (for the report / Excel)
 */
require_once __DIR__ . '/../lib/logic.php';
require_admin_api();

$court = COURT_ID;

try {
    if (isset($_GET['export'])) {
        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'] ?? '') ? $_GET['from'] : date('Y-m-d');
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'] ?? '') ? $_GET['to'] : date('Y-m-d');
        $isSensors = $_GET['export'] === 'sensors';
        $name = ($isSensors ? 'sensor_logs' : 'event_logs') . "_{$from}_to_{$to}.csv";
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $name . '"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF"); // BOM so Excel opens UTF-8 (°C) correctly
        if ($isSensors) {
            fputcsv($out, ['id', 'created_at', 'temperature_c', 'humidity_pct', 'current_a', 'power_w', 'motion', 'light_state', 'fan_state', 'source']);
            $st = q('SELECT id, created_at, temperature, humidity, current_a, power_w, motion, light_state, fan_state, source
                     FROM sensor_logs WHERE court_id = ? AND created_at >= ? AND created_at < ? + INTERVAL 1 DAY ORDER BY created_at',
                    [$court, $from, $to]);
        } else {
            fputcsv($out, ['id', 'created_at', 'event_type', 'description', 'acknowledged', 'source']);
            $st = q('SELECT id, created_at, event_type, description, acknowledged, source
                     FROM event_logs WHERE court_id = ? AND created_at >= ? AND created_at < ? + INTERVAL 1 DAY ORDER BY created_at',
                    [$court, $from, $to]);
        }
        while ($r = $st->fetch(PDO::FETCH_NUM)) fputcsv($out, $r);
        exit;
    }

    $limit = max(1, min(200, (int)($_GET['limit'] ?? 50)));
    $where = 'court_id = ?';
    $p = [$court];
    if (!empty($_GET['type'])) {
        $types = array_filter(explode(',', strtoupper($_GET['type'])), fn($t) => preg_match('/^[A-Z_]+$/', $t));
        if ($types) {
            $where .= ' AND event_type IN (' . implode(',', array_fill(0, count($types), '?')) . ')';
            array_push($p, ...$types);
        }
    }
    if (!empty($_GET['before'])) {
        $where .= ' AND id < ?';
        $p[] = (int)$_GET['before'];
    }
    $rows = q("SELECT id, event_type, description, acknowledged, source, created_at FROM event_logs
               WHERE $where ORDER BY id DESC LIMIT $limit", $p)->fetchAll();

    $counts = [];
    foreach (q('SELECT event_type, COUNT(*) c FROM event_logs WHERE court_id = ? AND created_at >= ? GROUP BY event_type',
               [$court, date('Y-m-d 00:00:00')])->fetchAll() as $r) {
        $counts[$r['event_type']] = (int)$r['c'];
    }
    $totals = q("SELECT COUNT(*) AS events,
                        (SELECT COUNT(*) FROM sensor_logs WHERE court_id = ?) AS readings,
                        (SELECT COUNT(*) FROM sensor_logs WHERE court_id = ? AND source IN ('sim','seed')) AS demo_readings
                 FROM event_logs WHERE court_id = ?", [$court, $court, $court])->fetch();

    json_out(['ok' => true, 'events' => $rows, 'today' => $counts, 'totals' => array_map('intval', $totals)]);
} catch (Throwable $e) {
    error_log('[smashcourt events] ' . $e->getMessage());
    json_error('Server error: ' . $e->getMessage(), 500);
}
