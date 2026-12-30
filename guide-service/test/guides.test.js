'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture}=require('./fixtures');
const {adminAction,panelOnly}=require('../admin');
const {buildFiles,coverPath}=require('../render');
const {merchantData,validate,draft,project,Invalid,hash}=require('../model');
const {manifestOf,publish,queueMerchant,verified}=require('../publisher');
const {related,collection,article,prose,links}=require('../shared/scripts/guides');
const deploy=require('../../scripts/guide-deploy');
const {publicFiles}=require('../../scripts/assemble-site');
const projectId='yellow-grapes-dev';
const editor=({db,bucket,id})=>(op,args={})=>adminAction(db,bucket,'editor-uid',{op,id,...args});
const build=f=>buildFiles(f.db,f.bucket,f.requests(),{linkHost:links,mapEnabled:true});
const read=(files,path)=>files.get(path).toString();
const map=files=>JSON.parse(read(files,'taipei-wine-bars/map.json'));

test('panel-only access and strict guide, slug and photo validation',async()=>{
  assert(panelOnly({token:{admin:true}}));
  for(const auth of [null,{token:{}},{token:{admin:'true'}},{token:{admin:true,preferred_merchant_id:'owner'}}]) assert(!panelOnly(auth));
  const f=await fixture(),{content,url,bucket,docs}=f;
  validate(draft(content));
  for(const input of [{slug:'../media'},{slug:'my--slug'},{month:'2026-13'},{english:true},
    {merchantIds:['a','a']},{merchantIds:['.']},{photos:['https://example.com/p']},{zh:{}}]){
    assert.throws(()=>validate(draft({...content,...input})),Invalid);
  }
  const m=docs.get('merchants/a');
  assert.equal(merchantData('a',{...m,priority:0},bucket.name),null);
  const wrong=[url('b'),url('a').replace('dev','prod'),url('a').replace('shop.jpg','_source.jpg'),
    url('a').replace('googleapis.com','other.test'),url('a').replace('shop.jpg','..%2Fsecret.jpg')];
  assert.equal(merchantData('a',{...m,photos:wrong},bucket.name).photos.size,0);
  await assert.rejects(editor(f)('get',{id:'merchants/a'}),Invalid);
  await assert.rejects(editor(f)('upload',{bytes:Buffer.from('<svg/>').toString('base64')}),Invalid);
  assert.doesNotMatch(prose('[bad](javascript:alert(1)) **<iframe>**'),/<iframe|<a /);
});

