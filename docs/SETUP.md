# Phone setup and troubleshooting

For a preflashed Hue Light Control running **2.4.3 or later**. Building your own? Start with [the DIY guide](BUILD.md). The computer/USB wizard remains available as a fallback.

## Quick start: one Setup QR

1. Plug the controller into wall power.
2. Scan **Setup**. The public page identifies your device automatically.
3. Enter its printed **setup code**. The code is formatted locally and can be copied; it is not sent to a server, put in the URL, or saved in browser storage.
4. Follow the page: open **Settings → Wi-Fi**, join the displayed `Hue-…` network, and use that setup code as its password.
5. Return to the page and tap **I’ve joined — Continue**. This opens `http://192.168.4.1/` explicitly. If iPhone already opened the local page automatically, continue there.
6. Choose home Wi-Fi, press the Hue Bridge button and pair, then select rooms/lights.
7. Save, then tap **Start controller**. The setup window may close; wait for `OK` on the OLED.

There is exactly **one Setup QR** and a separate optional **Help QR**. No second setup scan is part of the flow. The Setup QR contains only the public URL and device ID, never the setup password. The printed code authorizes joining the protected device network; entering it on the public page checks its format, while the phone verifies the actual password when joining.

The web page cannot change iPhone Wi-Fi settings itself. This is a browser adaptation of guided provisioning used by established device apps, which often use native Bluetooth/Wi-Fi capabilities. See [Tapo’s app-guided setup](https://www.tp-link.com/us/support/faq/3996/) and [Sonos setup permissions](https://support.sonos.com/en-us/article/sonos-app-permissions).

## Manual and offline fallback

If the QR cannot scan, visit [the help page](https://hue-light-control.pages.dev/), expand Find your controller’s network, and enter its printed device ID. It opens the same guided setup.

For an internet outage, skip the public guide: join the printed `Hue-…` network using the setup code and open **http://192.168.4.1** in Safari. The local wizard, pairing, and diagnostics work without the public site. The controller needs a 2.4 GHz network reaching a Hue Bridge with working dimmable lights. Guest isolation, enterprise/captive home networks, Bluetooth-only bulbs, and multiple bridges are unsupported.

## Changes and troubleshooting

Hold the knob two seconds and release, then choose **Phone setup & help** to reopen the hotspot. The screen shows network/code, Setup QR, and Help QR. The generated identity/code survive normal factory reset; a complete flash erase requires a new label. Existing labels from earlier versions used a Wi-Fi QR; replace them with the new single-Setup label.

Normal operation keeps turn/tap/hold behavior. Setup networking pauses lighting until Start controller, Cancel, or the ten-minute inactivity timeout. Before Save, Cancel restores the previous settings; after Save, the committed settings start on Finish, timeout, or power cycle. Reloading a saved session resumes the Finish screen.

Advanced fields and **Help & device details** are collapsed. Diagnostics preserve the fault from before setup and show live link/memory details locally. The OLED Help QR and typed H1 code open online guidance using a categorical snapshot in a URL fragment. Home credentials, Hue keys, network names, and raw logs are excluded. No cloud report database or background uploads are used.

If iPhone’s captive window is delayed or repeatedly appears, use the public guide’s **I’ve joined — Continue** button or open the printed local address in Safari. Automatic captive-window timing is OS-controlled and is not claimed fixed. An incorrect setup code is rejected when joining Wi-Fi; compare with the printed code or the OLED. If the network is absent, enable Phone setup & help again.

Factory reset is under More settings and requires two presses. It clears home/Hue/display settings but preserves the separate identity. Generic builds return to setup; personal `.env` builds can fall back to their compiled defaults. Reset does not revoke keys or remove groups on the bridge.

## Choosing rooms and lights

Exactly one room/zone uses its existing Hue group, so later membership changes apply automatically. Individual lights, multiple rooms, or a mix use a deduplicated snapshot in a separate `LightGroup`, without editing existing rooms. Rerun setup after changing room membership in a combined selection. Maximum: 64 selected dimmable lights on one bridge.

Custom groups use `Hue knob <device suffix>`. An identical selection reuses a matching controller-created group; a different selection may leave an old group. Groups and unused Hue authorizations are not deleted automatically, because other tools may reference them.

## Troubleshooting

| Problem | Action |
| --- | --- |
| No `Hue-…` network | Enable Phone setup & help. An already configured controller does not advertise setup continuously. Check power and the ten-minute timeout. |
| QR does not join | Use the phone’s Camera app and confirm joining. Enter the printed network/password manually if needed. A public website QR opens help rather than joining Wi-Fi. |
| iPhone says no internet | Stay connected during setup. Open Safari and type the full `http://192.168.4.1` address if the automatic page is missing. |
| Page stops responding during Wi-Fi connection | Stay on/rejoin the same `Hue-…` network and retry. The AP/STA channel may change together. A page reload can restart staging; previous saved settings remain intact. |
| Home Wi-Fi absent | Search again, enter the exact name manually, enable 2.4 GHz, and check range. |
| Password rejected | Check its exact spelling and compatible WPA2/mixed mode. To use an open network, disable Keep the password and leave the password blank. |
| Bridge absent | Enter its IPv4 address from the Hue app’s bridge settings. Check bridge Ethernet/power and network isolation. |
| Pair asks for the button | Press the bridge’s round button, then Pair immediately. |
| Save fails | Keep the device connected and follow the error. A full bridge can use one existing room/zone instead of another custom group. Large resource lists may exceed the device’s bounded setup memory. |
| Page closes after Finish | Expected: you explicitly started the restart. Save itself keeps the success page open on firmware 2.4.1+. Confirm `OK` on the OLED before assuming Hue reconnected. |
| Online help cannot load | Rejoin home Wi-Fi or use mobile data. The controller’s setup network has no internet. Local troubleshooting instructions remain available. |
| H1 code rejected | Check all characters or scan the error QR. The checksum catches typing errors; it is not authentication. |

OLED QR readability requires a physical phone test. Keep the printed QR, full URL, and typed help-code fallback available.

## USB fallback

The hosted [USB wizard](https://hue-light-control.pages.dev/usb/) works in desktop Chrome/Edge. Connect a USB **data** cable, close other serial monitors, choose the device port, and follow the same provisioning steps. Some boards need a CP210x/CH340 driver. A phone already connected to the hotspot owns its setup session; finish/cancel that before taking over by USB.

For a local source checkout, run `python3 scripts/serve_setup.py` and open its printed URL in desktop Chrome/Edge. That preview serves only the public USB setup files; the actual phone interface is embedded in the firmware and served by the ESP32. A blank board must be flashed first; neither page is a browser firmware installer.

## Implementation and privacy

The shared provisioning service runs on the existing core-0 network task. USB retains its version-1 protocol. Local HTTP accepts queued commands and exposes authenticated job/diagnostic results only on the setup interface. A per-session token and origin/host checks prevent ordinary home-LAN or cross-origin configuration. The temporary hotspot is WPA2-protected with a random per-device password.

The normal core-1 encoder/OLED loop, gestures, light-control endpoints, pacing, transitions, and retry logic remain intact. Setup pauses lighting networking and restarts after saving/cancelling. Saved configuration is one NVS record; identity is a separate record that survives normal factory reset. Assets are gzip-compressed in program flash without a partition change.

Home Wi-Fi passwords and Hue keys are never returned in normal setup replies, included in error codes, or written to browser storage. **Explicit USB factory label export** is the one operation returning the setup-hotspot credential; it does not return home/Hue credentials. Generated labels are private files and are excluded from Git/deployment.

Current NVS is unencrypted. Local Hue HTTPS retains the existing self-signed-certificate policy. The public site has no accounts, database, analytics scripts, Functions, or automatic diagnostic uploads. It uses Cloudflare Pages static hosting and the included free subdomain; no paid resources or purchased domain are needed.

Before selling units, finish the iPhone/Android and physical power/reset/QR checks, production USB/firmware-support process, enclosure/power/certification work, and credential/bridge-trust review. Battery hardware, color/scene mode, a second independent knob, and case models remain planned.

References: [ESP32 Wi-Fi/AP support](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/wifi.html), [Hue pairing](https://developers.meethue.com/develop/get-started-2/), [Cloudflare static hosting pricing](https://developers.cloudflare.com/pages/functions/pricing/#static-asset-requests).
