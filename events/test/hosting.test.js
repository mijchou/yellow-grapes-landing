'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { target, release } = require('../lib/hosting');
const { digest } = require('../lib/build');
const { descriptionHtml } = require('../lib/render');
const { attachDetails } = require('../lib/model');
const { due } = require('../lib/publisher');

test('Firebase packaging keeps runtime modules and excludes the operator tool',()=>{
  const fs = require('node:fs');
  const path = require('node:path');
  const { source,ignore } = require('../../firebase.json').functions.find(f=>f.codebase==='wine-events');
  assert.equal(source,'events');
  // A bare ignore pattern matches file names in nested directories too.
  const ignored = file=>ignore.some(pattern=>path.posix.matchesGlob(file,pattern) ||
    path.posix.matchesGlob(file,'**/'+pattern));
  assert.ok(ignored('operator.js'));
  const lib = fs.readdirSync(path.resolve(__dirname,'../lib'),{recursive:true});
  for (const file of ['index.js','package.json','package-lock.json',...lib.map(f=>'lib/'+f)]) {
    assert.ok(!ignored(file),'Excluded required publisher file '+file);
  }
});

test('formatting matches the exact text and cannot inject tags or split emoji',()=>{
  const event = {description:'A <B>\nhello 🍇'};
  const format = {version:1, text_sha256:digest(event.description), styles_json:'[[0,5,1],[5,6,8]]'};
  attachDetails(event,{partners:[{venue_name:'Public partner',external_url:'javascript:alert(1)'}]},format);
  assert.equal(event.partners[0].url,'');
  assert.equal(descriptionHtml(event),'<h3><strong>A &lt;B&gt;</strong></h3><p>hello 🍇</p>');
  assert.equal(descriptionHtml({...event,styles:[[12,13,1]]}),'<p>A &lt;B&gt;\nhello 🍇</p>');
  const changed = {description:'new text'};
  attachDetails(changed,undefined,format);
  assert.equal(descriptionHtml(changed),'<p>new text</p>');
});

test('paused, leased and clean workers stay idle',()=>{
  const now = 120000;
  const data = {enabled:true,lastScan:now,completed:'1',revision:'1'};
  assert.equal(due(undefined,now),false);
  assert.equal(due(data,now),false);
  assert.equal(due({...data,enabled:false,force:true},now),false);
  assert.equal(due({...data,lockUntil:now+1,force:true},now),false);
  for (const patch of [{inFlight:true},{nextEnd:now},{retry:now},{revision:'2'},{force:true}])
    assert.equal(due({...data,...patch},now),true);
});

test('hosting targets are isolated and a stale revision cannot be released',async()=>{
  assert.throws(()=>target('wrong-project'));
  const project = 'yellow-grapes-dev';
  const {site} = target(project);
  assert.notEqual(site,target('yellow-grapes-prod').site);
  const payload = Buffer.from('sample');
  const hash = digest(payload);
  const manifest = Object.fromEntries(Array.from({length:1002},(_,i)=>['/'+i,hash]));
  const bundle = {state:{manifest},files:new Map([['/1',{hash,get:async()=>payload}]])};
  const counts = [];
  let uploaded = 0;
  const send = async (method,url,body)=>{
    if (method==='GET') return {name:'projects/123/sites/'+site};
    if (url.endsWith('/versions')) return {name:'sites/'+site+'/versions/1'};
    if (url.endsWith(':populateFiles')) {
      counts.push(Object.keys(body.files).length);
      return {uploadUrl:'https://upload-firebasehosting.googleapis.com/files',uploadRequiredHashes:counts.length===1?[hash]:[]};
    }
    if (url.endsWith(hash)) { assert.equal(body,payload); uploaded++; return {}; }
    if (method==='PATCH') return {};
    assert.fail('Attempted release after a change');
  };
  await assert.rejects(release(project,bundle,async()=>{throw Error('stale');},send),/stale/);
  assert.deepEqual(counts,[1000,2]);
  assert.equal(uploaded,1);
});

test('parallel event writers preserve pending IDs and concurrent pause',async()=>{
  const { memoryBucket } = require('./memory-bucket');
  const { control,markDirty } = require('../lib/publisher');
  const bucket = memoryBucket('test');
  await control.update(bucket,()=>({enabled:true}));
  await Promise.all([markDirty(bucket,'a'),markDirty(bucket,'b'),
    control.update(bucket,()=>({enabled:false}))]);
  await markDirty(bucket,'a');
  const {state} = await control.read(bucket);
  assert.deepEqual(state.pending.sort(),['a','b']);
  assert.equal(state.enabled,false);
});
