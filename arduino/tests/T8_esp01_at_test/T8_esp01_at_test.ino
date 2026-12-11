/*
  SmashCourt - Test 8: ESP-01 AT commands (+ one-time baud rate fix)
  ------------------------------------------------------------------
  Wiring: ESP adapter VCC -> + rail, GND -> - rail, TX -> D2, RX -> D3.

  Serial Monitor: 115200 baud, line ending "Both NL & CR".

  What it does:
    1. Tries the ESP-01 at 9600 baud and sends "AT".
    2. If there's no reply, it assumes the factory default (115200), sends
       AT+UART_DEF=9600,8,1,0,0 to switch the ESP-01 to 9600 permanently,
       and tries again. SoftwareSerial is unreliable at 115200, which is why we switch.
    3. Prints the firmware version (AT+GMR).
    4. Becomes a pass-through: anything you type goes to the ESP-01 and replies
       are printed. Try: AT   AT+GMR   AT+CWMODE=1   AT+CWLAP (lists Wi-Fi networks)

  Pass when "AT" gets "OK" and AT+CWLAP lists nearby networks.
  No reply at all? Swap the D2/D3 wires (some adapters label TX/RX the other way),
  and power the UNO from a 2A charger.
*/

#include <SoftwareSerial.h>

const uint8_t ESP_RX_PIN = 2;   // UNO receives on D2  <- ESP TX
const uint8_t ESP_TX_PIN = 3;   // UNO sends on D3     -> ESP RX
SoftwareSerial esp(ESP_RX_PIN, ESP_TX_PIN);

// Sends a command and waits for "OK". Echoes everything it receives.
bool sendAT(const char *cmd, unsigned long timeoutMs) {
  while (esp.available()) esp.read();
  esp.print(cmd); esp.print("\r\n");
  String buf;
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    while (esp.available()) {
      char c = esp.read();
      Serial.write(c);
      buf += c;
      if (buf.length() > 60) buf.remove(0, 30);
      if (buf.indexOf("OK") >= 0) return true;
    }
  }
  return false;
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== T8 ESP-01 AT test (D2 RX, D3 TX) ==="));
  delay(1000);   // let the ESP-01 boot

  esp.begin(9600);
  Serial.println(F("Trying 9600 baud..."));
  bool ok = sendAT("AT", 1500) || sendAT("AT", 1500);

  if (!ok) {
    Serial.println(F("\nNo reply at 9600. Trying factory 115200 and switching it to 9600..."));
    esp.begin(115200);
    esp.print("AT+UART_DEF=9600,8,1,0,0\r\n");   // the reply will be garbled at 115200; that's fine
    delay(1000);
    esp.begin(9600);
    ok = sendAT("AT", 1500) || sendAT("AT", 1500);
  }

  if (ok) {
    Serial.println(F("\n>> ESP-01 answers at 9600: PASS"));
    sendAT("AT+GMR", 2000);
  } else {
    Serial.println(F("\n>> NO REPLY: swap D2/D3, check 5V/GND on the adapter, use a 2A charger."));
  }
  Serial.println(F("\n-- pass-through mode: type AT commands --"));
}

// Collect the whole typed line BEFORE sending it. Sending on SoftwareSerial blocks
// interrupts, so forwarding byte by byte loses characters arriving at 115200.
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
