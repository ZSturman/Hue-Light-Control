const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const help = require('../site/help-code.js');
const root = join(__dirname,'..');

test('firmware and public help codec agree for every health and HTTP edge', () => {
  const executable = join(tmpdir(),'hue-help-code-vectors');
  execFileSync('c++',['-std=c++11','-I'+join(root,'src'),join(__dirname,'help_code_vectors.cpp'),'-o',executable]);
  const lines = execFileSync(executable,{encoding:'utf8'}).trim().split('\n');
  assert.equal(lines.length,84);
  for (const line of lines) {
    const [health,http,code] = line.split(' ');
    const values = {health:Number(health),http:Number(http),wifi:202,hue:101,major:2,minor:4,patch:0};
    assert.equal(help.encode(values),code);
    const decoded = help.decode(code);
    assert.equal(decoded.health,values.health); assert.equal(decoded.http,values.http);
    assert.equal(decoded.wifi,202); assert.equal(decoded.hue,101); assert.equal(decoded.firmware,'2.4.0');
    assert.ok(decoded.advice.length > 20);
  }
});
test('all firmware health enum values have matching public guidance', () => {
  const source = readFileSync(join(root,'src/app_state.h'),'utf8');
  const body = source.match(/enum class Health[^\{]*\{([^}]+)\}/)[1];
  const categories = body.split(',').map(value=>value.trim()).filter(Boolean);
  assert.equal(categories.length,help.faults.length);
  assert.equal(categories[13],'Ok');
});
test('help codes detect transcription errors and tolerate separators/case', () => {
  const code = help.encode({health:4,http:-100});
  assert.equal(help.decode(code.toLowerCase().replace(/-/g,' ')).code,code);
  const payloadStart = 3;
  const altered = code.slice(0,payloadStart) + (code[payloadStart]==='0'?'1':'0') + code.slice(payloadStart+1);
  assert.throws(()=>help.decode(altered));
  for (const value of ['', 'H2-AAAAA-AAAAA-AAAAA', '<script>', 'H1-00000-00000-00000', 'x'.repeat(100)]) assert.throws(()=>help.decode(value));
});
test('public payload contains only the documented categorical fields', () => {
  const decoded = help.decode(help.encode({health:8,http:403}));
  assert.deepEqual(Object.keys(decoded).sort(),['advice','code','firmware','health','http','hue','title','wifi']);
});
