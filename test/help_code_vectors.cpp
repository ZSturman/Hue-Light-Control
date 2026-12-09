#include <iostream>
#include "help_code.h"

int main() {
  const int16_t responses[] = {-100, -1, 0, 200, 403, 503};
  for (uint8_t health = 0; health < 14; health++) {
    for (int16_t http : responses) {
      char code[21];
      encodeHelpCode(health, 202, 101, http, 2, 4, 0, code);
      std::cout << unsigned(health) << ' ' << http << ' ' << code << '\n';
    }
  }
}
