# SmashCourt – Web & Mobile Dashboard

Smart Badminton Court Lighting & Ventilation Monitoring System · ITT569 Group 1 (CDCS2666B)

One PHP + MySQL web app (XAMPP) that works on a laptop **and** on phones:

| Page | Who | What |
|---|---|---|
| `index.php` | Players (no login) | Live court status, 1-hour slot booking → booking code, "My booking" lookup / cancel |
| `admin/index.php` | Admin | Overview · Climate · Energy · Bookings · Events · Settings |
| `admin/simulator.php` | Admin | **Virtual Maker UNO**: runs the Arduino rules in the browser and calls `sync.php` like the ESP-01 |
| `api/sync.php` | Maker UNO + ESP-01 | One GET in, one short text line out |

**Two themes**, chosen in **Settings → Appearance** and saved in the database, so every page and every phone follows:
**Night Court** (dark control room, frosted glass, lime glow) and **Daylight** (light smart-home look with lime and deep-forest feature cards).
Only colours and surfaces change; layout and features are identical. Colours live in CSS tokens: `assets/css/app.css` (Night Court) and `assets/css/theme-light.css` (Daylight overrides).
Upgrading an existing database? Run: `ALTER TABLE settings ADD COLUMN ui_theme ENUM('dark','light') NOT NULL DEFAULT 'dark';`

No build step, no npm, no external JS libraries (charts are hand-drawn SVG, so the demo works offline on a hotspot). Fonts load from Google Fonts when there is internet; otherwise the system font is used.

---

## 1. Install (XAMPP on Windows)

1. Copy this whole `smashcourt` folder to `C:\xampp\htdocs\smashcourt`.
2. Open the XAMPP Control Panel → **Start Apache** and **Start MySQL**.
3. Open <http://localhost/phpmyadmin> → **Import** → choose `database/smashcourt.sql` → Go.
   (Or in a terminal: `C:\xampp\mysql\bin\mysql -u root < database\smashcourt.sql`.)
4. Open <http://localhost/smashcourt/> (booking page) and <http://localhost/smashcourt/admin/> (dashboard).
5. Log in with **admin / Smash@2026**, then change the password in **Settings → Admin password**.

If your MySQL `root` user has a password, edit `config.php` (or set the `SMASHCOURT_DB_*` environment variables).

### Using Laragon instead of XAMPP
Same steps, different folders: put the app in `C:\laragon\www\smashcourt`, click **Start All** in Laragon, import `database/smashcourt.sql` (Laragon → Database, or `C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysql -u root < database\smashcourt.sql`), then open <http://localhost/smashcourt/>. Tested with Laragon's Apache 2.4 + PHP 8.3 + MySQL 8.4.
On this laptop `C:\laragon\www\smashcourt` is a *junction* (folder link) to the project folder, so edits in the project folder go live straight away. Delete the link (not the target) if you ever want a separate copy.

### Demo history (optional)
Charts are empty until data arrives. To fill the last 7 days with realistic demo data:
**Settings → Simulator & demo data → Load 7-day demo history** (or `C:\xampp\php\php.exe database\seed_demo.php 7`).
Every demo row is tagged `seed` / `sim`; **Reset demo data** removes them and never touches real device data.
⚠️ Don't present seeded numbers as real test results in the report. Use data from the real device (or label it as simulated).

---

## 2. Open it on a phone ("mobile app")

1. Laptop and phone on the **same Wi-Fi / hotspot** (the one the ESP-01 uses).
2. On the laptop run `ipconfig` → note the IPv4 address, e.g. `192.168.43.20`.
3. Allow Apache through Windows Firewall (Windows asks the first time Apache starts; tick *Private networks*).
4. On the phone open `http://192.168.43.20/smashcourt/`, then **Add to Home Screen**.
   - iPhone (Safari → Share → Add to Home Screen) opens it full-screen like an app.
   - Android Chrome adds an icon too; because the laptop serves plain `http`, Chrome treats it as a shortcut (opens in the browser) rather than a fully installed app. Full install would need HTTPS.

