'use strict';
const {slugOK}=require('./model');
const {guideOrigin}=require('./shared/scripts/layout');
const origin='https://asia-east1-yellow-grapes-prod.cloudfunctions.net/guidePublic';

// Existing app releases use this URL. Read the map from the same Hosting
// release as the article. Never accept a bucket key or an arbitrary URL.
async function serve(req,res,request=fetch) {
  res.set('X-Content-Type-Options','nosniff');
  res.set('X-Robots-Tag','noindex');
  res.set('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(req.method)) return res.status(405).end();
  // The old reader treats a 404 on an article as an instruction to leave.
  // A cached page can still display its approved HTML during the handoff.
  if (/^\/guides\/(?:[a-z0-9-]+\/)?$/.test(req.path)) return res.status(410).end();
  const match=/^\/guides\/([^/]+)\/map\.json$/.exec(req.path);
  if(!match || !slugOK(match[1])) return res.status(404).end();
  try {
    const response=await request(guideOrigin+'/'+match[1]+'/map.json',{
      redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store',
    });
    if(response.status===404) return res.status(404).end();
    if(!response.ok) throw Error('Map unavailable');
    const data=await response.json();
    if(data.schema!==1 || data.slug!==match[1] || !Array.isArray(data.merchantIds)) throw Error('Wrong map');
    res.set('X-Guide-Source','hosting');
    return res.json(data);
  } catch(e) {
    console.error('Unable to read guide map',e.name,e.code||'');
    return res.status(503).end();
  }
}
module.exports={origin,serve};
