#pragma once

#include <Arduino.h>

// Loaded once before either core starts. Setup saves a replacement and reboots;
// the normal UI/network code only ever reads this instance.
struct ConnectionConfig {
  uint32_t version = 1;
  char ssid[33] = "";
  char password[65] = "";
  char bridgeIp[16] = "";
  char username[65] = "";
  char groupId[8] = "";
  char groupName[65] = "Hue Lights";
};

extern ConnectionConfig connectionConfig;
extern bool connectionConfigSaved;

void loadConnectionConfig();
bool connectionConfigComplete(const ConnectionConfig &config);
bool saveConnectionConfig(const ConnectionConfig &config);
