'use strict';
const {randomUUID}=require('node:crypto');
const {hash,check}=require('./model');
const {nextJob}=require('./admin');
const {buildFiles}=require('./render');
const {links}=require('./shared/scripts/guides');
const {origin:siteOrigin}=require('./public');

const minute=60000;
async function queueMerchant(db,id) {
  const list=await db.collection('guideReleases').where('merchantIds','array-contains',id).limit(1).get();
  if (!list.empty) await db.doc('guideJobs/current').set(nextJob(),{merge:true});
}
function manifestOf(files) {
  const entries=Object.fromEntries([...files].map(([name,data])=>[name,hash(data)]).sort(([a],[b])=>a.localeCompare(b,'en')));
  const version=hash(JSON.stringify(entries));
  return {version,entries,renderer:1};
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
async function verified(version,results,request=fetch) {
  const get=path=>request(siteOrigin+'/guides/'+path+'?check='+version,{signal:AbortSignal.timeout(12000),redirect:'manual'});
  const stamp=await get('release.json');
  if(!stamp.ok||(await stamp.json()).version!==version) return false;
  const index=await get('');
  if(!index.ok) return false;
  const html=await index.text();
  for(const info of results) {
    const [page,map]=await Promise.all([get(info.slug+'/'),get(info.slug+'/map.json')]);
    if (html.includes('href="/guides/'+info.slug+'/"')!==info.live) return false;
    if(info.live) {
      if(!page.ok||!map.ok||(await map.json()).version!==info.pageVersion||
        !(await page.text()).includes('content="'+info.pageVersion+'"')) return false;
    } else if (page.status!==404 || map.status!==404) return false;
  }
  return true;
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
async function publish(db,bucket,project) {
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
    if(production && (version===job.sentVersion || version===job.verifiedVersion) &&
      await verified(version,results)) {
      await finish(db,job,lease,results,'live','',{pending:false,checkedAt:now,verifiedVersion:version,sentAt:0,retryAt:0});
      return;
    }
    await stage(bucket,files,manifest);
    const current=(await ref.get()).data();
    if(current.generation!==job.generation||current.lease!==lease||current.paused){
      await finish(db,job,lease,[],null,'');return;
    }
    if(!production) {
      // Dev stays private. Never point a development build at the production Pages target.
      await finish(db,job,lease,results,'staged','',{checkedAt:now,pending:false,stagedVersion:version});
      return;
    }
    if(process.env.GUIDES_DELIVERY!=='firebase') throw new Error('Delivery disabled');
    await bucket.file('_guides/packages/requested.json').save(JSON.stringify({version}),{resumable:false});
    // GitHub picks up only the already-public version for social crawlers.
    check(await verified(version,results),'Cannot verify the active Firebase release');
    await finish(db,job,lease,results,'live','',{pending:false,checkedAt:now,verifiedVersion:version,retryAt:0});
  } catch(e) {
    console.error('Guide publication delayed',e.name,e.code||'');
    await finish(db,job,lease,requests,'failed','發布尚未完成，網站可能仍顯示舊版。',{pending:true,retryAt:Date.now()+5*minute});
  }
}
module.exports={publish,queueMerchant,manifestOf,verified,stage};
