# SmashCourt – Detailed Project Flow (from 27 Nov 2026)

Design details (pins, DB tables, API format) are in **SmashCourt v3 plan.md**. This file is the **order of work**: what to do, how, and how you know each step is finished.

---

## Part A: Picture the finished project first

**What the lecturer will see on demo day:**
- A small foam-board "badminton hall" (about 40 × 30 cm) with a printed court on the floor.
- An LED strip on the ceiling (the court light), a small fan on one wall, and a PIR sensor and DHT22 on the walls.
- Outside the hall, a box with the Maker UNO, ESP-01, relay and ACS712, powered by a 12V adapter.
- A laptop running XAMPP, showing the website.

**The story you will show (this is the whole system in one scenario):**
1. A player opens the **booking page** on a phone and books the 8–9 pm slot → saved in MySQL.
2. At 8 pm the player "walks in" (you wave a hand at the PIR). The UNO sees motion. On its next sync, the server says "this slot is booked", so the **light turns ON**.
3. The admin dashboard shows: Motion = Yes, Light = ON, current = 0.6 A, temperature, humidity. The numbers update every few seconds.
4. You warm the DHT22 with your hand or a hair-dryer → temp goes above 30 °C → **fan turns ON**. Above 33 °C → **buzzer beeps** and a red alert appears. The admin clicks **Acknowledge** → buzzer stops.
5. You unplug the LED strip → relay is ON but current is ~0 → **"Light fault" alert**.
6. The admin clicks **Light OFF** on the dashboard → the real light turns off within ~5 s.
7. The player leaves (no motion for 30 s) → light turns OFF by itself.
8. You show phpMyAdmin: every reading and every event is stored with a time.
9. You turn off the laptop's Wi-Fi → the court still works on its own (light follows PIR only).

If you can do these 9 steps smoothly, you have a full-marks demo. **Everything below is just how to get there.**

---

## Part B: Dates and roles

| What | When |
|---|---|
| Report PDF on Google Classroom, `GROUP1_GROUPPROJECT.pdf` (one person submits) | **27 Dec 2026** |
| Physical demo + bound hardcopy | Week 13 (28 Dec – 1 Jan) |
| YouTube video, public | 28 Dec 2026 – 8 Jan 2027 (marked 9 Jan) |

Marks: Report **56**, Video **24**, Demo **20**.

| Role | Owns |
|---|---|
| **A: Hardware** | Wiring, Arduino code, model hall |
| **B: Connection** | ESP-01 Wi-Fi, `sync.php`, device ↔ server link |
| **C: Web** | MySQL, booking page, admin dashboard, charts |
| **D: Documentation** | Report, diagrams, Lean Canvas, video, testing records |

Everyone still has to be able to explain the whole flow in the demo.

---

## Part C: Step-by-step

### PHASE 0: Kick-off (27–29 Nov, this week)

**Step 0.1: Group meeting (30–45 min)**
- Show everyone the v3 plan and this file.
- Agree the roles A–D. Write names here: A = ____ B = ____ C = ____ D = ____
- Agree a weekly meeting time (e.g. every Sunday night, 30 min on Google Meet).

**Step 0.2: Order the parts (today)**
- List and prices are in v3 plan §4 (~RM 102). Split the cost (~RM 26 each).
- Buy from Cytron or Shopee. Must-check items:
  - ESP-01 **plus** the "ESP-01 adapter" (5V → 3.3V). Without the adapter the ESP-01 can be damaged.
  - **ACS712 5A** (not 20A/30A, which are too rough for small currents).
  - 2-channel **5V** relay module.
  - 12V 2A adapter + DC barrel jack (female) with screw terminals.
- Order 1 spare ESP-01 (RM 10). They break easily.

**Step 0.3: Set up shared space**
- Google Drive folder with subfolders: `report/`, `photos/`, `screenshots/`, `code/`, `video/`.
- Put the report draft in Google Docs so everyone can write at the same time.

