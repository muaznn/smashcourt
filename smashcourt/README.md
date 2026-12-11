# SmashCourt Dashboard

**Smart Badminton Court Lighting & Ventilation Monitoring System** · ITT569 Group 1 (CDCS2666B)

A PHP + MySQL web app for one badminton court. Players book 1-hour slots. The court light switches on only when the court is **booked and motion is detected**, and a fan starts when the hall gets warm. The admin watches and controls everything from a laptop or phone.

Hardware: Maker UNO + ESP-01, PIR (motion), DHT22 (temperature and humidity), ACS712 (light current), relays, buzzer. **No hardware? Use the built-in simulator.**

## Functions

### Players (no login)
- See live court status: availability, temperature, humidity, light and fan
- Book a free 1-hour slot with name and phone number, and get a booking code
- Find or cancel a booking with phone number and booking code

### Admin
| Tab | What you can do |
|---|---|
| **Overview** | Live readings, light and fan control (Auto / On / Off), alerts and Acknowledge, court health score, today's summary |
| **Climate** | Temperature and humidity charts, 5-minute temperature prediction, fan activity |
| **Energy** | Power chart, daily energy, estimated cost (RM), energy saved, current anomaly chart, sensor CSV download |
| **Bookings** | Slot grid, add walk-in bookings, search and cancel bookings |
| **Events** | History of switching, alerts and admin actions, filters, CSV export |
| **Settings** | Theme (Night Court / Daylight), thresholds, opening hours, court name, tariff, simulator and demo data, password |

### Automatic features
- **Light:** on when booked and motion is detected; off after no motion or when the slot ends
- **Fan:** starts at 30 °C, or earlier if the prediction reaches it (pre-cool)
- **Alerts:** heat (33 °C, with buzzer), light fault, motion without a booking, unusual current, device offline

Temperatures shown are the defaults and can be changed in Settings.

## Installation (Windows)

You need [Laragon](https://laragon.org/) or [XAMPP](https://www.apachefriends.org/) with PHP 8 and MySQL/MariaDB.

1. Download this project (**Code → Download ZIP**) and extract it.
2. Copy the app folder (the one containing `index.php`) to the web folder and name it `smashcourt`:
   - Laragon: `C:\laragon\www\smashcourt`
   - XAMPP: `C:\xampp\htdocs\smashcourt`
3. Start **Apache** and **MySQL**.
4. Import `database/smashcourt.sql` using phpMyAdmin or HeidiSQL.
   Importing it again **erases all SmashCourt data**.
5. If your MySQL has a password, enter it in `config.php`.
6. Open:
   - Booking page: <http://localhost/smashcourt/>
   - Admin dashboard: <http://localhost/smashcourt/admin/>

**Default login:** username `admin`, password `Smash@2026`. Change it in **Settings → Admin password**.

## How to use

### Book a court (player)
1. Open the booking page and choose a day and a free slot.
2. Enter your name and a Malaysian phone number, then **Confirm booking**.
3. Keep the booking code. Use it under **My booking** to view the booking, or cancel it before it starts.

### Manage the court (admin)
1. Log in and check **Overview** for live status.
2. Choose **Auto** to let the sensors decide, or **On / Off** to override.
3. Press **Acknowledge** to clear alerts and silence the buzzer.
4. Use **Bookings** for walk-ins and cancellations.
5. Adjust thresholds and hours in **Settings**, then **Save settings**.

### Try it without hardware (simulator)
1. Optional: **Settings → Load 7-day demo history** to fill the charts.
2. Open the **simulator** (chip icon, or Settings → Open simulator) and press **Start**. Keep the dashboard open in another tab.
3. Press **Book this hour as walk-in**, then **Wave at PIR**: the light turns on.
4. Use **Hair-dryer** to raise the temperature: the fan starts, then the heat alert.
5. Switch off **LED strip plugged in** while the light is on: a light fault appears.
6. Switch off **Players on court** and wait 30 seconds: the light turns off.

Booking works within opening hours (08:00–23:00 by default; change this in Settings). Demo data is not real sensor data.

### Open on a phone
Connect the phone and laptop to the same Wi-Fi, run `ipconfig` on the laptop, then open `http://<laptop-IP>/smashcourt/` on the phone. Allow Apache through Windows Firewall on private networks.

### Use the real hardware
In Settings, turn off **Allow the virtual Maker UNO** and reset the demo data. The board then calls `api/sync.php` about every 5 seconds. See [DEVELOPER.md](DEVELOPER.md) for the request format, API list and calculations.

## Troubleshooting
| Problem | Fix |
|---|---|
| Database not reachable | Start MySQL, check that the database was imported, and check `config.php` |
| Controller offline | Start the simulator, or check the board's Wi-Fi and the laptop IP |
| Phone cannot open the page | Check the same Wi-Fi, the IP address and the firewall |

> This is a student project for local or demo use. The device endpoint `api/sync.php` has no authentication, so do not host it publicly without adding one.
