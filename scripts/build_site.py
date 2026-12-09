#!/usr/bin/env python3
"""Package only explicit public assets. Device labels/.env are never inputs."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]

def build():
    output = ROOT / "build/site"
    if output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True)
    for name in ("index.html", "404.html", "app.js", "help-code.js", "onboarding.js", "_headers"):
        shutil.copyfile(ROOT / "site" / name, output / name)
    shutil.copytree(ROOT / "site/vendor", output / "vendor")
    shutil.copyfile(ROOT / "setup/setup.css", output / "setup.css")
    (output / "usb").mkdir()
    for name in ("index.html", "setup.css", "setup.js", "protocol.js"):
        shutil.copyfile(ROOT / "setup" / name, output / "usb" / name)
    shutil.copyfile(ROOT / "site/help-code.js", output / "usb/help-code.js")
    return output

if __name__ == "__main__":
    print(build())
