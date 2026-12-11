/*
  SmashCourt - Test 3: DHT22 temperature and humidity
  ---------------------------------------------------
  Wiring: DHT22 + -> + rail, OUT -> D5, - -> - rail.
          (Bare 4-pin sensor: add a 10k resistor from DATA to VCC.)

  Library: Arduino IDE > Library Manager > install
           "DHT sensor library" by Adafruit. Choose "Install all" so it also
           installs "Adafruit Unified Sensor".

  Pass when:
    - It prints a room temperature (about 25-34 C in Malaysia) and humidity (40-90 %)
      every 2 s.
    - Holding the sensor in your fingers makes the temperature rise within 10-20 s.
    - Breathing on it makes the humidity jump.
  The fan-on (30 C) and heat-warning (33 C) markers show which demo thresholds
  you have reached.
*/

#include <DHT.h>

const uint8_t DHT_PIN = 5;
const float FAN_ON_C = 30.0;    // demo default from the v3 plan
const float WARNING_C = 33.0;

DHT dht(DHT_PIN, DHT22);
unsigned long okCount = 0, failCount = 0;

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== T3 DHT22 test (D5) ==="));
  dht.begin();
  delay(2000);   // DHT22 needs ~2 s before the first read
}

void loop() {
  float h = dht.readHumidity();
  float t = dht.readTemperature();   // Celsius

  if (isnan(h) || isnan(t)) {
    failCount++;
    Serial.print(F("READ FAILED (")); Serial.print(failCount);
    Serial.println(F(") -> check D5 wire, VCC/GND, and the pull-up if it's a bare sensor"));
  } else {
    okCount++;
    Serial.print(F("Temp ")); Serial.print(t, 1); Serial.print(F(" C   Humidity "));
    Serial.print(h, 1); Serial.print(F(" %   Heat index "));
    Serial.print(dht.computeHeatIndex(t, h, false), 1); Serial.print(F(" C"));
    if (t >= WARNING_C)      Serial.print(F("   <-- HEAT WARNING level"));
    else if (t >= FAN_ON_C)  Serial.print(F("   <-- fan would turn ON"));
    Serial.println();
  }
  delay(2000);   // DHT22 can only be read every 2 s
}
