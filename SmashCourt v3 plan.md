# Smart Badminton Court Lighting & Ventilation Monitoring System – v3 Project Plan (Group 1, CDCS2666B)

Decisions made after lecturer feedback on v1:
1. Too booking-focused, not IoT → the project is now about **sensing + automation**; booking is a small supporting feature.
2. Needs ≥ 2 different sensors → now **3 sensors** (PIR, DHT22, ACS712).
3. Problem statements must be IoT-centric → each problem is solved by a sensor + automatic action + cloud logging.

---

## 1. Decision summary

| Area | Decision |
|---|---|
| Title | Smart Badminton Court Lighting & Ventilation Monitoring System |
| Sensors | PIR (presence), DHT22 (temp/humidity), ACS712-5A (light current) |
| Dropped | Keypad, door lock, servo, LDR, LCD |
| Microcontroller | Maker UNO + ESP-01 (ESP8266) Wi-Fi module (AT commands) |
| Actuators / outputs | 2-channel relay → 12V LED strip (court light) + 12V DC fan (ventilation); Maker UNO onboard buzzer |
| Backend | XAMPP: Apache + PHP API + MySQL, laptop on the same Wi-Fi |
| Web app | Public booking page (name + phone, no account) + admin login dashboard |
| Courts | 1 physical model court (DB has `court_id` so it can scale) |
| Light rule | ON only if **booked slot active AND motion detected**; OFF after no-motion timeout or when the slot ends. Motion without a booking → lights stay off, logged as "unbooked presence" |
| Booking rule | Fixed 1-hour slots, DB blocks double booking. No no-show logic |
| Thresholds | Demo-friendly defaults, editable from the admin dashboard |
| Remote control | Light override (Auto/ON/OFF), fan override (Auto/ON/OFF), acknowledge alerts (stops buzzer), edit thresholds |
| Logging | Readings every 10 s + event log; dashboard shows live cards, line charts, daily energy (Wh) |
| Offline | Falls back to local rules: lights follow PIR only, fan/heat alerts use last known thresholds, no logging until reconnected |

**Default thresholds (demo):**

| Setting | Default |
|---|---|
| No-motion timeout | 30 s (10 min in a real deployment) |
| Fan ON | ≥ 30 °C |
| Heat warning (buzzer + web alert) | ≥ 33 °C |
| Light fault | relay ON but current < 100 mA |
| Upload / poll interval | 10 s log, 3–5 s poll |

---

## 2. Revised v3 slide text

### Background
Badminton is one of Malaysia's most popular sports, yet many community and campus courts are still controlled manually. Court lights are often left on in empty courts, heat inside enclosed halls goes unmonitored, and faulty lights or real energy use go unnoticed. SmashCourt is an IoT system that uses a PIR sensor, a DHT22 temperature–humidity sensor and an ACS712 current sensor connected to a Maker UNO with an ESP-01 Wi-Fi module. It automatically switches court lighting based on bookings and real player presence, turns on ventilation and heat warnings when the hall gets too hot, and detects lighting faults from current readings. All readings and events are logged to a MySQL database and shown on a web dashboard for remote monitoring and control.

### Problem statements (IoT-centric)
1. **Court lights waste electricity because nothing senses whether players are actually there.** Lights stay on during idle periods when no players are active (Hossain et al., 2025). Without presence sensing, the facility can't switch lights off automatically.
2. **Heat in enclosed halls is not monitored in real time.** Badminton has a high metabolic rate, and a Malaysian university hall study found that ventilation failed to keep suitable conditions, with poor airflow remaining in some areas even after an upgrade (Teor & Hariri, 2025). Without continuous sensing, managers only react after players complain.
3. **Lighting faults and energy use go undetected without electrical sensing.** Monitoring lamp current can reveal electrical equipment faults (Achmad et al., 2022). Without a current sensor, broken lights go unnoticed and actual energy use can't be measured.

