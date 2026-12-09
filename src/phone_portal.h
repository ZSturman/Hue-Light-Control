#pragma once

#include "provisioning.h"

struct PhoneSetupStatus {
  bool active;
  bool timedOut;
  char network[16];
};

// Called by the UI on core 1; starts networking only when serviced on core 0.
void requestPhoneSetup();
void requestPhoneSetupStop();
PhoneSetupStatus phoneSetupStatus();
bool phonePortalActive();
void pollPhonePortal(void (*closeConnection)(), SetupDiscovery discover);
void pumpPhonePortal();
void stopPhonePortal(bool timedOut = false);
