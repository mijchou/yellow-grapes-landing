'use strict';

const {gzipSync} = require('node:zlib');
const {hash, slugOK} = require('./model');
const {releaseVersion} = require('./shared/scripts/hosting-release');
const {guideOrigin,layoutImages} = require('./shared/scripts/layout');
const {origin:appOrigin} = require('./public');

// A development publish must remain private. Never use the default Hosting
// site, the app-link host, or the event publisher's site as a fallback.
const projectId = 'yellow-grapes-prod';
const site = 'yellow-grapes-guides-prod';
const hostingOrigin = 'https://' + site + '.web.app';
const config = {headers:[{glob:'**',headers:{
  'Cache-Control':'public, max-age=30, must-revalidate',
  // Inline styling is used only for cover focus.
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
}}]};
const fixed = new Set([...layoutImages,'index.html','404.html','reader.js','poster.js','guides.css','site.js','dist/output.css',
  'fonts/urbanist-latin.woff2','fonts/OFL.txt','logo/app-icon.png','robots.txt','sitemap.xml']);

function bundleOf(files, version) {
  const output=new Map(), manifest={};
  const add=(name,bytes)=>{
    const data=gzipSync(bytes,{level:9});
    const digest=hash(data);
    output.set('/'+name,{hash:digest,get:async()=>data});
    manifest['/'+name]=digest;
  };
  for(const key of fixed) if(!files.has(key)) throw Error('Missing public file: '+key);
  for(const [name,bytes] of files) {
    if(!fixed.has(name) && !/^media\/[a-f0-9]{64}\.jpg$/.test(name)) {
      const match=/^([^/]+)\/(index\.html|map\.json)$/.exec(name);
      if(!match || !slugOK(match[1]) || !files.has(match[1]+'/index.html') ||
         !files.has(match[1]+'/map.json')) throw Error('Unexpected or incomplete guide file');
    }
    add(name,bytes);
  }
  add('release.json',JSON.stringify({version}));
  return {files:output,state:{manifest}};
}

async function release(project, files, version, checkCurrent, send) {
  if(project!==projectId) throw Error('Unexpected guide Hosting project');
  return releaseVersion({project,site,config},bundleOf(files,version),checkCurrent,send);
}

async function verified(version,results,request=fetch,origin=guideOrigin,checkApp=true) {
  const stampKey=version+'-'+Date.now();
  const get=(path,base=origin)=>request(base+'/'+path+'?check='+stampKey,{
    signal:AbortSignal.timeout(12000),redirect:'manual',cache:'no-store',
  });
  const stamp=await get('release.json');
  if(!stamp.ok || (await stamp.json()).version!==version) return false;
  const index=await get('');
  if(!index.ok) return false;
  const html=await index.text();
  if(!html.includes('rel="canonical" href="'+guideOrigin+'/"')) return false;
  for(const info of results) {
    const path=info.slug+'/';
    const [page,...maps]=await Promise.all([get(path),get(path+'map.json'),
      ...(checkApp?[get(path+'map.json',appOrigin+'/guides')]:[])]);
    if (html.includes('class="card-title" href="/'+path+'"')!==info.live) return false;
    if(info.live) {
      if(!page.ok) return false;
      const article=await page.text();
      if(!article.includes('name="guide-version" content="'+info.pageVersion+'"') ||
         !article.includes('rel="canonical" href="'+guideOrigin+'/'+path+'"')) return false;
      let published;
      for(const response of maps) {
        if(!response.ok) return false;
        const map=await response.json();
        if(map.schema!==1 || map.slug!==info.slug || map.version!==info.pageVersion ||
           !Array.isArray(map.merchantIds) || !map.merchantIds.length) return false;
        if(published && JSON.stringify(published)!==JSON.stringify(map.merchantIds)) return false;
        published=map.merchantIds;
      }
    } else if (page.status!==404 || maps.some(m=>m.status!==404)) return false;
  }
  return true;
}
module.exports={projectId,site,hostingOrigin,release,verified};