### Objectives
1. To automate court lighting using booking status and real-time player presence from a PIR sensor, switching lights off when the court is empty to reduce wasted electricity.
2. To monitor indoor temperature and humidity using a DHT22 sensor and automatically activate ventilation and heat warnings when conditions become unsafe for players.
3. To measure lighting current with an ACS712 sensor to detect light faults and calculate energy use, with all data and events logged to a MySQL database and shown on a real-time web dashboard.

### Significance
- **Players:** a safer, more comfortable court, because the fan turns on automatically when it gets hot; live court status and easy online booking.
- **Facility managers:** less manual supervision; remote control from the dashboard; early fault alerts; energy data for maintenance and cost planning.
- **Environment:** lower carbon footprint, since lights only run when a court is booked and occupied.

### Components (replaces the stale slide 7)
| Category | Item |
|---|---|
| Sensors | PIR motion sensor (HC-SR501), DHT22, ACS712 5A current sensor |
| Microcontroller | Maker UNO |
| Communication | ESP-01 (ESP8266) Wi-Fi, HTTP |
| Actuators / output | 2-channel relay, 12V LED strip (court light), 12V DC fan, buzzer |
| Database | MySQL (XAMPP) |
| User interface | Web app (PHP/HTML/JS): public booking + admin dashboard |
| Automation | 1. Auto light ON/OFF (booking + presence) 2. Auto fan when hot 3. Buzzer + web alert for heat warning and light fault |

---

## 3. Chapter 3 package

### 3.1 Prototype sketch (what to draw)
A foam-board model of a badminton hall (about 40 × 30 cm) with a printed mini court on the floor.
- **Ceiling:** 12V LED strip ("court light").
- **Side wall, facing the court:** PIR sensor.
- **Mid-height wall:** DHT22 sensor.
- **Opposite wall:** 12V DC fan ("ventilation fan").
- **Outside the hall:** an electronics box holding the Maker UNO, ESP-01, 2-channel relay, ACS712 and the 12V adapter.
- **Labels:** arrows to each part, plus a Wi-Fi symbol pointing to a laptop running the XAMPP dashboard.

### 3.2 Application sketch

**Public page (no login)**
- Court status card: Available / In use, current temperature, light ON/OFF.
- Date picker + slot grid (1-hour slots, booked slots greyed out).
- Booking form: name, phone, date, slot → "Booking confirmed".

**Admin dashboard (login)**
- Live cards: Temperature, Humidity, Motion (Yes/No), Light (ON/OFF + current in A), Fan (ON/OFF), Device last seen (online/offline).
- Control panel: Light Auto/ON/OFF, Fan Auto/ON/OFF.
- Alerts panel: heat warning / light fault with an "Acknowledge" button.
- Charts: temperature & humidity over time; light current/power over time; daily energy (Wh) bar chart.
- Tables: today's bookings, event log.
- Settings form: fan temp, warning temp, no-motion timeout, fault current.

### 3.3 Database (MySQL)

```
admins      (id PK, username, password_hash)
bookings    (id PK, court_id, name, phone, booking_date, start_time, end_time,
             status ENUM('CONFIRMED','CANCELLED','COMPLETED'), created_at,
             UNIQUE(court_id, booking_date, start_time))      -- prevents double booking
sensor_logs (id PK, court_id, temperature, humidity, current_a, power_w,
             motion, light_state, fan_state, created_at)       -- every 10 s
event_logs  (id PK, court_id,
             event_type ENUM('LIGHT_ON','LIGHT_OFF','FAN_ON','FAN_OFF','HEAT_WARNING',
                             'LIGHT_FAULT','UNBOOKED_PRESENCE','OVERRIDE','ALERT_ACK',
                             'DEVICE_OFFLINE'),
             description, created_at)
settings    (court_id PK, temp_fan_on, temp_warning, no_motion_timeout_s,
             fault_current_ma, light_mode ENUM('AUTO','ON','OFF'),
             fan_mode ENUM('AUTO','ON','OFF'), alert_ack, updated_at)
```
Energy (Wh) = Σ(power_w × 10 s) / 3600, where power_w = current_a × 12 V.

