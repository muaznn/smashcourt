<?php
/**
 * BOOKINGS API
 *  GET  ?date=YYYY-MM-DD            → 1-hour slot grid for that day + the bookable days
 *  GET  ?list=1&from=…&to=…         → full booking list (admin only)
 *  POST {action:"create", name, phone, date, start:"20:00"}   → booking + code (409 if taken)
 *  POST {action:"lookup", phone, code}                        → that booking
 *  POST {action:"cancel", phone, code}  or (admin) {action:"cancel", id}
 * Double booking is impossible: the UNIQUE key on (court, date, start, active)
 * rejects a second insert for the same slot, even if two people click at once.
 */
require_once __DIR__ . '/../lib/logic.php';

$court = COURT_ID;

function norm_phone(string $p): string
{
    $d = preg_replace('/\D+/', '', $p);
    if (str_starts_with($d, '60')) $d = '0' . substr($d, 2);   // +60 12-345 6789 → 0123456789
    return $d;
}

function new_code(): string
{
    $abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    $c = 'SC-';
    for ($i = 0; $i < 4; $i++) $c .= $abc[random_int(0, strlen($abc) - 1)];
    return $c;
}

function booking_out(array $b, bool $full): array
{
    $o = [
        'code'   => $b['code'],
        'date'   => $b['booking_date'],
        'start'  => substr($b['start_time'], 0, 5),
        'end'    => substr($b['end_time'], 0, 5),
        'status' => $b['status'],
        'name'   => $b['name'],
    ];
    if ($full) {
        $o += ['id' => (int)$b['id'], 'phone' => $b['phone'], 'source' => $b['source'], 'created_at' => $b['created_at']];
    }
    return $o;
}

function day_slots(string $date, array $s, bool $admin, int $court): array
{
    $booked = [];
    foreach (q('SELECT * FROM bookings WHERE court_id = ? AND booking_date = ? AND active = 1', [$court, $date])->fetchAll() as $b) {
        $booked[substr($b['start_time'], 0, 5)] = $b;
    }
    $now = time();
    $slots = [];
    for ($h = $s['open_hour']; $h < $s['close_hour']; $h++) {
        $start = sprintf('%02d:00', $h);
        $end = sprintf('%02d:00', $h + 1);
        $st = strtotime("$date $start");
        $en = strtotime("$date $start +1 hour");
        $b = $booked[$start] ?? null;
        if ($b) {
            $state = $now >= $en ? 'done' : ($now >= $st ? 'live' : 'booked');
        } else {
            // admin may still book the running hour as a walk-in
            $state = $now < $st || ($admin && $now < $en) ? 'free' : 'past';
        }
        $slot = ['start' => $start, 'end' => $end, 'state' => $state];
        if ($admin && $b) $slot['booking'] = booking_out($b, true);
        $slots[] = $slot;
    }
    return $slots;
}

