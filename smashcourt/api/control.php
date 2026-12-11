<?php
/**
 * ADMIN CONTROL (POST JSON, needs login + X-CSRF-Token header)
 *   {action:"mode", target:"light"|"fan", mode:"AUTO"|"ON"|"OFF"}
 *   {action:"ack"}                         – acknowledge all open alerts (stops the buzzer)
 *   {action:"ack", type:"HEAT_WARNING"}    – acknowledge one alert type (buzzer stops once no heat/fault alert is open)
 *   {action:"settings", ...fields}         – thresholds, hours, tariff, court name
 *   {action:"simulator", enabled:true}     – allow/block the virtual UNO
 *   {action:"password", current, next}     – change the admin password
 *   {action:"theme", theme:"dark"|"light"|"simple"|"court"} – theme (Night Court / Daylight / Simplified / Centre Court)
 *   {action:"seed_demo", days:7}           – fill demo history (tagged "seed")
 *   {action:"reset_demo"}                  – delete all sim/seed rows
 * The device picks up any change on its next sync (≤ ~5 s).
 */
require_once __DIR__ . '/../lib/logic.php';
require_once __DIR__ . '/../lib/seed.php';
require_once __DIR__ . '/../lib/layout.php';   // THEMES

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('POST only', 405);
require_admin_api();
require_csrf();

$in = body();
$court = COURT_ID;
$s = settings($court);
$who = $_SESSION['admin_user'] ?? 'admin';