**API (one round trip, kept small for the ESP-01):**
`GET /smashcourt/api/sync.php?c=1&t=30.5&h=70&i=0.62&m=1&l=1&f=0&e=LIGHT_ON`
→ PHP saves the log/event, then replies with one short line:
`B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0`
(booked now, light mode, fan mode, fan temp, warning temp, timeout, fault mA, alert-ack)

### 3.4 Full flowchart (steps to draw)
1. START → initialise pins, relay OFF, connect ESP-01 to Wi-Fi.
2. LOOP: read PIR, DHT22, ACS712.
3. Every 3–5 s: send the readings to sync.php. **Reply OK?**
   - Yes → update booked status, modes and thresholds from the server.
   - No → set OFFLINE = true (booked status ignored; use last thresholds).
4. **Light decision:**
   - Light mode ON → light ON. Light mode OFF → light OFF.
   - AUTO: (booked OR offline) AND motion within timeout? → light ON, else light OFF.
   - Motion AND not booked AND online → log UNBOOKED_PRESENCE (light stays OFF).
5. **Fan decision:** fan mode ON/OFF overrides; AUTO: temp ≥ TF → fan ON, else OFF.
6. **Heat check:** temp ≥ TW → buzzer + log HEAT_WARNING (until acknowledged or the temperature drops).
7. **Fault check:** light relay ON AND current < FC for 3 readings → buzzer + log LIGHT_FAULT.
8. Any state change → queue an event for the next sync.
9. Back to LOOP.

Draw a second small flowchart for the **web side**: user books slot → PHP checks for overlap → save/reject; admin changes a mode/threshold → settings table → device picks it up on its next sync.

### 3.5 Expected input/output table

| No | Feature | Input (sensor & condition) | Expected output | Example scenario |
|---|---|---|---|---|
| 1 | Auto court lighting | PIR motion + active booking | Relay 1 ON → LED strip ON; LIGHT_ON logged; dashboard shows "Light ON" | 8:00 pm slot booked, players walk in → lights ON |
| 2 | Auto light-off | No motion for timeout (30 s demo) or slot ended | LED strip OFF; LIGHT_OFF logged | Players leave early → lights off after 30 s |
| 3 | Unbooked presence | PIR motion, no booking | Light stays OFF; UNBOOKED_PRESENCE event + dashboard alert | Someone enters at 3 pm, no booking |
| 4 | Auto ventilation | DHT22 temp ≥ 30 °C | Relay 2 ON → fan ON; FAN_ON logged | Temp 31 °C → fan ON |
| 5 | Heat warning | DHT22 temp ≥ 33 °C | Buzzer beeps; HEAT_WARNING on the dashboard until acknowledged | Temp 34 °C → buzzer + red alert |
| 6 | Light fault detection | Light relay ON but ACS712 < 100 mA | Buzzer + LIGHT_FAULT alert | LED strip unplugged → current 0.02 A → fault |
| 7 | Energy monitoring | ACS712 current every 10 s | Power (W) + daily Wh on the chart | 0.6 A × 12 V = 7.2 W |
| 8 | Remote override | Admin clicks Light ON / Fan OFF | Device follows within ~5 s; OVERRIDE logged | Admin forces light ON for cleaning |
| 9 | Online booking | User submits a slot | Saved if free, rejected if taken | Two users pick 9 pm → second is rejected |
| 10 | Offline fallback | Server unreachable | Lights follow PIR only; fan/heat still automatic | Laptop off → system still works locally |

---

## 4. Parts list (rough RM estimates, check Cytron/Shopee)

