// Exercise the user's Save/read/Finish interaction in an isolated DOM fixture.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {selection} = require('../setup/protocol.js');
const help = require('../site/help-code.js');

class Element {
  constructor(tag='div') { this.tag=tag; this.hidden=false; this.children=[]; this.value=''; this.dataset={}; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children=nodes; }
  add(node) { this.append(node); }
  focus() {}
  setAttribute(name,value) { this[name]=value; }
  removeAttribute(name) { delete this[name]; }
  dispatchEvent() { this.oninput?.(); }
  querySelector(selector) { return this.parts?.[selector] || (this.parts ??= {}, this.parts[selector]=new Element(selector)); }
  querySelectorAll(selector) {
    return this.children.flatMap(child=>child instanceof Element ? [child,...child.querySelectorAll(selector)] : [])
      .filter(child=>selector!==':checked' || child.checked);
  }
}
function fixture({pending=false}={}) {
  const elements=new Map(), calls=[];
  const get=id=>{ if(!elements.has(id))elements.set(id,new Element());return elements.get(id); };
  const code=help.encode({health:13});
  const diagnostic={original:{message:'Connected',code},current:{wifiConnected:true,rssi:-50,http:200,hueError:0},firmware:'2.4.0',freeHeap:120000,uptimeSeconds:50};
  class Link {
    constructor() { this.kind='http'; this.session={helpPublished:true,helpUrl:'https://hue-light-control.pages.dev'}; fixture.link=this; }
    async open() {}
    async close() { this.closed=true; }
    async diagnostics() { return diagnostic; }
    async request(op,values) {
      calls.push({op,values});
      if(op==='info')return {device:'Hue Light Control',firmware:'2.4.2',ssid:'Test home',name:'Original room',groupId:'1',configured:true,needsFinish:pending,savedName:'Saved room',deviceId:'0123456789'};
      if(op==='scan')return {networks:[{ssid:'Test home',secured:true}]};
      if(op==='discover')return {bridges:[{ip:'192.168.1.2'}]};
      if(op==='targets')return {groups:[{id:'1',name:'Original room',type:'Room',lights:['1']}],lights:[{id:'1',name:'Desk'}]};
      if(op==='save')return {ok:true,saved:true,needsFinish:true};
      return {ok:true,restarting:op==='finish'};
    }
  }
  const steps=Array.from({length:4},()=>new Element());
  const document={getElementById:get,createElement:tag=>new Element(tag),querySelector:selector=>get(selector),querySelectorAll:selector=>selector==='.steps li'?steps:[]};
  const context=vm.createContext({document,location:{hostname:'192.168.4.1',search:''},navigator:{},window:{},URLSearchParams,TextEncoder,Event:class{},
    Option:class extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value;}},
    HueSetup:{selection,HttpLink:Link},HueHelp:help,setTimeout,setInterval:()=>1,clearInterval:()=>{}});
  vm.runInContext(fs.readFileSync(require.resolve('../setup/setup.js'),'utf8'),context);
  async function submit(id) { get(id).onsubmit({preventDefault(){}}); await new Promise(setImmediate); }
  return {get,calls,submit,context,link:()=>fixture.link};
}

test('phone Save leaves the success page and connection open until explicit Finish',async()=>{
  const f=fixture();
  await new Promise(setImmediate); // Phone connection starts automatically.
  assert.equal(f.get('wifi-panel').hidden,false);
  await f.submit('wifi-form');
  await f.submit('bridge-form');
  const checkbox=f.get('groups').querySelectorAll(':checked').find(node=>node.tag==='input') ||
    f.get('groups').children[0].children[0];
  checkbox.checked=true; f.get('groups').onchange();
  f.get('name').value='Original room';
  await f.submit('targets-form');
  assert.equal(f.get('done-panel').hidden,false);
  assert.equal(f.get('finish').hidden,false);
  assert.match(f.get('done-detail').textContent,/This window will close/);
  assert.ok(f.get('done-detail').textContent.split(/\s+/).length<=20);
  assert.equal(f.get('diagnostics-panel').hidden,true);
  assert.equal(f.link().closed,undefined);
  assert.equal(f.calls.filter(call=>call.op==='finish').length,0);
  assert.equal(f.calls.find(call=>call.op==='save').values.group,'1');
  await f.get('finish').onclick();
  assert.equal(f.calls.filter(call=>call.op==='finish').length,1);
  assert.equal(f.link().closed,true);
  assert.equal(f.get('finish').hidden,true);
});

test('reopening a saved session resumes Finish instead of overwriting staging',async()=>{
  const f=fixture({pending:true});
  await new Promise(setImmediate);
  assert.equal(f.get('done-panel').hidden,false);
  assert.equal(f.get('finish').hidden,false);
  assert.equal(f.get('done-panel').querySelector('h2').textContent,'Saved.');
  assert.equal(f.calls.some(call=>call.op==='begin'),false);
  assert.equal(f.calls.some(call=>call.op==='save'),false);
  assert.equal(f.link().closed,undefined);
});
test('choosing another network reveals password entry and stops saved-password reuse',async()=>{
  const f=fixture();
  await new Promise(setImmediate);
  assert.equal(f.get('password-fields').hidden,true);
  f.get('wifi-choice').value='ssid:Other network';
  f.get('wifi-choice').onchange();
  assert.equal(f.get('ssid').value,'Other network');
  assert.equal(f.get('reuse').checked,false);
  assert.equal(f.get('password-fields').hidden,false);
  f.get('password').value='test password';
  await f.submit('wifi-form');
  const sent=f.calls.find(call=>call.op==='wifi').values;
  assert.equal(sent.ssid,'Other network');
  assert.equal(sent.reusePassword,false);
});
