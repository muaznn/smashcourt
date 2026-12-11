/*
  SmashCourt - Test 9: Wi-Fi join + reach the XAMPP laptop
  --------------------------------------------------------
  Run T8 first, so the ESP-01 is already at 9600 baud.
  Before uploading:
    - Fill in WIFI_SSID, WIFI_PASS and LAPTOP_IP below.
      (Find the laptop IP with `ipconfig`, "IPv4 Address" of the Wi-Fi adapter.)
    - Start Apache in the XAMPP Control Panel.
    - Allow Apache through Windows Firewall (Private networks).
    - Use a 2.4 GHz network. The ESP-01 cannot see 5 GHz Wi-Fi.

  Serial Monitor: 115200 baud.

  Pass when it prints:
    - "WIFI GOT IP" and the ESP-01's own IP (AT+CIFSR)
    - "HTTP/1.1 200 OK" (or 302) from the laptop. That means the ESP-01 -> Apache
      path works and the real sync.php will be reachable later.
  Never commit this file to a public repo with your Wi-Fi password in it.
*/

#include <SoftwareSerial.h>

const char WIFI_SSID[] = "YOUR_WIFI_NAME";
const char WIFI_PASS[] = "YOUR_WIFI_PASSWORD";
const char LAPTOP_IP[] = "192.168.1.100";
const char TEST_PATH[] = "/";          // later: "/smashcourt/api/sync.php?c=1"

SoftwareSerial esp(2, 3);   // RX=D2 (<- ESP TX), TX=D3 (-> ESP RX)

// Sends a command and waits until `expect` appears (or "ERROR"/"FAIL", or a timeout).
bool sendCmd(const String &cmd, const char *expect, unsigned long timeoutMs) {
  while (esp.available()) esp.read();
  if (cmd.length()) { esp.print(cmd); esp.print("\r\n"); }
  String buf;
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    while (esp.available()) {
      char c = esp.read();
      Serial.write(c);
      buf += c;
      if (buf.length() > 80) buf.remove(0, 40);
      if (buf.indexOf(expect) >= 0) return true;
      if (buf.indexOf("ERROR") >= 0 || buf.indexOf("FAIL") >= 0) return false;
    }
  }
  return false;
}

void step(const __FlashStringHelper *name, bool ok) {
  Serial.print(F("\n>> ")); Serial.print(name); Serial.println(ok ? F(": OK") : F(": FAILED"));
}

void setup() {
  Serial.begin(115200);
  esp.begin(9600);
  Serial.println(F("\n=== T9 Wi-Fi + laptop test ==="));
  delay(1000);

  step(F("AT"), sendCmd("AT", "OK", 2000));
  step(F("station mode"), sendCmd("AT+CWMODE=1", "OK", 2000));

  String join = String("AT+CWJAP=\"") + WIFI_SSID + "\",\"" + WIFI_PASS + "\"";
  bool joined = sendCmd(join, "OK", 20000);
  step(F("join Wi-Fi"), joined);
  if (!joined) { Serial.println(F("Check the SSID/password and use 2.4 GHz.")); return; }

  step(F("own IP"), sendCmd("AT+CIFSR", "OK", 3000));
  sendCmd("AT+CIPMUX=0", "OK", 2000);

  String open = String("AT+CIPSTART=\"TCP\",\"") + LAPTOP_IP + "\",80";
  bool connected = sendCmd(open, "OK", 8000);
  step(F("TCP connect to laptop:80"), connected);
  if (!connected) { Serial.println(F("Is Apache running? Is the firewall allowing it? Right IP?")); return; }

  String req = String("GET ") + TEST_PATH + " HTTP/1.1\r\nHost: " + LAPTOP_IP +
               "\r\nConnection: close\r\n\r\n";
  if (sendCmd("AT+CIPSEND=" + String(req.length()), ">", 3000)) {
    esp.print(req);
    Serial.println(F("\n-- reply from laptop (first part) --"));
    sendCmd("", "CLOSED", 6000);   // just echo until the server closes
  }
  Serial.println(F("\n>> Look for 'HTTP/1.1 200' or '302' above: PASS"));
}

// Collect the whole typed line before sending, so no characters are lost.
char line[96];
uint8_t len = 0;

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') {
      line[len] = '\0';
      esp.print(line); esp.print("\r\n");
      len = 0;
    } else if (c != '\r' && len < sizeof(line) - 1) {
      line[len++] = c;
    }
  }
  while (esp.available()) Serial.write(esp.read());
}
