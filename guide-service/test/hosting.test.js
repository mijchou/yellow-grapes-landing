'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {fixture}=require('./fixtures');
const {adminAction}=require('../admin');
const {publish,manifestOf}=require('../publisher');
const {buildFiles}=require('../render');
const {hash}=require('../model');
const {site,release,verified,projectId}=require('../hosting');
const {serve,origin}=require('../public');
const {guideOrigin}=require('../shared/scripts/layout');

// Exercise the production pipeline in memory. No live credentials or network.
function host(){
  let latest=new Map(), pending, count=0;
  const uploads=new Map();
  async function send(method,url,body) {
    if(method==='GET'){
      assert.equal(url,'https://firebasehosting.googleapis.com/v1beta1/projects/yellow-grapes-prod/sites/yellow-grapes-guides-prod');
      return {name:'projects/123/sites/'+site};
    }
    if(url.endsWith('/versions')){
      assert.match(body.config.headers[0].headers['Content-Security-Policy'],/script-src 'self'/);
      pending=new Map();
      return {name:'sites/'+site+'/versions/1'};
    }
    if(url.endsWith(':populateFiles')){
      for(const [name,digest] of Object.entries(body.files)) pending.set(name,digest);
      return {uploadUrl:'https://upload-firebasehosting.googleapis.com/upload',
        uploadRequiredHashes:[...new Set(Object.values(body.files))].filter(k=>!uploads.has(k))};
    }
    if(url.includes('/upload/')){
      assert.equal(hash(body),url.split('/').pop());
      uploads.set(hash(body),gunzipSync(body));
    } else if(method==='PATCH') assert.equal(body.status,'FINALIZED');
    else {
      assert(url.includes('/releases?versionName=sites/'+site+'/versions/1'));
      for(const key of pending.values()) assert(uploads.has(key));
      latest=pending;
      count++;
    }
    return {};
  }
  const request=async url=>{
    if(url.startsWith(origin+'/')) return appResponse(new URL(url).pathname.slice('/guidePublic'.length),request);
    const parsed=new URL(url);
    assert.equal(parsed.origin,guideOrigin);
    const path=parsed.pathname;
    const data=uploads.get(latest.get(path.endsWith('/')?path+'index.html':path));
    return data?new Response(data):new Response(null,{status:404});
  };
  return {request,get count(){return count;},send,
    release:(...args)=>release(...args,send),
    verified:(version,results)=>verified(version,results,request)};
}

async function appResponse(path,request,method='GET'){
  let status=200;
  return serve({method,path},{
    set(){},status(s){status=s;return this;},end(){return new Response(null,{status});},
    json(data){return Response.json(data);},
  },request);
}

test('dedicated Hosting publishes and updates approved guides, retains drafts, and withdraws all related files',async t=>{
  const old=process.env.GUIDES_DELIVERY;
  t.after(()=>{if(old==null)delete process.env.GUIDES_DELIVERY;else process.env.GUIDES_DELIVERY=old;});
  process.env.GUIDES_DELIVERY='hosting';
  const f=await fixture(), mock=host();
  // Match the fixture's photo bucket when rendering from the production adapter.
  const bucket={...f.bucket,name:projectId+'-media'};
  for(const [key,shop] of f.docs) if(key.startsWith('merchants/'))
    shop.photos=shop.photos.map(v=>v.replace(f.bucket.name,bucket.name));
  const edit=(op,version,content)=>adminAction(f.db,bucket,'editor',{op,id:f.id,version,content});
  const push=()=>publish(f.db,bucket,projectId,mock);
  const base=guideOrigin+'/'+f.content.slug+'/';
  await edit('save',0,f.content);
  await edit('publish',1);
  await push();
  assert.equal(mock.count,1);
  assert.equal((await edit('get')).status,'live');
  const page=await (await mock.request(base)).text();
  for(const href of [base, 'https://events.grapes.com.tw/','https://yellow.grapes.com.tw/','/']) {
    assert(page.includes('href="'+href+'"'),href);
  }
  assert(page.includes('property="og:url" content="'+base+'"'));
  assert.doesNotMatch(page,/guidePublic|href="\/guides\/|firebasestorage|PRIVATE TRANSLATION/);
  assert.match(await (await mock.request(guideOrigin+'/sitemap.xml')).text(),/taipei-wine-bars/);
  const media=[...page.matchAll(/(?:href|src|content)="(?:https:\/\/guides\.grapes\.com\.tw)?(\/media\/[^"]+)"/g)].map(m=>guideOrigin+m[1]);
  assert(media.length>=3);
  for(const url of media) assert.equal((await mock.request(url)).status,200);
  const map=origin+'/guides/'+f.content.slug+'/map.json';
  assert.deepEqual((await (await mock.request(map)).json()).merchantIds,f.ids.slice(0,5));
  f.docs.get('guideJobs/current').checkedAt=0;
  await push();
  assert.equal(mock.count,1,'an unchanged digest must not create a release');
  await edit('save',1,{...f.content,merchantIds:f.ids,zh:{...f.content.zh,title:'Updated'}});
  assert.doesNotMatch(await (await mock.request(base)).text(),/Updated/);
  await edit('publish',2);
  await push();
  assert.match(await (await mock.request(base)).text(),/Updated/);
  assert.deepEqual((await (await mock.request(map)).json()).merchantIds,f.ids);
  await edit('unpublish',2);
  await push();
  assert.equal(mock.count,3);
  assert.equal((await edit('get')).status,'offline');
  for(const url of [map,base,base+'map.json',...media]) assert.equal((await mock.request(url)).status,404);
  assert.doesNotMatch(await (await mock.request(guideOrigin+'/sitemap.xml')).text(),/taipei-wine-bars/);
  assert.equal((await edit('get')).content.zh.title,'Updated');
  assert(!f.objects.has('_guides/packages/requested.json'));
});

test('wrong projects, unexpected paths, wrong sites and stale jobs fail before a public release',async()=>{
  const f=await fixture(),mock=host(),noChange=async()=>{};
  const {files}=await buildFiles(f.db,f.bucket,[],{});
  const {version}=manifestOf(files);
  await assert.rejects(mock.release('yellow-grapes-dev',files,version,noChange),/Unexpected guide Hosting project/);
  await assert.rejects(release(projectId,files,version,noChange,async()=>({name:'projects/123/sites/yellow-grapes-links'})),/Wrong Hosting target/);
  await assert.rejects(mock.release(projectId,files,version,async()=>{throw Error('superseded');}),/superseded/);
  for(const key of ['../bad','drafts/guide.txt','_guides/covers/private.jpg','lonely/map.json']){
    await assert.rejects(mock.release(projectId,new Map([...files,[key,Buffer.from('private')]]),version,noChange),/Unexpected or incomplete/);
  }
  assert.equal(mock.count,0);
});

test('app compatibility endpoint accepts only guide maps and distinguishes outages from withdrawals',async()=>{
  let called=false;
  const bad=async()=>{called=true;return new Response(null,{status:500});};
  assert.equal((await appResponse('/guides/a/',bad)).status,410);
  for(const p of ['/guides/../map.json','/guides/media/map.json','/guides/a/map.json/','/guides/a%2fb/map.json','/guides/a/index.html'])
    assert.equal((await appResponse(p,bad)).status,404);
  assert.equal((await appResponse('/guides/a/map.json',bad,'POST')).status,405);
  assert.equal(called,false);
  assert.equal((await appResponse('/guides/a/map.json',bad)).status,503);
  assert.equal((await appResponse('/guides/a/map.json',async()=>Response.json({slug:'b',schema:1,merchantIds:[]}))).status,503);
});