The admin dashboard has a bottom tab bar on phones. The booking page is designed phone-first.

---

## 3. Rehearse the 9-step demo without hardware

Open **two tabs**: `admin/simulator.php` and `admin/index.php` (or the dashboard on your phone).

| Demo step (project flow, Part A) | In the simulator |
|---|---|
| 1. Player books a slot | Book on the public page, or press **Book this hour as walk-in** (admin may book the running hour) |
| 2. Player walks in → light ON | **Wave at PIR** (or switch on *Players on court*) |
| 3. Dashboard shows live data | Watch Overview: light 7.2 W, motion, temperature… |
| 4. Warm DHT22 → fan, buzzer, Acknowledge | **Hair-dryer** → fan at 30 °C, buzzer + red alert at 33 °C → **Acknowledge** on the dashboard |
| 5. Unplug LED strip → fault | Switch off **LED strip plugged in** |
| 6. Admin Light OFF | Overview → Light **OFF** (reply shows `LM2`, relay follows in ≤ 5 s) |
| 7. Players leave → light off after 30 s | Switch off *Players on court* and wait 30 s |
| 8. Show the database | Events tab / phpMyAdmin (`sensor_logs`, `event_logs`) |
| 9. Wi-Fi off → still works | Switch off **Wi-Fi** → after 3 failed syncs the UNO goes OFFLINE, light follows PIR only |

**Auto-pilot** drifts temperature and motion by itself, so the dashboard looks alive during a presentation.
The court must be open for "booked + motion" to work (08:00–23:00 by default; change it in Settings for late-night testing).

---

## 4. Switching to the real Maker UNO + ESP-01

1. Settings → turn **off** "Allow the virtual Maker UNO", then **Reset demo data**.
2. In the Arduino sketch, send every ~5 s:

```
GET /smashcourt/api/sync.php?c=1&t=30.5&h=70&i=0.62&m=1&l=1&f=0&z=0&e=LIGHT_ON HTTP/1.1
Host: <laptop-ip>
```

| Param | Meaning |
|---|---|
| `c` | court id (1) |
| `t`, `h` | DHT22 °C and % (send `nan` if the read failed → stored as NULL) |
| `i` | ACS712 light current in A |
| `m`, `l`, `f`, `z` | motion, light relay, fan relay, buzzer (0/1). `z` is optional |
| `e` | events since the last sync, comma-separated: `LIGHT_ON, LIGHT_OFF, FAN_ON, FAN_OFF, HEAT_WARNING, LIGHT_FAULT, UNBOOKED_PRESENCE` |

3. Parse the reply line, for example `B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0,PC0`:

| Field | Meaning |
|---|---|
| `B` | 1 = a booking is running now |
| `LM`, `FM` | light / fan mode: **0 = AUTO, 1 = ON, 2 = OFF** |
| `TF`, `TW` | fan-on °C, heat-warning °C |
| `TO` | no-motion timeout (s) |
| `FC` | light-fault current (mA) |
| `AK` | 1 = alerts acknowledged → stop the buzzer |
| `PC` | **new:** 1 = pre-cool, start the fan now (from the temperature prediction) |

```cpp
// tiny parser for the reply line (fields can come in any order)
void parseReply(String line) {
  int start = 0;
  while (start < (int)line.length()) {
    int comma = line.indexOf(',', start);
    if (comma < 0) comma = line.length();
    String part = line.substring(start, comma);
    int k = 0; while (k < (int)part.length() && isAlpha(part[k])) k++;
    String key = part.substring(0, k); float v = part.substring(k).toFloat();
    if (key == "B") booked = v; else if (key == "LM") lightMode = v; else if (key == "FM") fanMode = v;
    else if (key == "TF") tempFanOn = v; else if (key == "TW") tempWarn = v; else if (key == "TO") timeoutS = v;
    else if (key == "FC") faultmA = v; else if (key == "AK") alertAck = v; else if (key == "PC") preCool = v;
    start = comma + 1;
  }
}
```

