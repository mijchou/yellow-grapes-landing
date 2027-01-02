'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const {tmpdir}=require('node:os');
const {runInNewContext}=require('node:vm');
const {stores}=require('./layout');

test('guide fallback host only registers the two guide actions and provides store and return links',t=>{
  const root=fs.mkdtempSync(join(tmpdir(),'yg-links-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const script=join(__dirname,'build-guide-links.js');
  const build=cert=>execFileSync(process.execPath,[script,root],{
    env:{...process.env,PLAY_APP_SIGNING_CERT_SHA256:cert},stdio:'pipe',
  });
  assert.throws(()=>build(''));
  build('AB'.repeat(32));
  const read=path=>fs.readFileSync(join(root,path),'utf8');
  const {applinks}=JSON.parse(read('.well-known/apple-app-site-association'));
  assert.deepEqual(applinks.details[0].components.map(item=>item['/']),['/merchant/','/map/guide/']);
  assert.deepEqual(applinks.details[0].appIDs,['4A6YA857FU.tw.com.grapes.yellow']);
  const app=JSON.parse(read('.well-known/assetlinks.json'))[0].target;
  assert.equal(app.package_name,'tw.com.grapes.yellow');
  assert.equal(app.sha256_cert_fingerprints[0],new Array(32).fill('AB').join(':'));
  for(const [route,query] of [['merchant','?id=a&guide=abc'],['map/guide','?slug=abc']]){
    const html=read(route+'/index.html');
    assert.match(html,/name="theme-color" content="#F8F4E7"/);
    assert.match(html,/background:#F8F4E7/);
    assert(html.includes(stores.ios) && html.includes(stores.android));
    const script=html.match(/<script>(.*?)<\/script>/s)[1];
    for(const search of [query,'?slug=../private','?guide=https://example.com/']){
      const root='https://guides.grapes.com.tw/';
      assert(html.includes('id="back" href="'+root+'"'));
      const back={href:root};
      runInNewContext(script,{URLSearchParams,location:{search},document:{querySelector:()=>back}});
      assert.equal(back.href,search===query?root+'abc/':root);
    }
  }
});

test('Pages cutover requires a matching Hosting index, previews and app maps exactly once',async()=>{
  const {checkMove}=require('./check-guide-move');
  const slugs=['places-001'];
  const version='a'.repeat(64);
  const reader='https://guides.grapes.com.tw';
  const index=(prefix,kind='card-title')=>slugs.map(s=>'<a class="'+kind+'" href="'+prefix+s+'/">').join('');
  let appReady=true,brokenPhoto=false,switched=false,wrongShop=false,oldShop='a',oldIndex=index('/guides/');
  const request=async input=>{
    const url=new URL(input);
    if(url.hostname==='yellow.grapes.com.tw') {
      if(url.pathname==='/guides/') return new Response(switched?'<meta content="0; url='+reader+'/">':oldIndex);
      assert.equal(url.pathname,'/guides/places-001/map.json');
      return Response.json({slug:slugs[0],schema:1,version:'b'.repeat(64),merchantIds:[oldShop]});
    }
    assert(!switched,'Subsequent landing deployments should be independent of guide delivery');
    if(url.pathname==='/') return new Response('<link rel="canonical" href="'+reader+'/">'+index('/'));
    if(url.pathname==='/cover.jpg') return new Response('cover',{
      headers:{'content-type':brokenPhoto?'text/html':'image/jpeg'},
    });
    const app=url.hostname==='asia-east1-yellow-grapes-prod.cloudfunctions.net';
    const slug=url.pathname.split('/')[app?3:1];
    assert(slugs.includes(slug));
    if(url.pathname.endsWith('/map.json'))
      return Response.json({slug,schema:1,version,merchantIds:[wrongShop&&app?'b':'a']},
        {headers:app&&appReady?{'X-Guide-Source':'hosting'}:{}});
    const canonical=reader+'/'+slug+'/';
    return new Response('<link rel="canonical" href="'+canonical+'"><meta property="og:url" content="'+canonical+'">'+
      '<meta property="og:image" content="'+reader+'/cover.jpg"><meta name="guide-version" content="'+version+'">');
  };
  await checkMove(request);
  oldIndex='';
  await assert.rejects(checkMove(request),/inventory/);
  oldIndex=index('/guides/')+'<a class="card-title" href="/guides/another/">';
  await assert.rejects(checkMove(request));
  oldIndex=index('/guides/','guide-card');
  await checkMove(request);
  oldShop='other';
  await assert.rejects(checkMove(request),/Guide data changed/);
  oldShop='a';
  appReady=false;
  await assert.rejects(checkMove(request),/previous publisher/);
  appReady=true;
  wrongShop=true;
  await assert.rejects(checkMove(request),/out of sync/);
  wrongShop=false;
  brokenPhoto=true;
  await assert.rejects(checkMove(request));
  switched=true;
  await checkMove(request);
});
