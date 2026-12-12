/*
  SmashCourt - Test 5: 2-channel relay module (signal side only)
  --------------------------------------------------------------
  Board: 2-channel relay module with screw terminals (DC+, DC-, IN1, IN2)
         and two trigger jumpers S1 (relay 1) and S2 (relay 2).
  First read the blue relay boxes: SRD-05VDC = 5V relay (wire as below).
  SRD-12VDC = 12V relay: DC+ goes to 12V+ instead, DC- still to UNO GND.

  Wiring: DC+ -> + rail (5V), DC- -> - rail (GND),
          IN1 -> D6 (light), IN2 -> D7 (fan).
          S1 and S2 jumpers BOTH on L (low trigger), to match
          RELAY_ACTIVE_LOW = true below. (This build uses false, because
          the relays tested inverted with the current jumper setting.)
          Nothing on the NO / COM / NC screw terminals yet.

  Pass when:
    - At power-up NEITHER relay clicks on.
    - The auto sequence clicks relay 1, then relay 2, then both, and the small
      red LEDs on the relay board follow.
    - After that you can type commands in Serial Monitor (115200 baud):
        1 = toggle relay 1 (light)    2 = toggle relay 2 (fan)
        0 = both OFF                  a = run the auto sequence again

  If the relays turn ON when the sketch says OFF, the jumpers are on H:
  move S1 and S2 to L, or set RELAY_ACTIVE_LOW to false (here AND in T7).
  If only ONE relay is inverted, S1 and S2 are on different settings.
  Note which relay's LED lights first in the auto sequence: that is relay 1.
*/

const uint8_t RELAY_LIGHT = 6;
const uint8_t RELAY_FAN = 7;
const bool RELAY_ACTIVE_LOW = false;

bool lightOn = false, fanOn = false;

void relayWrite(uint8_t pin, bool on) {
  digitalWrite(pin, (on == RELAY_ACTIVE_LOW) ? LOW : HIGH);
}

void showState() {
  Serial.print(F("Relay 1 (light): ")); Serial.print(lightOn ? F("ON ") : F("OFF"));
  Serial.print(F("   Relay 2 (fan): ")); Serial.println(fanOn ? F("ON") : F("OFF"));
}

void setBoth(bool l, bool f) {
  lightOn = l; fanOn = f;
  relayWrite(RELAY_LIGHT, lightOn);
  relayWrite(RELAY_FAN, fanOn);
  showState();
}

void autoSequence() {
  Serial.println(F("-- auto sequence --"));
  setBoth(true, false);  delay(1500);
  setBoth(false, true);  delay(1500);
  setBoth(true, true);   delay(1500);
  setBoth(false, false);
  Serial.println(F("-- done. Type 1, 2, 0 or a --"));
}

void setup() {
  // Write the OFF level BEFORE pinMode so the relays don't click on at boot.
  relayWrite(RELAY_LIGHT, false);
  relayWrite(RELAY_FAN, false);
  pinMode(RELAY_LIGHT, OUTPUT);
  pinMode(RELAY_FAN, OUTPUT);

  Serial.begin(115200);
  Serial.println(F("\n=== T5 relay test (D6 light, D7 fan) ==="));
  delay(1000);
  autoSequence();
}

void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c == '1')      { lightOn = !lightOn; relayWrite(RELAY_LIGHT, lightOn); showState(); }
  else if (c == '2') { fanOn = !fanOn;     relayWrite(RELAY_FAN, fanOn);     showState(); }
  else if (c == '0') { setBoth(false, false); }
  else if (c == 'a') { autoSequence(); }
}
