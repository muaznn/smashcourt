/*
  SmashCourt - main firmware (Maker UNO + ESP-01)
  -----------------------------------------------
  Same rules as the dashboard simulator (assets/js/simulator.js):
    every 1 s : read sensors -> light -> fan -> heat check -> fault check
    every 5 s : GET api/sync.php with readings + events, read the one-line reply
    3 failed syncs : OFFLINE -> light follows PIR only, last thresholds kept

  Fill in secrets.h first. Keep the light OFF area clear at power-up:
  the ACS712 zero point is calibrated then. Serial Monitor: 115200 baud.
  Library: "DHT sensor library" (the same one used in T3).
*/

#include <SoftwareSerial.h>
#include <DHT.h>

// ---------- Wi-Fi and server: see secrets.example.h ----------
#include "secrets.h"

// ---------- pins (same as the tests) ----------
const uint8_t PIR_PIN = 4, DHT_PIN = 5, RELAY_LIGHT = 6, RELAY_FAN = 7, BUZZER_PIN = 8, ACS_PIN = A0;
const bool RELAY_ACTIVE_LOW = false;

SoftwareSerial esp(2, 3);   // RX=D2, TX=D3
DHT dht(DHT_PIN, DHT22);

// ---------- values the server can change ----------
bool booked = false, ack = false, preCool = false;
uint8_t lightMode = 0, fanMode = 0;           // 0 AUTO, 1 ON, 2 OFF
float tempFanOn = 30, tempWarn = 33, faultmA = 100;
unsigned long timeoutS = 30;

// ---------- state ----------
bool lightOn = false, fanOn = false, buzzerOn = false, motion = false;
bool heatActive = false, faultActive = false, offline = false, everMoved = false;
float temp = NAN, hum = NAN, amps = 0, zeroRaw = 512;
const unsigned long PIR_CONFIRM_MS = 1000;    // how long the PIR must stay HIGH to count (0 = off)
unsigned long pirHighSince = 0;
unsigned long lastMotion = 0, lastTick = 0, lastSync = 0, lastDht = 0, lastUnbooked = 0;
uint8_t lowCount = 0, fails = 0, events = 0;

// events waiting to be sent, one bit each
enum { E_LIGHT_ON = 1, E_LIGHT_OFF = 2, E_FAN_ON = 4, E_FAN_OFF = 8, E_HEAT = 16, E_FAULT = 32, E_UNBOOKED = 64 };
const char *const EVENT_NAMES[] = { "LIGHT_ON", "LIGHT_OFF", "FAN_ON", "FAN_OFF",
                                    "HEAT_WARNING", "LIGHT_FAULT", "UNBOOKED_PRESENCE" };

void relayWrite(uint8_t pin, bool on) { digitalWrite(pin, (on == RELAY_ACTIVE_LOW) ? LOW : HIGH); }

float readRawAvg() {
  long sum = 0;
  for (int i = 0; i < 200; i++) { sum += analogRead(ACS_PIN); delayMicroseconds(200); }
  return sum / 200.0;
}

// ---------- ESP-01 helpers ----------
// Waits for `expect`. Prints nothing while receiving, so no characters get lost.
bool waitFor(const char *expect, unsigned long timeoutMs) {
  uint8_t n = 0, len = strlen(expect);
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    if (!esp.available()) continue;
    char c = esp.read();
    if (c == expect[n]) n++;
    else n = (c == expect[0]) ? 1 : 0;
    if (n == len) return true;
  }
  return false;
}

bool command(const char *cmd, const char *expect, unsigned long timeoutMs) {
  while (esp.available()) esp.read();
  esp.print(cmd); esp.print("\r\n");
  return waitFor(expect, timeoutMs);
}

void joinWifi() {
  Serial.println(F("Joining Wi-Fi..."));
  command("AT+CWMODE=1", "OK", 2000);
  while (esp.available()) esp.read();
  esp.print(F("AT+CWJAP=\"")); esp.print(WIFI_SSID);
  esp.print(F("\",\"")); esp.print(WIFI_PASS); esp.print(F("\"\r\n"));
  Serial.println(waitFor("OK", 20000) ? F("Wi-Fi OK") : F("Wi-Fi FAILED"));
  command("AT+CIPMUX=0", "OK", 2000);
}

