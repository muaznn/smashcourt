/*
  SmashCourt - Test 2: PIR motion sensor (HC-SR501)
  -------------------------------------------------
  Wiring: PIR VCC -> + rail, OUT -> D4, GND -> - rail.
  Module setup: time-delay knob fully anticlockwise (~3 s),
                jumper on H (repeat trigger), sensitivity in the middle.

  Pass when:
    - After the 30 s warm-up, waving a hand prints "MOTION",
      and keeping still for a few seconds prints "clear".
    - The Maker UNO's D4 LED lights while OUT is HIGH (onboard LED, no code needed).
*/

const uint8_t PIR_PIN = 4;
const unsigned long WARMUP_MS = 30000;   // HC-SR501 needs 30-60 s after power-on

int lastState = -1;
unsigned long motionCount = 0;
unsigned long lastHigh = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  Serial.println(F("\n=== T2 PIR test (D4) ==="));
  Serial.println(F("Warming up for 30 s. Keep still and stay out of view..."));
  for (int s = WARMUP_MS / 1000; s > 0; s--) {
    if (s % 5 == 0) { Serial.print(s); Serial.println(F(" s")); }
    delay(1000);
  }
  Serial.println(F("Ready. Wave your hand in front of the sensor."));
}

void loop() {
  int state = digitalRead(PIR_PIN);
  if (state != lastState) {
    unsigned long t = millis() / 1000;
    if (state == HIGH) {
      motionCount++;
      lastHigh = millis();
      Serial.print(F("[")); Serial.print(t); Serial.print(F(" s] MOTION  #"));
      Serial.println(motionCount);
    } else if (lastState == HIGH) {
      Serial.print(F("[")); Serial.print(t); Serial.print(F(" s] clear (was HIGH for "));
      Serial.print((millis() - lastHigh) / 1000.0, 1);
      Serial.println(F(" s)"));
    }
    lastState = state;
  }
  delay(50);
}
