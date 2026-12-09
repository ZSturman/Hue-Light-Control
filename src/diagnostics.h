#pragma once

#include <ArduinoJson.h>
#include "app_state.h"

void captureSetupFault();
SharedState setupFaultSnapshot();
String diagnosticCode(const SharedState &state);
void appendDiagnostics(JsonDocument &reply);
