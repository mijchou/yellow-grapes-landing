'use strict';
const {createHash} = require('node:crypto');
const hash = value => createHash('sha256').update(value).digest('hex');
const slugOK = s => typeof s === 'string' && s.length <= 80 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && !['assets','media','index','404'].includes(s);
const idOK = s => typeof s==='string' && !!s && s.length<=128 && !/[/\\\x00-\x1f]/.test(s) &&
  !['.','..'].includes(s) && !/^__.*__$/.test(s);
class Invalid extends Error {}
function check(condition, message) { if(!condition) throw new Invalid(message); }

function galleryPath(raw,bucket,id) {
  try {
    const url = new URL(raw);
    const prefix = '/v0/b/'+bucket+'/o/';
    if (url.origin!=='https://firebasestorage.googleapis.com' || !url.pathname.startsWith(prefix)) return '';
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    const dir = 'merchants/'+id+'/photos/';
    if (!path.startsWith(dir)) return '';
    const file = path.slice(dir.length);
    return /^[\w-]+\.(jpe?g|png|webp)$/i.test(file) && !/_source[_.]/i.test(file) ? path : '';
  } catch { return ''; }
}
function isPublic(m) {
  return !!m && ['active','active_culture'].includes(m.status) && Number.isInteger(m.priority) &&
    m.priority>0 && m.show_on_map===true && typeof m.title==='string' && !!m.title.trim();
}
function merchantData(id,m,bucket) {
  if (!isPublic(m)) return null;
  const photos = new Map();
  for(const raw of Array.isArray(m.photos)?m.photos:[]) {
    const path=galleryPath(raw,bucket,id);
    if(path) photos.set(path,raw);
  }
  return {id,name:m.title.trim(),photos};
}
function clean(value,max) {
  check(value==null || (typeof value==='string' && value.length<=max),'欄位過長或格式錯誤');
  return value?.trim()||'';
}
function edition(input={}) {
  check(input && typeof input==='object','文章格式錯誤');
  return {title:clean(input.title,180),intro:clean(input.intro,600),author:clean(input.author,100),
    type:clean(input.type,80),area:clean(input.area,100),body:clean(input.body,60000),
    tags:[...new Set(clean(input.tags,300).split(/[,，、\n]/).map(s=>s.trim()).filter(Boolean))].join(', ')};
}
function draft(raw) {
  check(raw && typeof raw==='object','缺少草稿');
  const ids=raw.merchantIds, photos=raw.photos;
  check(Array.isArray(ids) && ids.length<=60 && ids.every(idOK) && new Set(ids).size===ids.length,'店家清單錯誤或重複');
  check(Array.isArray(photos) && photos.length<=60 && new Set(photos).size===photos.length &&
    photos.every(p=>typeof p==='string' && p.length<=512 && ids.some(id=>p.startsWith('merchants/'+id+'/photos/'))),'相片清單錯誤');
  const focus = n=>Number.isInteger(n) && n>=0 && n<=100?n:50;
  const cover=clean(raw.cover,512);
  check(!cover||photos.includes(cover)||/^custom-[a-f0-9]{64}$/.test(cover),'請重新選擇封面');
  return {slug:clean(raw.slug,80),month:clean(raw.month,7),zh:edition(raw.zh),en:edition(raw.en),
    english:raw.english===true,merchantIds:ids,photos,cover,focusX:focus(raw.focusX),focusY:focus(raw.focusY)};
}
function validate(d) {
  check(slugOK(d.slug),'網址請使用小寫英文字母、數字和連字號');
  check(/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(d.month),'月份格式為 YYYY-MM');
  for(const lang of d.english?['zh','en']:['zh']) {
    check(Object.values(d[lang]).every(Boolean),lang==='zh'?'請填寫完整中文內容與標籤':'英文版尚未完成，請先取消發布英文版');
  }
  check(d.merchantIds.length>0,'請至少選擇一間店家');
  check(d.photos.length>0 || d.cover,'請選擇相片或上傳封面');
}
function publicEdition(e) {
  return {...e,tags:e.tags.split(', ').filter(Boolean)};
}

// readPhoto returns null only on a confirmed missing object. Transient errors
// must abort the build rather than withdrawing valid entries.
async function project(d,merchants,readPhoto,{strict=false}={}) {
  const issues=[], shops=[], images=[], available=new Map();
  for (const id of d.merchantIds) {
    const row=merchants.get(id);
    if(!row){issues.push('店家已下架 · '+id);continue;}
    shops.push({id,name:row.name});
    for (const [key,url] of row.photos) available.set(key,{name:row.name,url});
  }
  if(!shops.length) {
    if(strict) throw new Invalid(issues.join('、')||'請先選擇店家');
    return {issues,guide:null};
  }
  let cover='';
  for (const key of d.photos) {
    const photo=available.get(key);
    const url=photo && await readPhoto(key,photo.url);
    if(!url){ issues.push('相片已移除 · '+key); continue; }
    images.push({url,name:photo.name});
    if (key===d.cover) cover=url;
  }
  if(d.cover.startsWith('custom-')) {
    cover=await readPhoto(d.cover,null);
    if(!cover) issues.push('自訂封面遺失');
  }
  if(strict) check(!issues.length,issues.join('、'));
  return {issues,guide:{slug:d.slug,month:d.month,zh:publicEdition(d.zh),
    en:d.english?publicEdition(d.en):null,shops,images,cover:cover||images[0]?.url||'',
    focusX:d.focusX,focusY:d.focusY}};
}
module.exports={draft,validate,project,merchantData,hash,idOK,slugOK,check,Invalid};
