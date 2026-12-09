#!/usr/bin/env python3
"""Local UI fixture only: fake data, no hardware/network provisioning."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import importlib.util
import json
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('setup_preview',ROOT/'scripts/serve_setup.py')
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class Fixture(module.SetupPreviewHandler):
    jobs={}
    sequence=0
    def reply(self,value,status=200):
        body=json.dumps(value).encode()
        self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def do_GET(self):
        path=urlsplit(self.path)
        if path.path=='/api/session':return self.reply(dict(ok=True,token='test-session',helpPublished=False))
        if path.path=='/api/jobs':return self.reply(self.jobs.get(int(path.query.split('=')[-1]),dict(ok=False,error='Unknown fixture job')))
        if path.path=='/api/diagnostics':return self.reply(dict(ok=True,firmware='2.4.2',freeHeap=120000,uptimeSeconds=90,original=dict(message='Connected',code='H1-5M000-00008-20498'),current=dict(wifiConnected=True,rssi=-50,http=200,hueError=0)))
        return super().do_GET()
    def do_POST(self):
        if self.path!='/api/setup':return self.reply(dict(ok=False,error='Unknown fixture endpoint'),404)
        cmd=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))))
        reply=dict(v=1,id=cmd['id'],ok=True)
        op=cmd['op']
        if op=='info':reply.update(device='Hue Light Control',firmware='2.4.2',ssid='Test home',name='Living room',groupId='1',configured=True,deviceId='0123456789')
        if op=='scan':reply['networks']=[dict(ssid='Test home',secured=True),dict(ssid='Other network',secured=True)]
        if op=='discover':reply['bridges']=[dict(ip='192.168.1.2')]
        if op=='targets':reply.update(groups=[dict(id='1',name='Living room',type='Room',lights=['1','2']),dict(id='2',name='Office',type='Room',lights=['3'])],lights=[dict(id='1',name='Lamp'),dict(id='2',name='Ceiling'),dict(id='3',name='Desk')])
        if op=='save':reply.update(saved=True,needsFinish=True)
        if op=='finish':reply['restarting']=True
        type(self).sequence+=1
        job=type(self).sequence;self.jobs[job]=reply
        return self.reply(dict(ok=True,job=job),202)

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Fixture,directory=str(ROOT/'setup')))
    print(f'UI fixture (no hardware): http://127.0.0.1:{server.server_port}/?phone=1',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
