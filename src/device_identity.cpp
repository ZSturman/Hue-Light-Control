#include "device_identity.h"

#include <Preferences.h>
#include <esp_system.h>

#include "generated/setup_assets.h"

DeviceIdentity deviceIdentity;
static const char *ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

static bool valid(const DeviceIdentity &identity) {
  if (identity.version != 1 || identity.id[10] || identity.password[14]) return false;
  for (int i = 0; i < 10; i++)
    if (!identity.id[i] || !strchr(ALPHABET, identity.id[i])) return false;
  for (int i = 0; i < 14; i++) {
    if (i == 4 || i == 9) { if (identity.password[i] != '-') return false; }
    else if (!identity.password[i] || !strchr(ALPHABET, identity.password[i])) return false;
  }
  return true;
}

bool loadDeviceIdentity() {
  Preferences prefs;
  if (!prefs.begin("hueidentity", false)) return false;
  if (prefs.getBytesLength("identity") == sizeof(deviceIdentity) &&
      prefs.getBytes("identity", &deviceIdentity, sizeof(deviceIdentity)) == sizeof(deviceIdentity) &&
      valid(deviceIdentity)) {
    prefs.end();
    return true;
  }
  // Never silently replace a corrupt identity: that would invalidate its label.
  if (prefs.isKey("identity")) { prefs.end(); return false; }
  uint8_t random[22];
  esp_fill_random(random, sizeof(random));
  deviceIdentity = DeviceIdentity{};
  for (int i = 0; i < 10; i++) deviceIdentity.id[i] = ALPHABET[random[i] & 31];
  for (int i = 0, j = 10; i < 14; i++)
    deviceIdentity.password[i] = (i == 4 || i == 9) ? '-' : ALPHABET[random[j++] & 31];
  bool saved = prefs.putBytes("identity", &deviceIdentity, sizeof(deviceIdentity)) == sizeof(deviceIdentity);
  prefs.end();
  if (!saved) deviceIdentity = DeviceIdentity{};
  return saved;
}

String setupNetworkName() { return String("Hue-") + deviceIdentity.id; }
String setupWifiQr() { return "WIFI:T:WPA;S:" + setupNetworkName() + ";P:" + deviceIdentity.password + ";;"; }
const char *publicHelpUrl() { return PUBLIC_HELP_URL; }
bool publicHelpPublished() { return PUBLIC_HELP_PUBLISHED; }
