/*
  SmashCourt - Test 1: Power and upload check
  -------------------------------------------
  Wiring: only the Maker UNO, plus the breadboard rails
          (UNO 5V -> bottom + rail, UNO GND -> bottom - rail).

  Pass when:
    - The upload succeeds.
    - The D13 LED on the Maker UNO blinks once per second.
    - Serial Monitor (115200 baud) prints "alive" with a counter.

  The Maker UNO has an LED on every pin from D2 to D13. Later tests
  will light the LEDs on the pins they use, which is a handy free indicator.
*/

const uint8_t LED_PIN = 13;
unsigned long count = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  Serial.println(F("\n=== T1 power check ==="));
  Serial.println(F("If you can read this, upload + USB serial work."));
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
  Serial.print(F("alive "));
  Serial.println(++count);
}
