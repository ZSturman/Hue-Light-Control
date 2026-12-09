const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {deviceId,setupCode}=require('../site/onboarding.js');
test('single setup entry accepts device IDs and formats the printed code',()=>{
  assert.equal(deviceId('k7m2 q9xr-4t'),'K7M2Q9XR4T');
  assert.equal(setupCode('abcd efgh jkmn'),'ABCD-EFGH-JKMN');
  for(const bad of ['','<script>','012345678901'])assert.throws(()=>deviceId(bad));
  for(const bad of ['','123','ABCDEFGHIJKLMNOP'])assert.throws(()=>setupCode(bad));
});
test('label generator has one setup QR plus help, without encoding the password',()=>{
  const source=fs.readFileSync(require.resolve('../scripts/create_device_label.py'),'utf8');
  const page=source.slice(source.indexOf('page = f'),source.indexOf('destination ='));
  assert.equal((page.match(/\{qr_svg\(/g)||[]).length,2);
  assert.ok(page.includes("label['helpUrl']+'/#setup='+identity"));
  assert.ok(!page.includes("qr_svg(label['wifiQr'])"));
  assert.ok(!page.includes('2 · Open setup'));
});
