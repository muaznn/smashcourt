# SmashCourt – Wiring Guide

The system has **two separate circuits**. They never touch, except through the relay contacts and the ACS712.

| Circuit | Voltage | Powered by | Contains |
|---|---|---|---|
| Logic side | 5V | Maker UNO via USB | UNO, PIR, DHT22, ACS712 signal, relay coils, ESP-01 adapter, buzzer |
| Power side | 12V | 12V 2A adapter | LED strip, fan (switched by relays, light current measured by ACS712) |

⚠️ **Never connect any 12V wire to a Maker UNO pin.** The 12V side and the UNO's GND do **not** need to be joined. The relay and the ACS712 keep the two sides isolated.

---

## 1. Breadboard power rails (do this first)

| From | To |
|---|---|
| Maker UNO **5V** | Breadboard **+** rail (red) |
| Maker UNO **GND** | Breadboard **−** rail (blue) |

Every module below takes its VCC from the + rail and its GND from the − rail.

---

## 2. Logic side (5V): pin-by-pin

### PIR motion sensor (HC-SR501)
| PIR pin | Connect to |
|---|---|
| VCC | + rail (5V) |
| OUT | **D4** |
| GND | − rail |

Setup: turn the **time-delay knob fully anticlockwise** (~3 s) so the code controls the timeout. Set the jumper to **H** (repeat trigger). Set the sensitivity knob to the middle. The PIR needs **~30–60 s to warm up** after power-on; it gives random readings before that.

### DHT22 (3-pin module)
| DHT22 pin | Connect to |
|---|---|
| + / VCC | + rail (5V) |
| OUT / DATA | **D5** |
| − / GND | − rail |

If you got the **bare 4-pin sensor** (no small board): pin 1 = VCC, pin 2 = DATA (→ D5) **plus a 10 kΩ resistor from pin 2 to VCC**, pin 3 = not used, pin 4 = GND.

### ACS712 5A current sensor
| ACS712 pin | Connect to |
|---|---|
| VCC | + rail (5V) |
| OUT | **A0** |
| GND | − rail |
| Screw terminals IP+ / IP− | 12V circuit, see section 3 |

### 2-channel relay module
| Relay pin | Connect to |
|---|---|
| VCC | + rail (5V) |
| GND | − rail |
| IN1 | **D6** (court light) |
| IN2 | **D7** (fan) |

Leave the **JD-VCC jumper ON** if your board has one. Most of these boards are **active-LOW**: `digitalWrite(6, LOW)` = relay ON. In `setup()`, write **HIGH first**, then set `pinMode`, so the relays don't click on at start-up.

### ESP-01 on its 5V adapter board
| Adapter pin | Connect to |
|---|---|
| VCC | + rail (5V) |
| GND | − rail |
| TX | **D2** (SoftwareSerial RX) |
| RX | **D3** (SoftwareSerial TX) |

TX always goes to RX. If the ESP-01 never replies to `AT`, **swap D2 and D3**. Some adapters label the pins from the other side's point of view.

### Buzzer
Nothing to wire. The Maker UNO's **built-in piezo buzzer is on D8**. Make sure the small **buzzer switch on the board is ON**.

### Pin summary
| Pin | Goes to |
|---|---|
| D0, D1 | Leave free (USB upload / Serial Monitor) |
| D2 | ESP-01 TX |
| D3 | ESP-01 RX |
| D4 | PIR OUT |
| D5 | DHT22 DATA |
| D6 | Relay IN1 (light) |
| D7 | Relay IN2 (fan) |
| D8 | Onboard buzzer |
| A0 | ACS712 OUT |
| 5V / GND | All module VCC / GND via breadboard rails |

---

## 3. Power side (12V)

Use the **female DC barrel jack with screw terminals** (+ and −) as your 12V "source". Keep 12V wires **off the 5V breadboard**. Use screw terminals, a separate small breadboard, or twist-and-tape / WAGO connectors.

### Court light (measured + switched)
```
Jack +  →  ACS712 IP+
ACS712 IP−  →  Relay 1 COM
Relay 1 NO  →  LED strip +
LED strip −  →  Jack −
```

### Fan (switched only, not measured)
```
Jack +  →  Relay 2 COM
Relay 2 NO  →  Fan + (red wire)
Fan − (black wire)  →  Jack −
```

Why **NO** (normally open): the light and fan stay **OFF** when the relay is off or the UNO is unplugged. That's the safe default.

Two wires leave Jack + (to ACS712 and to Relay 2). Put both under the same screw terminal, or join them with a short WAGO connector.

---

## 4. Power budget (read if the ESP-01 keeps resetting)

The Maker UNO only has a USB port (no DC jack). Its 5V pin can give about **500 mA**:

| Part | Current (approx.) |
|---|---|
| Maker UNO itself | 50 mA |
| ESP-01 (peaks when sending) | up to 300 mA |
| 2 relay coils both ON | 140 mA |
| PIR + DHT22 + ACS712 | 15 mA |
| **Total peak** | **~505 mA** |

This is **just at the limit**. Plug the UNO into a **phone charger (2A)** or a laptop USB port, not a USB hub.

If the ESP-01 still randomly disconnects or the UNO resets when a relay clicks, add a **12V → 5V buck converter (LM2596, ~RM 5)**:
- Buck input ← 12V jack + / −.
- Buck output 5V → ESP-01 adapter VCC and relay VCC.
- **Buck output GND → UNO GND.** This one common ground is needed so the signals work.

---

## 5. Order to wire and test

Wire **one part, test it, then add the next**. This matches Phase 1 in *SmashCourt project flow.md*.

1. Power rails → upload a blank sketch → UNO power LED on.
2. PIR → print `digitalRead(4)` → 1 when you wave.
3. DHT22 → print temperature/humidity → sensible room values.
4. ACS712 (signal pins only) → print `analogRead(A0)` → about 512.
5. Relay module (signal side only) → toggle D6/D7 → hear clicks, LEDs on the board blink.
6. Buzzer → `tone(8, 2000, 200)` → beep.
7. **Unplug the 12V adapter**, wire the whole 12V side, double-check with the diagram, **then** plug in. Toggle relay 1 → strip lights, A0 reading changes. Toggle relay 2 → fan spins.
8. ESP-01 adapter → `AT` → `OK`.

---

## 6. Safety and common mistakes

- **Unplug the 12V adapter before changing any 12V wire.**
- Check LED strip polarity (+/− printed on the strip). Reversed = no light.
- Tighten every screw terminal. A loose wire gives a fake "light fault".
- Calibrate the ACS712 zero point in `setup()` with the light **OFF** (average 100 readings).
- Don't power the ESP-01 from the UNO's 3.3V pin. It can't supply enough current.
- Keep the PIR facing the court and **away from the fan** (moving air and the warm motor can trigger it).
- Keep the DHT22 away from the LED strip's heat, or the fan will run all the time.
- Take a clear **photo after wiring each part**. You need these for the report.
