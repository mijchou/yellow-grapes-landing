'use strict';
const {randomUUID}=require('node:crypto');
const {draft,validate,check,Invalid,hash,project,slugOK}=require('./model');
const {merchants,preview,convert,coverPath,download}=require('./render');

function panelOnly(auth) {
  return auth?.token?.admin===true && auth.token.preferred_merchant_id==null;
}
function nextJob() {
  return {generation:randomUUID(),pending:true,queuedAt:Date.now(),sentAt:0,retryAt:0,error:''};
}
function summary(doc,release) {
  const {version,content,updatedAt}=doc.data();
  return {id:doc.id,title:content.zh.title,slug:content.slug,version,updatedAt,
    live:release?.live===true,publishedVersion:release?.publishedVersion||0,
    status:release?.status||'draft',issues:release?.issues||[],error:release?.error||''};
}
async function adminAction(db,bucket,uid,input) {
  const {op,id,version}=input||{};
  const drafts=db.collection('guideDrafts'), releases=db.collection('guideReleases');
  if(op==='list') {
    const [docs,live]=await Promise.all([drafts.select('version','content.zh.title','content.slug','updatedAt').get(),releases.get()]);
    const rows=new Map(live.docs.map(s=>[s.id,s.data()]));
    return {items:docs.docs.map(d=>summary(d,rows.get(d.id))).sort((a,b)=>b.updatedAt-a.updatedAt)};
  }
  check(typeof id==='string' && /^[A-Za-z0-9]{20}$/.test(id),'無效的指南編號');
  const ref=drafts.doc(id),release=releases.doc(id);
  if(op==='get') {
    const [doc,live]=await Promise.all([ref.get(),release.get()]);
    check(doc.exists,'找不到指南');
    const content=doc.data().content;
    let cover='';
    if(content.cover.startsWith('custom-')) {
      const bytes=await download(bucket,coverPath(id,content.cover));
      if(bytes) cover=(await convert(bytes,800)).toString('base64');
    }
    return {...summary(doc,live.data()),content,cover,locked:!!live.data()?.slug};
  }
  if(op==='upload') {
    check(typeof input.bytes==='string' && input.bytes.length<7200000 &&
      Buffer.byteLength(input.bytes,'base64')<=5*1024*1024,'封面上限為 5 MB');
    let bytes;
    try {bytes=await convert(Buffer.from(input.bytes,'base64'),2000);}
    catch {throw new Invalid('請上傳有效的 JPG、PNG 或 WebP 相片');}
    const key='custom-'+hash(bytes);
    // The shared media bucket has an image processor. This cover is already
    // normalized. Preserve its content hash and avoid an orphaned thumbnail.
    await bucket.file(coverPath(id,key)).save(bytes,{resumable:false,metadata:{
      contentType:'image/jpeg',cacheControl:'private,no-store',metadata:{optimized:'true'}
    }});
    return {key,cover:(await convert(bytes,800)).toString('base64')};
  }
  if(op==='preview') {
    const d=draft(input.content);
    validate(d);
    return {html:await preview(db,bucket,id,d)};
  }
  check(['publish','save','unpublish','retry'].includes(op),'不支援此操作');
  const request=randomUUID();
  const saved=op==='save'?draft(input.content):null;
  if(saved?.cover.startsWith('custom-')) {
    check((await bucket.file(coverPath(id,saved.cover)).exists())[0],'請重新上傳封面');
  }
  if(op==='publish') {
    const doc=await ref.get();
    check(doc.exists && doc.data().version===version,'草稿已變更，請重新載入');
    const d=doc.data().content;
    validate(d);
    const rows=await merchants(db,bucket,d.merchantIds);
    await project(d,rows,async(key,url)=>{
      const path=url?key:coverPath(id,key);
      return (await bucket.file(path).exists())[0]?key:null;
    },{strict:true});
  }
  return db.runTransaction(async tx=>{
    const [doc,live]=await Promise.all([tx.get(ref),tx.get(release)]);
    const previous=live.data();
    check((doc.data()?.version??0)===version,'另一個編輯已變更此草稿，請保留內容並重新載入');
    if(op==='save') {
      check(!previous?.slug||saved.slug===previous.slug,'首次發布後無法變更網址');
      tx.set(ref,{content:saved,version:version+1,updatedAt:Date.now(),updatedBy:uid});
      return {version:version+1};
    }
    check(doc.exists && (previous || op==='publish'),'請先儲存草稿');
    const content=doc.data().content;
    check(slugOK(content.slug),'無效的網址');
    if(op==='publish') {
      const slot=db.collection('guideSlugs').doc(content.slug);
      const owner=await tx.get(slot);
      check(!owner.exists||owner.data().id===id,'此網址已用於其他指南');
      tx.set(slot,{id});
      const revision=db.doc('guideRevisions/'+id+'/versions/'+request);
      tx.create(revision,{content,uid,version,approvedAt:Date.now()});
    }
    const target=op==='retry'?previous.target:op==='publish'?request:null;
    tx.set(release,{request,slug:content.slug,target,version:op==='retry'?previous.version:version,
      ...(op==='unpublish'?{issues:[]}:{}),
      merchantIds:op==='retry'?previous.merchantIds:target?content.merchantIds:[],
      requestedBy:uid,requestedAt:Date.now(),status:'pending',error:''},{merge:true});
    tx.set(db.doc('guideJobs/current'),nextJob(),{merge:true});
    return {request};
  });
}
module.exports={adminAction,panelOnly,nextJob};
