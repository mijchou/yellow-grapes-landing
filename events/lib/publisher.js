'use strict';

const { randomUUID } = require('node:crypto');
const { gzipSync,gunzipSync } = require('node:zlib');
const { projectMerchant,attachDetails } = require('./model');
const { build,download } = require('./build');
const { target,release } = require('./hosting');

const MINUTE = 60000;
const DAY = MINUTE*1440;
const statePath = '_event_publisher/current.json.gz';
const control = require('./control');

async function enqueue(bucket,id,before,after) {
  const project = data => JSON.stringify(projectMerchant(id,data,bucket.name));
  if (project(before) === project(after)) return;
  return markDirty(bucket,id);
}

async function markDirty(bucket,id) {
  // Only queue identifiers. A late notification never replays old document data.
  const revision = randomUUID();
  await control.update(bucket,state=>({
    revision, queuedAt:state.queuedAt || Date.now(),
    pending:[...new Set([...(state.pending || []),id])],
  }));
}

async function readState(bucket) {
  try {
    const [data] = await bucket.file(statePath).download();
    return JSON.parse(gunzipSync(data));
  } catch (error) {
    if (Number(error.code) === 404) return null;
    throw error;
  }
}

async function collect(db,bucket,previous,ids,full) {
  const merchants = new Map(full ? [] : previous.merchants);
  const source = db.collection('merchants');
  const details = [];
  const accept = doc => {
    const entry = projectMerchant(doc.id,doc.data(),bucket);
    if (!entry) return merchants.delete(doc.id);
    merchants.set(doc.id,entry);
    for (const event of entry.events) details.push({event,host:doc.ref});
  };
  if (full) {
    for await (const doc of source.where('status','==','active').stream()) accept(doc);
  } else {
    for (let i=0;i<ids.length;i+=100) {
      const docs = await db.getAll(...ids.slice(i,i+100).map(id=>source.doc(id)));
      docs.forEach(accept);
    }
  }
  for (let i=0;i<details.length;i+=50) {
    const group = details.slice(i,i+50);
    const docs = await db.getAll(...group.flatMap(({host,event})=>
      ['event_partners','event_description_formats'].map(collection=>host.collection(collection).doc(event.eventId))));
    group.forEach(({event},j)=>attachDetails(event,docs[j*2].data(),docs[j*2+1].data()));
  }
  return merchants;
}

function due(state, now) {
  return state?.enabled === true && !(state.lockUntil > now) &&
    !!(state.inFlight || state.revision !== state.completed || !state.lastScan || now-state.lastScan >= DAY ||
     state.force === true || state.nextEnd && now >= state.nextEnd || state.retry && now >= state.retry);
}

async function publish({db,bucket,project,clock=Date.now,deploy=release}) {
  const settings = target(project);
  if (bucket.name !== settings.bucket) throw new Error('Wrong media bucket');
  const now = clock();
  const lease = randomUUID();
  const job = await control.update(bucket,data=>due(data,now)
    ? {lease,lockUntil:now+10*MINUTE} : null);
  if (!job) return;
  const superseded = new Error('Publish superseded or paused');
  const assertCurrent = data => {
    if (data?.lease !== lease || clock() >= data.lockUntil) throw new Error('Publisher lease lost');
    if (!data.enabled || data.revision !== job.revision || data.force !== job.force) throw superseded;
  };
  try {
    const pending = job.pending || [];
    if (job.queuedAt && now-job.queuedAt>3*MINUTE) {
      console.error('Wine event publication delayed',{pending:pending.length});
    }
    const previous = await readState(bucket);
    if (!previous && job.initialized) throw new Error('Private archive index missing, restore it first');
    const full = !previous || job.force || !job.lastScan || now-job.lastScan >= DAY;
    const merchants = await collect(db,bucket.name,previous,pending,full);
    const bundle = await build({ ...settings,merchants,previous:previous || {},now,
      load:path=>download(bucket,path),refreshMedia:!!job.force });
    const check = async()=>assertCurrent((await control.read(bucket)).state);
    await check();
    const changed = job.force || job.inFlight || JSON.stringify(previous?.manifest) !== JSON.stringify(bundle.state.manifest);
    if (changed) {
      // If a release succeeds but acknowledgement fails, the next run must
      // publish again even when a concurrent edit restores the old content.
      await control.update(bucket,state=>{ assertCurrent(state); return {inFlight:true}; });
      await deploy(project,bundle,check);
    }
    // Persist the archive only after publishing. A crash leaves the queue for replay.
    await check();
    await bucket.file(statePath).save(gzipSync(JSON.stringify({...bundle.state,merchants:[...merchants]})),
      {resumable:false,metadata:{cacheControl:'private,no-store',contentType:'application/gzip'}});
    await control.update(bucket,state=>{
      assertCurrent(state);
      return {lease:null,lockUntil:0,inFlight:false,pending:[],queuedAt:null,
        completed:job.revision || null,revision:job.revision || null,
        initialized:true,force:false,lastScan:full?now:job.lastScan,nextEnd:bundle.nextEnd,
        retry:bundle.failures.length?now+15*MINUTE:null,lastSuccess:clock(),revisionHash:bundle.revision};
    });
    const issues = [...merchants.values()].reduce((n,m)=>n+m.issues.length,0);
    if (issues || bundle.failures.length) console.warn('Event publishing warnings',{issues,failedPhotos:bundle.failures.length});
    console.info('Event publication checked',{changed:!!changed,events:bundle.state.published.length,
      files:bundle.files.size,compressedBytes:bundle.total,elapsed:clock()-now});
  } catch (error) {
    // Edits can arrive during an upload. Leave the queue and inFlight marker
    // intact for the next minute without reporting a scheduler outage.
    const result = error === superseded ? {lastSuperseded:clock()} : {lastFailure:clock()};
    await control.update(bucket,state=>state.lease===lease
      ? {lease:null,lockUntil:0,...result} : null);
    if (error === superseded) {
      console.info('Wine event publication deferred after change or pause');
      return;
    }
    throw error;
  }
}

module.exports = { publish, enqueue, markDirty, readState, collect, due, control };
