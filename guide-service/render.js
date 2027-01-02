'use strict';
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const sharp=require('sharp');
const {collection,article,links}=require('./shared/scripts/guides');
const {layout,guideOrigin,badgeFiles,guideBackground,guideImages}=require('./shared/scripts/layout');
const {siteOrigin}=require('./shared/scripts/legal.config');
const {hash,project,merchantData,check,slugOK}=require('./model');
const asset=path=>readFileSync(join(__dirname,'shared',path));
async function merchants(db,bucket,ids) {
  const rows=new Map();
  if(!ids.length) return rows;
  const docs=db.merchantRows?await db.merchantRows(ids):
    await db.getAll(...ids.map(id=>db.collection('merchants').doc(id)));
  for (const doc of docs) {
    const row=merchantData(doc.id,doc.data(),bucket.name);
    if(row) rows.set(doc.id,row);
  }
  return rows;
}
async function download(bucket,path) {
  const file=bucket.file(path);
  try {
    const [meta]=await file.getMetadata();
    check(Number(meta.size)<=10*1024*1024,'相片過大');
    return (await file.download())[0];
  } catch(err){ if(+err.code===404) return null; throw err; }
}
const coverPath=(id,key)=>'_guides/covers/'+id+'/'+key+'.jpg';
async function convert(data,width) {
  const input=sharp(data,{limitInputPixels:40000000});
  check(['jpeg','png','webp'].includes((await input.metadata()).format),'相片格式錯誤');
  return input.rotate().resize({width,height:1800,fit:'inside',withoutEnlargement:true})
    .jpeg({quality:86,mozjpeg:true}).toBuffer();
}
async function preview(db,bucket,id,d) {
  const rows=await merchants(db,bucket,d.merchantIds);
  const {guide}=await project(d,rows,async(key,url)=>{
    if(url) return (await bucket.file(key).exists())[0]?url:null;
    const image=await download(bucket,coverPath(id,key));
    return image?'data:image/jpeg;base64,'+(await convert(image,900)).toString('base64'):null;
  },{strict:true});
  check(guide,'請先選擇店家');
  let raw=article(guide,[],{linkHost:links,mapEnabled:true,preview:true});
  for(const file of badgeFiles) {
    raw=raw.replaceAll(`src="/${file}"`,`src="data:image/png;base64,${asset(file).toString('base64')}"`);
  }
  // The private iframe is sandboxed without same-origin access or navigation.
  const css=asset('dist/output.css').toString()
    .replace('/'+guideBackground,'data:image/svg+xml;base64,'+asset(guideBackground).toString('base64'))
    .replace('/fonts/urbanist-latin.woff2',
    'data:font/woff2;base64,'+asset('fonts/urbanist-latin.woff2').toString('base64'))+asset('guides/guides.css');
  return raw.replace(/<link [^>]+>|<script [^>]+><\/script>/g,'')
    .replace('<head>',()=>`<head><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><style>${css}</style>`)
    .replace('</body>',()=>`<script>${asset('site.js')}
      document.querySelectorAll('a').forEach(a=>a.onclick=e=>e.preventDefault());
      ${asset('guides/reader.js')}
    </script></body>`);
}

async function buildFiles(db,bucket,requests,options) {
  const files=new Map(),results=[],guides=[];
  const put=(path,content)=>files.set(path,Buffer.from(content));
  const cache=new Map();
  function image(bytes) {
    const name='media/'+hash(bytes)+'.jpg';
    files.set(name,bytes);
    return '/'+name;
  }
  for (const {id,data} of requests) {
    check(slugOK(data.slug),'無效的網址');
    const info={id,request:data.request,slug:data.slug,live:false,issues:[],version:data.version};
    results.push(info);
    if (!data.target) {
      info.issues=data.issues||[];
      continue;
    }
    const snap=await db.doc('guideRevisions/'+id+'/versions/'+data.target).get();
    check(snap.exists,'找不到已確認的版本');
    const d=snap.data().content;
    check(d.slug===data.slug && !guides.some(g=>g.slug===d.slug),'指南網址不符或重複');
    const rows=await merchants(db,bucket,d.merchantIds);
    const {guide,issues}=await project(d,rows,async(key)=>{
      const path=key.startsWith('custom-')?coverPath(id,key):key;
      if(cache.has(path)) return cache.get(path);
      const bytes=await download(bucket,path);
      if(!bytes) return null;
      const url=image(await convert(bytes,1800));
      cache.set(path,url);
      return url;
    });
    info.issues=issues.map(issue=>(d.english?'中、英 · ':'中文 · ')+issue);
    if (!guide) continue;
    if(guide.cover) {
      const bytes=files.get(guide.cover.slice(1));
      const {width,height}=await sharp(bytes).metadata();
      const w=Math.min(width,Math.round(height*1200/630)), h=Math.max(1,Math.round(w*630/1200));
      const left=Math.round((width-w)*guide.focusX/100), top=Math.round((height-h)*guide.focusY/100);
      guide.shareImage=image(await sharp(bytes).extract({left,top,width:w,height:h}).resize(1200,630).jpeg().toBuffer());
    }
    guide.version=hash(JSON.stringify(guide));
    info.live=true;
    info.pageVersion=guide.version;
    guides.push(guide);
  }
  guides.sort((a,b)=>b.month.localeCompare(a.month)||a.slug.localeCompare(b.slug));
  put('index.html',collection(guides));
  for(const file of ['reader.js','poster.js','guides.css']) put(file,asset('guides/'+file));
  for(const file of [...guideImages,'site.js','dist/output.css','fonts/urbanist-latin.woff2','fonts/OFL.txt','logo/app-icon.png'])
    put(file,asset(file));
  put('404.html',layout({path:'/guides/',landingBase:siteOrigin,canonical:guideOrigin+'/',
    title:{zh:'找不到指南',en:'Guide unavailable'},description:'Guide unavailable',
    head:'  <meta name="robots" content="noindex">',languages:['zh','en'],initial:'zh',
    main:'<main id="main" class="frame page-intro"><h1>找不到指南 · Guide unavailable</h1><a href="/">← 選店指南 · Guides</a></main>'}));
  put('robots.txt',`User-agent: *\nAllow: /\nSitemap: ${guideOrigin}/sitemap.xml\n`);
  const urls=['/',...guides.map(g=>'/'+g.slug+'/')];
  put('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    urls.map(path=>'<url><loc>'+guideOrigin+path+'</loc></url>').join('\n')+'</urlset>');
  for(const g of guides) {
    put(g.slug+'/index.html',article(g,guides,options));
    put(g.slug+'/map.json',JSON.stringify({schema:1,slug:g.slug,version:g.version,
      title:g.zh.title,titleEn:g.en?.title||'',merchantIds:g.shops.map(s=>s.id)}));
  }
  return {files,results};
}
module.exports={merchants,download,preview,buildFiles,convert,coverPath};
