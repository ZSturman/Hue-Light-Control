## Source and firmware verification — December 11, 2026

The generator reproduced all six committed SVGs byte for byte. Five original PNGs used by the portfolio match their source repository files. The [public setup help](https://hue-light-control.pages.dev/) loaded successfully. Both PlatformIO environments compiled and all 22 automated tests passed. Standalone Cppcheck found no warnings or errors in project sources. The broader PlatformIO analysis reported diagnostics in the pinned ArduinoJson dependency. The USB probe found no controller, so rotary encoder, OLED, live Hue Bridge, reconnect and provisioning regression checks still need the device. Follow the [physical checklist](BUILD.md#development-and-validation).

# Repository status — December 9, 2026

The single-QR onboarding work below (firmware 2.4.3, the `setup/` wizard, the public `site/` help page and their tests) had been left uncommitted since November 12. It was committed after re-running `node --test test/*.test.cjs` (22 passed) and `pio run -e esp32dev -e esp32dev-setup` (both succeeded; 16.7% RAM, 85.8% flash). Before committing, the changed files were checked against the local `.env` values (none present), and the physical unit's device ID was replaced with `<device-id>` in these notes and the tests. No new hardware test was run for this commit; the iPhone check of the guided Wi-Fi handoff below is still open. Local editor files (`*.code-workspace`, `__pycache__/`, macOS `Icon` files) and the generated `docs/portfolio-assets.json` record are now ignored.

---

# Single-QR onboarding — November 12, 2026

Current firmware: **2.4.3**, installed on the connected prototype. Public page: **https://hue-light-control.pages.dev/**. The customer requested removal of the two-setup-QR workflow. That earlier design below is historical and superseded.

## Current customer flow

One Setup QR opens `https://hue-light-control.pages.dev/#setup=<device-id>`. The device is preselected. Enter the printed setup code, follow the page to join `Hue-<device-id>` in Settings → Wi-Fi with that code as password, return, and tap **I’ve joined — Continue**. This opens the existing compact local wizard. Save and Start controller finish setup. A separate optional Help QR remains.

The code is handled in browser memory only, not uploaded, put in the URL, or stored in browser storage. Formatting validation on the public page does not authenticate the device; the protected hotspot verifies the code during joining. The QR contains an identifier, not credentials. Existing setup identity/password and home/Hue settings are retained.

This follows the single-entry guided provisioning pattern documented by Sonos/Tapo/Apple Home, adapted for a no-install browser. Their native apps can use Bluetooth/Wi-Fi APIs; this browser flow requires the user to switch Wi-Fi manually. It does not claim automatic iPhone network switching or universally reliable captive popups. Manual/offline fallback is the printed code/network and local address, without another QR.

## Validation and artifacts

- Both PlatformIO builds pass on the pinned platform and unchanged partition layout. Encoder/light-control algorithms remain unchanged; the OLED Setup QR now opens the same guided URL.
- **22 automated checks passed**, including single-QR label contract, device/code formatting, existing USB/HTTP/wizard tests, and C++/JS fault-code agreement.
- Published browser check passed: device-ID preselection, code entry using a synthetic test code, correct Wi-Fi instructions, and the local Continue link. The setup code stays out of the URL.
- Factory label generator emits one Setup QR plus Help, and removes superseded generated Connect/Open setup PNGs. Current private booklet remains `.private/device-label-<device-id>.html`; the setup image is `.private/setup-<device-id>.png`. Reload an already-open booklet tab to see it.
- Final live device check confirmed 2.4.3, saved configuration, unchanged identity, normal mode, and Hue `OK`.
- The previous end-to-end iPhone/local wizard path was user-confirmed; the newly guided manual Wi-Fi handoff still needs an iPhone check. Do not claim native/Bluetooth automation or popularity rankings based on a few examples.

## Next action

Enable Phone setup & help, scan the updated Setup QR once, enter its printed code, join the displayed network, and use Continue. Report only the first failing step. Fresh authorization/factory-reset/other-phone and OLED QR readability checks still apply before selling units. See [SETUP.md](SETUP.md), [BUILD.md](BUILD.md), and [HOSTING.md](HOSTING.md).

Research: [Sonos permissions](https://support.sonos.com/en-us/article/sonos-app-permissions), [Tapo onboarding](https://www.tp-link.com/us/support/faq/3996/), [Apple Home setup](https://support.apple.com/en-gb/guide/iphone/iph125110541/27/ios/27).

---

Historical work below, including the superseded two-QR experiment:

# Phone QR onboarding — November 12, 2026

## Current state

Firmware **2.4.2** adds phone-only provisioning, a per-device Connect label, offline diagnostics, and an explicitly controlled Finish step. The connected prototype runs the generic build using saved NVS credentials. Public setup/help is live at **https://hue-light-control.pages.dev/**; the latest deployment is `https://fa8d9ac0.hue-light-control.pages.dev`.

The public page is static-only Cloudflare Pages, with no Functions, database, paid plan/resource creation, purchased domain, or diagnostic uploads. The verified origin is in `site/hosting.json`. Routine publishing uses `python3 scripts/deploy_site.py`; deployment input is the explicit `build/site/` allowlist. No Git commit/push was performed in this run; local source/documentation changes remain reviewable in the workspace.

## Completed and validated

- Both `esp32dev` and `esp32dev-setup` builds passed on the unchanged pinned platform/partition layout. Final 2.4.2 usage: **16.7% static RAM, 85.8% flash**.
- `node --test test/*.test.cjs`: **20 checks passed**, including 84 C++/JavaScript help-code vectors, transcription/checksum failures, target deduplication, USB/HTTP transport behavior, new-network password handling, and the Save/read/Finish interaction plus resumed saved sessions.
- The generic binary and public package exclude the builder’s Wi-Fi name/password and Hue key. The public page returns 200 and `.env` returns 404. No private labels or binaries are public deployment inputs.
- Live USB compatibility on 2.4.0 passed: saved Wi-Fi, discovery, existing Hue authorization, intact IDs for 2 rooms/zones and 7 lights, invalid-target rejection without committing, save/restart to `OK`, and cancel/restart recovery.
- The actual private hotspot started; the pre-setup `OK` snapshot was preserved. Three configuration/page routes through the controller’s home-LAN address were rejected with 403. The device identity persisted through firmware/provisioning restarts, and the explicit USB label export returned the actual published help origin.
- The private Connect PNG decoded independently using the bundled QR decoder, with correct device/network/password format. The public browser accepted a valid help code, rejected a mistyped code, and showed manual device-ID connection instructions.
- **User-reported iPhone test:** Connect QR joined after a captive-network detection delay; the Captive Wi-Fi page opened; nearby home Wi-Fi appeared; Wi-Fi/Hue/light selection/save completed; normal knob operation worked afterward. User reported the automatic close after Save was jarring.
- Firmware 2.4.2 addresses that feedback: Save commits settings and keeps the success page/hotspot open; **Finish setup & start controller** explicitly restarts. Reloading a saved session resumes Finish. The ten-minute timeout also starts already-saved settings. USB retains its save-and-restart behavior.
- Updated owner/booklet instructions, DIY/label workflow, hosting instructions, and third-party attribution. Documentation covers the mode button, second knob, battery design, and pending breadboard/perfboard cases.

## iPhone feedback and final compact interface

The user confirmed the full 2.4.1 sequence also worked, including explicitly starting the controller at the end. Their follow-up clarified two usability problems: iPhone’s initial captive window can appear only after switching away from/back to Camera and can reopen unexpectedly; the wizard was too wordy and required too much scrolling.

The final 2.4.2 UI opens straight to Wi-Fi, preselects known choices, and collapses manual addresses, individual lights, screen name, and diagnostics behind details. The saved screen now says only **“Saved. Tap Start controller to finish. This window will close.”** The final state is **“All set. Wait for OK on the screen. Turn to dim, tap for on/off.”**

The normal Wi-Fi, bridge, room-selection, and final screens were checked in a real browser at **375×667**, using an explicitly fake local UI fixture. Each fit without vertical/horizontal page overflow. This verifies presentation; it is not an additional physical iPhone test. New-password selection and the shortened Save/Finish behavior also have automated checks.

The generated booklet now has numbered **1 · Join Wi-Fi** and **2 · Open setup** QRs, plus a separate Help QR. The second opens `http://192.168.4.1/` explicitly in the browser instead of depending on iPhone’s captive-window timing. `.private/open-setup.png` is provided as well. The pinned stack lacks Apple’s newer DHCP captive-portal option; the automatic iPhone popup delay is **not claimed fixed**. Keep the explicit second QR/manual Safari URL as the reliable fallback.

The final compact 2.4.2 firmware is installed. After label export, the controller was returned to normal mode; live USB confirmed saved configuration, unchanged printed identity, original light-group target, and Hue `OK`. The display name last saved during the user’s setup test was preserved rather than overwritten. The new Open setup PNG was independently decoded to the correct local URL. A final user check of the new second-QR/compact presentation remains optional follow-up; the full hardware setup/control path was already user-confirmed on 2.4.0/2.4.1. No additional hardware features or platform upgrade were introduced for the popup issue.

## Private evidence and recovery

Private labels are under ignored `.private/` with owner-only permissions; the connected unit’s printable file is `.private/device-label-<device-id>.html`, with `.private/connect-<device-id>.png`. Never deploy or commit these: they contain the unit’s setup-hotspot password. The separate identity namespace is `hueidentity`; normal factory reset clears `huectl` only.

A rollback backup from before phone firmware is outside the repository at `~/.local/share/hue-light-control/before-phone-setup.bin`, mode 600. It covers flash offset `0x9000`, length `0x147000` (NVS/OTA metadata and the previous app); it contains private credentials and predates the new device identity. Restoring it would require regenerating the Connect label. The earlier full-device backup is also retained outside the repository. Neither backup is a public release input.

## Next actions and limits

- For the next hands-on check, enable Phone setup & help, scan Join Wi-Fi then Open setup, and assess the compact page. The functional path already worked; report only the first failing step if the new presentation exposes a problem.
- Still require deliberate physical tests before a retail release: fresh-unit link-button authorization, normal factory reset retaining the same printed label, incorrect home Wi-Fi credentials, actual wall-power unplug/replug, OLED QR readability, and Android/other phone/browser versions. A fresh authorization was not created just to replace the working controller’s key during this run.
- The public help page is an offline-decoded snapshot, not live cloud telemetry. Live diagnostics require joining the local setup hotspot. IDs do not remotely locate devices.
- Combined room/light selections capture membership at setup time, may leave older custom Hue groups, and support one bridge/one knob. Battery power/charging, color/scene mode, a second independent knob, enclosures, and firmware-update distribution remain future work.
- A normal reset preserves the printed setup identity; a full flash erase does not. Keep the public URL stable because printed help QRs cannot be updated remotely.

Commands for the next developer run:

```sh
node --test test/*.test.cjs
pio run -e esp32dev -e esp32dev-setup
python3 scripts/deploy_site.py
```

Expect passing checks/builds and the same production Pages URL. Deploy only when web assets changed. Use the [owner guide](SETUP.md), [DIY/device checklist](BUILD.md), and [hosting guide](HOSTING.md) for the remaining manual checks.

---

The following is preserved earlier onboarding/publication history. Its dated statuses do not override the current phone-setup record above.

# USB onboarding — November 12, 2026

## Current firmware state

Firmware **2.3.0** adds a static USB browser wizard and persistent Wi-Fi/Hue/target configuration. `src/input.cpp`, encoder gestures, display layout, pin assignments, brightness pacing/transitions, and the existing group-control algorithms are preserved. Setup executes on the core-0 network task; normal input/rendering stays on core 1. A setup session pauses light-control networking and commits only on Save, then restarts.

The connected prototype now runs the **generic `esp32dev-setup` firmware** using its saved NVS configuration, with its original room assignment and display name restored. Its personal `.env` remains local and unchanged. A full pre-change flash backup is outside the repository at `~/.local/share/hue-light-control/before-usb-setup.bin` (4 MiB, contains private credentials; do not distribute).

## Completed and validated for onboarding

- `pio run -e esp32dev -e esp32dev-setup`: both builds passed on the pinned Espressif platform. Approximately 16.1% static RAM and 78.9% flash used.
- `node --test test/setup_protocol.test.cjs`: **11 checks passed**, covering one-room membership, deduplication, serial fragmentation/UTF-8, ignored logs, errors, timeouts, disconnects, failed/stalled writes, and oversized messages.
- JavaScript/Python syntax and `git diff --check` passed. Local setup server returned HTTP 200 for the wizard and 404 for `.env`. The initial browser page was visually inspected; browser-to-hardware interaction through the USB chooser was not automated.
- Both personal and generic firmware were uploaded to the connected ESP32. Verified live USB handshake, Wi-Fi connection, bridge discovery, invalid-address rejection, reuse of an existing Hue authorization, catalog of 2 rooms/zones and 7 lights with intact numeric IDs, invalid-target rejection without committing, saving the original target, NVS persistence across software restart, and cancel/restart recovery. Generic firmware reached `OK` using NVS credentials.
- Individual-light provisioning created/reused a dimmable `LightGroup` and deduplicated duplicate IDs. Restored the original room/name, verified `OK`, and removed the temporary test-created bridge group. No on/off or brightness commands were issued by the setup tests.
- Confirmed the generic binary does not contain this builder's Wi-Fi name, Wi-Fi password, or Hue application key. NVS credentials are not included in setup replies.
- Added owner/booklet instructions in [SETUP.md](SETUP.md), full DIY parts/wiring/flashing in [BUILD.md](BUILD.md), a current README, MIT reuse license, and documented future hardware ideas.

One standard PlatformIO upload failed during the serial bootloader handshake before writing. Explicit ESP32 uploads then succeeded at 115200 and 460800 baud, with flash hashes verified. This supports testing production USB/reset behavior rather than promising every development board is driver-free.

## Next actions

From this repository:

```sh
python3 scripts/serve_setup.py
```

Open the printed URL in desktop Chrome/Edge, choose **Connect & set up**, and follow the wizard. Expect saved settings to load, Wi-Fi to connect, and rooms/lights to appear. To validate fresh pairing, use a spare/fresh unit or deliberately revoke its existing bridge authorization, press the physical bridge button, and pair. Do not revoke the working controller's key just to repeat routine testing.

Manual hardware checks still required: actual turn/tap/hold feel and OLED appearance; fresh link-button authorization; real unplug/replug on wall power; factory-reset onboarding; wrong Wi-Fi credentials; and the browser chooser/driver flow on supported operating systems. Software restart and USB protocol tests do not replace these physical checks. Run the [device checklist](BUILD.md#development-and-validation) and report the first failing step plus the OLED health tag, without sharing credentials.

Next Codex step: address any result from that hands-on flow, then prepare a versioned public setup/firmware release. Host **only `setup/`** on HTTPS and put the actual published URL/QR code in the booklet. No hosting, Git push, or public setup deployment was performed in this run.

## Product limitations and planned work

- One knob and one target group on one Hue Bridge. Multiple selected rooms/lights act together; combined selections snapshot membership. Changed selections may leave old custom groups; no automatic deletion of user bridge resources.
- Desktop Chrome/Edge USB onboarding; no Safari/Firefox/mobile flow, automatic USB-launched page, browser flasher, or OTA update workflow yet.
- Battery circuitry/charging, battery-life optimization, a brightness/color/scene mode button, and a second independently assigned encoder are future work, not implemented features.
- Breadboard and perfboard case models are planned after soldering and enclosure design are complete.
- Before sale: test novice setup, fresh pairing/current bridges, USB drivers/reset behavior, enclosure/power, supported operating systems, protected credential storage/bridge trust, and firmware/support/release procedures. Current NVS is unencrypted and local TLS keeps the existing self-signed-certificate policy.

---

The following is the preserved historical portfolio/publication record. Its status and external portfolio tasks describe that earlier work, not readiness of the new USB onboarding release.

# Hue Light Control publication — verified 2026-10-10

## Public source repository — October 24, 2026

Published [Hue-Light-Control](https://github.com/ZSturman/Hue-Light-Control), source commit `fb5735f`. The local `origin` points to that repository. The normalized Notion Resources entry is `403aec94-4d3c-8162-8133-dbe52f90467b` (type `repo`, icon `github`, public, relation to this project); the project's `repo` relation points to it and `no repo needed` is unchecked, matching Better Projects' resource model. The portfolio now exposes Source & build guide. New public work log: `403aec94-4d3c-8148-8a64-d1e3b8376f3e`.

Only firmware, environment template, setup instructions and technical illustrations were published. Local credential values were checked against the staged source and excluded; `.env`, generated `.pio`, old firmware and private workspace reconciliation records were excluded. Firmware was not changed and no hardware build/test was repeated.

<!-- WORKSPACE-RECONCILIATION:2026-10-10 -->

Reconciliation 2026-10-10: [current details and actual task links](<WORKSPACE_RECONCILIATION.md>). Historical audit instructions below retain their dates; the linked current records govern next work.

## Current state

Complete / Release / Finite in Better Workspace and Notion, and live at
https://zacharysturman.com/projects/hue-light-control. Notion:
https://app.notion.com/p/3f5aec944d3c811699d5c9752bb4af87.

Published commit: `b70af8653ed38e28835aec4080090fbc5bed4d52`.
[Firebase workflow](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/38044685449)
succeeded; both production domains confirm that exact commit.

## Completed and validated

- Tailored AGENTS.md, polished README, documented setup and limitations, six component/pin-accurate
  SVG illustrations and PNG exports. Originals and exports are in `docs/images/`.
- Retained Better Workspace identity `49E884E4-C616-4C61-B319-F5B3BE4E1D7B`, linked one Notion
  project through reviewed Send, and preserved this folder binding and `no repo needed`.
- Registered project-relative media through the supported importer, uploaded Notion previews,
  assigned five primary roles and a wiring gallery, and applied reviewed changes locally.
  All six deployed images return HTTP 200. Notion's page icon/cover use durable Firebase URLs.
- Curated October 9 log `worklog-25d0abec0d84e65b4a6dfb9e`, recorded under LonelyBinaryScreen,
  and the October 10 packaging log. Recorded dates are preserved; public wording omits raw telemetry.
- Published the importer medium/Type fix and selected project/article refresh from the clean
  release worktree. The primary portfolio `main` is advanced; unrelated pending files are preserved.
- Firmware compile passed: RAM 15.3%, flash 76.9%. Physical operation remains builder-reported.
- Affected Python files: 141 tests / 10 subtests passed. Hosted pipeline, clean release build and
  output validation passed (40 projects, 9 articles). Media smoke: 33 passed, 5 suite-defined skips;
  mandatory pre-push checks also passed.
- Local/live desktop and mobile: homepage card, Complete status, hardware metadata, description,
  media roles, wiring gallery, two work logs and lightbox passed; zero viewport overflow, page errors
  or analytics requests. No new physical-device tests were performed.

## Remaining: R2 upload

R2 account/key/bucket values are blank in the portfolio `.env.local`. Upload was skipped;
the verified release serves optimized media through its existing Firebase fallback.

Configure the five `R2_*` values described in the portfolio `docs/setup/r2-media.md`.
Next Codex step: load that local environment, run `npm run upload-media`, verify hosted URLs,
rebuild/validate, and publish the changed URL/lock manifests. Never paste or commit keys.

## Evidence and rerun

Asset mapping: `docs/portfolio-assets.json`; release details: `docs/PORTFOLIO.md`;
verification: `docs/portfolio-verification.json`. Reports and screenshots are in the portfolio's
ignored `artifacts/hue-local-qa/`, `artifacts/hue-live-qa/` and `artifacts/hue-deployment-metadata.json`.

From the portfolio repository (`ZSturman/ZSDynamics-V5.0`):

```sh
node scripts/confirm-production.mjs --commit b70af8653ed38e28835aec4080090fbc5bed4d52
HUE_QA_BASE_URL=https://zacharysturman.com HUE_QA_OUTPUT=artifacts/hue-live-qa node artifacts/hue-publication-check.cjs
```

Expect matching markers and passing desktop/mobile reports. For future firmware changes, build
and manually exercise turn/tap/hold, diagnostics and automatic recovery on the device.