// ---------- server reply, e.g. B1,LM0,FM0,TF30,TW33,TO30,FC100,AK0,PC0 ----------
void parseReply(char *line) {
  for (char *part = strtok(line, ","); part; part = strtok(NULL, ",")) {
    char *num = part;
    while (isAlpha(*num)) num++;
    uint8_t k = num - part;
    float v = atof(num);
    if      (k == 1 && part[0] == 'B') booked = v;
    else if (!strncmp(part, "LM", 2)) lightMode = v;
    else if (!strncmp(part, "FM", 2)) fanMode = v;
    else if (!strncmp(part, "TF", 2)) tempFanOn = v;
    else if (!strncmp(part, "TW", 2)) tempWarn = v;
    else if (!strncmp(part, "TO", 2)) timeoutS = v;
    else if (!strncmp(part, "FC", 2)) faultmA = v;
    else if (!strncmp(part, "AK", 2)) ack = v;
    else if (!strncmp(part, "PC", 2)) preCool = v;
  }
}

bool sendToServer() {
  char req[240], t[8] = "nan", h[8] = "nan", i[8];
  if (!isnan(temp)) dtostrf(temp, 1, 1, t);
  if (!isnan(hum))  dtostrf(hum, 1, 0, h);
  dtostrf(amps, 1, 3, i);
  snprintf(req, sizeof(req), "GET /smashcourt/api/sync.php?c=1&t=%s&h=%s&i=%s&m=%d&l=%d&f=%d&z=%d",
           t, h, i, motion, lightOn, fanOn, buzzerOn);
  if (events) {
    strcat(req, "&e=");
    bool first = true;
    for (uint8_t b = 0; b < 7; b++) {
      if (!(events & (1 << b))) continue;
      if (!first) strcat(req, ",");
      strcat(req, EVENT_NAMES[b]);
      first = false;
    }
  }
  Serial.print(F("> ")); Serial.println(req + 4);

  // " HTTP/1.0" + Host header + blank line
  const char *tail = " HTTP/1.0\r\nHost: ";
  int total = strlen(req) + strlen(tail) + strlen(SERVER_IP) + 4;

  char cmd[48];
  snprintf(cmd, sizeof(cmd), "AT+CIPSTART=\"TCP\",\"%s\",80", SERVER_IP);
  if (!command(cmd, "OK", 5000)) return false;
  snprintf(cmd, sizeof(cmd), "AT+CIPSEND=%d", total);
  if (!command(cmd, ">", 3000)) { command("AT+CIPCLOSE", "OK", 1000); return false; }
  esp.print(req); esp.print(tail); esp.print(SERVER_IP); esp.print(F("\r\n\r\n"));

  // the reply line is the only line that starts with "B0," or "B1,"
  char line[64];
  uint8_t len = 0;
  unsigned long start = millis();
  while (millis() - start < 4000) {
    if (!esp.available()) continue;
    char c = esp.read();
    if (c == '\n') { len = 0; continue; }
    if (len < sizeof(line) - 1) line[len++] = c;
    line[len] = '\0';
    bool isReply = line[0] == 'B' && (line[1] == '0' || line[1] == '1') && line[2] == ',';
    if (isReply && strstr(line, "CLOSED")) {
      *strstr(line, "CLOSED") = '\0';
      Serial.print(F("< ")); Serial.println(line);
      parseReply(line);
      return true;
    }
  }
  command("AT+CIPCLOSE", "OK", 1000);
  return false;
}

void sync() {
  uint8_t sent = events;
  if (sendToServer()) {
    events &= ~sent;
    fails = 0;
    if (offline) { offline = false; Serial.println(F("ONLINE again")); }
    return;
  }
  events &= ~E_UNBOOKED;                 // old "unbooked" notices are not worth resending
  if (fails < 255) fails++;
  Serial.println(F("! sync failed"));
  if (fails >= 3 && !offline) { offline = true; Serial.println(F("OFFLINE - light follows PIR only")); }
  if (fails % 6 == 3) joinWifi();
}