test('private draft, preview, publish five, draft six, update, review, withdraw and reopen',async()=>{
  const f=await fixture(),{content,docs,db,bucket,ids,id}=f,call=editor(f);
  const originals=structuredClone([...docs]);
  await call('save',{content,version:0});
  const saved=await call('get');
  assert.equal(saved.version,1);
  assert.equal(saved.content.zh.tags,'單杯酒, 晚餐');
  assert.equal((await call('list')).items[0].status,'draft');
  assert.equal(f.requests().length,0);
  const {html}=await call('preview',{content});
  assert.match(html,/noindex/);
  assert.match(html,/data-share disabled/);
  assert.doesNotMatch(html,/<dialog|poster\.js|src="\/images\//);
  assert.match(html,/Shop e/);
  assert.doesNotMatch(html,/PRIVATE TRANSLATION|<script>alert|unselected|<script src/);
  await assert.rejects(call('save',{version:0,content}),/另一個編輯/);
  await call('publish',{version:1});
  const first=await build(f);
  assert.deepEqual(map(first.files).merchantIds,ids.slice(0,5));
  const page=read(first.files,'taipei-wine-bars/index.html');
  for(const html of [read(first.files,'index.html'),page]){
    assert.match(html,/class="has-store-badges section-page"/);
    assert.match(html,/name="theme-color" content="#EBF9FF"/);
    const header=html.split('</header>')[0];
    assert.match(header,/class="wordmark" href="\/"/);
    assert.doesNotMatch(header,/回到首頁|>Home</);
    assert.match(header,/href="\/guides\/" aria-current="page">.*選店指南.*Guides/);
    assert.equal(header.match(/-download\.png/g).length,2);
  }
  assert.match(page,/2026 五月/);
  assert(first.files.has('poster.js') && page.includes('src="/guides/poster.js"'));
  assert(page.includes('分享圖卡') && page.includes('複製文章連結'));
  assert.match(page,/May 2026/);
  assert.match(page,/og:image" content="https:\/\/yellow.grapes.com.tw\/guides\/media\//);
  assert.match(page,/map\/guide\/\?slug=taipei-wine-bars/);
  assert.match(page,/&lt;script&gt;/);
  assert.match(page,/<strong>店家<\/strong>/);
  for(const [key,value] of first.files) if(!key.endsWith('.jpg')){
    assert.doesNotMatch(value.toString(),/PRIVATE TRANSLATION|private-address|editor-uid|do-not-publish|unselected|firebasestorage|_guides\//);
  }
  const six={...content,merchantIds:ids,english:true,en:{...content.zh,title:'Taipei stroll'}};
  await call('save',{version:1,content:six});
  assert.match((await call('preview',{content:six})).html,/Shop f/);
  assert.equal(map((await build(f)).files).merchantIds.length,5);
  await assert.rejects(call('save',{version:2,content:{...six,slug:'change'}}),/發布後/);
  await assert.rejects(call('publish',{version:1}),/草稿已變更/);
  await call('publish',{version:2});
  const second=await build(f);
  assert.deepEqual(map(second.files).merchantIds,ids);
  assert.match(read(second.files,'index.html'),/Taipei stroll/);
  assert.deepEqual([...docs].filter(([key])=>key.startsWith('merchants/')),originals);
  await publish(db,bucket,projectId);
  assert.equal((await call('get')).status,'staged');
  assert.equal((await call('get')).live,false);
  assert(!f.objects.has('_guides/packages/requested.json'));
  docs.get('merchants/b').show_on_map=false;
  await queueMerchant(db,'b');
  assert(docs.get('guideJobs/current').pending);
  const third=await build(f);
  assert.deepEqual(map(third.files).merchantIds,ids.slice(1));
  assert.doesNotMatch(read(third.files,'taipei-wine-bars/index.html'),/Shop b/);
  await publish(db,bucket,projectId);
  assert.match((await call('get')).issues.join(' '),/中、英 · 店家已下架/);
  await assert.rejects(call('publish',{version:2}),/店家已下架/);
  await call('unpublish',{version:2});
  const empty=await build(f);
  assert(!empty.files.has('taipei-wine-bars/map.json'));
  assert(!empty.files.has('taipei-wine-bars/index.html'));
  assert.doesNotMatch(read(empty.files,'index.html'),/taipei-wine-bars/);
  assert.equal((await call('get')).content.zh.title,content.zh.title);
  assert(docs.has('guideSlugs/'+content.slug));
  assert(docs.has('guideDrafts/'+id));
});

test('removed photos never cause automatic selection, even when the last shop disappears',async()=>{
  const f=await fixture(),call=editor(f);
  await call('save',{version:0,content:f.content});
  await call('publish',{version:1});
  const rows=new Map(['a','b'].map(k=>[k,merchantData(k,f.docs.get('merchants/'+k),f.bucket.name)]));
  const result=await project(draft(f.content),rows,async path=>path===f.path('b')?path:null);
  assert.equal(result.guide.cover,f.path('b'));
  assert.equal(result.guide.images.length,1);
  f.docs.get('merchants/a').photos.shift();
  f.objects.delete(f.path('b'));
  const missing=await build(f);
  assert(missing.results[0].live);
  assert.equal(missing.results[0].issues.length,2);
  assert(![...missing.files.keys()].some(k=>k.endsWith('.jpg')));
  assert.match(read(missing.files,'index.html'),/guide-monogram/);
  for(const key of f.ids) f.docs.delete('merchants/'+key);
  const withdrawn=await build(f);
  assert(!withdrawn.results[0].live);
  assert.equal(withdrawn.files.size,4);
  assert.equal((await call('get')).content.photos.length,2);
});

test('a custom cover stays private until approved, never adds an unselected gallery photo or survives withdrawal',async()=>{
  const f=await fixture(),call=editor(f);
  const {key}=await call('upload',{bytes:f.objects.get(f.path('d')).toString('base64')});
  assert(f.objects.has(coverPath(f.id,key)));
  const content={...f.content,cover:key,photos:[]};
  await call('save',{version:0,content});
  assert((await call('get')).cover.length);
  await call('publish',{version:1});
  assert.match(read((await build(f)).files,'taipei-wine-bars/index.html'),/guide-still/);
  for(const id of f.ids) f.docs.get('merchants/'+id).status='closed';
  assert.equal((await build(f)).files.size,4);
});

test('duplicate slugs stay reserved and network errors cannot silently drop an image',async()=>{
  const f=await fixture(),call=editor(f);
  for(const id of [f.id,'12345678901234567890']) await call('save',{id,content:f.content,version:0});
  await call('publish',{version:1});
  await assert.rejects(call('publish',{id:'12345678901234567890',version:1}),/其他指南/);
  await assert.rejects(buildFiles(f.db,{name:f.bucket.name,file:()=>({getMetadata:async()=>{throw Error('offline');}})},f.requests(),{}),/offline/);
});

test('only a matching collection, article and map confirm delivery. Withdrawn URLs must return 404',async()=>{
  const f=await fixture(),call=editor(f);
  await call('save',{content:f.content,version:0});
  await call('publish',{version:1});
  for(const offline of [false,true]){
    if(offline) await call('unpublish',{version:1});
    const {files,results}=await build(f);
    const manifest=manifestOf(files),{version}=manifest;
    deploy.validate(manifest,version);
    const get=async url=>{
      const path=new URL(url).pathname.slice('/guidePublic/guides/'.length);
      const key=!path||path.endsWith('/')?path+'index.html':path;
      if(key==='release.json') return Response.json({version});
      return files.has(key)?new Response(files.get(key)):new Response('',{status:404});
    };
    assert(await verified(version,results,get));
    assert(!await verified(hash('wrong'),results,get));
    const broken=async url=>url.includes('map.json')?Response.json({version:'wrong'}):get(url);
    assert(!await verified(version,results,broken));
    const entries={...manifest.entries,'../index.html':hash('invalid')};
    const rogue=hash(JSON.stringify(entries));
    assert.throws(()=>deploy.validate({entries,version:rogue,renderer:1},rogue));
  }
  assert(publicFiles.includes('404.html'));
  assert(!publicFiles.some(p=>p.includes('preview')));
});

test('collection counts, selected-only gallery and related articles follow editorial order',()=>{
  const row={zh:{area:'台北',tags:['餐酒'],title:'A',intro:'B',author:'C',type:'D',body:'E'},
    month:'2026-05',slug:'one',shops:[],images:[{name:'A',url:'img'}]};
  const other=(slug,area,tags)=>({...row,slug,zh:{...row.zh,area,tags}});
  const guides=[row,other('two','台中',['餐酒']),other('three','台北',[]),other('four','台北',['餐酒']),other('five','高雄',[])];
  assert.deepEqual(related(row,guides).map(g=>g.slug),['four','three','two']);
  for(const n of [0,1,2,3,5]) assert.equal((collection(guides.slice(0,n)).match(/class="guide-card"/g)||[]).length,n);
  const card=collection([row]).match(/<article class="guide-card">([\s\S]*?)<\/article>/)[1];
  const anchors=[...card.matchAll(/<a class="([^"]+)" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(anchors.map(m=>[m[1],m[2]]),[['card-image guide-cover','/guides/one/'],['card-title','/guides/one/']]);
  assert.match(anchors[0][3],/guide-monogram/);
  assert.equal(anchors[1][3],'<span lang="zh-Hant">A</span>');
  assert.doesNotMatch(anchors[0][3]+anchors[1][3],/guide-(meta|summary|tags)/);
  assert.doesNotMatch(article(row,[]),/data-step|guide-related|guide-map/);
});

test('Pages builds preserve every non-guide byte, reject stale packages and remove withdrawn assets',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const baseDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'guide-test-'));
  t.after(()=>fs.rmSync(baseDir,{recursive:true,force:true}));
  const f=await fixture(),call=editor(f),record=path.join(baseDir,'candidate.json');
  const root=path.join(baseDir,'site');
  const write=(name,text)=>{
    const file=path.join(root,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,text);
  };
  for (const route of ['index.html','CNAME','.well-known/apple-app-site-association','merchant/index.html',
    'map/events/index.html','privacy.html','terms.html','manager-invite/index.html','guides/index.html'])
    write(route,'frozen '+route);
  const base=deploy.inventory(root);
  const assemble=(version='',dir=root)=>deploy.run('assemble',dir,version,f.bucket,null,record);
  const confirm=()=>deploy.run('confirm',root,'',f.bucket,
    async()=>Response.json(JSON.parse(fs.readFileSync(record))),record);
  await assemble();
  await confirm();
  await call('save',{version:0,content:f.content});
  await call('publish',{version:1});
  async function candidate(){
    const {files}=await build(f),manifest=manifestOf(files);
    await require('../publisher').stage(f.bucket,files,manifest);
    f.objects.set('_guides/packages/requested.json',Buffer.from(JSON.stringify({version:manifest.version})));
    return manifest.version;
  }
  const first=await candidate();
  const release=path.join(baseDir,'release');
  await assemble(first,release);
  assert.deepEqual(deploy.inventory(release),base);
  assert(fs.existsSync(path.join(release,'guides/taipei-wine-bars/map.json')));
  await confirm();
  await assert.rejects(assemble(),/fresh site assembly/);
  const fresh=path.join(baseDir,'fresh');
  fs.cpSync(root,fresh,{recursive:true,filter:file=>path.basename(file)!=='release.json'});
  await assemble('',fresh);
  assert(fs.existsSync(path.join(fresh,'guides/taipei-wine-bars/map.json')));
  await call('unpublish',{version:1});
  const next=await candidate();
  const withdrawn=path.join(baseDir,'withdrawn');
  await assert.rejects(assemble(first,path.join(baseDir,'superseded')),/Superseded/);
  await assemble(next,withdrawn);
  assert.deepEqual(deploy.inventory(withdrawn),base);
  assert(!fs.existsSync(path.join(withdrawn,'guides/taipei-wine-bars')));
  assert(!fs.existsSync(path.join(withdrawn,'guides/media')));
  await assert.rejects(deploy.run('guard',root,'',null,async()=>Response.json({version:first})),/Existing guides/);
});