Recommended: switch the fan off at `TF − 0.5 °C` instead of exactly `TF` (hysteresis), otherwise the relay chatters when the temperature hovers around the threshold. The simulator and demo data already do this.

---

## 5. API reference (JSON unless noted)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET api/sync.php` | device | Store reading + events, reply text line (section 4) |
| `GET api/status.php` | public / admin | Live status. Admin also gets current, modes, alerts, prediction, today's energy, health, reply preview |
| `GET api/bookings.php?date=` | public | Slot grid + bookable days |
| `GET api/bookings.php?list=1` | admin | All bookings |
| `POST api/bookings.php` | public / admin | `create`, `lookup`, `cancel` |
| `POST api/control.php` | admin + CSRF | `mode`, `ack`, `settings`, `simulator`, `password`, `seed_demo`, `reset_demo` |
| `GET api/history.php?type=climate\|power\|anomaly\|daily` | admin | Chart data |
| `GET api/events.php` · `?export=events\|sensors` | admin | Event log, CSV export for the report |

---

## 6. The smart features (for Chapter 3.4 / Technology Complexity)

| Feature | Where | How |
|---|---|---|
| **Temperature prediction + pre-cool** | `lib/logic.php → predict_temperature()` | Linear regression `temp = a + b·t` over the last 10 min (≤ 60 readings); predicted = `a + b·300 s`. If the room is below the fan threshold but the prediction reaches it, the reply sends `PC1` and the fan starts early (`PRE_COOL` event). |
| **Current anomaly detection** | `current_stats()`, `is_current_anomaly()` | Rolling mean and standard deviation of the last 30 light-ON readings. A reading more than 3σ away (σ floor 0.015 A) logs `CURRENT_ANOMALY`. This catches flicker/ageing that the fixed < 100 mA fault rule misses. |
| **Energy + energy saved** | `energy_by_day()`, `booking_light_usage()` | Wh = Σ power × Δt / 3600 (Δt between readings, capped at 30 s). Saved % = 1 − (light-ON minutes during bookings ÷ booked minutes). Cost = kWh × tariff (editable; an estimate). |
| **Court Health score** | `health_score()` | 40 % climate comfort + 30 % device link/uptime + 30 % lighting health (open fault = 20, −15 per anomaly in the last hour). |

## 7. Differences from the v3 plan's database (all additive)

- `bookings`: `code` (player's booking code), `active` (NULL when cancelled so the slot frees up), `source`, `cancelled_at`.
- `sensor_logs` / `event_logs`: `source` (`device`, `sim`, `seed`, `server`); `event_logs.acknowledged`.
- New event types: `DEVICE_ONLINE`, `CURRENT_ANOMALY`, `PRE_COOL`.
- `settings`: court name, opening hours, booking window, tariff, simulator switch.
- New table `device_status`: latest snapshot for live cards (history stays in `sensor_logs`).
- Reply line gained `PC` (pre-cool). Older sketches that ignore it still work.

## 8. Troubleshooting

- **Dashboard says "Database not reachable"**: start MySQL in XAMPP.
- **MySQL won't start, and `mysql_error.log` shows "Failed to initialize multi master structures"**: XAMPP's `C:\xampp\mysql\data\multi-master.info` is corrupted. Stop MySQL, move `multi-master.info` and all `master-*.info`, `relay-log-*.info` and `mysql-relay-bin-*` files from that folder into a backup folder, then start MySQL again. Your databases are not in those files.
- **Phone can't open the page**: same Wi-Fi? Correct laptop IP? Firewall allows Apache on Private networks?
- **Device always offline**: open `http://<laptop-ip>/smashcourt/api/sync.php?c=1&t=30` in the phone browser. It should print a `B…` line.
