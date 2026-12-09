#include "connection_config.h"

#include <Preferences.h>

#include "config.h"

ConnectionConfig connectionConfig;
bool connectionConfigSaved = false;

static bool terminated(const char *value, size_t size) {
  return memchr(value, '\0', size) != nullptr;
}

bool connectionConfigComplete(const ConnectionConfig &c) {
  return c.version == 1 && terminated(c.ssid, sizeof(c.ssid)) && c.ssid[0] &&
         terminated(c.password, sizeof(c.password)) &&
         terminated(c.bridgeIp, sizeof(c.bridgeIp)) &&
         terminated(c.username, sizeof(c.username)) && c.username[0] &&
         terminated(c.groupId, sizeof(c.groupId)) && c.groupId[0] &&
         terminated(c.groupName, sizeof(c.groupName));
}

void loadConnectionConfig() {
  // Existing personal builds keep working without reconfiguration.
  strlcpy(connectionConfig.ssid, WIFI_SSID, sizeof(connectionConfig.ssid));
  strlcpy(connectionConfig.password, WIFI_PASSWORD, sizeof(connectionConfig.password));
  strlcpy(connectionConfig.bridgeIp, HUE_BRIDGE_IP, sizeof(connectionConfig.bridgeIp));
  strlcpy(connectionConfig.username, HUE_USERNAME, sizeof(connectionConfig.username));
  strlcpy(connectionConfig.groupId, HUE_GROUP_ID, sizeof(connectionConfig.groupId));
  strlcpy(connectionConfig.groupName, HUE_GROUP_NAME, sizeof(connectionConfig.groupName));

  Preferences prefs;
  if (!prefs.begin("huectl", true)) return;
  ConnectionConfig saved{};
  if (prefs.getBytesLength("connection") == sizeof(saved) &&
      prefs.getBytes("connection", &saved, sizeof(saved)) == sizeof(saved) &&
      connectionConfigComplete(saved)) {
    connectionConfig = saved;
    connectionConfigSaved = true;
  }
  prefs.end();
}

bool saveConnectionConfig(const ConnectionConfig &config) {
  if (!connectionConfigComplete(config)) return false;
  Preferences prefs;
  if (!prefs.begin("huectl", false)) return false;
  // Drop the old bridge cache first. A power loss here leaves the old config
  // usable through discovery. Credentials/target are one atomic NVS blob.
  if (prefs.isKey("bridgeIp") && !prefs.remove("bridgeIp")) {
    prefs.end();
    return false;
  }
  bool ok = prefs.putBytes("connection", &config, sizeof(config)) == sizeof(config);
  prefs.end();
  return ok;
}
