<?php
/**
 * Fill the database with demo history (tagged 'seed').
 *   Command line:  C:\xampp\php\php.exe database\seed_demo.php 7
 *   Or from the dashboard: Settings → Demo data → "Load 7-day demo history".
 * Remove it again with Settings → "Reset demo data".
 */
require_once __DIR__ . '/../lib/seed.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Run this from the command line, or use Settings → Demo data in the dashboard.');
}

$days = isset($argv[1]) ? max(1, min(14, (int)$argv[1])) : 7;
$t = microtime(true);
$r = seed_demo($days);
printf("Seeded %d readings, %d events, %d bookings (%s → %s) in %.1fs\n",
    $r['readings'], $r['events'], $r['bookings'], $r['from'], $r['to'], microtime(true) - $t);
