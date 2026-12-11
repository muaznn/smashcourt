/*
  SmashCourt - Test 4: ACS712-5A current sensor (signal side only)
  ----------------------------------------------------------------
  Wiring: ACS712 VCC -> + rail, OUT -> A0, GND -> - rail.
          Leave IP+ / IP- EMPTY for this test (no 12V yet).

  Pass when:
    - The zero point is about 512 (anything from 490 to 535 is fine).
    - With nothing flowing, the current reads within about +/-0.05 A of 0.
    The real load test happens in T7.

  Maths: the ACS712-5A outputs VCC/2 at 0 A and changes by 185 mV per amp.
         One ADC step = 5000 mV / 1023 = 4.89 mV, which is about 26 mA per step.
*/

const uint8_t ACS_PIN = A0;
const float VREF_MV = 5000.0;     // measure your 5V pin with a multimeter and put it here
const float MV_PER_AMP = 185.0;   // 5A version (20A = 100, 30A = 66)
const int SAMPLES = 200;

float zeroRaw = 512;

float readRawAvg() {
  long sum = 0;
  for (int i = 0; i < SAMPLES; i++) { sum += analogRead(ACS_PIN); delayMicroseconds(200); }
  return (float)sum / SAMPLES;
}

float rawToAmps(float raw) {
  return (raw - zeroRaw) * (VREF_MV / 1023.0) / MV_PER_AMP;
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== T4 ACS712 signal test (A0) ==="));
  Serial.println(F("Calibrating zero (no current must flow)..."));
  float sum = 0;
  for (int i = 0; i < 10; i++) sum += readRawAvg();
  zeroRaw = sum / 10.0;
  Serial.print(F("Zero point = ")); Serial.print(zeroRaw, 1);
  if (zeroRaw < 490 || zeroRaw > 535) Serial.println(F("  <-- OUT OF RANGE: check VCC/GND/A0 wiring"));
  else Serial.println(F("  OK"));
}

void loop() {
  float raw = readRawAvg();
  float amps = rawToAmps(raw);
  Serial.print(F("raw ")); Serial.print(raw, 1);
  Serial.print(F("   current ")); Serial.print(amps, 3); Serial.print(F(" A"));
  Serial.print(F("   (")); Serial.print(amps * 1000, 0); Serial.println(F(" mA)"));
  delay(1000);
}
