'use strict';
const assert=require('node:assert/strict');
const sharp=require('sharp');

// A small, offline adapter for the Firestore and Storage calls used by guides.
// Reject any attempt to write a merchant, event, user or policy in these tests.
async function fixture() {
  const docs=new Map(),objects=new Map();
  function snapshot(key) {
    const data=structuredClone(docs.get(key));
    return {id:key.split('/').pop(),exists:!!data,data:()=>data};
  }
  function write(key,data,opts={}) {
    assert.match(key,/^guide(Drafts|Revisions|Releases|Slugs|Jobs)\//);
    docs.set(key,structuredClone({...opts.merge?docs.get(key):{},...data}));
  }
  function doc(key) {
    return {key,get:async()=>snapshot(key),set:async(data,opts)=>write(key,data,opts)};
  }
  function collection(path) {
    const c={
      doc:id=>doc(path+'/'+id),select:()=>c,limit:()=>c,
      where:(key,op,id)=>{c.filter=d=>d[key].includes(id);return c;},
      async get() {
        const items=[...docs.keys()].filter(k=>k.split('/')[0]===path &&
          (!c.filter||c.filter(docs.get(k)))).map(snapshot);
        return {docs:items,empty:!items.length};
      }
    };
    return c;
  }
  const db={doc,collection,getAll:(...refs)=>Promise.all(refs.map(r=>r.get())),
    runTransaction:async fn=>{
      const writes=[];
      const result=await fn({get:r=>r.get(),set:(...args)=>writes.push(args),
        create:(ref,value)=>{assert(!docs.has(ref.key));writes.push([ref,value]);},
        update:(ref,value)=>{assert(docs.has(ref.key));writes.push([ref,value,{merge:true}]);}});
      for(const [ref,value,opts] of writes) write(ref.key,value,opts);
      return result;
    }};
  const bucket={name:'yellow-grapes-dev-media',file(key) {
    return {
      exists:async()=>[objects.has(key)],
      getMetadata:async()=>{
        if(!objects.has(key)) throw Object.assign(Error('missing'),{code:404});
        return [{size:objects.get(key).length}];
      },
      download:async()=>{if(!objects.has(key)) throw Object.assign(Error('missing'),{code:404});return [objects.get(key)];},
      save:async (data,options)=>{
        assert.match(key,/^_guides\//);
        if(key.startsWith('_guides/covers/')) assert.equal(options.metadata.metadata.optimized,'true');
        objects.set(key,Buffer.from(data));
      },
    };
  }};
  const id='abcdefghijklmnopqrst',ids=['b','a','c','e','d','f'];
  const path=m=>'merchants/'+m+'/photos/shop.jpg';
  const url=m=>'https://firebasestorage.googleapis.com/v0/b/'+bucket.name+'/o/'+encodeURIComponent(path(m))+'?alt=media&token=do-not-publish';
  for(const [i,key] of ids.entries()){
    const png=await sharp({create:{width:80,height:110,channels:3,background:{r:33*i,g:90,b:77}}})
      .png().toBuffer();
    objects.set(path(key),png);
    docs.set('merchants/'+key,{status:i===2?'active_culture':'active',title:'Shop '+key,show_on_map:true,
      priority:1,photos:[url(key),url(key).replace('shop.jpg','unselected.jpg')],address:'private-address'});
  }
  const content={slug:'taipei-wine-bars',month:'2026-05',zh:{title:'台北散步',area:'台北',type:'編輯精選',
    intro:'散步的午後',author:'編輯室',tags:'單杯酒、晚餐, 晚餐',body:'## 先喝一杯\n\n**店家**和[連結](https://example.com/)\n<script>alert(1)</script>'},
    en:{title:'PRIVATE TRANSLATION'},english:false,merchantIds:ids.slice(0,5),
    photos:[path('a'),path('b')],cover:path('a'),focusX:40,focusY:70};
  const requests=()=>[...docs].filter(([k])=>k.startsWith('guideReleases/')).map(([key,data])=>({id:key.split('/')[1],data}));
  return {id,docs,db,bucket,objects,content,requests,ids,path,url};
}
module.exports={fixture};