test('staging failures retry without losing drafts and pending jobs survive concurrent changes',async()=>{
  const f=await fixture(),call=editor(f);
  await call('save',{version:0,content:f.content});
  await call('publish',{version:1});
  const bad={name:f.bucket.name,file:()=>({getMetadata:async()=>{throw Error('offline');}})};
  await publish(f.db,bad,projectId);
  assert.equal((await call('get')).status,'failed');
  await call('retry',{version:1});
  assert.equal(f.docs.get('guideJobs/current').retryAt,0);
  let edited=false;
  const racing={name:f.bucket.name,file(key){
    const ref=f.bucket.file(key);
    return {...ref,save:async(...args)=>{
      if(!edited){edited=true;await call('unpublish',{version:1});}
      await ref.save(...args);
    }};
  }};
  await publish(f.db,racing,projectId);
  assert.equal((await call('get')).status,'pending');
  await publish(f.db,f.bucket,projectId);
  assert.equal((await call('get')).status,'offline');
  assert.equal((await call('get')).content.slug,f.content.slug);
});

test('immediate reader restricts article, shop list and selected photos to the latest public release', async()=>{
  const {publicFile,origin}=require('../public');
  const f=await fixture(),call=editor(f);
  const get=async url=>{
    const data=await publicFile(f.bucket,new URL(url).pathname.slice(new URL(origin).pathname.length));
    return data?new Response(data.body):new Response(null,{status:404});
  };
  const release=async()=>{
    const {files,results}=await build(f),manifest=manifestOf(files);
    await require('../publisher').stage(f.bucket,files,manifest);
    f.objects.set('_guides/packages/requested.json',Buffer.from(JSON.stringify({version:manifest.version})));
    assert(await verified(manifest.version,results,get));
    return files;
  };
  assert.match((await publicFile(f.bucket,'/guides/')).body,/第一篇/);
  await call('save',{version:0,content:f.content});
  for (const path of ['/guides/taipei-wine-bars/','/guides/../','/guides/media/abc.jpg',
    '/_guides/packages/requested.json','/guides/reader.js','/guides/%2e%2e/']) {
    assert.equal(await publicFile(f.bucket,path),null);
  }
  await call('publish',{version:1});
  const files=await release();
  const media='/guides/'+[...files.keys()].find(k=>k.endsWith('.jpg'));
  assert.equal((await publicFile(f.bucket,media)).type,'image/jpeg');
  assert.equal((await publicFile(f.bucket,'/guides/taipei-wine-bars/map.json')).type,'application/json');
  await call('unpublish',{version:1});
  await release();
  assert.equal(await publicFile(f.bucket,media),null);
  assert.equal(await publicFile(f.bucket,'/guides/taipei-wine-bars/'),null);
});
