# Hue Light Control

A physical Philips Hue controller built with an ESP32, rotary encoder, and OLED display.

**Status: Working hardware prototype · Phone and USB setup · ESP32 / PlatformIO**

**[Install the firmware from your browser](https://zsturman.github.io/Hue-Light-Control/)** (desktop Chrome or Edge) · [Setup and error-code help](https://hue-light-control.pages.dev/) · [Firmware releases](https://github.com/ZSturman/Hue-Light-Control/releases)

![Hue Light Control technical illustration](docs/images/hero.png)

*Technical illustration of the documented components; the screen and component arrangement are illustrative.*

A physical dimmer for your choice of Philips Hue rooms, zones, or individual lights, built from an ESP32, a rotary encoder with a push button, and a 128×64 SSD1306 OLED. Lighting commands travel directly to your Hue bridge over the local network. Bridge discovery uses mDNS first and can fall back to Philips' internet discovery service.

[Source and setup](https://github.com/ZSturman/Hue-Light-Control) · [Portfolio](https://zacharysturman.com/projects/hue-light-control) · [Project in Notion](https://app.notion.com/p/3f5aec944d3c811699d5c9752bb4af87) · [Portfolio assets and validation](docs/PORTFOLIO.md)

## Why it exists

Everyday room lighting benefits from a control you can find by touch. This controller makes brightness and on/off available on one knob, with an OLED that explains the current state and any connection problems. Firmware keeps physical input and rendering separate from network requests, and includes diagnostics and recovery on the device itself.

## Features

- Phone setup: scan the Connect Wi-Fi QR, enter home Wi-Fi, pair Hue, and choose rooms/lights.
- Offline device diagnostics and a free public help page with error-code troubleshooting.
- Computer/USB setup remains available as a fallback.
- Saved device configuration; no credential editing or firmware rebuild needed by owners.
- Turn to dim, tap to switch, and hold to enter settings.
- Responsive input and display loop with a separate network task.
- Local HTTPS lighting control, reused connections, and paced brightness updates.
- On-device health, encoder, I2C, screen, and connection diagnostics.
- Wi-Fi reconnects, bridge rediscovery, persistent settings, and watchdog recovery.

## Demo flow

With the controller configured and connected, tap to turn the room on, turn the knob to adjust brightness, then hold for two seconds and release to inspect **Status & help**. Return to the main screen and tap to turn it off. Physical operation is reported complete by the builder; see the validation record for checks performed during portfolio packaging.

| Action | What it does |
| --- | --- |
| **Turn** | Brightness up / down |
| **Tap** | Room on / off |
| **Hold 2 s, then let go** | Open **Settings** |
| **Hold 6 s, then let go** | Restart the device |
| **Hold while plugging in** | Boot straight into Settings (recovery) |

Holding for more than about a second switches the screen to a countdown that always says what letting go will do: *cancel*, then *Settings*, then *Restart*. Turning the knob while holding cancels.

The header's right corner shows `OK` when everything works. If something is wrong it shows a short tag (`WIFI`, `HUE`, `AUTH`, …), and the bottom line alternates between the exact problem and *"Hold 2s for help"*.

---

## Hardware

![Documented wiring and lighting architecture](docs/images/wiring.png)

| Part | ESP32 pin |
| --- | --- |
| OLED SDA | GPIO 23 |
| OLED SCL | GPIO 18 |
| OLED VCC / GND | 3V3 / GND |
| Encoder button (SW) | GPIO 19 |
| Encoder CLK (A) | GPIO 21 |
| Encoder DT (B) | GPIO 22 |
| Encoder + / GND | 3V3 / GND |

All encoder pins use the ESP32's internal pull-ups. Pins are defined in [`include/config.h`](include/config.h).

**Adding hardware:** GPIO 23/18 are the I2C bus. Extra I2C sensors can share those two wires (use **Settings → I2C scan** to confirm they're seen). Avoid GPIO 0, 2, 5, 12 and 15 for buttons; they are boot-strapping pins and can stop the board from booting if they are held at the wrong level. More peripherals means more current, so see *Power* below.

## Quick start

**Already flashed with 2.4.3+?** Plug into wall power and scan the single **Setup** QR. It opens your device’s guided page. Enter the setup code printed on the device, follow the instructions to join its `Hue-…` Wi-Fi, then tap **I’ve joined — Continue**. Choose home Wi-Fi, pair Hue, select lights, Save, and Start controller. No second setup QR or app installation is required.

**Public setup/help:** [hue-light-control.pages.dev](https://hue-light-control.pages.dev/) includes QR/manual connection instructions, typed H1 error help, and the [USB fallback](https://hue-light-control.pages.dev/usb/). The device-specific **Setup** QR opens guided onboarding with its ID prefilled; the separate **Help** QR opens troubleshooting. The public site cannot silently connect or locate a unit from its ID.

For later changes, hold the knob two seconds and choose **Phone setup & help**. The screen shows its network/password and QR views. The local page preserves the original fault and shows live diagnostics without uploading them.

For the optional desktop USB preview in this checkout:

```sh
python3 scripts/serve_setup.py
```

Open the printed localhost URL in desktop Chrome/Edge. See the [owner’s setup guide and booklet steps](docs/SETUP.md), including iPhone captive-page behavior and manual fallbacks. Preflashed units use a private per-device Setup label; [the build guide explains label generation](docs/BUILD.md#device-labels-and-booklets).

**Building your own?** Follow the [parts, wiring, flashing, and verification guide](docs/BUILD.md). After installing PlatformIO:

```sh
pio run -e esp32dev-setup -t upload
```

The generic build excludes `.env`, even if one exists on the builder's computer. Existing personal builds can continue using `.env` with `pio run -e esp32dev -t upload`; [advanced configuration](docs/BUILD.md#optional-advanced-configuration) explains this fallback. USB-saved configuration takes priority.

### Requirements and selection behavior

- Classic ESP32 development board, encoder, SSD1306 OLED, USB data cable, and stable USB power.
- A Hue Bridge with working dimmable lights and a reachable 2.4 GHz Wi-Fi network. Bluetooth-only bulbs, multiple bridges, captive portals, and enterprise Wi-Fi are unsupported.
- iPhone/Android browser for phone setup, with confirmation to join the controller’s temporary Wi-Fi. Desktop Chrome/Edge and a USB driver may be needed for the optional USB fallback.
- One selected room/zone uses its existing Hue group. Multiple rooms or individual lights use a separate group containing a deduplicated snapshot of up to 64 lights. Existing rooms are preserved. Rerun setup after changing membership in a combined selection.

**Enclosures:** 3D-printable breadboard and perfboard cases are coming after the hardware is soldered and the cases are designed. No case model is available yet.

**Power:** USB wall power is supported. USB-C depends on the chosen board's connector. Battery power/charging and a battery-friendly design are future work; this firmware currently keeps Wi-Fi active for responsive control.

---

## Settings screen

Hold the button for 2 seconds and let go. Inside Settings: **turn** to move, **press** to select, **hold 1 s** to go back. Settings closes itself after 2 minutes idle.

The layout is built for the common two-colour 0.96" OLED: titles stay inside the yellow top band (rows 0–15) and everything else sits in the blue area below it.

### Main menu

| Item | Use it for |
| --- | --- |
| **Status & help** | 4 pages (turn to flip): *Health* (what's wrong and how to fix it), *Wi-Fi* (signal, IP, last disconnect reason), *Bridge* (IP in use, last HTTP code, Hue error text, last success), *Device* (uptime, boots, last reset reason, memory) |
| **Phone setup & help** | Starts the private setup hotspot. Turn/tap through network details, Connect QR, and error QR; hold one second to exit. Local diagnostics capture the original issue before setup changes connectivity. |
| **Test & fix** | Checks Config, Wi-Fi (incl. signal), Bridge, Hue (API key + room) and Memory, showing PASS/WARN/FAIL. It also *fixes* what it can: reconnects Wi-Fi if it's down and searches for the bridge if it moved. Turn to highlight a line and see its full detail in the title |
| **More settings** | Opens the second menu below |
| **Exit** | Back to the light control screen |

### More settings

| Item | Use it for |
| --- | --- |
| **Flash lights** | Blinks the room once to prove the whole chain works |
| **Reconnect Wi-Fi** | Fully power-cycles the Wi-Fi radio and reconnects |
| **Find bridge** | Searches via mDNS, then Philips' discovery service; switches to the bridge's new IP if it moved |
| **Knob test** | Live encoder position, presses, raw pin levels and a bad-step counter (flags noisy wiring) |
| **I2C scan** | Lists every device on the I2C bus |
| **Screen test** | Full white / checkerboards / outline, for dead pixels |
| **Screen off** | Sleep timeout: 15 s, 30 s, 1 m, 5 m, Never |
| **Contrast** | OLED contrast: Low / Med / High |
| **Flip screen** | Rotate 180° for upside-down mounting (note: this also moves the yellow band to the bottom) |
| **Restart** | Press twice to confirm |
| **Factory reset** | Press twice to confirm. Clears USB configuration, display settings, and cached bridge IP. Generic builds return to setup; personal builds fall back to compiled `.env` defaults |
| **< Back** | Back to the main menu |

Wi-Fi/Hue configuration, display settings, and a discovered bridge IP are saved to flash and survive power cuts. Resetting the controller does not revoke its Hue key or delete custom groups from the bridge.

---

## Error codes

| Header | Footer message | Likely cause | What to do |
| --- | --- | --- | --- |
| `WIFI` | Joining Wi-Fi... | Router still booting | Wait. The device retries with backoff |
| `WIFI` | Wi-Fi not found | SSID wrong, out of range, or 5 GHz only | Rerun phone setup; make sure 2.4 GHz is on |
| `WIFI` | Wi-Fi rejected login | Wrong password, WPA3-only router, or very weak signal | Check the password in phone setup; use compatible WPA2/mixed mode |
| `WIFI` | Wi-Fi dropped | Router restarted or interference | Reconnects on its own |
| `DHCP` | No IP from router | Router's DHCP full or stuck | Restart the router |
| `HUE` | Bridge not reachable | Bridge off, or **its IP changed** | Auto-searches after 3 failures; or run *Test & fix*. Reserve the bridge's IP in your router |
| `AUTH` | Hue key rejected | Username deleted or bridge was reset | Pair again in phone setup |
| `ROOM` | Room not found | Group was deleted or re-created with a new ID | Choose your lights again in phone setup |
| `BUSY` | Bridge busy | Too many requests / bridge overloaded | Backs off automatically |
| `HUE?` | Odd bridge reply | Unexpected HTTP or Hue error | See *Status → Bridge* for the code |
| `MEM` | Low memory | Heap too fragmented for HTTPS | Reboots itself after 2 minutes |
| `CFG` | Settings missing | Device not configured | Scan Connect or open Phone setup & help |
| — | Button stuck pressed / Check button wiring | The button input has read "pressed" for 15 s+: SW wire shorted to GND, loose, or a faulty encoder module | Check the SW → GPIO 19 wire and the module's GND. The button is ignored until it reads released again; the knob still works |

### Responsiveness

- **One kept-alive connection to the bridge.** Setting up an encrypted (TLS) connection takes about 2 s on an ESP32. The firmware does it once and then reuses the connection, like the Hue phone app, so each command takes roughly 50–270 ms instead of about 2.2 s. If the bridge drops the idle connection, it is reopened in the background to reduce the chance that a press waits for a handshake.
- **The screen updates immediately.** ON/OFF changes the moment you tap. It snaps back only if the bridge can't be reached.
- **Brightness is sent at most every 200 ms** (`BRIGHTNESS_SEND_INTERVAL_MS`), each with a 200 ms fade, so turning the knob looks like one smooth ramp. If the bridge reports it's busy, the firmware backs off on its own.

### Self-healing behaviour

- **Wi-Fi:** every reconnect starts with a clean `disconnect()`. Calling `begin()` while an old attempt is still running is the cause of the well-known ESP32 "connects only every other boot" problem. Retries back off from 2 s to 30 s. Every 5th failure power-cycles the radio. After 20 minutes without Wi-Fi the board reboots (never while Settings is open).
- **Bridge moved:** after 3 failed requests the device searches for the bridge via mDNS (`_hue._tcp`) and then `discovery.meethue.com`. It only switches to a bridge that accepts your username, and it saves the new IP.
- **Hue errors:** the bridge reports most errors (bad key, missing room) as HTTP 200 with an error in the body. These are now parsed and shown, not treated as success.
- **Stalls:** TLS handshakes time out after 5 s (the library default is 120 s). A watchdog reboots the board if the network task stops making progress for 60 s.
- **Button presses while offline** are dropped rather than queued, so the lights never flip unexpectedly later.
- **OLED unplugged/replugged** is detected and the panel is re-initialised.
- The reason for every restart is shown on the boot screen and under *Status → Device*.

---

## Troubleshooting

**`ERR`/`WIFI` after unplugging and replugging**
This is what this firmware's v2 rework targets. Likely causes, most likely first:
1. *ESP32 Wi-Fi reconnect bug.* The old firmware called `WiFi.begin()` repeatedly without disconnecting first. Fixed.
2. *Bridge got a new IP.* If the router or bridge also lost power, DHCP may have handed out a new address. It is now found automatically. To prevent it entirely, add a **DHCP reservation** for the bridge in your router.
3. *Power dip at Wi-Fi start-up.* The radio draws current spikes when it connects. A thin or long USB cable, or a weak charger or hub port, can cause a **brownout reset**. If that happens the boot screen now says *"Last reset: brownout"*. Use a short, good cable and a 1 A+ supply. A 100–470 µF capacitor across 3V3/GND also helps.

Run **Settings → Test & fix** first. It usually points straight at the problem, and fixes Wi-Fi/bridge issues where it can.

**Signal shows "weak" (below −80 dBm):** move the device or router, or add a 2.4 GHz access point. Weak signal also shows up as Wi-Fi "rejected login" (handshake timeouts).

**Knob skips or jumps:** run *Knob test*. A high "bad" count means bouncy contacts or a loose CLK/DT wire. A 10 nF capacitor from each of CLK and DT to GND helps.

**Blank screen:** check the serial log at 115200 baud. It reports `OLED: not found at 0x3C/0x3D` if the panel isn't answering. To restart without unplugging, hold the button for 6 s and let go.

**Serial log:** `pio device monitor` shows every Hue request with its HTTP code and timing, Wi-Fi disconnect reasons, and health changes.

---

## Project layout

```
include/config.h      Pins, timings, thresholds, optional .env fallbacks
src/main.cpp          setup()/loop(), network watchdog
src/input.*           Encoder + button (press / release with hold time)
src/hue_network.*     Wi-Fi, Hue HTTPS, bridge discovery, self-test (core 0 task)
src/display_ui.*      Main screen and all Settings screens
src/app_state.*       Shared state, health codes, saved settings (NVS)
src/connection_config.* Boot-time config and atomic NVS credential/target record
src/provisioning.*    Shared USB/phone provisioning on core 0
src/setup_serial.*    Compatible USB protocol and factory label export
src/phone_portal.*    Private hotspot, captive DNS, token-protected HTTP jobs
src/device_identity.* Durable per-device setup identity
src/diagnostics.*     Original fault snapshot and local live diagnostics
setup/                Offline phone wizard and desktop USB fallback
site/                 Static public help page, error decoder, label scanner
scripts/serve_setup.py Local preview serving only public setup files
load_env.py           Optional .env fallback; skipped by esp32dev-setup
docs/BUILD.md         DIY construction and developer guide
docs/SETUP.md         Owner setup, booklet text, and product-readiness notes
```

## Development and validation

```sh
node --test test/*.test.cjs
pio run -e esp32dev
pio run -e esp32dev-setup
```

The checks cover target selection, USB/HTTP handling, and agreement between firmware/public help codes; both PlatformIO environments compile the firmware. Physical knob/OLED behavior, new bridge pairing, power-cycle persistence, and recovery still require device checks. See [the build checklist](docs/BUILD.md#development-and-validation) and [current validation/next steps](docs/NEXT_STEPS.md).

Input sampling and display rendering stay in `loop()` on core 1. Wi-Fi, Hue requests, diagnostics, and phone/USB provisioning run on core 0. Setup replaces configuration; normal operation retains the same group-control endpoints, gestures, transition timings, pacing, and retry logic. Provisioning pauses light-control networking until save/cancel/timeout, then restarts using the chosen or previous configuration.

Home Wi-Fi passwords and Hue keys are not included in setup replies, public help codes, or browser storage. Explicit USB label export returns only the separate setup-hotspot credential; generated labels stay in ignored `.private/`. They are stored in device NVS, which is not encrypted in this build. Local HTTPS retains the existing self-signed-certificate policy. See [setup architecture and release considerations](docs/SETUP.md#how-it-works-and-what-remains-before-sale).

## Planned additions

- A mode button to switch between brightness and color/scene control. Current turn/tap/hold behavior remains as documented above.
- A second rotary encoder, with each knob assigned to a different room or light selection. Current firmware supports one knob/target group.
- Battery hardware, charging/regulation, and measured battery-life/power optimization. No battery runtime is promised for the present always-connected design.
- 3D-printable breadboard and perfboard enclosures once soldering and case design are complete.
- Release firmware packaging/update instructions, further novice-user/mobile testing, and production hardware/USB-driver validation.

The public page uses **Cloudflare Pages Free**, a free `pages.dev` address, static assets only, and no Functions/database or paid resources. See [publishing instructions](docs/HOSTING.md).

## Use, modify, and contribute

The project is [MIT licensed](LICENSE). Build your own, change the firmware, reuse the code, or share improvements; retain the license notice. For contributions, describe the wiring/board used, build results, and any device tests. Keep credentials and generated build files out of commits. Philips Hue is a third-party product; this project is an independent hardware prototype.
