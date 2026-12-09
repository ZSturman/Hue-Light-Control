# Hue Light Control

Physical Philips Hue room controller: ESP32, rotary encoder and SSD1306 OLED.
Preserve the responsive input/display loop and separate core-0 network task.

## Map and commands
- Firmware: `src/`; pin assignments and timings: `include/config.h`.
- Build configuration: `platformio.ini`; USB-saved credentials/target in NVS, optional personal `.env` fallback via `load_env.py`.
- Provisioning: `src/provisioning.*` is the core-0 shared service; `src/setup_serial.*` preserves USB, `src/phone_portal.*` owns the private hotspot/HTTP transport, and `setup/` is the offline phone/USB wizard.
- Never return home Wi-Fi passwords/Hue keys. Explicit USB-only `label` export may return the separate setup-hotspot password while Phone setup is active. Keep generated labels in ignored `.private/`.
- Device identity lives in `hueidentity`; normal factory reset clears `huectl` only. Do not invalidate printed labels accidentally.
- Public help: `site/`; verified URL in `site/hosting.json`. Publish only the allowlist with `python3 scripts/deploy_site.py`; no Functions/database/paid resources or private labels.
- Documentation: `README.md`, `docs/`; editable portfolio artwork: `docs/images/*.svg`.
- Build: `pio run` (or `~/.platformio/penv/bin/platformio run`).
- Generic/preflashed units: `pio run -e esp32dev-setup`; this must exclude `.env`. Personal `esp32dev` builds may embed credentials and must not be distributed.
- USB preview: `python3 scripts/serve_setup.py`; phone page is embedded by `scripts/embed_setup.py`. Checks: `node --test test/*.test.cjs` (requires a C++ compiler for cross-language help-code vectors).
- Upload: `pio run -t upload`; serial logs: `pio device monitor` (115200 baud).
- No automated hardware suite exists. Verify turn/tap/hold, diagnostics and recovery on the device when firmware changes.

## Change discipline
- Keep the pinned ESP32 PlatformIO platform unless an upgrade is explicitly required.
- Never publish `.env`, credentials, generated `.pio/` files or private activity telemetry.
- Keep wiring documentation consistent with `include/config.h`.
- Portfolio artwork is technical illustration, not photographic device evidence.
- Use Better Workspace's editor/service and reviewed sync for project metadata; never edit its private database directly.
- Update documentation and `docs/NEXT_STEPS.md` with validation evidence and any unfinished work.
