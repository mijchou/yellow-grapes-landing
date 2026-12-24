'use strict';
// Runs only inside the production Pages workflow. No draft or Firestore access.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const renderer=1;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const valid=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
const guideFile=/^(?:index\.html|reader\.js|poster\.js|guides\.css|media\/[a-f0-9]{64}\.jpg|[a-z0-9]+(?:-[a-z0-9]+)*\/(?:index\.html|map\.json))$/;
function inventory(root) {
  const entries={};
  function list(folder) {
    for (const e of fs.readdirSync(path.join(root,folder),{withFileTypes:true})) {
      const key=path.posix.join(folder,e.name);
      if(key==='guides') continue;
      if(e.isDirectory()) list(key);
      else {
        assert(e.isFile());
        entries[key]=hash(fs.readFileSync(path.join(root,key)));
      }
    }
  }
  list('');
  return entries;
}
function validate(manifest,version) {
  assert.equal(manifest.renderer,renderer,'Incompatible guide renderer');
  assert(valid(version) && version===manifest.version && hash(JSON.stringify(manifest.entries))===version);
  for(const k of ['index.html','reader.js','guides.css']) assert(manifest.entries[k]);
  for(const [name,digest] of Object.entries(manifest.entries)) assert(guideFile.test(name)&&valid(digest));
}
async function run(mode,root,version,bucket,request=fetch,record='.guide-candidate.json') {
  if (mode==='guard') {
    const response=await request('https://yellow.grapes.com.tw/guides/release.json?guard='+Date.now());
    assert(response.status===404 || (response.ok && (await response.json()).version==='empty'),
      'Existing guides detected. Restore GUIDE_DELIVERY before deploying.');
    return;
  }
  if (!bucket) {
    const {Storage}=require('@google-cloud/storage');
    bucket=new Storage({projectId:'yellow-grapes-prod'}).bucket('yellow-grapes-prod-media');
  }
  const object=name=>bucket.file('_guides/'+name);
  const json=async key=>JSON.parse((await object(key).download())[0]);
  const save=async (key,data)=>object(key).save(data,{resumable:false,metadata:{cacheControl:'private,no-store'}});
  const load=async (dir,entries,prefix)=>{
    for(const [name,digest] of Object.entries(entries)) {
      assert(valid(digest)&&name && !name.includes('\\') && !name.split('/').some(x=>!x||x==='.'||x==='..'));
      const bytes=(await object(prefix+'/objects/'+digest).download())[0];
      assert.equal(hash(bytes),digest);
      const file=path.join(dir,name);
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,bytes);
    }
  };
  if(mode==='confirm') {
    const release=JSON.parse(fs.readFileSync(record));
    const response=await request('https://yellow.grapes.com.tw/guides/release.json?release='+release.version);
    assert(response.ok && (await response.json()).version===release.version);
    await save('base/confirmed.json',JSON.stringify(release));
    return;
  }
  assert.equal(mode,'assemble');
  const guideRoot=path.join(root,'guides');
  if(fs.existsSync(guideRoot)) {
    assert(fs.readdirSync(guideRoot).every(name=>['index.html','reader.js','poster.js','guides.css'].includes(name)),
      'Guide output requires a fresh site assembly');
  }
  let base;
  if(version) {
    assert(valid(version));
    const previous=await json('base/confirmed.json');
    assert.equal(previous.renderer,renderer,'Requires an approved site baseline');
    base=previous.base;
    assert(base.CNAME && base['index.html'] && base['.well-known/apple-app-site-association']);
    await load(root,base,'base');
  } else {
    base=inventory(root);
    for(const [name,digest] of Object.entries(base)) {
      const key='base/objects/'+digest;
      if(!(await object(key).exists())[0]) await save(key,fs.readFileSync(path.join(root,name)));
    }
  }
  const pointer='packages/requested.json';
  if((await object(pointer).exists())[0]) {
    const requested=(await json(pointer)).version;
    if(version) assert.equal(requested,version,'Superseded guide release');
    version=requested;
    assert(valid(version));
    const target=await json('packages/'+version+'.json');
    validate(target,version);
    await load(path.join(root,'guides'),target.entries,'packages');
    assert.equal((await json(pointer)).version,version,'Superseded during assembly');
  } else {
    // Only the first baseline may be seeded with the empty index.
    assert(!version && !(await object('base/confirmed.json').exists())[0] ||
      !version && (await json('base/confirmed.json')).version==='empty');
    version='empty';
  }
  assert.deepEqual(inventory(root),base);
  fs.writeFileSync(path.join(root,'guides/release.json'),JSON.stringify({version}));
  fs.writeFileSync(record,JSON.stringify({version,base,renderer}));
}
if(require.main===module) run(process.argv[2],'_site',process.env.GUIDE_RELEASE||'').catch(e=>{
  console.error('Guide release failed',e.message);
  process.exitCode=1;
});
module.exports={validate,inventory,run};