**Step 0.4: Everyone installs software**
- Arduino IDE 2 → Library Manager → install **"DHT sensor library" (Adafruit)** + "Adafruit Unified Sensor".
- XAMPP (Apache + MySQL + PHP).
- VS Code (for PHP/HTML/JS).
- Optional: Fritzing or Wokwi/Tinkercad for the circuit diagram.

**Step 0.5: Chapter 3 package (if not submitted yet)**
- Use v3 plan §3: prototype sketch, app sketch, database design, flowchart, input/output table.

✅ **Phase 0 is done when:** parts are ordered, roles are written down, everyone has the software installed.

---

### PHASE 1: Build each part on its own (Week 10, 30 Nov – 6 Dec)

All four roles work at the same time. Nobody waits for anyone.

#### A: Hardware (Maker UNO only, no Wi-Fi yet)

Test **one part at a time**, using Serial Monitor (9600 baud). Don't wire everything at once.

| Step | Do | It works when… |
|---|---|---|
| 1.A1 | Connect PIR OUT → D4. Print `digitalRead(4)`. | Prints 1 when you wave, 0 after a few seconds. (Turn the PIR's time knob to minimum.) |
| 1.A2 | Connect DHT22 DATA → D5. Print temp + humidity every 2 s. | Shows ~28–32 °C room temp; rises when you hold it. |
| 1.A3 | Connect ACS712 OUT → A0. Print raw `analogRead(A0)`. | ~512 with nothing flowing (that's the zero point). |
| 1.A4 | Relay IN1 → D6, IN2 → D7. Toggle every 2 s. | You hear clicks. Note if LOW = ON (active-LOW). |
| 1.A5 | Wire the 12V side: 12V+ → ACS712 → relay 1 → LED strip; 12V+ → relay 2 → fan. | Strip and fan turn on/off with the relay; ACS712 reading changes when strip is ON. Convert to amps: `(raw − zero) × 5.0/1023 / 0.185`. |
| 1.A6 | Buzzer on D8 (onboard switch ON). `tone(8, 2000, 200)`. | Beeps. |
| 1.A7 | Combine into **one sketch with offline rules** (below). | All rules work with no laptop. |

**Offline rules for step 1.A7:**
- Motion detected → light ON. No motion for 30 s → light OFF.
- Temp ≥ 30 °C → fan ON, else OFF.
- Temp ≥ 33 °C → buzzer beeps.
- Light relay ON but current < 0.1 A for 3 readings in a row → buzzer + print "LIGHT FAULT".
- Use `millis()`, **not** `delay()`, so the code never freezes.

Also: start cutting the foam board for the model hall (just the shape, no mounting yet).

#### B: Connection

| Step | Do | It works when… |
|---|---|---|
| 1.B1 | Put ESP-01 on its adapter. Adapter TX → D2, RX → D3, VCC → 5V, GND → GND. Upload a "serial pass-through" sketch (SoftwareSerial 115200). Type `AT` in Serial Monitor. | ESP replies `OK`. |
| 1.B2 | Send `AT+UART_DEF=9600,8,1,0,0`. Change the sketch to 9600. | `AT` still replies `OK` at 9600. |
| 1.B3 | `AT+CWMODE=1`, then `AT+CWJAP="SSID","password"`. Use a **phone hotspot** you will also bring to the demo. | `WIFI CONNECTED` / `WIFI GOT IP`. |
| 1.B4 | On the laptop: connect to the same hotspot, run `ipconfig`, note the IPv4. Start Apache. Allow Apache in Windows Firewall. | From your phone's browser, `http://<laptop-ip>/` shows the XAMPP page. |
| 1.B5 | Create `C:\xampp\htdocs\smashcourt\api\sync.php` that just prints `B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0`. | Phone browser shows that line. |
| 1.B6 | ESP-01 sends `AT+CIPSTART="TCP","<ip>",80` → `AT+CIPSEND` → `GET /smashcourt/api/sync.php?c=1&t=30 HTTP/1.1` | Serial Monitor shows the reply line from PHP. **This is the hardest step. Expect 1–2 days.** |

#### C: Web

| Step | Do | It works when… |
|---|---|---|
| 1.C1 | phpMyAdmin → create DB `smashcourt` → create the 5 tables (v3 plan §3.3). Insert 1 admin (password hashed with `password_hash()`) and 1 settings row. Export as `smashcourt.sql` into Drive. | Tables visible in phpMyAdmin. |
| 1.C2 | `db.php`: one shared PDO connection file. | Other pages can `require 'db.php'`. |
| 1.C3 | **Booking page** `index.php`: date picker → shows 1-hour slots (e.g. 8 am–11 pm), booked ones greyed out → form (name, phone, slot) → save. | Booking appears in the `bookings` table. Booking the same slot twice shows "Slot already taken" (the UNIQUE key blocks it). |
| 1.C4 | **Admin login** `admin/login.php` + session check on every admin page. | Wrong password is rejected; dashboard can't be opened without login. |
| 1.C5 | **Dashboard layout** `admin/dashboard.php`: empty cards (Temp, Humidity, Motion, Light, Fan, Device online), control buttons, alerts box, chart spaces, tables. Use Bootstrap to save time. | Page looks like the app sketch, even with fake numbers. |

#### D: Documentation

| Step | Do |
|---|---|
| 1.D1 | **Chapter 1** (Background, Problem Statement, Objectives, Significance). Copy from v3 plan §2 and expand to ~2–3 pages. |
| 1.D2 | **Chapter 2.2:** find **5 existing systems from 2020–2026** (journal papers / IEEE / Google Scholar: "smart lighting occupancy IoT", "IoT sports hall monitoring", "ACS712 energy monitoring IoT"). Make a table: Title, Year, Features, Components used, Gap. The "gap" column should point to something SmashCourt does (e.g. "no booking integration", "no fault detection"). |
| 1.D3 | **System architecture diagram** (like the picture in this chat) in draw.io / Canva. |
| 1.D4 | Start a **"Development log"** doc: every member writes 2–3 lines + 1 photo whenever they finish a step. This becomes the "Development Process" section later, which is a rubric item. |

✅ **Phase 1 is done when:** UNO runs the offline rules on real hardware · ESP-01 prints a reply from PHP · booking page saves to MySQL · Chapter 1 and the 5-systems table are drafted.

---

### PHASE 2: Connect everything (Week 11, 7–13 Dec)

Now A + B merge their code, and B + C share the database.

| Step | Who | Do | It works when… |
|---|---|---|---|
| 2.1 | B + C | Real `sync.php`: read GET values → INSERT into `sensor_logs` → if `e=` given, INSERT into `event_logs` → check `bookings` for a slot right now → read `settings` → reply one line `B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0`. | Opening `sync.php?c=1&t=31&h=70&i=0.6&m=1&l=1&f=1` in a browser adds a row in `sensor_logs` and prints the line. |
| 2.2 | A + B | Merge sketches: every 5 s the UNO sends real readings and **parses the reply** into variables (`booked`, `lightMode`, `fanMode`, thresholds, `ack`). | Changing `temp_fan_on` in phpMyAdmin changes when the real fan turns on. |
| 2.3 | A + B | Update the light rule: AUTO → light ON only if (**booked** OR offline) AND motion. Motion + not booked → send event `UNBOOKED_PRESENCE`. | With no booking, waving at PIR does **not** light the strip and an event appears in `event_logs`. |
| 2.4 | A + B | Offline fallback: if no reply for 3 tries → `offline = true` → use PIR-only rule and last thresholds. | Stop Apache → court keeps working; start Apache → logging resumes. |
| 2.5 | C | `api/status.php` returns the latest reading + modes + alerts as JSON. Dashboard uses JS `fetch()` every 3 s to update the cards. "Device online" = last log less than 15 s ago. | Wave at PIR → dashboard card changes to "Motion: Yes" within ~5 s, no page refresh. |
| 2.6 | C | `api/control.php`: buttons Light AUTO/ON/OFF, Fan AUTO/ON/OFF, Acknowledge alert, save thresholds → UPDATE `settings` + log `OVERRIDE` / `ALERT_ACK`. | Click "Light ON" → real strip turns on within ~5 s. |
| 2.7 | C | Charts with **Chart.js**: temp & humidity line chart (last 1 hour), current/power line chart, daily energy (Wh) bar chart. | Charts move as new data arrives. |
| 2.8 | C | Tables: today's bookings, last 50 events. | Events appear as you trigger them. |
| 2.9 | D | Write **Chapter 2.0, 2.1** (system boundary, requirements/specs) and **3.0, 3.2, 3.3** (detailed design, circuit diagram, sensor/server/application descriptions). Ask A for a wiring photo, C for screenshots. |

✅ **Phase 2 is done when:** you can run the whole 9-step story from Part A at least once (even if it's messy).

---

### PHASE 3: "Smart" upgrade + finish the prototype (Week 12, 14–20 Dec)

**Why:** in the report rubric, "Technology Complexity" gives only 2–3 out of 7 for simple "if temp > 30" rules. Adding one or two intelligent features moves you up a band. Both of these are PHP only, with no new hardware.

| Step | Who | Do |
|---|---|---|
| 3.1 | B/C | **Temperature prediction:** in `sync.php`, take the last ~60 temperature readings (10 min), fit a straight line (simple linear regression, ~15 lines of PHP). If the predicted temp in 5 min ≥ fan threshold → tell the UNO to start the fan early ("pre-cooling"). Show "Predicted in 5 min: 31.2 °C" on the dashboard. |
| 3.2 | B/C | **Current anomaly detection:** keep a rolling average and standard deviation of the light current while ON. If a reading is more than 3 std-dev away → log `CURRENT_ANOMALY` ("light flickering / degrading"). This is more than the fixed <100 mA fault. |
| 3.3 | C | (Optional) **Energy-saved card:** "Light was ON 42 min of 60 booked min → saved 30%". Good for the Significance and Lean Canvas sections. |
| 3.4 | A | Mount everything in the model hall. Hide the wires, label each part, put the electronics in a box. Take **good photos** now (natural light, plain background). |
| 3.5 | All | Clean up code: split into functions (`readSensors()`, `syncServer()`, `decideLight()`, `decideFan()`, `checkAlerts()`), add a short comment on top of each, remove test code. |
| 3.6 | D | Write **3.1 flowcharts** (device + web side; v3 plan §3.4) and **3.4 Programming** (explain key code snippets: sync, light logic, prediction, anomaly). |

✅ **Phase 3 is done when:** the prototype looks neat, the prediction shows on the dashboard, and the code is commented.

---

### PHASE 4: Testing and evidence (21–24 Dec)

| Step | Do |
|---|---|
| 4.1 | Make a test table with columns: **No, Test, Steps, Expected, Actual, Pass/Fail, Screenshot**. Use the 10 cases in v3 plan §3.5 + the 2 smart features. |
| 4.2 | Split into **Software tests** (booking clash, login, override, API, chart) and **Hardware tests** (each sensor reading vs a real thermometer/phone, relay, fault, offline mode). |
| 4.3 | **Stability run:** leave the system running ≥ 1 hour. Screenshot the charts and count rows in `sensor_logs` (should be ~360 for 1 hour at 10 s). This proves "stable operation". |
| 4.4 | Screenshots of: every web page, phpMyAdmin tables, Serial Monitor output, each alert. |
| 4.5 | Record **short video clips** (5–15 s each, landscape) of every feature working. You'll reuse these for YouTube. |

✅ **Phase 4 is done when:** the test table is full and all photos/screenshots/clips are in Drive.

---

### PHASE 5: Finish the report (24–27 Dec)

Follow the guideline chapters **exactly in this order**:

| Chapter | Contents | Source |
|---|---|---|
| Cover | Template on p.4 of the instructions | – |
| 1 Introduction | 1.0 Background · 1.1 Problem statement · 1.2 Objectives · 1.3 Significance | Step 1.D1 |
| 2 IoT System Justification | 2.0 Definition & boundary · 2.1 Requirements & specification · 2.2 5 existing systems table | 1.D2, 2.9 |
| 3 System Design | 3.0 Detailed design · 3.1 Flowchart · 3.2 Circuit diagram · 3.3 Sensor / Server / Application · 3.4 Coding | 2.9, 3.6 |
| 4 Testing & Finding | 4.0 How tests were run · 4.1 Software · 4.2 Hardware · 4.3 Result analysis (photos + **explain why** each output is correct) | Phase 4 |
| 5 Discussion & Conclusion | Problems you faced (from the development log), limitations, recommendations | 1.D4 |
| 6 Business / Lean Canvas | **All 9 blocks:** Problem, Customer Segments, Unique Value Proposition, Solution, Channels, Revenue Streams, Cost Structure, Key Metrics, Unfair Advantage | D |
| References | APA style | – |
| Appendix | Prototype photos, full code | – |

Also make sure these rubric items are clearly visible (add a sub-heading if needed):
- **Development Process:** step-by-step hardware assembly → software setup → testing → deployment (from the development log).
- **Technology & Automation Used:** HTTP API, rules, prediction, anomaly detection, offline fallback.

Format: Times New Roman 12, 1.5 spacing, justified. Export as PDF → `GROUP1_GROUPPROJECT.pdf`. **One person submits on 27 Dec** (aim for 26 Dec), the others click "Mark as done". Print and bind for Week 13.

---

### PHASE 6: Demo and video (Week 13 onwards)

**Physical demo (20 marks)**
1. Rehearse the 9-step story from Part A at least twice. Time it.
2. Split speaking: A = hardware & sensors, B = communication & offline mode, C = website & database, D = problem, significance, smart features.
3. Each person practises explaining the **whole** flow too (the lecturer may ask anyone).
4. Demo-day kit: phone hotspot (same SSID as in the code), laptop charger, spare jumpers, spare ESP-01, hair-dryer or a warm cup for the heat test, printed test table.
5. Arrive early. Power up and check the dashboard is receiving data **before** your turn.

**YouTube video (24 marks, max 3 min)**

| Time | Scene |
|---|---|
| 0:00–0:20 | Problem: lights on in empty courts, hot halls, broken lights unnoticed |
| 0:20–0:45 | Solution + architecture picture |
| 0:45–2:10 | Demo clips: booking → light ON → fan/heat alert → fault → admin override → database |
| 2:10–2:35 | Smart features + significance (energy saved) |
| 2:35–2:55 | Conclusion + group names |

- Edit in CapCut or Canva: captions, simple transitions, background music. Creativity is graded.
- Upload as **Public on 28 Dec** (not earlier). Post the link on Google Classroom.
- **Views, likes and comments are graded.** Share on WhatsApp class groups, Instagram story, family. Ask friends to write real comments or questions (10+ good comments = full marks).

---

## Part D: Final checklist

- [ ] ≥ 2 sensors (PIR, DHT22, ACS712) and ≥ 1 actuator (light, fan, buzzer)
- [ ] Automatic action from sensor input
- [ ] Own web UI + MySQL (XAMPP)
- [ ] Real-time both ways (live cards + override buttons)
- [ ] Data logging (`sensor_logs`, `event_logs`)
- [ ] Device ↔ database ↔ UI link shown in the demo
- [ ] At least 1 smart feature (prediction / anomaly)
- [ ] Report PDF by 27 Dec · bound hardcopy Week 13 · video public 28 Dec – 8 Jan
