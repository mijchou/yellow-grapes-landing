'use strict';
const {mkdirSync,writeFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const {stores,themeColor}=require('./layout');
const root=process.argv[2]?resolve(process.argv[2]):resolve(__dirname,'../guide-links/public');
const dir=join(root,'.well-known');
if(!process.env.PLAY_APP_SIGNING_CERT_SHA256) throw Error('Provide the Play signing fingerprint');
execFileSync(process.execPath,[join(__dirname,'build-association-files.js'),dir]);
const file=join(dir,'apple-app-site-association');
const json=JSON.parse(require('node:fs').readFileSync(file));
json.applinks.details[0].components=[{'/':'/merchant/'},{'/':'/map/guide/'}];
writeFileSync(file,JSON.stringify(json));
for(const target of ['merchant','map/guide']) {
  mkdirSync(join(root,target),{recursive:true});
  writeFileSync(join(root,target,'index.html'),`<!doctype html><html lang="zh-Hant">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="theme-color" content="${themeColor}">
<title>選店指南 · Yellow Grapes</title>
<style>body{margin:12vh auto;padding:2rem;max-width:29rem;background:${themeColor};color:#312f29;font:1rem/1.75 system-ui}h1{font:2rem Georgia,serif;letter-spacing:.08em}a{display:inline-block;margin:.5rem .4rem .5rem 0;color:inherit}nav a{padding:.6rem 1.2rem;border-radius:2rem;background:#312f29;color:#f7f4ea}</style>
<main>YELLOW GRAPES<h1>選店指南</h1>
<p>請安裝或更新 Yellow Grapes，再回指南點選開啟。如果仍無法開啟，請使用手機的預設瀏覽器。</p>
<p lang="en">Install or update Yellow Grapes. Return to the guide and tap the app link again in your phone’s browser.</p>
<nav><a href="${stores.ios}">App Store</a><a href="${stores.android}">Google Play</a></nav>
<a id="back" href="https://yellow.grapes.com.tw/guides/">← 回到選店指南 · Back to guides</a></main>
<script>const q=new URLSearchParams(location.search),slug=q.get('slug')||q.get('guide');if(slug&&/^[a-z0-9-]{1,80}$/.test(slug))document.querySelector('#back').href+=slug+'/';</script></html>`);
}
