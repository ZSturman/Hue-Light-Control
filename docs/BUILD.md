# Build your own Hue Light Control

The source is available under the [MIT license](../LICENSE): use, modify, share, and build on it, including commercially, while retaining the license notice.

## Parts

- Classic dual-core ESP32 development board compatible with PlatformIO `esp32dev`, with at least 4 MB flash and a USB data connection. This target is not a drop-in configuration for ESP32-C3/S2/S3 boards.
- 128×64 SSD1306 I2C OLED, normally at `0x3C` or `0x3D`; the UI also suits a yellow/blue 0.96-inch panel.
- Mechanical quadrature rotary encoder with push button (CLK, DT, SW, +, GND).
- Breadboard and jumper wires, or perfboard and soldering supplies for a permanent build.
- USB data cable and a stable 5 V USB supply; 1 A or greater recommended for Wi-Fi current peaks.
- Hue Bridge and dimmable Hue-compatible lights already configured in the Hue app, plus 2.4 GHz Wi-Fi reaching the bridge.

Choose a USB-C ESP32 board if USB-C is important to your finished build. Firmware cannot change the connector on an existing board. Batteries, charging, regulation, and battery-life optimization are **not implemented**; do not attach a bare battery to an unspecified board pin.

## Wire it

Disconnect power before wiring. Use 3.3 V logic, not a 5 V encoder output.

![Documented wiring](images/wiring.png)

| Module pin | ESP32 connection |
| --- | --- |
| OLED SDA | GPIO 23 |
| OLED SCL | GPIO 18 |
| OLED VCC | 3V3 (use a 3.3 V compatible module) |
| OLED GND | GND |
| Encoder SW | GPIO 19 |
| Encoder CLK / A | GPIO 21 |
| Encoder DT / B | GPIO 22 |
| Encoder + | 3V3 |
| Encoder GND | GND |

All grounds must connect. Encoder inputs use internal pull-ups. These connections match [`include/config.h`](../include/config.h); adjust that file and your wiring together if using different pins. Avoid boot-strapping pins for buttons on this ESP32 target.

First build on a breadboard, verify the display and encoder, then transfer to perfboard. Inspect for solder bridges and strain-relieve the USB cable and encoder connections. **3D models for both a breadboard case and a perfboard case are planned**, after the builder finishes soldering the hardware and designs the enclosures. No case files or battery-ready enclosure are supplied yet.

## Install and flash

