#include "setup_serial.h"

#include <ArduinoJson.h>
#include <WiFi.h>

#include "app_state.h"
#include "device_identity.h"
#include "phone_portal.h"
#include "provisioning.h"

namespace {
constexpr size_t MAX_LINE = 2048;
const char *PREFIX = "HUESETUP ";
char input[MAX_LINE + 1];
size_t inputSize = 0;
bool discardLine = false;
unsigned long lastByteAt = 0;
}

bool pollSetupSerial(void (*closeConnection)(), SetupDiscovery discover) {
  pollPhonePortal(closeConnection, discover);
  if (inputSize && millis() - lastByteAt > 3000) {
    inputSize = 0;
    discardLine = false;
  }
  for (int bytes = 0; bytes < 256 && Serial.available(); bytes++) {
    char c = Serial.read();
    lastByteAt = millis();
    if (c == '\r') continue;
    if (c != '\n') {
      if (!discardLine && inputSize < MAX_LINE) input[inputSize++] = c;
      else discardLine = true;
      continue;
    }
    input[inputSize] = '\0';
    bool isCommand = !discardLine && !strncmp(input, PREFIX, strlen(PREFIX));
    inputSize = 0;
    discardLine = false;
    if (!isCommand) continue;
    StaticJsonDocument<4096> cmd;
    auto error = deserializeJson(cmd, input + strlen(PREFIX), DeserializationOption::NestingLimit(6));
    DynamicJsonDocument reply(24576);
    reply["v"] = 1;
    reply["id"] = cmd["id"] | 0;
    reply["ok"] = true;
    const char *op = cmd["op"] | "";
    bool valid = !error && cmd["v"] == 1 && cmd["id"].is<uint32_t>();
    if (!valid) {
      reply["ok"] = false;
      reply["error"] = "Unsupported or incomplete setup request.";
    } else if (!strcmp(op, "phone")) {
      if (provisioningOwner() == SetupOwner::Usb) {
        reply["ok"] = false;
        reply["error"] = "Cancel USB setup before starting phone setup.";
      } else { requestPhoneSetup(); reply["starting"] = true; }
    } else if (!strcmp(op, "label")) {
      // Explicit USB-only factory export. Never exposed by HTTP or ordinary info.
      if (!phonePortalActive()) {
        reply["ok"] = false;
        reply["error"] = "Enable Phone setup & help before exporting a device label.";
      } else {
        reply["deviceId"] = deviceIdentity.id;
        reply["network"] = setupNetworkName();
        reply["setupPassword"] = deviceIdentity.password;
        reply["wifiQr"] = setupWifiQr();
        reply["helpUrl"] = publicHelpUrl();
        reply["helpPublished"] = publicHelpPublished();
      }
    } else {
      // A fresh unit's idle hotspot must not prevent USB fallback. Once a phone
      // is connected, USB cannot take over its provisioning session.
      if (!strcmp(op, "begin") && phonePortalActive() && WiFi.softAPgetStationNum() == 0) {
        endProvisioning();
        stopPhonePortal();
      }
      executeProvisioning(cmd, reply, SetupOwner::Usb, closeConnection, discover);
    }
    if (reply.overflowed()) {
      uint32_t id = reply["id"];
      reply.clear(); reply["v"] = 1; reply["id"] = id; reply["ok"] = false;
      reply["error"] = "This bridge has too many rooms or lights for this setup version.";
    }
    bool reboot = reply["ok"] == true && reply["restarting"] == true;
    String line = PREFIX;
    serializeJson(reply, line); line += '\n';
    Serial.write(reinterpret_cast<const uint8_t *>(line.c_str()), line.length());
    if (reboot) scheduleSetupRestart();
    break;
  }
  pollProvisioningLifecycle();
  return provisioningActive() || phonePortalActive();
}
