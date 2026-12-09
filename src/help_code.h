#pragma once

#include <stdint.h>
#include <stddef.h>

// Deliberately platform-independent so the exact firmware codec is host-tested.
// Only categorical fault data and the firmware version can enter this format.
inline uint8_t helpCrc(const uint8_t *bytes, size_t size) {
  uint8_t crc = 0;
  for (size_t i = 0; i < size; i++) {
    crc ^= bytes[i];
    for (int bit = 0; bit < 8; bit++) crc = (crc & 0x80) ? (crc << 1) ^ 7 : crc << 1;
  }
  return crc;
}

inline void encodeHelpCode(uint8_t health, uint8_t wifi, uint8_t hue, int16_t http,
                           uint8_t major, uint8_t minor, uint8_t patch, char out[21]) {
  const char *alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  uint8_t bytes[9] = {static_cast<uint8_t>(0x20 | (health & 31)), wifi, hue,
                    static_cast<uint8_t>(static_cast<uint16_t>(http) >> 8),
                    static_cast<uint8_t>(http), major, minor, patch, 0};
  bytes[8] = helpCrc(bytes, 8);
  out[0] = 'H'; out[1] = '1'; out[2] = '-';
  uint32_t buffer = 0;
  int bits = 0, offset = 3, chars = 0;
  for (uint8_t byte : bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      if (chars && chars % 5 == 0) out[offset++] = '-';
      bits -= 5;
      out[offset++] = alphabet[(buffer >> bits) & 31];
      chars++;
    }
  }
  if (bits) out[offset++] = alphabet[(buffer << (5 - bits)) & 31];
  out[offset] = '\0';
}
