#pragma once

// Called exclusively by the network task. Returns true while provisioning owns
// networking. No setup I/O is added to the encoder/OLED loop.
#include "provisioning.h"
bool pollSetupSerial(void (*closeConnection)(), SetupDiscovery discover);
