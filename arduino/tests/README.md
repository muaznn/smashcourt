# SmashCourt – part-by-part test sketches

Wire **one part, run its test, then add the next part**. This follows "Wire and test in this order" on the wiring diagrams page, and Phase 1 in *SmashCourt project flow.md*.

**Setup (once)**
- Arduino IDE → Tools → Board: **Arduino Uno** (the Maker UNO counts as an Uno). Port: the Maker UNO's COM port.
- Serial Monitor: **115200 baud** for every test. T8 and T9 also need line ending **Both NL & CR**.
- Library Manager: install **"DHT sensor library" by Adafruit** (click *Install all*). Only T3 needs it.
- Power the UNO from a **2A phone charger or a laptop USB port**, not a USB hub.

| Test | Wire before running | Pass when | If it fails |
|---|---|---|---|
| **T1_power_check** | UNO + rails | D13 LED blinks, "alive 1, 2, 3…" prints | Wrong board/port; try another USB cable (some are charge-only) |
| **T2_pir_test** | PIR → D4 | After the 30 s warm-up: wave → `MOTION`, still → `clear`. The D4 LED on the UNO follows | Delay knob fully anticlockwise, jumper on H; random triggers during warm-up are normal |
| **T3_dht22_test** | DHT22 → D5 | Sensible room temp/humidity every 2 s; rises when you hold the sensor | `READ FAILED` → check the D5 wire; a bare 4-pin sensor needs a 10 kΩ pull-up |
| **T4_acs712_signal_test** | ACS712 VCC/OUT/GND only (no 12V) | Zero ≈ 512 (490–535); current ≈ 0 A ± 0.05 | Zero near 0 or 1023 → OUT not on A0, or VCC/GND missing |
| **T5_relay_test** | Relay DC+ → 5V, DC− → GND, IN1 → D6, IN2 → D7; S1 and S2 jumpers both on **L** | No click at boot; the auto sequence clicks 1, 2, both; keys `1` `2` `0` `a` work | Relays ON when they should be OFF → jumpers on H: move both to L (or set `RELAY_ACTIVE_LOW = false` in T5 and T7). Only one inverted → S1 and S2 differ |
| **T6_buzzer_test** | nothing | Three distinct patterns: ok, heat, fault | Buzzer switch on the Maker UNO is OFF |
| **T7_12v_load_test** | **Unplug 12V**, wire the 12V side (wires 22–30), check it, plug in | Strip lights; current jumps to a steady value (~0.3–1 A); unplugging the strip → `LIGHT FAULT` + beep; fan spins only on relay 2 | ~0 mA with light ON → strip polarity, loose screw terminal, COM/NO swapped |
| **T8_esp01_at_test** | ESP adapter TX → D2, RX → D3 | `AT` → `OK`, `AT+CWLAP` lists networks | No reply → swap D2/D3; use a 2A supply; see Fig 5 (buck converter) |
| **T9_wifi_laptop_test** | same as T8 + Apache running | `WIFI GOT IP` and `HTTP/1.1 200` (or 302) from the laptop | Use 2.4 GHz Wi-Fi; allow Apache in Windows Firewall; check the laptop IP |

**Write down for the report:** your ACS712 zero point, the LED strip current (mA) and power (W), and a screenshot of each test's Serial Monitor output, next to a photo of the wiring at that stage.

**Relay board (screw-terminal type)**
- Control side: **DC+** → 5V, **DC−** → GND, **IN1** → D6 (light), **IN2** → D7 (fan). This board has no JD-VCC jumper.
- First read the blue relay boxes. **SRD-05VDC** is a 5V relay, so wire it as above. **SRD-12VDC** is a 12V relay: DC+ goes to 12V+ instead, and DC− still goes to UNO GND.
- **S1** (relay 1) and **S2** (relay 2) choose the trigger. Put both on **L**, to match `RELAY_ACTIVE_LOW = true` in T5 and T7.
- Load side (T7 only): use **COM** and **NO** for both the light and the fan, and leave **NC** empty. Then the strip and fan are off whenever the relay is off or the UNO resets.
- The relay whose LED lights first in the T5 auto sequence is relay 1 (the light).

**Notes**
- T8 switches the ESP-01 to 9600 baud **once** (`AT+UART_DEF`). The setting survives power-off, so the real firmware also uses 9600.
- The Maker UNO has a push button on D2, which is the ESP-01 RX line. Don't press it while testing.
- T9 has Wi-Fi credentials in it. Don't upload it with a real password to a public place.
