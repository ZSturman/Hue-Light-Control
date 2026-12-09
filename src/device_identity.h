#pragma once

#include <Arduino.h>

struct DeviceIdentity {
  uint32_t version = 1;
  char id[11] = "";
  char password[15] = ""; // XXXX-XXXX-XXXX, independently random
};

extern DeviceIdentity deviceIdentity;
bool loadDeviceIdentity();
String setupNetworkName();
String setupWifiQr();
const char *publicHelpUrl();
bool publicHelpPublished();
