'use strict';

// Explicit integration check. Isolate all writes under a fresh random prefix
// so the deployed worker cannot see any test draft, queue or release.
const assert=require('node:assert/strict');
const {Firestore}=require('@google-cloud/firestore');
const {Storage}=require('@google-cloud/storage');
// Use the SDK's matching auth client (the REST transport expects v9 header objects).
const {GoogleAuth,OAuth2Client}=require('node:module')
  .createRequire(require.resolve('@google-cloud/storage'))('google-auth-library');
const {execFileSync}=require('node:child_process');
const {adminAction}=require('../admin');
const {publish}=require('../publisher');
const {merchantData}=require('../model');
const sharp=require('sharp');

async function run(){
  const projectId='yellow-grapes-dev';
  const client=new OAuth2Client();
  client.setCredentials({access_token:execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim()});
  const auth=new GoogleAuth({projectId,authClient:client});
  const root=new Firestore({projectId,auth,preferRest:true});
  const storage=new Storage({projectId,authClient:client}).bucket(projectId+'-media');
  const scope=root.collection('guideChecks').doc();
  const prefix='_guides/checks/'+scope.id+'/';
  const db={
    doc:key=>scope.collection(key.split('/')[0]).doc(key.split('/').slice(1).join('/')),
    collection:key=>key==='merchants'?root.collection(key):scope.collection(key),
    runTransaction:fn=>root.runTransaction(fn),
    getAll:(...refs)=>root.getAll(...refs),
  };
  const bucket={name:storage.name,file:key=>{
    if(key.startsWith('_guides/')) return storage.file(prefix+key);
    assert.match(key,/^merchants\/[^/]+\/photos\/[\w.-]+$/);
    return storage.file(key);
  }};
  const call=(op,args={})=>adminAction(db,bucket,'dev-integration',{op,id:scope.id,...args});
  const docs=new Set(), blobs=new Set();
  const remember=ref=>{docs.add(ref.path);return ref;};
  const wrap=fn=>key=>{
    const ref=fn(key);
    if(ref.path?.startsWith(scope.path+'/')) remember(ref);
    if(ref.name?.startsWith(prefix)) blobs.add(ref.name);
    return ref;
  };
  db.doc=wrap(db.doc);
  bucket.file=wrap(bucket.file);
  try{
    const query=await root.collection('merchants').where('status','==','active').limit(200)
      .select('title','status','priority','show_on_map','photos').get();
    const shops=query.docs.map(d=>merchantData(d.id,d.data(),bucket.name)).filter(Boolean)
      .sort((a,b)=>b.photos.size-a.photos.size).slice(0,6);
    assert.equal(shops.length,6,'Need six discoverable development shops');
    console.log('Read six development shops.');
    const ids=shops.map(m=>m.id);
    const photos=[];
    for (const row of shops) {
      for (const path of row.photos.keys()) {
        if((await bucket.file(path).exists())[0]) {photos.push(path);break;}
      }
      if(photos.length===2) break;
    }
    const bytes=await sharp({create:{width:64,height:64,channels:3,background:'#edcf81'}}).png().toBuffer();
    const {key}=await call('upload',{bytes:bytes.toString('base64')});
    const content={slug:'taipei-wine-bars',month:'2026-05',zh:{title:'開發檢查',area:'台北',type:'測試',
      intro:'開發檢查',author:'測試',tags:'測試',body:'私人測試'},en:{title:'Private translation'},
      english:false,merchantIds:ids.slice(0,5),photos,cover:key};
    for (const k of ['guideDrafts','guideReleases']) remember(scope.collection(k).doc(scope.id));
    remember(scope.collection('guideSlugs').doc('taipei-wine-bars'));
    await call('save',{version:0,content});
    assert.equal((await call('get')).content.merchantIds.length,5);
    assert.equal((await call('list')).items[0].status,'draft');
    assert((await call('preview',{content})).html.includes('私人測試'));
    const snapshot=async()=>{
      const state=(await db.doc('guideJobs/current').get()).data();
      assert(!state.pending,'Private development staging failed');
      const data=JSON.parse((await bucket.file('_guides/packages/'+state.stagedVersion+'.json').download())[0]);
      const digest=data.entries['taipei-wine-bars/map.json'];
      return digest?JSON.parse((await bucket.file('_guides/packages/objects/'+digest).download())[0]).merchantIds:[];
    };
    await call('publish',{version:1});
    await publish(db,bucket,projectId);
    assert.deepEqual(await snapshot(),ids.slice(0,5));
    await call('save',{version:1,content:{...content,merchantIds:ids}});
    assert.deepEqual(await snapshot(),ids.slice(0,5));
    await call('publish',{version:2});
    await publish(db,bucket,projectId);
    assert.deepEqual(await snapshot(),ids);
    await call('unpublish',{version:2});
    await publish(db,bucket,projectId);
    assert.deepEqual(await snapshot(),[]);
    assert.equal((await call('get')).content.merchantIds.length,6);
    console.log('Private Firebase development cycle passed. Selected merchant photos:',photos.length);
  } finally {
    const batch=root.batch();
    for(const path of docs){
      assert(path.startsWith(scope.path+'/'));
      batch.delete(root.doc(path));
    }
    if(docs.size) await batch.commit();
    for(const name of blobs) {
      assert(name.startsWith(prefix));
      await storage.file(name).delete({ignoreNotFound:true});
    }
    console.log('Cleaned isolated test documents and files.');
    await root.terminate();
  }
}
if(require.main===module)run().catch(e=>{
  console.error('Development check failed',e.name,e.code||'',e.message.slice(0,250));
  process.exitCode=1;
});
