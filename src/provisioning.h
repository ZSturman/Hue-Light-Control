#pragma once
#include <ArduinoJson.h>

using SetupDiscovery = void (*)(char candidates[][16], int &count);
enum class SetupOwner : uint8_t { None, Usb, Phone };

void executeProvisioning(JsonDocument &cmd, JsonDocument &reply, SetupOwner caller,
                         void (*closeConnection)(), SetupDiscovery discover);
bool provisioningActive();
SetupOwner provisioningOwner();
bool provisioningSavedPending();
void endProvisioning();
void scheduleSetupRestart();
void pollProvisioningLifecycle();
