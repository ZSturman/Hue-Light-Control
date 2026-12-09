/* Same categorical payload and CRC as src/help_code.h. No identifiers/secrets. */
(function(root) {
  "use strict";
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const faults = [
    ["Starting up", "Wait a moment for the controller to finish starting."],
    ["Setup needed", "Scan the Connect QR on the device, join its Wi-Fi, and open http://192.168.4.1. Enter home Wi-Fi, pair Hue, then choose your lights."],
    ["Joining Wi-Fi", "Wait up to 15 seconds. Use a 2.4 GHz network that can reach your Hue Bridge."],
    ["Wi-Fi not found", "Check the exact network name, enable 2.4 GHz, and move the controller closer to the router. Use Phone setup & help to change Wi-Fi."],
    ["Wi-Fi login rejected", "Check the saved password. Use WPA2 or a compatible mixed mode. Guest networks, captive portals, and enterprise Wi-Fi are not supported."],
    ["Wi-Fi connection lost", "Check router power and signal. The controller retries automatically. Use phone setup if the network name or password changed."],
    ["Router did not give an address", "Check the router's DHCP service. Restart the router if necessary; avoid isolated guest networks."],
    ["Hue Bridge unreachable", "Check bridge power and Ethernet, then run Test & fix. Confirm the controller and bridge can communicate on your home network."],
    ["Hue authorization rejected", "Open phone setup, press the round button on the Hue Bridge, and pair again."],
    ["Saved room or group missing", "The selected Hue group may have been removed. Open phone setup and choose your rooms or lights again."],
    ["Hue Bridge busy", "Wait a little. The controller backs off automatically; avoid running other high-frequency lighting tools."],
    ["Unexpected bridge reply", "Run Test & fix. If it persists, note the firmware, HTTP code, and Hue error shown below when reporting the issue."],
    ["Device memory low", "Cancel setup and restart the controller. If it recurs, report the firmware version and when it happens."],
    ["Connected", "No connection fault is recorded. If the knob or OLED has a problem, use the hardware tests in More settings."],
  ];
  // The enum currently has 14 values (Booting through Ok). Tests enforce this.
  function crc(bytes) {
    let result = 0;
    for (const byte of bytes) {
      result ^= byte;
      for (let bit = 0; bit < 8; bit++) result = ((result & 128) ? (result << 1) ^ 7 : result << 1) & 255;
    }
    return result;
  }
  function encode({health, wifi=0, hue=0, http=0, major=2, minor=4, patch=0}) {
    if (!Number.isInteger(health) || health < 0 || health >= faults.length) throw new Error("Unknown health category");
    const bytes = [32 | health, wifi & 255, hue & 255, (http >> 8) & 255, http & 255, major & 255, minor & 255, patch & 255];
    bytes.push(crc(bytes));
    let buffer = 0, bits = 0, text = "";
    for (const byte of bytes) {
      buffer = (buffer << 8) | byte; bits += 8;
      while (bits >= 5) { bits -= 5; text += alphabet[(buffer >>> bits) & 31]; }
    }
    if (bits) text += alphabet[(buffer << (5-bits)) & 31];
    return "H1-" + text.match(/.{1,5}/g).join("-");
  }
  function decode(value) {
    if (typeof value !== "string" || value.length > 64) throw new Error("Enter the H1 help code shown on the controller.");
    const text = value.toUpperCase().replace(/[\s-]/g, "").replace(/O/g,"0").replace(/[IL]/g,"1");
    if (!/^H1[0-9A-HJKMNP-TV-Z]{15}$/.test(text)) throw new Error("Check the help code. It starts with H1 and has three groups of five characters.");
    const bytes = []; let buffer = 0, bits = 0;
    for (const char of text.slice(2)) {
      buffer = (buffer << 5) | alphabet.indexOf(char); bits += 5;
      if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255); }
    }
    if ((buffer & 7) || bytes.length !== 9 || (bytes[0] >> 5) !== 1 || crc(bytes.slice(0,8)) !== bytes[8]) throw new Error("That help code has a typing error. Scan the error QR or enter it again.");
    const health = bytes[0] & 31;
    if (health >= faults.length) throw new Error("This error needs a newer help page. Check for firmware/support updates.");
    const http = (bytes[3] << 8) | bytes[4];
    return {code:encode({health,wifi:bytes[1],hue:bytes[2],http,major:bytes[5],minor:bytes[6],patch:bytes[7]}), health,
      wifi:bytes[1], hue:bytes[2], http:http >= 32768 ? http - 65536 : http,
      firmware:`${bytes[5]}.${bytes[6]}.${bytes[7]}`, title:faults[health][0], advice:faults[health][1]};
  }
  const api = {encode, decode, faults};
  root.HueHelp = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
