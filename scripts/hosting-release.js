'use strict';

const { GoogleAuth } = require('google-auth-library');
const { createHash } = require('node:crypto');
const digest = data => createHash('sha256').update(data).digest('hex');
const api = 'https://firebasehosting.googleapis.com/v1beta1/';
const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});

async function request(method,url,body,local) {
  const binary = Buffer.isBuffer(body);
  const response = await fetch(url, {
    method, redirect:'error',signal:AbortSignal.timeout(45000),
    headers:{Authorization:'Bearer '+(local?.token || await auth.getAccessToken()),
      ...(local ? {'X-Goog-User-Project':local.project} : {}),
      'Content-Type':binary?'application/octet-stream':'application/json'},
    body:binary?body:JSON.stringify(body),
  });
  if (!response.ok) {
    const failure = await response.json().catch(()=>({}));
    throw new Error('Hosting '+method+' '+new URL(url).pathname+' failed ('+response.status+'): '+
      (failure.error?.message || response.statusText));
  }
  const text = await response.text();
  return text && !binary ? JSON.parse(text) : {};
}

async function releaseVersion({project, site, config}, bundle, checkCurrent, send=request) {
  // The upload and release endpoints take a global site ID. Check project ownership first.
  const info = await send('GET',api+'projects/'+project+'/sites/'+site);
  if (!info.name?.endsWith('/sites/'+site)) throw new Error('Wrong Hosting target');
  const prefix = 'sites/'+site;
  const {name} = await send('POST',api+prefix+'/versions',{config});
  if (!name?.startsWith(prefix+'/versions/')) throw new Error('Unexpected Hosting version');
  const entries = Object.entries(bundle.state.manifest);
  const byHash = new Map([...bundle.files.values()].map(file=>[file.hash,file]));
  for (let i=0;i<entries.length;i+=1000) {
    const files = Object.fromEntries(entries.slice(i,i+1000));
    const {uploadUrl,uploadRequiredHashes=[]} = await send('POST',api+name+':populateFiles',{files});
    if (!uploadRequiredHashes.length) continue;
    if (!uploadUrl || new URL(uploadUrl).origin !== 'https://upload-firebasehosting.googleapis.com') throw new Error('Unexpected upload host');
    for (let j=0;j<uploadRequiredHashes.length;j+=6) {
      await Promise.all(uploadRequiredHashes.slice(j,j+6).map(async hash=>{
        if (!byHash.has(hash)) throw new Error('Unexpected upload hash');
        const data = await byHash.get(hash).get();
        if (digest(data) !== hash) throw new Error('Media changed during upload');
        await send('POST',uploadUrl+'/'+hash,data);
      }));
    }
  }
  await send('PATCH',api+name+'?update_mask=status',{status:'FINALIZED'});
  await checkCurrent();
  return send('POST',api+prefix+'/releases?versionName='+name,{});
}

module.exports = { releaseVersion, request };
