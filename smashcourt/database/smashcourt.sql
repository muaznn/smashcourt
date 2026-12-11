-- =====================================================================
-- SmashCourt – Smart Badminton Court Lighting & Ventilation Monitoring
-- MySQL / MariaDB schema (XAMPP). Import in phpMyAdmin or run:
--   C:\xampp\mysql\bin\mysql -u root < smashcourt.sql
-- Based on v3 plan §3.3, with small additions marked "(+)".
-- =====================================================================

CREATE DATABASE IF NOT EXISTS smashcourt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smashcourt;

DROP TABLE IF EXISTS device_status, event_logs, sensor_logs, bookings, settings, admins;

-- Admin accounts (dashboard login). Passwords are stored with password_hash().
CREATE TABLE admins (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Public bookings: fixed 1-hour slots, no account needed.
-- Double booking is blocked by the UNIQUE key uq_slot. A cancelled booking
-- sets active = NULL, and NULLs never collide in a UNIQUE key, so the slot
-- becomes free again while the cancelled row stays for the record.
CREATE TABLE bookings (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  court_id     INT          NOT NULL DEFAULT 1,
  code         CHAR(7)      NOT NULL UNIQUE,              -- (+) e.g. SC-7K2P, shown to the player
  name         VARCHAR(60)  NOT NULL,
  phone        VARCHAR(20)  NOT NULL,
  booking_date DATE         NOT NULL,
  start_time   TIME         NOT NULL,
  end_time     TIME         NOT NULL,
  status       ENUM('CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'CONFIRMED',
  active       TINYINT      NULL DEFAULT 1,                -- (+) 1 = holds the slot, NULL = cancelled
  source       ENUM('web','admin','seed') NOT NULL DEFAULT 'web',  -- (+) seed = demo data
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at DATETIME     NULL,
  UNIQUE KEY uq_slot (court_id, booking_date, start_time, active),
  KEY idx_phone (phone),
  KEY idx_date (court_id, booking_date)
) ENGINE=InnoDB;

-- One row per device sync (about every 10 s).
CREATE TABLE sensor_logs (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  court_id    INT          NOT NULL DEFAULT 1,
  temperature DECIMAL(4,1) NULL,
  humidity    DECIMAL(4,1) NULL,
  current_a   DECIMAL(5,3) NOT NULL DEFAULT 0,
  power_w     DECIMAL(6,2) NOT NULL DEFAULT 0,             -- current_a × 12 V
  motion      TINYINT      NOT NULL DEFAULT 0,
  light_state TINYINT      NOT NULL DEFAULT 0,
  fan_state   TINYINT      NOT NULL DEFAULT 0,
  source      ENUM('device','sim','seed') NOT NULL DEFAULT 'device',  -- (+)
  created_at  DATETIME     NOT NULL,
  KEY idx_court_time (court_id, created_at)
) ENGINE=InnoDB;

-- Everything that "happened": state changes, alerts, overrides.
CREATE TABLE event_logs (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  court_id     INT NOT NULL DEFAULT 1,
  event_type   ENUM('LIGHT_ON','LIGHT_OFF','FAN_ON','FAN_OFF','HEAT_WARNING',
                    'LIGHT_FAULT','UNBOOKED_PRESENCE','OVERRIDE','ALERT_ACK',
                    'DEVICE_OFFLINE',
                    'DEVICE_ONLINE','CURRENT_ANOMALY','PRE_COOL') NOT NULL,  -- (+) last three
  description  VARCHAR(255) NOT NULL DEFAULT '',
  acknowledged TINYINT NOT NULL DEFAULT 0,                 -- (+) alerts cleared by "Acknowledge"
  source       ENUM('device','server','sim','seed') NOT NULL DEFAULT 'device',  -- (+)
  created_at   DATETIME NOT NULL,
  KEY idx_court_time (court_id, created_at),
  KEY idx_type (event_type)
) ENGINE=InnoDB;

-- Thresholds and remote control (one row per court). The device reads
-- these on every sync, so a change here reaches the UNO within ~5 s.
CREATE TABLE settings (
  court_id            INT PRIMARY KEY,
  court_name          VARCHAR(40)  NOT NULL DEFAULT 'Court 1',                 -- (+)
  temp_fan_on         DECIMAL(4,1) NOT NULL DEFAULT 30.0,
  temp_warning        DECIMAL(4,1) NOT NULL DEFAULT 33.0,
  no_motion_timeout_s INT          NOT NULL DEFAULT 30,
  fault_current_ma    INT          NOT NULL DEFAULT 100,
  light_mode          ENUM('AUTO','ON','OFF') NOT NULL DEFAULT 'AUTO',
  fan_mode            ENUM('AUTO','ON','OFF') NOT NULL DEFAULT 'AUTO',
  alert_ack           TINYINT      NOT NULL DEFAULT 0,
  open_hour           TINYINT      NOT NULL DEFAULT 8,                         -- (+) first slot 08:00
  close_hour          TINYINT      NOT NULL DEFAULT 23,                        -- (+) last slot ends 23:00
  booking_days_ahead  TINYINT      NOT NULL DEFAULT 7,                         -- (+)
  tariff_rm_kwh       DECIMAL(6,4) NOT NULL DEFAULT 0.2180,                    -- (+) editable estimate
  simulator_enabled   TINYINT      NOT NULL DEFAULT 1,                         -- (+)
  ui_theme            ENUM('dark','light','simple','court') NOT NULL DEFAULT 'dark',  -- (+) theme: Night Court / Daylight / Simplified / Centre Court
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- (+) Latest snapshot from the device, updated on every sync (every ~5 s).
-- The dashboard's live cards read this; history charts read sensor_logs.
CREATE TABLE device_status (
  court_id       INT PRIMARY KEY,
  last_seen      DATETIME     NULL,
  source         ENUM('device','sim') NOT NULL DEFAULT 'device',
  ip             VARCHAR(45)  NULL,
  temperature    DECIMAL(4,1) NULL,
  humidity       DECIMAL(4,1) NULL,
  current_a      DECIMAL(5,3) NOT NULL DEFAULT 0,
  power_w        DECIMAL(6,2) NOT NULL DEFAULT 0,
  motion         TINYINT      NOT NULL DEFAULT 0,
  light_state    TINYINT      NOT NULL DEFAULT 0,
  fan_state      TINYINT      NOT NULL DEFAULT 0,
  buzzer         TINYINT      NOT NULL DEFAULT 0,
  precool        TINYINT      NOT NULL DEFAULT 0,
  last_reply     VARCHAR(80)  NULL,
  last_logged_at DATETIME     NULL,
  offline_logged TINYINT      NOT NULL DEFAULT 0
) ENGINE=InnoDB;

-- Default admin: username "admin", password "Smash@2026" (change it in Settings).
INSERT INTO admins (username, password_hash) VALUES
  ('admin', '$2y$10$gLOB1iIRtUho.PzGDcNY6ewaNSjr3fhRj6NaiVKXW1N.S4B5XuhkO');

INSERT INTO settings (court_id) VALUES (1);
INSERT INTO device_status (court_id) VALUES (1);