try {
    switch ($in['action'] ?? '') {

        case 'mode':
            $target = $in['target'] ?? '';
            $mode = strtoupper($in['mode'] ?? '');
            if (!in_array($target, ['light', 'fan'], true) || !isset(MODE_CODES[$mode])) json_error('Invalid mode');
            $col = $target === 'light' ? 'light_mode' : 'fan_mode';
            if ($s[$col] !== $mode) {
                q("UPDATE settings SET $col = ? WHERE court_id = ?", [$mode, $court]);
                log_event('OVERRIDE', ucfirst($target) . " mode {$s[$col]} → $mode by $who");
            }
            json_out(['ok' => true, 'mode' => $mode]);

        case 'ack':
            $in_types = "'" . implode("','", ALERT_TYPES) . "'";
            $type = $in['type'] ?? null;   // optional: acknowledge one alert type only (the ✓ on an alert row)
            if ($type !== null) {
                if (!in_array($type, ALERT_TYPES, true)) json_error('Unknown alert type');
                $n = q('UPDATE event_logs SET acknowledged = 1 WHERE court_id = ? AND acknowledged = 0 AND event_type = ?', [$court, $type])->rowCount();
                // the buzzer sounds for heat / light-fault alerts – silence it once none of those is left open
                $loud = (int)q("SELECT COUNT(*) FROM event_logs WHERE court_id = ? AND acknowledged = 0 AND event_type IN ('HEAT_WARNING','LIGHT_FAULT')", [$court])->fetchColumn();
                if ($loud === 0) q('UPDATE settings SET alert_ack = 1 WHERE court_id = ?', [$court]);
                log_event('ALERT_ACK', "$n $type alert(s) acknowledged by $who" . ($loud === 0 ? ' – buzzer silenced' : ''));
                json_out(['ok' => true, 'acknowledged' => $n, 'silenced' => $loud === 0]);
            }
            $n = q("UPDATE event_logs SET acknowledged = 1 WHERE court_id = ? AND acknowledged = 0 AND event_type IN ($in_types)", [$court])->rowCount();
            q('UPDATE settings SET alert_ack = 1 WHERE court_id = ?', [$court]);
            log_event('ALERT_ACK', "$n alert(s) acknowledged by $who – buzzer silenced");
            json_out(['ok' => true, 'acknowledged' => $n]);

        case 'settings':
            $f = [
                'court_name'          => trim((string)($in['court_name'] ?? $s['court_name'])),
                'temp_fan_on'         => (float)($in['temp_fan_on'] ?? $s['temp_fan_on']),
                'temp_warning'        => (float)($in['temp_warning'] ?? $s['temp_warning']),
                'no_motion_timeout_s' => (int)($in['no_motion_timeout_s'] ?? $s['no_motion_timeout_s']),
                'fault_current_ma'    => (int)($in['fault_current_ma'] ?? $s['fault_current_ma']),
                'open_hour'           => (int)($in['open_hour'] ?? $s['open_hour']),
                'close_hour'          => (int)($in['close_hour'] ?? $s['close_hour']),
                'booking_days_ahead'  => (int)($in['booking_days_ahead'] ?? $s['booking_days_ahead']),
                'tariff_rm_kwh'       => (float)($in['tariff_rm_kwh'] ?? $s['tariff_rm_kwh']),
            ];
            $err = [];
            if ($f['court_name'] === '' || mb_strlen($f['court_name']) > 40) $err[] = 'Court name must be 1–40 characters.';
            if ($f['temp_fan_on'] < 20 || $f['temp_fan_on'] > 45) $err[] = 'Fan temperature must be 20–45 °C.';
            if ($f['temp_warning'] <= $f['temp_fan_on'] || $f['temp_warning'] > 50) $err[] = 'Warning temperature must be above the fan temperature (max 50 °C).';
            if ($f['no_motion_timeout_s'] < 10 || $f['no_motion_timeout_s'] > 3600) $err[] = 'No-motion timeout must be 10–3600 s.';
            if ($f['fault_current_ma'] < 10 || $f['fault_current_ma'] > 2000) $err[] = 'Fault current must be 10–2000 mA.';
            if ($f['open_hour'] < 0 || $f['close_hour'] > 24 || $f['close_hour'] <= $f['open_hour']) $err[] = 'Closing hour must be after opening hour (0–24).';
            if ($f['booking_days_ahead'] < 1 || $f['booking_days_ahead'] > 30) $err[] = 'Booking window must be 1–30 days.';
            if ($f['tariff_rm_kwh'] < 0 || $f['tariff_rm_kwh'] > 5) $err[] = 'Tariff must be 0–5 RM/kWh.';
            if ($err) json_error(implode(' ', $err), 422);

            $changes = [];
            foreach ($f as $k => $v) {
                if ((string)$v !== (string)$s[$k]) $changes[] = "$k " . $s[$k] . '→' . $v;
            }
            if ($changes) {
                $set = implode(', ', array_map(fn($k) => "$k = ?", array_keys($f)));
                q("UPDATE settings SET $set WHERE court_id = ?", [...array_values($f), $court]);
                log_event('OVERRIDE', 'Settings changed by ' . $who . ': ' . implode('; ', $changes));
            }
            json_out(['ok' => true, 'changed' => count($changes)]);

        case 'simulator':
            $on = !empty($in['enabled']) ? 1 : 0;
            q('UPDATE settings SET simulator_enabled = ? WHERE court_id = ?', [$on, $court]);
            json_out(['ok' => true, 'enabled' => $on]);

        case 'theme':
            $theme = $in['theme'] ?? '';
            if (!in_array($theme, THEMES, true)) json_error('Unknown theme');
            // Databases imported before a theme existed have a shorter ENUM – widen it once.
            $colType = q("SHOW COLUMNS FROM settings LIKE 'ui_theme'")->fetch()['Type'] ?? '';
            if (strpos($colType, "'$theme'") === false) {
                $list = "'" . implode("','", THEMES) . "'";
                db()->exec("ALTER TABLE settings MODIFY ui_theme ENUM($list) NOT NULL DEFAULT 'dark'");
            }
            q('UPDATE settings SET ui_theme = ? WHERE court_id = ?', [$theme, $court]);
            json_out(['ok' => true, 'theme' => $theme]);

        case 'password':
            $row = q('SELECT password_hash FROM admins WHERE id = ?', [$_SESSION['admin_id']])->fetch();
            if (!$row || !password_verify((string)($in['current'] ?? ''), $row['password_hash'])) json_error('Current password is wrong.', 422);
            $next = (string)($in['next'] ?? '');
            if (strlen($next) < 8) json_error('New password must be at least 8 characters.', 422);
            q('UPDATE admins SET password_hash = ? WHERE id = ?', [password_hash($next, PASSWORD_DEFAULT), $_SESSION['admin_id']]);
            json_out(['ok' => true]);

        case 'seed_demo':
            $days = max(1, min(14, (int)($in['days'] ?? 7)));
            json_out(['ok' => true] + seed_demo($days, $court));

        case 'reset_demo':
            json_out(['ok' => true] + reset_demo($court));

        default:
            json_error('Unknown action');
    }
} catch (Throwable $e) {
    error_log('[smashcourt control] ' . $e->getMessage());
    json_error('Server error: ' . $e->getMessage(), 500);
}