| Item | Qty | ~RM |
|---|---|---|
| Maker UNO | 1 | have |
| ESP-01S (or ESP-01) | 1 + 1 spare | 20 |
| ESP-01 **5V** adapter board (4 pins GND/VCC/RX/TX + AMS1117 3.3V regulator; NOT the 8-pin "breakout") | 1 | 5 |
| PIR HC-SR501 | 1 | 5 |
| DHT22 (module with pull-up) | 1 | 15 |
| ACS712 5A module | 1 | 8 |
| 2-channel 5V relay module | 1 | 7 |
| 12V LED strip (≈1 m) | 1 | 10 |
| 12V DC fan (60–80 mm) | 1 | 8 |
| 12V 2A adapter (5.5 × 2.1 mm plug, must be **12V**, not 9V) | 1 | 12 |
| Female DC barrel jack with screw terminals (5.5 × 2.1 mm) | 1 | 2 |
| WAGO 221-413 lever connector (3-hole), one for +12V, one for −12V | 2 | 4 |
| Breadboard + jumper wires (M-M, M-F) | 1 set | 10 |
| Foam board / cardboard for the model hall | – | 10 |
| **Total** | | **≈ RM 116** |

## 5. Maker UNO pin plan

| Pin | Connected to | Note |
|---|---|---|
| D0/D1 | USB serial | keep free for upload/debug |
| D2 | ESP-01 TX (via adapter) | SoftwareSerial RX |
| D3 | ESP-01 RX (via adapter) | SoftwareSerial TX; the adapter does the 5V→3.3V shift |
| D4 | PIR OUT | |
| D5 | DHT22 DATA | |
| D6 | Relay IN1 | court light (LED strip) |
| D7 | Relay IN2 | fan |
| D8 | Onboard piezo buzzer | Maker UNO's built-in buzzer (switch must be ON) |
| A0 | ACS712 OUT | |
| 5V / GND | PIR, DHT22, ACS712, relay, ESP-01 adapter | |

**12V circuit:** 12V+ → ACS712 (IP+ → IP−) → Relay 1 COM → NO → LED strip + ; LED strip − → 12V−. The fan goes on Relay 2 COM/NO from 12V+ (not through the ACS712, so only the light current is measured).

**Gotchas:**
- Don't power the ESP-01 from the UNO's 3.3V pin; it can't supply the ~300 mA peaks. Use the 5V adapter board.
- Set the ESP-01 baud rate to 9600 once (`AT+UART_DEF=9600,8,1,0,0`); SoftwareSerial is unreliable at 115200.
- Many relay modules are **active-LOW** (IN = LOW turns the relay on).
- Calibrate the ACS712 zero point at start-up (average 100 readings with the light OFF).
- Give the laptop running XAMPP a fixed IP, and allow Apache through Windows Firewall.

---

## 6. Suggested work split (easy words)

| Role | What they do | Week 9 Chapter 3 part |
|---|---|---|
| **Hardware builder** | Buys parts, wires the sensors, relay, light and fan, builds the model hall, writes the Arduino code that reads sensors and switches things | Prototype sketch + pin/wiring diagram |
| **Connection person** | Gets the ESP-01 on Wi-Fi, writes the PHP `sync.php` that receives data and sends back settings, tests the device ↔ server link | Full flowchart (device side) |
| **Web person** | Creates the MySQL tables, builds the booking page, admin login, live dashboard, buttons and charts | App sketch + database design |
| **Documentation lead** | Writes the report chapters, draws architecture diagrams, Business/Lean Canvas, input/output table, plans and edits the 3-min YouTube video, runs the test cases | Input/output table + slide deck |

Everyone should be able to explain the whole flow (sensor → UNO → ESP-01 → PHP → MySQL → dashboard → back to the device), because **all members must understand the project in the demo**.

## 7. Rough timeline (today: 20 Nov 2026)
- **Now → Week 9 lab:** v3 slides + Chapter 3 package; order the parts now (shipping takes time).
- **Week 9–10:** sensors + relays working on the UNO alone (offline rules).
- **Week 10–11:** ESP-01 + PHP + MySQL link; dashboard and booking page.
- **Week 11–12:** full integration, testing, charts, screenshots.
- **27 Dec 2026:** report PDF on GC (`GROUP1_GROUPPROJECT.pdf`); hardcopy in Week 13 (28 Dec – 1 Jan).
- **28 Dec 2026 – 8 Jan 2027:** upload the public YouTube video.
