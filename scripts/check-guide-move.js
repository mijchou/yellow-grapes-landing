'use strict';

// Only the first Pages deployment needs the cross-site handoff. A future
// guide outage must not prevent unrelated legal or landing page updates.
const assert = require('node:assert/strict');
const {guideOrigin} = require('./layout');
const {siteOrigin} = require('./legal.config');
const appMaps = 'https://asia-east1-yellow-grapes-prod.cloudfunctions.net/guidePublic/guides/';

async function checkMove(request=fetch) {
  const stamp = Date.now();
  const get = async url => {
    const r = await request(url+'?check='+stamp,{redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,200,'Failed guide check at '+url);
    return r;
  };
  const original = await (await get(siteOrigin+'/guides/')).text();
  if (original.includes('content="0; url='+guideOrigin+'/"')) return;
  // Older snapshots link the entire card. Newer ones link the title separately.
  const slugs = [...original.matchAll(/class="(?:guide-card|card-title)" href="\/guides\/([a-z0-9-]+)\/"/g)].map(m=>m[1]);
  assert(slugs.length > 0 && new Set(slugs).size === slugs.length, 'Review the current guide inventory');
  const index = await (await get(guideOrigin+'/')).text();
  assert(index.includes('rel="canonical" href="'+guideOrigin+'/"'));
  assert.deepEqual([...index.matchAll(/class="(?:guide-card|card-title)" href="\/([a-z0-9-]+)\/"/g)].map(m=>m[1]),slugs);
  for(const slug of slugs) {
    const url=guideOrigin+'/'+slug+'/';
    const page=await (await get(url)).text();
    assert(page.includes('rel="canonical" href="'+url+'"') && page.includes('property="og:url" content="'+url+'"'));
    const map=await (await get(url+'map.json')).json();
    assert(map.slug===slug && map.schema===1 && /^[a-f0-9]{64}$/.test(map.version));
    // Moving the images changes the version hash. Keep the public map data and venue order.
    const oldMap=await (await get(siteOrigin+'/guides/'+slug+'/map.json')).json();
    assert.deepEqual(map,{...oldMap,version:map.version},'Guide data changed during migration for '+slug);
    assert(page.includes('name="guide-version" content="'+map.version+'"'));
    const appResponse=await get(appMaps+slug+'/map.json');
    assert.equal(appResponse.headers.get('x-guide-source'),'hosting','The app map service is still on the previous publisher');
    const appMap=await appResponse.json();
    assert.deepEqual(appMap,map,'App map is out of sync for '+slug);
    const cover=page.match(/property="og:image" content="([^"]+)"/)?.[1];
    assert(cover?.startsWith(guideOrigin+'/'));
    const images=new Set([cover,...[...page.matchAll(/<img [^>]*src="(\/media\/[a-f0-9]{64}\.jpg)"/g)].map(m=>guideOrigin+m[1])]);
    for(const image of images) {
      const res=await get(image);
      assert(res.headers.get('content-type')?.startsWith('image/'));
      assert((await res.arrayBuffer()).byteLength>0);
    }
  }
}
if (require.main===module) checkMove().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={checkMove};
