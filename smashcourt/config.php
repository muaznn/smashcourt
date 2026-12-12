<?php
/**
 * SmashCourt – configuration.
 * Change the database login here if your XAMPP MySQL is not the default
 * (user "root" with an empty password).
 */

// A host can put its own values in config.local.php (never committed).
if (is_file(__DIR__ . '/config.local.php')) require __DIR__ . '/config.local.php';

// (Environment variables SMASHCOURT_DB_* override these, e.g. for a test database.)
defined('DB_HOST') || define('DB_HOST', getenv('SMASHCOURT_DB_HOST') ?: '127.0.0.1');
defined('DB_PORT') || define('DB_PORT', (int)(getenv('SMASHCOURT_DB_PORT') ?: 3306));
defined('DB_NAME') || define('DB_NAME', getenv('SMASHCOURT_DB_NAME') ?: 'smashcourt');
defined('DB_USER') || define('DB_USER', getenv('SMASHCOURT_DB_USER') ?: 'root');
defined('DB_PASS') || define('DB_PASS', getenv('SMASHCOURT_DB_PASS') ?: '');
// If set, api/sync.php needs ?key=... (a logged-in admin, i.e. the simulator, is also allowed).
defined('SYNC_KEY') || define('SYNC_KEY', getenv('SMASHCOURT_SYNC_KEY') ?: '');

const APP_NAME  = 'SmashCourt';
const APP_TZ    = 'Asia/Kuala_Lumpur';
const COURT_ID  = 1;          // one physical model court; the DB can hold more

const SUPPLY_VOLTAGE         = 12.0; // V – power_w = current_a × 12 V
const DEVICE_OFFLINE_AFTER_S = 15;   // "online" = last sync less than 15 s ago
const LOG_EVERY_S            = 10;   // store a reading every ~10 s (state changes are always stored)
const ENERGY_MAX_GAP_S       = 30;   // ignore gaps longer than this when integrating energy

date_default_timezone_set(APP_TZ);
