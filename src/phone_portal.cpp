#include "phone_portal.h"

#include <DNSServer.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_system.h>
#include <mbedtls/sha256.h>
#include <memory>

#include "app_state.h"
#include "connection_config.h"
#include "device_identity.h"
#include "diagnostics.h"
#include "generated/setup_assets.h"

namespace {
WebServer server(80);
DNSServer dns;
bool requested = false;
bool stopRequested = false;
bool active = false;
bool timedOut = false;
bool autoStartChecked = false;
bool configuredHandlers = false;
bool pumping = false;
char token[33] = "";
std::unique_ptr<DynamicJsonDocument> jobCommand;
std::unique_ptr<DynamicJsonDocument> jobReply;
String submittedDigest;
uint32_t jobId = 0;
bool queued = false;
bool running = false;
bool ready = false;

String digest(const String &body) {
  uint8_t hash[32];
  mbedtls_sha256_ret(reinterpret_cast<const uint8_t *>(body.c_str()), body.length(), hash, 0);
  char text[65];
  for (int i = 0; i < 32; i++) snprintf(text + i*2, 3, "%02x", hash[i]);
  return String(text);
}

void json(int status, const JsonDocument &doc) {
  String body;
  serializeJson(doc, body);
  server.sendHeader("Cache-Control", "no-store");
  server.sendHeader("X-Content-Type-Options", "nosniff");
  server.sendHeader("Referrer-Policy", "no-referrer");
  server.send(status, "application/json", body);
}
void error(int status, const char *message) {
  StaticJsonDocument<256> doc;
  doc["ok"] = false; doc["error"] = message;
  json(status, doc);
}
bool onSetupInterface() {
  // Binding via localIP is important: the server also has a STA address during
  // setup. Home-LAN clients must never reach configuration or device secrets.
  IPAddress remote = server.client().remoteIP();
  String host = server.hostHeader();
  return active && server.client().localIP() == IPAddress(192,168,4,1) &&
         remote[0] == 192 && remote[1] == 168 && remote[2] == 4 &&
         (host == "192.168.4.1" || host == "192.168.4.1:80");
}
bool authorize() {
  if (!onSetupInterface()) { error(403, "Open this page on the controller's setup Wi-Fi."); return false; }
  if (server.header("X-Hue-Setup") != token) { error(403, "Setup session expired. Reload the controller page."); return false; }
  String origin = server.header("Origin");
  if (origin.length() && origin != "http://192.168.4.1") {
    error(403, "Only the local setup page may configure this controller."); return false;
  }
  return true;
}
void accepted() {
  StaticJsonDocument<128> doc;
  doc["ok"] = true; doc["job"] = jobId;
  json(202, doc);
}
void configureHandlers() {
  if (configuredHandlers) return;
  configuredHandlers = true;
  const char *headers[] = {"X-Hue-Setup", "Origin", "Content-Type"};
  server.collectHeaders(headers, 3);
  server.on("/api/session", HTTP_GET, [] {
    if (!onSetupInterface()) { error(403, "Join the controller's setup Wi-Fi first."); return; }
    StaticJsonDocument<512> doc;
    doc["ok"] = true; doc["token"] = token;
    doc["deviceId"] = deviceIdentity.id;
    doc["helpUrl"] = publicHelpUrl();
    doc["helpPublished"] = publicHelpPublished();
    json(200, doc);
  });
  server.on("/api/diagnostics", HTTP_GET, [] {
    if (!authorize()) return;
    StaticJsonDocument<2048> doc;
    doc["ok"] = true;
    appendDiagnostics(doc);
    json(200, doc);
  });
  server.on("/api/setup", HTTP_POST, [] {
    if (!authorize()) return;
    if (server.header("Content-Type") != "application/json") { error(415, "Use JSON setup commands."); return; }
    String body = server.arg("plain");
    if (body.length() > 2048 || !body.length()) { error(413, "Setup request is too large or empty."); return; }
    String fingerprint = digest(body);
    if (fingerprint == submittedDigest && jobId) { accepted(); return; }
    if (queued || running) { error(409, "The controller is still working. Wait for it to finish."); return; }
    jobCommand.reset(new DynamicJsonDocument(4096));
    auto parse = deserializeJson(*jobCommand, body, DeserializationOption::NestingLimit(6));
    const char *op = (*jobCommand)["op"] | "";
    const char *allowed[] = {"info", "begin", "scan", "wifi", "discover", "pair", "targets", "save", "finish", "cancel", "diagnostics"};
    bool known = false;
    for (const char *value : allowed) if (!strcmp(value, op)) known = true;
    if (parse || !known || (*jobCommand)["v"] != 1 || !(*jobCommand)["id"].is<uint32_t>()) {
      jobCommand.reset(); error(400, "Unsupported or incomplete setup command."); return;
    }
    submittedDigest = fingerprint;
    jobReply.reset(new DynamicJsonDocument(24576));
    if (!jobReply->capacity() || !jobCommand->capacity()) {
      jobReply.reset(); jobCommand.reset(); error(503, "Device memory is low. Restart and try again."); return;
    }
    jobId++; if (!jobId) jobId++;
    queued = true; ready = false;
    accepted(); // The network job runs after this request handler returns.
  });
  server.on("/api/jobs", HTTP_GET, [] {
    if (!authorize()) return;
    String id = server.arg("id");
    if (!jobId || id != String(jobId)) { error(404, "Setup result expired. Reconnect to start again."); return; }
    if (ready && jobReply) { json(200, *jobReply); return; }
    accepted();
  });
  server.onNotFound([] {
    // Captive-portal probes navigate to a canonical local origin. No external
    // HTTPS interception, fake certificates, broad CORS, or internet proxying.
    if (!onSetupInterface()) {
      if (active && server.client().localIP() == IPAddress(192,168,4,1) && server.method() == HTTP_GET) {
        server.sendHeader("Location", "http://192.168.4.1/"); server.send(302, "text/plain", "Open controller setup");
      } else error(403, "Setup is available only on the controller's setup network.");
      return;
    }
    if (server.method() != HTTP_GET) { error(405, "Method not allowed."); return; }
    for (const auto &asset : SETUP_ASSETS) {
      if (server.uri() != asset.path) continue;
      server.sendHeader("Content-Encoding", "gzip");
      server.sendHeader("Cache-Control", "no-store");
      server.sendHeader("Referrer-Policy", "no-referrer");
      server.sendHeader("X-Content-Type-Options", "nosniff");
      server.sendHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
      server.send_P(200, asset.mime, reinterpret_cast<const char *>(asset.bytes), asset.size);
      return;
    }
    if (server.uri().startsWith("/api/")) { error(404, "Unknown setup endpoint."); return; }
    server.sendHeader("Location", "http://192.168.4.1/"); server.send(302, "text/plain", "Open controller setup");
  });
}
void start(void (*closeConnection)(), SetupDiscovery discover) {
  if (active || provisioningOwner() == SetupOwner::Usb) return;
  if (!deviceIdentity.id[0]) { setCommandStatus("Identity unavailable"); return; }
  closeConnection();
  captureSetupFault();
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAPConfig(IPAddress(192,168,4,1), IPAddress(192,168,4,1), IPAddress(255,255,255,0));
  if (!WiFi.softAP(setupNetworkName().c_str(), deviceIdentity.password, 1, 0, 1)) {
    setCommandStatus("Setup Wi-Fi failed"); return;
  }
  uint8_t random[16]; esp_fill_random(random, sizeof(random));
  for (int i = 0; i < 16; i++) snprintf(token + i*2, 3, "%02x", random[i]);
  {
    StateLock lock;
    active = true; timedOut = false;
  }
  configureHandlers();
  dns.start(53, "*", IPAddress(192,168,4,1));
  server.begin();
  StaticJsonDocument<128> cmd, reply;
  cmd["v"] = 1; cmd["id"] = 0; cmd["op"] = "begin";
  executeProvisioning(cmd, reply, SetupOwner::Phone, closeConnection, discover);
}
}

