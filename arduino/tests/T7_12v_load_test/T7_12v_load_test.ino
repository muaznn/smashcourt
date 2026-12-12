/*
  SmashCourt - Test 7: 12V side (LED strip + fan through relays, current on ACS712)
  -------------------------------------------------------------------------------
  Wiring: everything from T4 and T5, PLUS the 12V side (wires 22-30 in Fig 2):
    jack + -> WAGO 12V+ -> ACS712 IP+ ; ACS712 IP- -> relay 1 COM ; relay 1 NO -> strip +
    WAGO 12V+ -> relay 2 COM ; relay 2 NO -> fan red
    strip -, fan black, jack - -> WAGO 12V-
  Wire everything with the 12V adapter UNPLUGGED, double-check it, then plug it in.

  What it does:
    1. Calibrates the ACS712 zero point with the light OFF.
    2. Turns the light ON, measures the current, and checks it against the fault
       limit (100 mA).
    3. Runs the fan for 3 s.
    4. Lets you control it from Serial Monitor (115200 baud):
         l = toggle light    f = toggle fan    z = re-zero (light must be OFF)
       It prints current, power (12 V x I) and energy every second.

  Pass when:
    - The strip lights and the current goes from about 0 to a steady value
      (a 1 m 12V strip draws roughly 0.3-1.0 A; write YOUR value down for the report).
    - Unplugging the strip while it's ON shows "LIGHT FAULT" and beeps.
    - The fan spins only when relay 2 is ON.
*/

const uint8_t RELAY_LIGHT = 6, RELAY_FAN = 7, BUZZER_PIN = 8, ACS_PIN = A0;
const bool RELAY_ACTIVE_LOW = false;
const float VREF_MV = 5000.0, MV_PER_AMP = 185.0, SUPPLY_V = 12.0;
const float FAULT_MA = 100.0;   // demo default from the v3 plan
const int SAMPLES = 200;

float zeroRaw = 512;
bool lightOn = false, fanOn = false;
int lowCount = 0;
float energyWh = 0;
unsigned long lastPrint = 0;

void relayWrite(uint8_t pin, bool on) { digitalWrite(pin, (on == RELAY_ACTIVE_LOW) ? LOW : HIGH); }

float readRawAvg() {
  long sum = 0;
  for (int i = 0; i < SAMPLES; i++) { sum += analogRead(ACS_PIN); delayMicroseconds(200); }
  return (float)sum / SAMPLES;
}

float readAmps() {
  float a = (readRawAvg() - zeroRaw) * (VREF_MV / 1023.0) / MV_PER_AMP;
  return (a < 0) ? -a : a;   // direction doesn't matter here
}

void calibrateZero() {
  relayWrite(RELAY_LIGHT, false); lightOn = false;
  delay(500);
  float sum = 0;
  for (int i = 0; i < 10; i++) sum += readRawAvg();
  zeroRaw = sum / 10.0;
  Serial.print(F("ACS712 zero = ")); Serial.println(zeroRaw, 1);
}

void setLight(bool on) { lightOn = on; relayWrite(RELAY_LIGHT, on); lowCount = 0;
  Serial.print(F(">> light ")); Serial.println(on ? F("ON") : F("OFF")); }
void setFan(bool on)   { fanOn = on; relayWrite(RELAY_FAN, on);
  Serial.print(F(">> fan ")); Serial.println(on ? F("ON") : F("OFF")); }

void setup() {
  relayWrite(RELAY_LIGHT, false); relayWrite(RELAY_FAN, false);
  pinMode(RELAY_LIGHT, OUTPUT); pinMode(RELAY_FAN, OUTPUT);
  Serial.begin(115200);
  Serial.println(F("\n=== T7 12V load test ==="));

  calibrateZero();

  setLight(true);
  delay(1000);
  float a = readAmps();
  Serial.print(F("Light current = ")); Serial.print(a * 1000, 0); Serial.print(F(" mA  -> "));
  Serial.println(a * 1000 >= FAULT_MA ? F("OK") : F("TOO LOW: check strip polarity / 12V wiring"));

  setFan(true); delay(3000); setFan(false);
  Serial.println(F("Commands: l = light, f = fan, z = re-zero"));
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'l') setLight(!lightOn);
    else if (c == 'f') setFan(!fanOn);
    else if (c == 'z') calibrateZero();
  }

  if (millis() - lastPrint >= 1000) {
    lastPrint = millis();
    float a = readAmps();
    float w = a * SUPPLY_V;
    if (lightOn) energyWh += w / 3600.0;   // 1 s per sample

    // Fault check: light relay ON but current below the limit for 3 readings in a row
    if (lightOn && a * 1000 < FAULT_MA) lowCount++; else lowCount = 0;

    Serial.print(F("light ")); Serial.print(lightOn ? F("ON ") : F("OFF"));
    Serial.print(F(" | fan ")); Serial.print(fanOn ? F("ON ") : F("OFF"));
    Serial.print(F(" | ")); Serial.print(a * 1000, 0); Serial.print(F(" mA | "));
    Serial.print(w, 2); Serial.print(F(" W | ")); Serial.print(energyWh, 4); Serial.print(F(" Wh"));
    if (lowCount >= 3) {
      Serial.print(F("   <-- LIGHT FAULT"));
      tone(BUZZER_PIN, 3000, 150);
    }
    Serial.println();
  }
}