try {
    $s = settings($court);
    complete_past_bookings($court);
    $admin = is_admin();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (isset($_GET['list'])) {
            require_admin_api();
            $from = $_GET['from'] ?? date('Y-m-d', strtotime('-7 days'));
            $to = $_GET['to'] ?? date('Y-m-d', strtotime('+' . $s['booking_days_ahead'] . ' days'));
            $rows = q('SELECT * FROM bookings WHERE court_id = ? AND booking_date BETWEEN ? AND ?
                       ORDER BY booking_date DESC, start_time DESC LIMIT 500', [$court, $from, $to])->fetchAll();
            json_out(['ok' => true, 'bookings' => array_map(fn($b) => booking_out($b, true), $rows)]);
        }

        $date = $_GET['date'] ?? date('Y-m-d');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) json_error('Bad date');
        $days = [];
        for ($i = 0; $i < $s['booking_days_ahead']; $i++) {
            $d = date('Y-m-d', strtotime("today +$i days"));
            $free = count(array_filter(day_slots($d, $s, false, $court), fn($x) => $x['state'] === 'free'));
            $days[] = ['date' => $d, 'free' => $free];
        }
        json_out([
            'ok'         => true,
            'date'       => $date,
            'open_hour'  => $s['open_hour'],
            'close_hour' => $s['close_hour'],
            'days'       => $days,
            'slots'      => day_slots($date, $s, $admin, $court),
        ]);
    }

    $in = body();
    $action = $in['action'] ?? '';

    if ($action === 'create') {
        $asAdmin = $admin && !empty($_SERVER['HTTP_X_CSRF_TOKEN']);
        if ($asAdmin) require_csrf();

        $name = trim(preg_replace('/\s+/', ' ', (string)($in['name'] ?? '')));
        $phone = norm_phone((string)($in['phone'] ?? ''));
        $date = (string)($in['date'] ?? '');
        $start = (string)($in['start'] ?? '');

        if (mb_strlen($name) < 2 || mb_strlen($name) > 60) json_error('Please enter your name (2–60 characters).', 422);
        if (!preg_match('/^0\d{8,11}$/', $phone)) json_error('Please enter a valid Malaysian phone number, e.g. 012-345 6789.', 422);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !preg_match('/^(\d{2}):00$/', $start, $mm)) json_error('Please pick a date and a time slot.', 422);

        $hour = (int)$mm[1];
        $first = strtotime('today');
        $last = strtotime('today +' . ($s['booking_days_ahead'] - 1) . ' days');
        $day = strtotime($date);
        if ($day < $first || $day > $last) json_error('Bookings are open for the next ' . $s['booking_days_ahead'] . ' days only.', 422);
        if ($hour < $s['open_hour'] || $hour >= $s['close_hour']) json_error('That slot is outside opening hours.', 422);
        $slotStart = strtotime("$date $start");
        if ($asAdmin ? $slotStart + 3600 <= time() : $slotStart <= time()) json_error('That slot has already started.', 422);

        for ($try = 0; $try < 5; $try++) {
            $code = new_code();
            try {
                q('INSERT INTO bookings (court_id, code, name, phone, booking_date, start_time, end_time, source)
                   VALUES (?,?,?,?,?,?,?,?)',
                  [$court, $code, $name, $phone, $date, "$start:00", sprintf('%02d:00:00', $hour + 1), $asAdmin ? 'admin' : 'web']);
                $b = q('SELECT * FROM bookings WHERE code = ?', [$code])->fetch();
                json_out(['ok' => true, 'booking' => booking_out($b, true)], 201);
            } catch (PDOException $e) {
                if ($e->errorInfo[1] != 1062) throw $e;                       // 1062 = duplicate key
                $taken = q('SELECT 1 FROM bookings WHERE court_id = ? AND booking_date = ? AND start_time = ? AND active = 1',
                           [$court, $date, "$start:00"])->fetchColumn();
                if ($taken) json_error('Sorry, that slot was just taken. Please pick another one.', 409);
                // otherwise the random code collided – try a new code
            }
        }
        json_error('Could not create a booking code, please try again.', 500);
    }

    if ($action === 'lookup' || ($action === 'cancel' && !isset($in['id']))) {
        $phone = norm_phone((string)($in['phone'] ?? ''));
        $code = strtoupper(trim((string)($in['code'] ?? '')));
        if (!str_starts_with($code, 'SC-')) $code = 'SC-' . $code;
        $b = q('SELECT * FROM bookings WHERE court_id = ? AND code = ? AND phone = ?', [$court, $code, $phone])->fetch();
        if (!$b) json_error('No booking found with that phone number and code.', 404);

        if ($action === 'lookup') json_out(['ok' => true, 'booking' => booking_out($b, false)]);

        if ($b['status'] !== 'CONFIRMED') json_error('This booking is already ' . strtolower($b['status']) . '.', 409);
        if (strtotime($b['booking_date'] . ' ' . $b['start_time']) <= time()) json_error('This slot has already started and can no longer be cancelled.', 409);
        q("UPDATE bookings SET status = 'CANCELLED', active = NULL, cancelled_at = ? WHERE id = ?", [now(), $b['id']]);
        $b = q('SELECT * FROM bookings WHERE id = ?', [$b['id']])->fetch();
        json_out(['ok' => true, 'booking' => booking_out($b, false)]);
    }

    if ($action === 'cancel') {                    // admin cancel by id
        require_admin_api();
        require_csrf();
        $b = q('SELECT * FROM bookings WHERE id = ? AND court_id = ?', [(int)$in['id'], $court])->fetch();
        if (!$b) json_error('Booking not found.', 404);
        if ($b['status'] !== 'CONFIRMED') json_error('Only upcoming or running bookings can be cancelled.', 409);
        q("UPDATE bookings SET status = 'CANCELLED', active = NULL, cancelled_at = ? WHERE id = ?", [now(), $b['id']]);
        json_out(['ok' => true]);
    }

    json_error('Unknown action');
} catch (Throwable $e) {
    error_log('[smashcourt bookings] ' . $e->getMessage());
    json_error('Server error – is MySQL running?', 500);
}
