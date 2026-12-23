'use strict';

// Local Firestore only. Media storage and Hosting are in-memory test doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const {initializeApp,deleteApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {gunzipSync} = require('node:zlib');
const {target} = require('../lib/hosting');
const {publish,control,enqueue,markDirty,readState} = require('../lib/publisher');

test('Read-only Firestore publisher through retry, concurrent change, archive and deletion',async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
  const app = initializeApp({projectId:'demo-yellow-grapes-events'});
  t.after(()=>deleteApp(app));
  const db = getFirestore(app);
  const project = 'yellow-grapes-dev';
  const bucket = require('./memory-bucket').memoryBucket(target(project).bucket);
  const state = async()=> (await control.read(bucket)).state;
  const merchant = db.doc('merchants/test');
  const event = {id:'sample',event_local_date:'2030-01-01',event_name:'Sample',event_end_time:'21:00'};
  const host = {status:'active',priority:2,show_on_map:true,title:'Sample',events:[event]};
  let now = Date.parse('2030-01-01T12:00:00Z');
  let releases = 0;
  let active;
  const deploy = async (_,bundle,check)=>{
    await check();
    active = bundle;
    releases++;
  };
  const run = (strategy=deploy)=>publish({db,bucket,project,clock:()=>now,deploy:strategy});
  const write = async value=>{
    const prev = (await merchant.get()).data();
    if (value) await merchant.set(value);
    else await merchant.delete();
    await enqueue(bucket,merchant.id,prev,value);
  };
  const first = async()=>gunzipSync(await active.files.get('/index.html').get()).toString();
  await control.update(bucket,()=>({enabled:false}));
  await write(host);
  await run();
  assert.equal(releases,0);
  await control.update(bucket,()=>({enabled:true}));
  await assert.rejects(run(async()=>{throw new Error('Network');}),/Network/);
  assert.equal((await state()).pending.length,1);
  assert.equal(await readState(bucket),null);
  await run();
  assert.equal((await state()).pending.length,0);
  assert.equal(releases,1);
  assert.match(await first(),/Sample/);
  const key = active.state.published[0];
  const path = '/event/'+key+'/index.html';
  const detail = async()=>gunzipSync(await active.files.get(path).get()).toString();
  assert.ok(active.files.has(path));
  await write({...host,irrelevant:123});
  await run();
  assert.equal(releases,1);
  await merchant.collection('event_partners').doc('sample').set({partners:[{venue_name:'Partner',role:'Guest'}]});
  await markDirty(bucket,merchant.id);
  await run();
  assert.match(await detail(),/Partner · Guest/);
  await write({...host,events:[{...event,event_name:'Outdated'}]});
  const lastFailure = (await state()).lastFailure;
  now++;
  await run(async (project,bundle,check)=>{
    await write({...host,events:[{...event,event_name:'Latest'}]});
    await check();
    assert.fail('Superseded upload reached release');
  });
  const deferred = await state();
  assert.equal(deferred.lastFailure,lastFailure);
  assert.equal(deferred.lastSuperseded,now);
  assert.equal(deferred.lease,null);
  assert.equal(deferred.inFlight,true);
  assert.deepEqual(deferred.pending,['test']);
  await run();
  assert.match(await detail(),/Latest/);
  await enqueue(bucket,'test',host,undefined);
  await run();
  assert.match(await detail(),/Latest/);
  now = active.nextEnd;
  await run();
  assert.match(await detail(),/Event ended/);
  assert.deepEqual((await readState(bucket)).published,[key]);
  await write(undefined);
  await run();
  assert.equal(active.files.has(path),false);
  assert.deepEqual((await readState(bucket)).published,[]);
  // An edit without a trigger is repaired at reconciliation.
  now += 86400001;
  await merchant.set({...host,events:[{...event,event_local_date:'2030-01-05'}]});
  await run();
  assert.ok(active.files.has(path));
  await merchant.delete();
  await merchant.collection('event_partners').doc('sample').delete();

});
