#!/usr/bin/env python3
"""Publish the explicit static allowlist to the existing free Pages project."""
import json
from pathlib import Path
import subprocess

from build_site import build

ROOT = Path(__file__).resolve().parents[1]
if __name__ == '__main__':
    settings = json.loads((ROOT / 'site/hosting.json').read_text())
    name = settings['project_name']
    if settings['plan'] != 'Free' or settings['deployment_type'] != 'static-only':
        raise SystemExit('This publisher is restricted to the free static site.')
    if settings['public_url'] != f'https://{name}.pages.dev':
        raise SystemExit('Verify the canonical project URL before publishing.')
    output = build()
    subprocess.run(['npx','--yes','wrangler@4.161.0','pages','deploy',str(output),
                    '--project-name',name,'--branch','main','--commit-dirty=true'],cwd=ROOT,check=True)
