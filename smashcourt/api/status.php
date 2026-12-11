<?php
/**
 * LIVE STATUS (JSON) – polled every 3 s.
 * Public visitors get court status only; a logged-in admin also gets
 * current/power, modes, alerts, prediction, today's energy and health.
 */
require_once __DIR__ . '/../lib/logic.php';

try {
    json_out(live_status(is_admin()));
} catch (Throwable $e) {
    error_log('[smashcourt status] ' . $e->getMessage());
    json_error('Database not reachable – is MySQL running in XAMPP?', 500);
}
