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
    assert(html.includes('name="theme-color" content="#F5E9CD"'));
    assert(html.includes('background:#F5E9CD'));
    assert(html.includes(stores.ios) && html.includes(stores.android));
    const script=html.match(/<script>(.*?)<\/script>/s)[1];
    for(const search of [query,'?slug=../private','?guide=https://example.com/']){
      const root='https://yellow.grapes.com.tw/guides/';
      const back={href:root};
      runInNewContext(script,{URLSearchParams,location:{search},document:{querySelector:()=>back}});
      assert.equal(back.href,search===query?root+'abc/':root);
    }
  }
});
