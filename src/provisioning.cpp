#include "provisioning.h"
#include "phone_portal.h"
#include "diagnostics.h"
#include "device_identity.h"

#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#include "app_state.h"
#include "config.h"
#include "connection_config.h"

namespace {
constexpr unsigned long SESSION_IDLE_MS = 10UL * 60UL * 1000UL;
bool active = false;
SetupOwner owner = SetupOwner::None;
unsigned long restartAt = 0;
bool savedPending = false;
unsigned long lastRequestAt = 0;
ConnectionConfig staged;
bool wifiReady = false;
bool paired = false;
// A created group is reused if saving is retried during this session.
String createdGroupId;
String createdSelection;

void beat() {
  StateLock lock;
  shared.networkHeartbeat = millis();
}

void pauseMs(unsigned long ms) {
  beat();
  pumpPhonePortal();
  vTaskDelay(pdMS_TO_TICKS(ms));
}

bool digits(const char *value) {
  if (!value || !*value || strlen(value) > 7) return false;
  for (const char *p = value; *p; p++) if (!isdigit(*p)) return false;
  return true;
}

bool copyText(JsonVariantConst value, char *dest, size_t size, bool empty = false) {
  if (!value.is<const char *>()) return false;
  const char *text = value.as<const char *>();
  size_t length = strlen(text);
  // Reject embedded NUL and control characters as well as silent truncation.
  if (value.as<JsonString>().size() != length || length >= size || (!empty && !length)) return false;
  for (size_t i = 0; i < length; i++) if (static_cast<uint8_t>(text[i]) < 32) return false;
  strlcpy(dest, text, size);
  return true;
}

bool validIp(const char *text) {
  IPAddress ip;
  return text && ip.fromString(text) && ip[0] != 0 && ip[0] < 224 &&
         ip[0] != 127 && ip != IPAddress(255, 255, 255, 255);
}

void fail(JsonDocument &reply, const char *message) {
  reply["ok"] = false;
  reply["error"] = message;
}

// Filter bridge replies on the stream: a large installation's unused light
// metadata never has to fit in RAM. HTTP/1.0 avoids chunked stream framing.
bool request(const char *ip, const String &path, const char *method,
             const String &body, JsonDocument &out, JsonDocument &reply,
             bool authenticated = true, bool catalog = false) {
  beat();
  if (!validIp(ip) || (authenticated && !staged.username[0])) {
    fail(reply, "Select a bridge and pair first.");
    return false;
  }
  if (ESP.getMaxAllocHeap() < MIN_TLS_HEAP_BYTES) {
    fail(reply, "Device memory is low. Unplug it, reconnect, and try again.");
    return false;
  }
  WiFiClientSecure client;
  // Matches the existing LAN controller's TLS policy. See docs/SETUP.md.
  client.setInsecure();
  client.setHandshakeTimeout(5);
  HTTPClient http;
  http.useHTTP10(true);
  http.setReuse(false);
  http.setConnectTimeout(HTTP_CONNECT_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  String url = String("https://") + ip + "/api";
  if (authenticated) url += String("/") + staged.username;
  url += path;
  if (!http.begin(client, url)) {
    fail(reply, "Could not connect to the bridge.");
    return false;
  }
  if (body.length()) http.addHeader("Content-Type", "application/json");
  int status = http.sendRequest(method, body);
  if (status < 200 || status >= 300) {
    http.end();
    fail(reply, "Bridge did not answer. Check power, Wi-Fi, and its address.");
    return false;
  }
  StaticJsonDocument<768> filter;
  if (catalog || path == "/config") {
    if (catalog) {
      filter["*"]["name"] = true;
      filter["*"]["type"] = true;
      filter["*"]["lights"] = true;
    } else {
      // /config includes an arbitrarily large whitelist. We only need identity
      // to check a previously saved key, not other apps' authorizations.
      filter["bridgeid"] = true;
    }
    // Hue errors have an array root, unlike the catalog's object root.
    unsigned long waiting = millis();
    while (!client.available() && client.connected() && millis() - waiting < HTTP_TIMEOUT_MS) pauseMs(5);
    while (client.available() && isspace(client.peek())) client.read();
    if (client.peek() == '[') filter.set(true);
  } else {
    filter.set(true);
  }
  DeserializationError error = deserializeJson(out, http.getStream(),
      DeserializationOption::Filter(filter), DeserializationOption::NestingLimit(10));
  http.end();
  beat();
  if (error || out.overflowed()) {
    fail(reply, "Could not read the bridge reply (or this installation is too large).");
    return false;
  }
  JsonVariant hueError = out[0]["error"];
  if (!hueError.isNull()) {
    int type = hueError["type"] | -1;
    reply["hueError"] = type;
    if (type == 101) fail(reply, "Press the round button on the Hue Bridge, then try Pair again.");
    else if (type == 1) fail(reply, "Pairing expired or was removed. Press the bridge button and pair again.");
    else fail(reply, "The bridge rejected this request. Try again or choose an existing room.");
    return false;
  }
  return true;
}

void saveTarget(JsonDocument &cmd, JsonDocument &reply) {
  if (!wifiReady || !paired) {
    fail(reply, "Connect Wi-Fi and pair with a bridge first.");
    return;
  }
  char name[65];
  if (!copyText(cmd["name"], name, sizeof(name))) {
    fail(reply, "Give the knob a name (1–64 UTF-8 bytes).");
    return;
  }
  DynamicJsonDocument catalog(24576);
  if (!request(staged.bridgeIp, "/groups", "GET", "", catalog, reply, true, true)) return;
  if (!catalog.is<JsonObject>()) {
    fail(reply, "The bridge returned an unexpected room list.");
    return;
  }

  const char *group = cmd["group"] | "";
  if (*group) {
    if (!digits(group) || !catalog[group].is<JsonObject>() ||
        catalog[group]["lights"].size() == 0) {
      fail(reply, "That room is empty or no longer exists. Reload the list.");
      return;
    }
    strlcpy(staged.groupId, group, sizeof(staged.groupId));
  } else {
    JsonArrayConst requested = cmd["lights"].as<JsonArrayConst>();
    if (requested.size() < 1 || requested.size() > 64) {
      fail(reply, "Choose between 1 and 64 lights.");
      return;
    }
    // Validate every ID against the bridge; never trust browser-supplied paths.
    catalog.clear();
    if (!request(staged.bridgeIp, "/lights", "GET", "", catalog, reply, true, true)) return;
    StaticJsonDocument<2048> payload;
    payload["name"] = "Hue knob " + String(static_cast<uint32_t>(ESP.getEfuseMac()), HEX);
    payload["type"] = "LightGroup";
    JsonArray lights = payload.createNestedArray("lights");
    for (JsonVariantConst light : requested) {
      const char *id = light.as<const char *>();
      if (!digits(id) || !catalog[id].is<JsonObject>()) {
        fail(reply, "A selected light was removed. Reload the list and choose again.");
        return;
      }
      bool duplicate = false;
      for (JsonVariant existing : lights) if (existing.as<String>() == id) duplicate = true;
      if (!duplicate) lights.add(id);
    }
    String body;
    serializeJson(payload, body);
    // Never edit/delete a user's rooms or an earlier saved custom group.
    // Reuse an unchanged controller-created group on later setup sessions.
    catalog.clear();
    if (!request(staged.bridgeIp, "/groups", "GET", "", catalog, reply, true, true)) return;
    String ownedName = payload["name"].as<String>();
    String matching;
    for (JsonPair entry : catalog.as<JsonObject>()) {
      if (entry.value()["name"].as<String>() != ownedName ||
          entry.value()["type"].as<String>() != "LightGroup" ||
          entry.value()["lights"].size() != lights.size()) continue;
      bool same = true;
      for (JsonVariant expected : lights) {
        bool found = false;
        for (JsonVariant actual : entry.value()["lights"].as<JsonArray>())
          if (actual.as<String>() == expected.as<String>()) found = true;
        if (!found) same = false;
      }
      if (same) matching = entry.key().c_str();
    }
    if (matching.length()) {
      strlcpy(staged.groupId, matching.c_str(), sizeof(staged.groupId));
    } else if (createdSelection == body && createdGroupId.length()) {
      strlcpy(staged.groupId, createdGroupId.c_str(), sizeof(staged.groupId));
    } else {
      catalog.clear();
      if (!request(staged.bridgeIp, "/groups", "POST", body, catalog, reply)) return;
      const char *id = catalog[0]["success"]["id"] | "";
      if (!digits(id)) {
        fail(reply, "The bridge did not return a group ID. Choose an existing room instead.");
        return;
      }
      strlcpy(staged.groupId, id, sizeof(staged.groupId));
      createdGroupId = id;
      createdSelection = body;
    }
  }
  // Check the saved target is actually usable before committing credentials.
  catalog.clear();
  if (!request(staged.bridgeIp, String("/groups/") + staged.groupId, "GET", "", catalog, reply)) return;
  if (!catalog["lights"].is<JsonArray>() || catalog["lights"].size() == 0 ||
      !catalog["action"]["bri"].is<int>()) {
    fail(reply, "This selection does not support group dimming. Choose dimmable Hue lights.");
    return;
  }
  strlcpy(staged.groupName, name, sizeof(staged.groupName));
  if (!saveConnectionConfig(staged)) {
    fail(reply, "Could not save settings. Keep the device connected and try again.");
    return;
  }
  reply["saved"] = true;
  reply["restarting"] = true;
}

void handle(JsonDocument &cmd, JsonDocument &reply, SetupOwner caller, void (*closeConnection)(), SetupDiscovery discover) {
  const char *op = cmd["op"] | "";
  if (!strcmp(op, "info")) {
    reply["device"] = FIRMWARE_NAME;
    reply["firmware"] = FIRMWARE_VERSION;
    reply["configured"] = connectionConfigComplete(connectionConfig);
    reply["saved"] = connectionConfigSaved;
    reply["ssid"] = connectionConfig.ssid;
    reply["name"] = connectionConfig.groupName;
    reply["health"] = describeHealth(snapshotState().health).tag;
    reply["deviceId"] = deviceIdentity.id;
    reply["phoneActive"] = phonePortalActive();
    reply["localIp"] = WiFi.localIP().toString();
    reply["groupId"] = connectionConfig.groupId;
    reply["needsFinish"] = savedPending;
    if (savedPending) reply["savedName"] = staged.groupName;
    return;
  }
  if (!strcmp(op, "diagnostics")) { appendDiagnostics(reply); return; }
  if (active && owner != caller) {
    fail(reply, "Setup is already open on another connection. Finish or cancel it first.");
    return;
  }
  if (!strcmp(op, "begin")) {
    if (savedPending) { reply["needsFinish"] = true; return; }
    // Reconnecting a closed/reloaded page starts a fresh staging session.
    closeConnection();
    if (!active) captureSetupFault();
    owner = caller;
    staged = connectionConfig;
    active = true;
    wifiReady = false;
    paired = false;
    createdGroupId = "";
    createdSelection = "";
    setCommandStatus(caller == SetupOwner::Phone ? "Phone setup open" : "USB setup open");
    return;
  }
  if (!active) {
    fail(reply, "Setup session ended. Reconnect to start again.");
    return;
  }
  if (!strcmp(op, "finish") && caller == SetupOwner::Phone && savedPending) {
    reply["restarting"] = true;
    return;
  }
  if (savedPending) {
    fail(reply, "Your settings are already saved. Choose Finish setup to start the controller.");
    return;
  }
  if (!strcmp(op, "cancel")) {
    reply["restarting"] = true;
    return;
  }
  if (!strcmp(op, "scan")) {
    int count = WiFi.scanNetworks(false, true);
    if (count < 0) { fail(reply, "Wi-Fi search failed. Enter the network name manually."); return; }
    JsonArray networks = reply.createNestedArray("networks");
    for (int i = 0; i < count && networks.size() < 24; i++) {
      String ssid = WiFi.SSID(i);
      if (!ssid.length()) continue;
      bool duplicate = false;
      for (JsonObject existing : networks) if (existing["ssid"].as<String>() == ssid) duplicate = true;
      if (duplicate) continue;
      JsonObject network = networks.createNestedObject();
      network["ssid"] = ssid;
      network["secured"] = WiFi.encryptionType(i) != WIFI_AUTH_OPEN;
    }
    WiFi.scanDelete();
    return;
  }
  if (!strcmp(op, "wifi")) {
    ConnectionConfig candidate = staged;
    bool reuse = cmd["reusePassword"] | false;
    if (!copyText(cmd["ssid"], candidate.ssid, sizeof(candidate.ssid)) ||
        (reuse && strcmp(candidate.ssid, connectionConfig.ssid)) ||
        (!reuse && !copyText(cmd["password"], candidate.password, sizeof(candidate.password), true))) {
      fail(reply, "Check the network name (up to 32 bytes) and password (up to 64 bytes).");
      return;
    }
    if (reuse) strlcpy(candidate.password, connectionConfig.password, sizeof(candidate.password));
    wifiReady = false;
    paired = false;
    WiFi.disconnect(false, false);
    pauseMs(100);
    WiFi.begin(candidate.ssid, candidate.password);
    unsigned long started = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - started < WIFI_CONNECT_TIMEOUT_MS) pauseMs(50);
    if (WiFi.status() != WL_CONNECTED) {
      fail(reply, "Could not join Wi-Fi. Check the password, 2.4 GHz support, and router range.");
      return;
    }
    staged = candidate;
    wifiReady = true;
    reply["connected"] = true;
    return;
  }
  if (!wifiReady || WiFi.status() != WL_CONNECTED) {
    fail(reply, "Connect the controller to Wi-Fi first.");
    return;
  }
  if (!strcmp(op, "discover")) {
    char candidates[6][16];
    int count = 0;
    discover(candidates, count);
    JsonArray bridges = reply.createNestedArray("bridges");
    for (int i = 0; i < count; i++) {
      beat();
      JsonObject item = bridges.createNestedObject();
      item["ip"] = String(candidates[i]);
    }
    // Include the previous known bridge even if multicast is blocked.
    if (!count && validIp(staged.bridgeIp)) {
      bridges.createNestedObject()["ip"] = staged.bridgeIp;
    }
    return;
  }
  if (!strcmp(op, "pair")) {
    char ip[16];
    if (!copyText(cmd["ip"], ip, sizeof(ip)) || !validIp(ip)) {
      fail(reply, "Enter the bridge's IPv4 address (for example, 192.168.1.50).");
      return;
    }
    paired = false;
    // Reuse a working authorization; a new unit needs the physical link button.
    DynamicJsonDocument result(1024);
    if (staged.username[0] && request(ip, "/config", "GET", "", result, reply)) {
      if (result["bridgeid"].is<const char *>()) {
        strlcpy(staged.bridgeIp, ip, sizeof(staged.bridgeIp));
        paired = true;
        return;
      }
    }
    reply.remove("error");
    reply.remove("hueError");
    reply["ok"] = true;
    result.clear();
    if (!request(ip, "", "POST", "{\"devicetype\":\"hue_light_control#esp32\"}", result, reply, false)) return;
    if (!copyText(result[0]["success"]["username"], staged.username, sizeof(staged.username))) {
      fail(reply, "Bridge pairing did not finish. Press its round button and try again.");
      return;
    }
    strlcpy(staged.bridgeIp, ip, sizeof(staged.bridgeIp));
    paired = true;
    return;
  }
  if (!paired) {
    fail(reply, "Pair with the Hue Bridge first.");
    return;
  }
  if (!strcmp(op, "targets")) {
    DynamicJsonDocument catalog(24576);
    if (!request(staged.bridgeIp, "/groups", "GET", "", catalog, reply, true, true)) return;
    if (!catalog.is<JsonObject>()) {
      fail(reply, "The bridge returned an unexpected room list.");
      return;
    }
    JsonArray groups = reply.createNestedArray("groups");
    for (JsonPair entry : catalog.as<JsonObject>()) {
      String type = entry.value()["type"] | "";
      if (type != "Room" && type != "Zone") continue;
      JsonObject group = groups.createNestedObject();
      // A const char* would borrow catalog storage, which is cleared below.
      group["id"] = String(entry.key().c_str());
      group["name"] = entry.value()["name"];
      group["type"] = type;
      group["lights"] = entry.value()["lights"];
    }
    catalog.clear();
    if (!request(staged.bridgeIp, "/lights", "GET", "", catalog, reply, true, true)) return;
    if (!catalog.is<JsonObject>()) {
      fail(reply, "The bridge returned an unexpected light list.");
      return;
    }
    JsonArray lights = reply.createNestedArray("lights");
    for (JsonPair entry : catalog.as<JsonObject>()) {
      JsonObject light = lights.createNestedObject();
      light["id"] = String(entry.key().c_str());
      light["name"] = entry.value()["name"];
    }
    return;
  }
  if (!strcmp(op, "save")) {
    saveTarget(cmd, reply);
    return;
  }
  fail(reply, "Unknown setup command. Update the setup page and firmware together.");
}
} // namespace


