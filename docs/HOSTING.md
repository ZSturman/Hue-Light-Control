# Free public setup and help site

Production: **https://hue-light-control.pages.dev/**

This is an actual Cloudflare Pages project, deployed from an explicit static asset allowlist. It has no Functions, Workers script, database, account system, analytics script, uploaded diagnostics, or purchased domain. Cloudflare documents static asset requests as free and unlimited on both free and paid plans: [pricing](https://developers.cloudflare.com/pages/functions/pricing/#static-asset-requests).

The local phone setup page is embedded in the ESP32 and works independently of this site. The public page supplies instructions, label scanning/manual device-ID guidance, H1 error-code decoding, and the optional desktop USB wizard.

## Publish an update

With Node/npm available, authenticate to the existing account when required:

```sh
npx --yes wrangler@4.161.0 login --scopes account:read user:read pages:write
python3 scripts/deploy_site.py
```

Complete Cloudflare’s browser sign-in/authorization yourself. Credentials remain in Wrangler’s user configuration, outside the repository; do not copy them into source. Do not add a paid plan, payment details, custom domain, Functions, or database for this project.

The publisher runs `scripts/build_site.py`, which copies only named public files to ignored `build/site/`, then deploys that directory to the existing `hue-light-control` Pages project. The expected result is a successful deployment and the same stable production address above. Its per-deployment preview URL may change; printed labels use the stable production URL.

Wrangler 4.161.0 initially offered migration/delegation to Workers. This project was deliberately created directly on Pages using `pages project create … --force`; **do not use that creation flag on routine deployments**. The project already exists. Do not delete/recreate it, change its slug, or introduce a Workers migration as a routine publishing step.

## Validate

```sh
node --test test/*.test.cjs
python3 scripts/build_site.py
curl -I https://hue-light-control.pages.dev/
curl -I https://hue-light-control.pages.dev/.env
```

Expect passing checks, HTTP 200 for the site, and HTTP 404 for the credential path. Test a valid and mistyped H1 code in the browser, a manual device ID, and the USB fallback link. Check the phone/camera flow on real devices; computer browser tests do not establish iPhone QR/portal compatibility.

No `.env`, firmware binary, private label, `.private/` file, or local activity record is a deployment input. Error reports use a URL fragment decoded in the visitor’s browser, without a server-side report lookup. Device IDs alone never grant access to hardware. The camera scanner is bundled locally, with its license, rather than loaded from a third-party CDN.

## Firmware and labels

The verified public origin is recorded in `site/hosting.json`. The PlatformIO asset-embedding step reads it when building firmware. Establish and verify a replacement origin before changing that file or generating new labels; previously printed help QRs cannot be changed by a firmware update.

Only the private label generator exports the setup-hotspot password, over an explicit USB operation while Phone setup is enabled. Keep its output in ignored `.private/`. See [BUILD.md](BUILD.md#device-labels-and-booklets).
