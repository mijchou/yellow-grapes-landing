'use strict';

// Explicit, separate development-only integration check. Never run in normal CI.
// A successful run leaves the empty state on the dedicated dev site.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { samples } = require('./fixtures');
const { build } = require('../lib/build');
const { request,release,target } = require('../lib/hosting');

async function check() {
  assert.equal(process.argv[2],'--replace-dev-samples');
  const settings = target('yellow-grapes-dev');
  const {project,origin} = settings;
  const token = execFileSync('gcloud',['auth','print-access-token','--project='+project],{encoding:'utf8'}).trim();
  const send = (method,url,body) => request(method,url,body,{project,token});
  const source = samples();
  const row = source.merchants.get('sample-0').events[0];
  const path = '/event/'+row.key+'/';
  const get = async (file,status=200)=>{
    const result = await fetch(origin+file,{signal:AbortSignal.timeout(15000)});
    assert.equal(result.status,status,file);
    return result.text();
  };
  async function publish(label) {
    const started = Date.now();
    const bundle = await build({...source,...settings});
    assert.deepEqual(bundle.failures,[]);
    await release(project,bundle,async()=>{},send);
    source.previous = bundle.state;
    console.log(label,bundle.files.size,'files,',bundle.total,'compressed bytes,',Date.now()-started,'ms');
    for (let i=0;i<20;i++) {
      const res = await fetch(origin+'/revision.json',{signal:AbortSignal.timeout(15000)});
      if (res.ok && (await res.json()).revision === bundle.revision) return;
      await new Promise(resolve=>setTimeout(resolve,2000));
    }
    throw new Error('New revision did not appear');
  }
  await publish('Create');
  assert.match(await get('/'),/noindex/);
  assert.ok((await get('/taipei/')).includes(row.title));
  assert.ok((await get(path)).includes(row.title));
  assert.ok((await get('/sitemap.xml')).includes(path));
  const feed = JSON.parse(await get('/upcoming-events.json'));
  assert.equal(feed.events.length,6);
  const thumb = feed.events[0].thumb;
  assert.equal((await fetch(origin+thumb)).status,200);
  row.title = 'Updated sample tasting';
  await publish('Edit');
  assert.ok((await get(path)).includes(row.title));
  source.now = row.endMs;
  await publish('End');
  const archived = await get(path);
  assert.ok(archived.includes('Event ended') && !archived.includes('class="register"'));
  assert.ok(!(await get('/upcoming-events.json')).includes(path));
  source.merchants.clear();
  await publish('Withdraw');
  assert.ok(!(await get(path,404)).includes(row.title));
  assert.ok(!(await get('/sitemap.xml')).includes(path));
  assert.equal((await fetch(origin+thumb)).status,404);
  console.log('Development Hosting checks passed');
}

check().catch(error=>{ console.error(error.message,error.cause?.code || '');process.exitCode=1; });