// ---------- the 1-second rules ----------
void tick() {
  unsigned long now = millis();

  if (now - lastDht >= 2500) {           // DHT22 needs 2 s between reads
    lastDht = now;
    temp = dht.readTemperature();
    hum = dht.readHumidity();
  }

  // PIR must stay HIGH for PIR_CONFIRM_MS (two checks in a row) before it counts as motion.
  // This ignores short electrical spikes. It cannot ignore a full PIR pulse (about 3 s).
  if (digitalRead(PIR_PIN) == HIGH) {
    if (pirHighSince == 0) pirHighSince = now;
  } else {
    pirHighSince = 0;
  }
  motion = pirHighSince != 0 && now - pirHighSince >= PIR_CONFIRM_MS;
  if (motion) { lastMotion = now; everMoved = true; }
  bool recentMotion = everMoved && now - lastMotion <= timeoutS * 1000UL;

  // light
  bool wantLight = lightMode == 1 || (lightMode == 0 && (booked || offline) && recentMotion);
  if (motion && !booked && !offline && lightMode == 0 && (lastUnbooked == 0 || now - lastUnbooked > 60000UL)) {
    lastUnbooked = now;
    events |= E_UNBOOKED;
  }
  if (wantLight != lightOn) {
    lightOn = wantLight;
    relayWrite(RELAY_LIGHT, lightOn);
    events |= lightOn ? E_LIGHT_ON : E_LIGHT_OFF;
    lowCount = 0;
    delay(200);                          // let the current settle
  }

  amps = fabs((readRawAvg() - zeroRaw) * (5000.0 / 1023.0) / 185.0);

  // fan (switches off 0.5 C below the threshold, so the relay doesn't chatter)
  bool wantFan = fanOn;
  if (fanMode == 1) wantFan = true;
  else if (fanMode == 2) wantFan = false;
  else if (!offline && preCool) wantFan = true;
  else if (!isnan(temp)) wantFan = temp >= (fanOn ? tempFanOn - 0.5 : tempFanOn);
  if (wantFan != fanOn) {
    fanOn = wantFan;
    relayWrite(RELAY_FAN, fanOn);
    events |= fanOn ? E_FAN_ON : E_FAN_OFF;
  }

  // heat warning
  if (!isnan(temp)) {
    if (temp >= tempWarn && !heatActive) { heatActive = true; ack = false; events |= E_HEAT; }
    else if (temp < tempWarn - 0.5) heatActive = false;
  }

  // light fault: relay ON but current too low for 3 readings
  if (lightOn && amps * 1000 < faultmA) {
    if (lowCount < 3) lowCount++;
    if (lowCount == 3 && !faultActive) { faultActive = true; ack = false; events |= E_FAULT; }
  } else {
    lowCount = 0;
    faultActive = false;
  }

  buzzerOn = (heatActive || faultActive) && !ack;
  if (buzzerOn) tone(BUZZER_PIN, 3000, 150);
}

void setup() {
  relayWrite(RELAY_LIGHT, false); relayWrite(RELAY_FAN, false);   // OFF before OUTPUT: no click at boot
  pinMode(RELAY_LIGHT, OUTPUT); pinMode(RELAY_FAN, OUTPUT);
  pinMode(PIR_PIN, INPUT);
  Serial.begin(115200);
  esp.begin(9600);
  dht.begin();
  Serial.println(F("\n=== SmashCourt ==="));

  delay(1000);
  float sum = 0;
  for (int i = 0; i < 10; i++) sum += readRawAvg();
  zeroRaw = sum / 10.0;
  Serial.print(F("ACS712 zero = ")); Serial.println(zeroRaw, 1);

  joinWifi();
}

void loop() {
  if (millis() - lastTick >= 1000) { lastTick = millis(); tick(); }
  if (millis() - lastSync >= 5000) { sync(); lastSync = millis(); }
}
