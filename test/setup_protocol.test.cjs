const { test } = require('node:test');
const assert = require('node:assert/strict');
const { selection, parseReply, SerialLink, HttpLink } = require('../setup/protocol.js');

const groups = [
  { id: '1', lights: ['1', '2'], name: 'Office' },
  { id: '2', lights: ['2', '10'], name: 'Downstairs' },
];
test('one room keeps its live group membership', () => {
  assert.deepEqual(selection(groups, ['1'], []), { group: '1', count: 2 });
});
test('overlapping rooms and individual lights are deduplicated', () => {
  assert.deepEqual(selection(groups, ['1', '2'], ['2', '3']), { lights: ['1', '2', '3', '10'], count: 4 });
});
test('individual lights and an empty selection work', () => {
  assert.deepEqual(selection(groups, [], ['10']), { lights: ['10'], count: 1 });
  assert.deepEqual(selection(groups, [], []), { lights: [], count: 0 });
});
test('ordinary logs, broken JSON and wrong protocol versions are ignored', () => {
  for (const line of ['Health: Connected', 'HUESETUP {', 'HUESETUP {"v":2,"id":1,"ok":true}', 'HUESETUP {"v":1,"id":1}']) {
    assert.equal(parseReply(line), null);
  }
  assert.deepEqual(parseReply('HUESETUP {"v":1,"id":3,"ok":false,"error":"Press button"}'), { v: 1, id: 3, ok: false, error: 'Press button' });
});

function fakePort(onWrite) {
  let receive;
  let closed = false;
  const port = {
    readable: new ReadableStream({ start(controller) { receive = controller; } }),
    writable: new WritableStream({ write(bytes) { return onWrite?.(JSON.parse(new TextDecoder().decode(bytes).slice(9)), receive); } }),
    async open() {}, async close() { closed = true; }, async setSignals() {},
    emit(text) { receive.enqueue(new TextEncoder().encode(text)); },
    get closed() { return closed; },
    end() { receive.close(); },
  };
  return port;
}
test('serial replies survive fragmented UTF-8, mixed logs and wrong request IDs', async () => {
  const port = fakePort((cmd, receive) => {
    const bytes = new TextEncoder().encode(`Wi-Fi ready\nHUESETUP {"v":1,"id":999,"ok":true}\nHUESETUP {"v":1,"id":${cmd.id},"ok":true,"name":"Entrée"}\n`);
    // Single bytes deliberately split the accented character.
    for (const byte of bytes) receive.enqueue(new Uint8Array([byte]));
  });
  const link = new SerialLink(port); await link.open();
  assert.equal((await link.request('info')).name, 'Entrée');
  await link.close(); assert.equal(port.closed, true);
});
test('device errors are shown and the next request can still succeed', async () => {
  const port = fakePort((cmd) => port.emit(`HUESETUP ${JSON.stringify({ v: 1, id: cmd.id, ok: cmd.op !== 'pair', error: 'Press the bridge button' })}\n`));
  const link = new SerialLink(port); await link.open();
  await assert.rejects(link.request('pair'), /Press the bridge button/);
  assert.equal((await link.request('info')).ok, true);
  await link.close();
});
test('timeouts clear pending state and late replies cannot satisfy another request', async () => {
  const port = fakePort(); const link = new SerialLink(port); await link.open();
  await assert.rejects(link.request('wifi', {}, 5), /didn't answer/);
  assert.equal(link.pending.size, 0);
  port.emit('HUESETUP {"v":1,"id":1,"ok":true}\n');
  await assert.rejects(link.request('info', {}, 5), /didn't answer/);
  await link.close();
});
test('USB removal rejects requests and releases the reader', async () => {
  const port = fakePort(); const link = new SerialLink(port); await link.open();
  const request = link.request('wifi'); port.end();
  await assert.rejects(request, /disconnected/);
  assert.equal(link.pending.size, 0); await link.close();
});
test('write failures reject cleanly without retaining timers', async () => {
  const port = fakePort(() => { throw new Error('USB lost'); });
  const link = new SerialLink(port); await link.open();
  await assert.rejects(link.request('info'), /Could not write/);
  assert.equal(link.pending.size, 0); await link.close();
});
test('response timeouts still reject while a USB write is stalled', async () => {
  let releaseWrite;
  const port = fakePort(() => new Promise(resolve => { releaseWrite = resolve; }));
  const link = new SerialLink(port); await link.open();
  await assert.rejects(link.request('info', {}, 5), /didn't answer/);
  releaseWrite(); await link.close();
});
test('oversized UTF-8 requests are rejected before transmission', async () => {
  const port = fakePort(() => assert.fail('must not send oversized requests'));
  const link = new SerialLink(port); await link.open();
  await assert.rejects(link.request('save', { name: '💡'.repeat(1000) }), /too large/);
  await link.close();
});
test('HTTP provisioning sends a session token and polls a queued job', async () => {
  let polls=0, submitted;
  const link = new HttpLink(async (path,options) => {
    if (path==='/api/session') return Response.json({ok:true,token:'local-session'});
    assert.equal(options.headers['X-Hue-Setup'],'local-session');
    if (path==='/api/setup') {
      submitted=JSON.parse(options.body);
      assert.equal(options.method,'POST'); assert.equal(options.headers['Content-Type'],'application/json');
      return Response.json({ok:true,job:42},{status:202});
    }
    assert.equal(path,'/api/jobs?id=42');
    if (++polls===1) return Response.json({ok:true,job:42},{status:202});
    return Response.json({v:1,id:submitted.id,ok:true,connected:true});
  });
  await link.open();
  const result=await link.request('wifi',{ssid:'Test network',password:'only sent locally'});
  assert.equal(submitted.op,'wifi'); assert.equal(submitted.v,1); assert.equal(result.connected,true);
  assert.equal(polls,2); await link.close();
});
test('HTTP authorization and device errors surface without endless polling', async () => {
  const link=new HttpLink(async()=>Response.json({ok:false,error:'Setup session expired'},{status:403}));
  await assert.rejects(link.open(),/Setup session expired/);
});