Install [PlatformIO](https://platformio.org/install) (VS Code extension or CLI), [Python 3](https://www.python.org/downloads/), and Git. Node 18+ and a C++ compiler are needed for the protocol/help-code checks. Publishing uses the pinned Wrangler CLI and requires its supported Node runtime (Node 22+ recommended).

```sh
git clone https://github.com/ZSturman/Hue-Light-Control.git
cd Hue-Light-Control
pio run -e esp32dev-setup -t upload
```

The upload builds generic firmware without reading `.env` and flashes the connected ESP32. An unconfigured board starts its own private Wi-Fi. Read the network/password on the OLED, join it from your phone, open **http://192.168.4.1**, and follow [phone setup](SETUP.md). No label/printer is needed for a first DIY test. The board should finish with `OK` on the OLED. The generic environment inherits the project's pinned Espressif platform and existing partition layout.

If `pio` is not on your path, use `~/.platformio/penv/bin/platformio` instead. If multiple boards are connected, run `pio device list` and add `--upload-port <port>` to the upload command. The prototype's macOS port is `/dev/cu.usbserial-0001`; other computers vary. Some ESP32 boards require holding **BOOT** when upload says `Connecting`; follow that board's instructions.

For logs, close the setup page's connection first, then run:

```sh
pio device monitor -b 115200
```

Expected: firmware version, Wi-Fi/bridge progress, and `Health: … -> Connected`. Exit the monitor before reconnecting the wizard. Lights are controlled over Wi-Fi after setup; the USB computer connection is not needed for normal use.

## Optional advanced configuration

Existing developer installations can still use compile-time defaults:

```sh
cp .env.example .env
# Edit .env locally; do not commit credentials.
pio run -e esp32dev -t upload
```

Set `WIFI_SSID`, `WIFI_PASSWORD`, `HUE_USERNAME`, `HUE_GROUP_ID`, and a short `HUE_GROUP_NAME`. `HUE_BRIDGE_IP` is optional; discovery can find it. An open Wi-Fi network may leave its password blank. Obtain the Hue API key by pressing the bridge's round button and POSTing `{"devicetype":"hue_light_control#esp32"}` to `https://<bridge-ip>/api`; list rooms with `GET https://<bridge-ip>/api/<username>/groups`. See [Hue's official guide](https://developers.meethue.com/develop/get-started-2/). Keep the resulting key private.

USB-saved settings take priority over compiled defaults. Factory reset clears them and restores any compiled defaults. **Never distribute binaries built with your personal `.env`**; use `esp32dev-setup`. A generic upload normally preserves existing NVS; factory reset a previously configured unit before handing it to another owner. This does not revoke its previous Hue key on the bridge.

## Development and validation

```sh
node --test test/*.test.cjs
pio run -e esp32dev
pio run -e esp32dev-setup
```

Expected: passing serial/selection checks and successful builds for both environments. This repository has no automated physical hardware suite. Check on the device after firmware changes:

1. Tap on/off; turn slowly and quickly; confirm brightness and OLED feedback behave as before.
2. Hold 2 seconds and release for Settings; inspect Status and Test & fix. Hold 6 seconds and release to restart; hold while plugging in for recovery.
3. Complete phone setup from a fresh generic build, including a new bridge authorization after the link-button press. Also check the USB fallback.
4. Test one room, one light, overlapping rooms, and a mixture. Verify only the intended lights respond.
5. Unplug/replug using wall power; verify saved settings and bridge connection return.
6. Try a wrong Wi-Fi password, pairing before pressing the bridge button, cancelling/reloading the page, the ten-minute timeout, and unplugging before Save. Previously saved device settings should recover.
7. Check factory reset, verify the same printed Connect QR/password still work, then rerun onboarding. Revoke test authorizations and remove unused custom groups deliberately if needed.

See [NEXT_STEPS.md](NEXT_STEPS.md) for the latest evidence and remaining release checks. The README contains everyday diagnostics and troubleshooting.

## Device labels and booklets

The identity is generated by the ESP32 and kept separately from home/Hue settings. A normal factory reset preserves it; a full flash erase does not. The current public help address is already configured in firmware. Labels contain a private setup code (also its Wi-Fi password), so keep them with the intended unit.

For label generation only, install the two optional Python dependencies in an ignored environment:

```sh
python3 -m venv .private/label-venv
.private/label-venv/bin/python -m pip install -r requirements-labels.txt
.private/label-venv/bin/python scripts/create_device_label.py --port /dev/cu.usbserial-0001
```

Replace the port with your board’s entry from `pio device list`. The script enables Phone setup, performs an explicit USB-only label export, and writes a private printable HTML booklet plus a Connect PNG under `.private/`, with owner-only file permissions. Open the HTML in a browser and print it. It includes one device-specific Setup QR and a separate Help QR/URL, readable device ID/setup code, and quick-start instructions. Hold one second on the Phone setup screen to exit afterwards, or complete phone setup.

`--preview` produces an explicitly marked test label without using hardware. Never put actual generated labels in `docs/images/`, Git, a release bundle, or the public web assets. Home Wi-Fi passwords and Hue keys are never exported by the label operation.

## Public help site

See [HOSTING.md](HOSTING.md). The public site is independent of the local setup service: hosting downtime does not prevent phone setup or local diagnostics. The printed public URL is stable; do not delete/recreate the Pages project or change it without updating labels/firmware deliberately.