void executeProvisioning(JsonDocument &cmd, JsonDocument &reply, SetupOwner caller,
                         void (*closeConnection)(), SetupDiscovery discover) {
  reply["v"] = 1;
  reply["id"] = cmd["id"] | 0;
  reply["ok"] = true;
  if (cmd["v"] != 1 || !cmd["id"].is<uint32_t>()) {
    fail(reply, "Unsupported or incomplete setup request.");
    return;
  }
  const char *op = cmd["op"] | "";
  if (strcmp(op, "info") && strcmp(op, "diagnostics")) lastRequestAt = millis();
  handle(cmd, reply, caller, closeConnection, discover);
  if (caller == SetupOwner::Phone && !strcmp(op, "save") && reply["ok"] == true && reply["saved"] == true) {
    // Keep iPhone's captive window alive until the user has read the success
    // page. USB retains its original save-and-restart protocol.
    savedPending = true;
    reply.remove("restarting");
    reply["needsFinish"] = true;
  }
}

bool provisioningActive() { return active || restartAt != 0; }
SetupOwner provisioningOwner() { return owner; }
bool provisioningSavedPending() { return savedPending; }
void endProvisioning() {
  active = false;
  owner = SetupOwner::None;
  staged = ConnectionConfig{};
  wifiReady = paired = false;
  savedPending = false;
}
void scheduleSetupRestart() { restartAt = millis() + 1800; }
void pollProvisioningLifecycle() {
  if (restartAt && static_cast<long>(millis() - restartAt) >= 0) ESP.restart();
  if (!active || restartAt || millis() - lastRequestAt < SESSION_IDLE_MS) return;
  bool phone = owner == SetupOwner::Phone;
  bool mustRestart = savedPending || connectionConfigComplete(connectionConfig) || !phone;
  endProvisioning();
  if (phone) stopPhonePortal(true);
  if (mustRestart) scheduleSetupRestart();
}
