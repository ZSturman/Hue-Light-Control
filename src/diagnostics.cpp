#include "diagnostics.h"

#include "config.h"
#include "help_code.h"
#include <WiFi.h>

static SharedState originalFault;
static bool captured = false;

void captureSetupFault() {
  StateLock lock;
  originalFault = shared;
  captured = true;
}

SharedState setupFaultSnapshot() {
  StateLock lock;
  return captured ? originalFault : shared;
}

String diagnosticCode(const SharedState &state) {
  unsigned major = 0, minor = 0, patch = 0;
  sscanf(FIRMWARE_VERSION, "%u.%u.%u", &major, &minor, &patch);
  char code[21];
  encodeHelpCode(static_cast<uint8_t>(state.health), state.wifiDisconnectReason,
                 state.lastHueErrorType < 0 ? 255 : min(state.lastHueErrorType, 255),
                 state.lastHttpCode, major, minor, patch, code);
  return String(code);
}

static void append(JsonObject out, const SharedState &state) {
  out["code"] = diagnosticCode(state);
  out["health"] = describeHealth(state.health).tag;
  out["message"] = describeHealth(state.health).message;
  out["hint"] = describeHealth(state.health).hint;
  out["wifiConnected"] = state.wifiConnected;
  out["wifiReason"] = state.wifiDisconnectReason;
  out["rssi"] = state.rssi;
  out["http"] = state.lastHttpCode;
  out["hueError"] = state.lastHueErrorType;
}

void appendDiagnostics(JsonDocument &reply) {
  SharedState current = snapshotState();
  current.wifiConnected = WiFi.status() == WL_CONNECTED;
  current.rssi = current.wifiConnected ? WiFi.RSSI() : 0;
  append(reply.createNestedObject("current"), current);
  append(reply.createNestedObject("original"), setupFaultSnapshot());
  reply["firmware"] = FIRMWARE_VERSION;
  reply["freeHeap"] = ESP.getFreeHeap();
  reply["uptimeSeconds"] = millis() / 1000;
  reply["reset"] = resetReasonName();
}
