<?php
/**
 * Small helpers shared by pages and APIs: sessions/login, CSRF, JSON output,
 * reading the settings row and writing to the event log.
 */
require_once __DIR__ . '/db.php';

const MODE_CODES  = ['AUTO' => 0, 'ON' => 1, 'OFF' => 2];          // used in the device reply line
const ALERT_TYPES = ['HEAT_WARNING', 'LIGHT_FAULT', 'UNBOOKED_PRESENCE', 'CURRENT_ANOMALY', 'DEVICE_OFFLINE'];

/* ---------- session + login ---------- */

function session_start_once(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_name('smashcourt');
        session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
        session_start();
    }
}

function is_admin(): bool
{
    session_start_once();
    return !empty($_SESSION['admin_id']);
}

/** For pages: send the visitor to the login page if not signed in. */
function require_admin_page(): void
{
    if (!is_admin()) {
        header('Location: login.php');
        exit;
    }
}

/** For APIs: reply 401 if not signed in. */
function require_admin_api(): void
{
    if (!is_admin()) {
        json_error('Please log in as admin.', 401);
    }
}

function csrf_token(): string
{
    session_start_once();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['csrf'];
}

/** Every admin POST must send the token in the X-CSRF-Token header. */
function require_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals(csrf_token(), $sent)) {
        json_error('Session expired, please reload the page.', 419);
    }
}

/* ---------- input / output ---------- */

function json_out($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(string $message, int $code = 400): void
{
    json_out(['ok' => false, 'error' => $message], $code);
}

/** JSON request body (fetch with JSON) or normal form POST. */
function body(): array
{
    static $data = null;
    if ($data === null) {
        $raw  = file_get_contents('php://input');
        $json = json_decode($raw ?: '', true);
        $data = is_array($json) ? $json : $_POST;
    }
    return $data;
}

function h(?string $s): string
{
    return htmlspecialchars($s ?? '', ENT_QUOTES, 'UTF-8');
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

/* ---------- settings + events ---------- */

function settings(int $court = COURT_ID): array
{
    $row = q('SELECT * FROM settings WHERE court_id = ?', [$court])->fetch();
    if (!$row) {
        q('INSERT INTO settings (court_id) VALUES (?)', [$court]);
        $row = q('SELECT * FROM settings WHERE court_id = ?', [$court])->fetch();
    }
    foreach (['temp_fan_on', 'temp_warning', 'tariff_rm_kwh'] as $k) $row[$k] = (float)$row[$k];
    foreach (['no_motion_timeout_s', 'fault_current_ma', 'alert_ack', 'open_hour', 'close_hour',
              'booking_days_ahead', 'simulator_enabled'] as $k) $row[$k] = (int)$row[$k];
    return $row;
}

function log_event(string $type, string $description, string $source = 'server', ?string $at = null, int $court = COURT_ID): void
{
    q('INSERT INTO event_logs (court_id, event_type, description, source, created_at) VALUES (?,?,?,?,?)',
      [$court, $type, mb_substr($description, 0, 255), $source, $at ?? now()]);
}

/** True if an event of this type was logged in the last $seconds (used to avoid spam). */
function recent_event(string $type, int $seconds, int $court = COURT_ID): bool
{
    return (bool)q('SELECT 1 FROM event_logs WHERE court_id = ? AND event_type = ? AND created_at >= ? LIMIT 1',
                   [$court, $type, date('Y-m-d H:i:s', time() - $seconds)])->fetchColumn();
}

function fmt_num($v, int $dp = 1): string
{
    return number_format((float)$v, $dp, '.', '');
}
