<?php
/**
 * SmashCourt – configuration.
 * Change the database login here if your XAMPP MySQL is not the default
 * (user "root" with an empty password).
 */

// (Environment variables SMASHCOURT_DB_* override these, e.g. for a test database.)
define('DB_HOST', getenv('SMASHCOURT_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', (int)(getenv('SMASHCOURT_DB_PORT') ?: 3306));
define('DB_NAME', getenv('SMASHCOURT_DB_NAME') ?: 'smashcourt');
define('DB_USER', getenv('SMASHCOURT_DB_USER') ?: 'root');
define('DB_PASS', getenv('SMASHCOURT_DB_PASS') ?: '');

const APP_NAME  = 'SmashCourt';
const APP_TZ    = 'Asia/Kuala_Lumpur';
const COURT_ID  = 1;          // one physical model court; the DB can hold more

const SUPPLY_VOLTAGE         = 12.0; // V – power_w = current_a × 12 V
const DEVICE_OFFLINE_AFTER_S = 15;   // "online" = last sync less than 15 s ago
const LOG_EVERY_S            = 10;   // store a reading every ~10 s (state changes are always stored)
const ENERGY_MAX_GAP_S       = 30;   // ignore gaps longer than this when integrating energy

date_default_timezone_set(APP_TZ);
