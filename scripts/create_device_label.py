#!/usr/bin/env python3
"""Explicit USB factory export; save unit credentials only in ignored .private/."""
import argparse
import html
import io
import json
import os
import struct
import zlib
from pathlib import Path
import time

import qrcode
import qrcode.image.svg
import serial

ROOT = Path(__file__).resolve().parents[1]

def qr_svg(text):
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=4, box_size=8)
    qr.add_data(text)
    qr.make(fit=True)
    output = io.BytesIO()
    qr.make_image(image_factory=qrcode.image.svg.SvgPathImage).save(output)
    return output.getvalue().decode().split('?>')[-1]

def qr_png(text):
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=4)
    qr.add_data(text); qr.make(fit=True)
    matrix = qr.get_matrix()
    scale = 8
    side = len(matrix)*scale
    raw = b''.join((b'\0'+b''.join((b'\0' if cell else b'\xff')*scale for cell in row))*scale for row in matrix)
    def chunk(name, data):
        return struct.pack('>I',len(data))+name+data+struct.pack('>I',zlib.crc32(name+data)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',side,side,8,0,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')

def private_write(destination, data):
    descriptor = os.open(destination,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(descriptor,'wb') as stream:
        stream.write(data)
    destination.chmod(0o600)

def request(port, op, seq):
    port.write(('HUESETUP '+json.dumps(dict(v=1,id=seq,op=op))+'\n').encode())
    until = time.monotonic()+20
    while time.monotonic() < until:
        line = port.readline().decode('utf-8','replace').strip()
        if not line.startswith('HUESETUP '):
            continue
        reply = json.loads(line[9:])
        if reply.get('id') != seq:
            continue
        if not reply.get('ok'):
            raise RuntimeError(reply.get('error','Device label export failed'))
        return reply
    raise RuntimeError('Controller did not answer. Close other serial tools and retry.')

def create(port_name, preview=False):
    private = ROOT / '.private'
    private.mkdir(mode=0o700,exist_ok=True)
    private.chmod(0o700)
    if preview:
        # Explicitly marked test identity; cannot be mistaken for an actual unit.
        label = dict(deviceId='0123456789',network='Hue-0123456789',setupPassword='TEST-ONLY-0000',
                     wifiQr='WIFI:T:WPA;S:Hue-0123456789;P:TEST-ONLY-0000;;',helpUrl='https://hue-light-control.pages.dev',helpPublished=True)
    else:
        port = serial.Serial(None,115200,timeout=.2)
        port.port = port_name
        port.dtr = False
        port.rts = False
        port.open()
        try:
            time.sleep(2)
            request(port,'phone',1)
            time.sleep(1)
            label = request(port,'label',2)
        finally:
            port.close()
    if not label.get('helpPublished') or not label.get('helpUrl','').endswith('.pages.dev'):
        raise RuntimeError('Publish the help page and rebuild firmware before generating final labels.')
    identity = label['deviceId']
    if not identity or any(c not in '0123456789ABCDEFGHJKMNPQRSTVWXYZ' for c in identity):
        raise RuntimeError('Invalid device identity in label export')
    e = html.escape
    page = f'''<!doctype html><html lang="en"><meta charset="utf-8"><title>Hue controller label · {e(identity)}</title>
<style>body{{font:15px/1.5 system-ui;color:#182d22;max-width:850px;margin:30px auto;padding:20px}}.labels{{display:flex;gap:24px;flex-wrap:wrap}}section{{border:1px solid #aaa;padding:20px;border-radius:12px;max-width:330px}}svg{{display:block;width:45mm;height:45mm;background:white}}strong{{display:block}}code{{font-size:16px}}.warning{{font-weight:bold}}@media print{{body{{margin:0;padding:0}}section{{break-inside:avoid}}button,.no-print{{display:none}}}}</style>
<h1>Hue Light Control {'— TEST LABEL ONLY' if preview else ''}</h1>
<p class="warning no-print">Private device label: contains this unit’s setup Wi-Fi password. Print for the device/booklet; do not publish or commit.</p>
<div class="labels"><section><h2>Setup</h2>{qr_svg(label['helpUrl']+'/#setup='+identity)}<strong>Device {e(identity)}</strong>
<p>Setup code: <code>{e(label['setupPassword'])}</code></p><p>Scan once and follow the page.</p></section>
<section><h2>Help</h2>{qr_svg(label['helpUrl'])}<p>{e(label['helpUrl'])}</p><p>For instructions or an H1 error code from the OLED.</p></section></div>
<h2>Quick start</h2><ol><li>Plug into USB wall power.</li><li>Scan Setup and enter the printed setup code.</li><li>Follow the page to join <code>{e(label['network'])}</code>, then tap Continue.</li><li>Choose home Wi-Fi, pair Hue, and choose your lights.</li><li>Save and Start controller. Wait for OK.</li></ol>
<details><summary>Manual setup</summary><p>Open {e(label['helpUrl'])}, enter device ID {e(identity)}, and follow the same steps. The setup code is also the password for {e(label['network'])}. After joining, tap Continue on the page or open http://192.168.4.1 in Safari. No second setup QR is required.</p></details>
<p>For later changes: hold the knob 2 seconds and release, then choose <strong>Phone setup &amp; help</strong>. Turn through the screen’s QR/help views; hold 1 second to exit. For a lost label, the setup screen also shows the Wi-Fi network/password.</p>
<p>Ten minutes without a setup action closes the session. Reopen it through Settings. Factory reset clears home/Hue configuration but retains this label’s identity. Batteries and printed enclosures are future additions.</p></html>'''
    destination = private / ('test-device-label.html' if preview else f'device-label-{identity}.html')
    private_write(destination,page.encode())
    private_write(private / ('test-setup.png' if preview else f'setup-{identity}.png'),qr_png(label['helpUrl']+'/#setup='+identity))
    # Remove superseded generated setup images so there is one setup entry.
    for old_name in ('open-setup.png', 'test-connect.png' if preview else f'connect-{identity}.png'):
        (private / old_name).unlink(missing_ok=True)
    return destination

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',default='/dev/cu.usbserial-0001')
    parser.add_argument('--preview',action='store_true',help='Generate a clearly marked non-device test label')
    args = parser.parse_args()
    print(create(args.port,args.preview))
