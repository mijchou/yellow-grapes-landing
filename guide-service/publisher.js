'use strict';
const {randomUUID}=require('node:crypto');
const {hash,check}=require('./model');
const {nextJob}=require('./admin');
const {buildFiles}=require('./render');
const {links}=require('./shared/scripts/guides');
const hosting=require('./hosting');

const minute=60000;
async function queueMerchant(db,id) {
  const list=await db.collection('guideReleases').where('merchantIds','array-contains',id).limit(1).get();
  if (!list.empty) await db.doc('guideJobs/current').set(nextJob(),{merge:true});
}
function manifestOf(files) {
  const entries=Object.fromEntries([...files].map(([name,data])=>[name,hash(data)]).sort(([a],[b])=>a.localeCompare(b,'en')));
  const version=hash(JSON.stringify(entries));
  return {version,entries,renderer:2};
}
async function stage(bucket,files,manifest) {
  const write=async(path,data)=>bucket.file('_guides/packages/'+path).save(data,{
    resumable:false,metadata:{cacheControl:'private,no-store'}});
  for(const [key,data] of files) {
    const name='objects/'+manifest.entries[key];
    if(!(await bucket.file('_guides/packages/'+name).exists())[0]) await write(name,data);
  }
  await write(manifest.version+'.json',JSON.stringify(manifest));
}
async function finish(db,job,lease,results,status,error,extra={}) {
  await db.runTransaction(async tx=>{
    const ref=db.doc('guideJobs/current'), state=(await tx.get(ref)).data();
    if(state?.lease!==lease) return;
    const same=state.generation===job.generation;
    tx.update(ref,{lease:'',until:0,...(same?{...extra,error}: {})});
    if (!same || !status) return;
    for(const item of results) {
      const {id,data}=item;
      const result={status,error};
      if(status==='live'||status==='offline') {
        Object.assign(result,{status:item.live?'live':'offline',live:item.live,issues:item.issues,
          publishedVersion:item.live?item.version:0,verifiedAt:Date.now()});
        if(!item.live) Object.assign(result,{target:null,merchantIds:[]});
      } else if(status==='staged') {
        Object.assign(result,{issues:item.issues,stagedVersion:item.version});
        if(!item.live) Object.assign(result,{target:null,merchantIds:[],status:'offline'});
      } else if(data?.status!=='pending' && data?.status!=='failed' && !data?.live) continue;
      tx.update(db.collection('guideReleases').doc(id),result);
    }
  });
}
async function publish(db,bucket,project,delivery=hosting) {
  const ref=db.doc('guideJobs/current'),lease=randomUUID(),now=Date.now();
  const job=await db.runTransaction(async tx=>{
    const state=(await tx.get(ref)).data();
    if(!state || state.paused || state.until>now || state.retryAt>now ||
      (!state.pending && now-state.checkedAt<60*minute)) return null;
    tx.update(ref,{lease,until:now+9*minute});
    return state;
  });
  if(!job) return;
  let requests=[];
  try {
    requests=(await db.collection('guideReleases').get()).docs.map(d=>({id:d.id,data:d.data()}));
    if(!requests.length) throw new Error('Missing guide records');
    const production=project==='yellow-grapes-prod';
    const ready=process.env.GUIDES_LINKS_READY==='true';
    const {files,results}=await buildFiles(db,bucket,requests,{
      linkHost:ready?links:'',mapEnabled:ready
    });
    const manifest=manifestOf(files),version=manifest.version;
    async function checkCurrent() {
      const current=(await ref.get()).data();
      if(current.generation!==job.generation || current.lease!==lease ||
         current.paused || current.until<=Date.now()) throw Error('Superseded guide release');
    }
    if(!production) {
      if(project!=='yellow-grapes-dev') throw Error('Unexpected project');
      await stage(bucket,files,manifest);
      await checkCurrent();
      await finish(db,job,lease,results,'staged','',{checkedAt:now,pending:false,stagedVersion:version});
      return;
    }
    if(process.env.GUIDES_DELIVERY!=='hosting' || bucket.name!==project+'-media') throw Error('Delivery disabled');
    await checkCurrent();
    // Do not make an identical release on hourly checks. A failed rollout
    // remains pending, so a later retry can repair a missing release.
    if(version!==job.verifiedVersion || !await delivery.verified(version,results)) {
      await delivery.release(project,files,version,checkCurrent);
      check(await delivery.verified(version,results),'Cannot verify guide pages and app maps');
    }
    await finish(db,job,lease,results,'live','',{pending:false,checkedAt:now,verifiedVersion:version,retryAt:0});
  } catch(e) {
    console.error('Guide publication delayed',e.name,e.code||'');
    await finish(db,job,lease,requests,'failed','發布尚未完成，網站可能仍顯示舊版。',{pending:true,retryAt:Date.now()+5*minute});
  }
}
module.exports={publish,queueMerchant,manifestOf};
