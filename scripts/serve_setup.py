#!/usr/bin/env python3
"""Serve only the public setup assets, never the project's .env or build files."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

class SetupPreviewHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if urlsplit(path).path == "/help-code.js":
            return str(Path(__file__).resolve().parents[1] / "site/help-code.js")
        return super().translate_path(path)

if __name__ == "__main__":
    directory = Path(__file__).resolve().parents[1] / "setup"
    handler = partial(SetupPreviewHandler, directory=str(directory))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 8765), handler)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    print(f"Open http://127.0.0.1:{server.server_port} in desktop Chrome or Edge.", flush=True)
    print("Press Ctrl+C here to stop the setup page.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
