# SmashCourt

Smart badminton court booking, lighting and ventilation system. ITT569 IoT group project, Group 1 (CDCS2666B).

> **Demo project** for coursework. It has all the features, but it is not secured for public hosting: the device endpoint `api/sync.php` has no authentication.

## Features
- Players book 1-hour slots without an account
- The light turns on only when the court is booked and motion is detected
- Fan control and heat alerts based on temperature
- Admin dashboard: live status, manual control, energy and climate charts, event history
- Built-in simulator, so no hardware is needed

**Stack:** PHP 8, MySQL, JavaScript, Three.js, Maker UNO, ESP-01, PIR, DHT22, ACS712, relays

## Run the demo
1. Install [XAMPP](https://www.apachefriends.org/) or [Laragon](https://laragon.org/).
2. Copy the `smashcourt` folder into `htdocs` (XAMPP) or `www` (Laragon).
3. Start Apache and MySQL, then import `smashcourt/database/smashcourt.sql`.
4. Open <http://localhost/smashcourt/>. Admin: <http://localhost/smashcourt/admin/> (`admin` / `Smash@2026`).

## Hardware
In `arduino/smashcourt_main`, copy `secrets.example.h` to `secrets.h`, add your Wi-Fi details and laptop IP, then upload the sketch.

## More
- [User guide](smashcourt/README.md)
- [Developer notes](smashcourt/DEVELOPER.md)
- [Wiring guide](SmashCourt%20wiring%20guide.md)
- [Test sketches](arduino/tests/README.md)
