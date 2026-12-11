/*
  SmashCourt - Test 6: Maker UNO onboard buzzer (D8)
  --------------------------------------------------
  Wiring: none. The piezo buzzer is built into the Maker UNO on D8.
          Slide the small buzzer switch on the board to ON.

  Pass when you hear the three patterns the real system will use:
    1. Short "ok" beep        -> start-up / alert acknowledged
    2. Heat warning pattern   -> temperature >= warning threshold
    3. Light fault pattern    -> relay ON but no current
  Type 1, 2 or 3 in Serial Monitor (115200 baud) to replay one.
*/

const uint8_t BUZZER_PIN = 8;

void beepOk() {
  tone(BUZZER_PIN, 2000, 120);
  delay(200);
}

void beepHeat() {          // slow two-tone siren, 3 cycles
  for (int i = 0; i < 3; i++) {
    tone(BUZZER_PIN, 1500, 250); delay(300);
    tone(BUZZER_PIN, 1000, 250); delay(300);
  }
  noTone(BUZZER_PIN);
}

void beepFault() {         // fast triple beep, repeated twice
  for (int r = 0; r < 2; r++) {
    for (int i = 0; i < 3; i++) { tone(BUZZER_PIN, 3000, 80); delay(140); }
    delay(400);
  }
  noTone(BUZZER_PIN);
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== T6 buzzer test (D8) ==="));
  Serial.println(F("1: ok beep")); beepOk(); delay(800);
  Serial.println(F("2: heat warning")); beepHeat(); delay(800);
  Serial.println(F("3: light fault")); beepFault();
  Serial.println(F("Type 1, 2 or 3 to replay. No sound? Check the buzzer switch."));
}

void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c == '1') beepOk();
  else if (c == '2') beepHeat();
  else if (c == '3') beepFault();
}