void requestPhoneSetup() { StateLock lock; requested = true; }
void requestPhoneSetupStop() { StateLock lock; stopRequested = true; }
PhoneSetupStatus phoneSetupStatus() {
  PhoneSetupStatus status{};
  StateLock lock;
  status.active = active; status.timedOut = timedOut;
  snprintf(status.network, sizeof(status.network), "Hue-%s", deviceIdentity.id);
  return status;
}
bool phonePortalActive() { StateLock lock; return active; }

void stopPhonePortal(bool expired) {
  if (!active) return;
  dns.stop(); server.stop(); WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  token[0] = '\0';
  queued = running = ready = false;
  submittedDigest = ""; jobCommand.reset(); jobReply.reset();
  { StateLock lock; active = false; timedOut = expired; }
}

void pumpPhonePortal() {
  if (!active || pumping) return;
  pumping = true;
  dns.processNextRequest(); server.handleClient();
  pumping = false;
}

void pollPhonePortal(void (*closeConnection)(), SetupDiscovery discover) {
  bool open = false;
  bool close = false;
  {
    StateLock lock;
    open = requested; requested = false;
    close = stopRequested; stopRequested = false;
  }
  if (close && active) {
    bool mustRestart = connectionConfigComplete(connectionConfig) || provisioningSavedPending();
    endProvisioning(); stopPhonePortal();
    if (mustRestart) scheduleSetupRestart();
  }
  if (!autoStartChecked) {
    autoStartChecked = true;
    if (!connectionConfigComplete(connectionConfig)) open = true;
  }
  if (open) start(closeConnection, discover);
  pumpPhonePortal();
  if (active && queued && jobCommand && jobReply) {
    queued = false; running = true;
    executeProvisioning(*jobCommand, *jobReply, SetupOwner::Phone, closeConnection, discover);
    if (jobReply->overflowed()) {
      uint32_t id = (*jobCommand)["id"];
      jobReply->clear(); (*jobReply)["v"] = 1; (*jobReply)["id"] = id; (*jobReply)["ok"] = false;
      (*jobReply)["error"] = "This bridge has too many resources for this setup version.";
    }
    running = false; ready = true;
    if ((*jobReply)["ok"] == true && (*jobReply)["restarting"] == true) scheduleSetupRestart();
    // Wi-Fi passwords should not remain in the job request/result cache.
    jobCommand.reset();
  }
}
