'use strict';
const {hash,slugOK}=require('./model');

const origin='https://asia-east1-yellow-grapes-prod.cloudfunctions.net/guidePublic';
const digest=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);

// Only filenames in the current release are addressable. Never accept a
// Storage key, historical version or arbitrary document path from a client.
async function publicFile(bucket,path) {
  const match=/^\/guides\/([a-z0-9-]+)\/(map\.json)?$/.exec(path);
  const media=/^\/guides\/media\/[a-f0-9]{64}\.jpg$/.test(path);
  const index=path==='/guides/';
  const stamp=path==='/guides/release.json';
  if(!stamp && !index && !media && !(match && slugOK(match[1]))) return null;
  const file=key=>bucket.file('_guides/packages/'+key);
  const json=async key=>JSON.parse((await file(key).download())[0]);
  let pointer;
  try {pointer=await json('requested.json');}
  catch(e) {
    if(+e.code!==404) throw e;
    if(stamp) return {type:'application/json',body:JSON.stringify({version:'empty'})};
    if(index) return {type:'text/plain',body:require('./shared/scripts/guides').collection([])};
    return null;
  }
  const version=pointer.version;
  if(!digest(version)) throw Error('Invalid published pointer');
  if(stamp) return {type:'application/json',body:JSON.stringify({version})};
  const manifest=await json(version+'.json');
  if(manifest.version!==version || manifest.renderer!==1 ||
     hash(JSON.stringify(manifest.entries))!==version) throw Error('Invalid published package');
  const key=path.slice('/guides/'.length)+(path.endsWith('/')?'index.html':'');
  const object=manifest.entries[key];
  if(!digest(object)) return null;
  const [body]=await file('objects/'+object).download();
  if(hash(body)!==object) throw Error('Mismatched approved file');
  return {type:media?'image/jpeg':key.endsWith('.json')?'application/json':'text/plain',body};
}

async function serve(bucket,req,res) {
  res.set('X-Content-Type-Options','nosniff');
  res.set('X-Robots-Tag','noindex');
  res.set('Access-Control-Allow-Origin','https://yellow.grapes.com.tw');
  res.set('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(req.method)) return res.status(405).end();
  try {
    const data=await publicFile(bucket,req.path);
    if(!data) return res.status(404).end();
    if(data.type==='image/jpeg') res.set('Cache-Control','public,max-age=60,must-revalidate');
    return res.type(data.type).send(data.body);
  } catch(e) {
    console.error('Unable to read public guide',e.name,e.code||'');
    return res.status(503).end();
  }
}
module.exports={origin,publicFile,serve};
