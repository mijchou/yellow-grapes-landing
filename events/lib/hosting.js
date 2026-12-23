'use strict';

const { GoogleAuth } = require('google-auth-library');
const { digest } = require('./build');

const api = 'https://firebasehosting.googleapis.com/v1beta1/';
const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});

function target(project) {
  if (!['yellow-grapes-dev','yellow-grapes-prod'].includes(project)) throw new Error('Unexpected project');
  const dev = project === 'yellow-grapes-dev';
  const site = dev ? 'yellow-grapes-events-dev' : 'yellow-grapes-events-prod';
  return { project, site, bucket:project+'-media', noindex:dev,
    origin:dev ? 'https://'+site+'.web.app' : 'https://events.grapes.com.tw' };
}

const config = {
  headers:[{glob:'**',headers:{
    'Cache-Control':'public, max-age=30, must-revalidate',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'strict-origin-when-cross-origin',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  }}],
};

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

async function release(project, bundle, checkCurrent, send=request) {
  const { site } = target(project);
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
    if (new URL(uploadUrl).origin !== 'https://upload-firebasehosting.googleapis.com') throw new Error('Unexpected upload host');
    for (let j=0;j<uploadRequiredHashes.length;j+=6) {
      await Promise.all(uploadRequiredHashes.slice(j,j+6).map(async hash=>{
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

module.exports = { target, release, request };
