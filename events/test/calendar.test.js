'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {gunzipSync} = require('node:zlib');
const {catalogue,projectMerchant,external,times,photoPath} = require('../lib/model');
const {build} = require('../lib/build');
const {target} = require('../lib/hosting');
const {samples,photo,bucket} = require('./fixtures');

const now = Date.parse('2026-12-31T15:00:00Z');
const row = {id:'a',event_name:'Tasting',event_local_date:'2026-12-31',event_start_time:'22:00',event_end_time:'01:15'};
const host = {status:'active',priority:1,show_on_map:true,title:'Host',city:'台北市',address:'台北市 Road',events:[row]};
const project = changes => projectMerchant('main',{...host,...changes},bucket);
const list = (m,t=now) => catalogue(new Map([['main',m]]),new Set(),t);
const read = async (output,path) => gunzipSync(await output.files.get(path).get()).toString();
const settings = target('yellow-grapes-dev');

test('app discovery gates, hidden events and ambiguous IDs fail closed',()=>{
  for (const changes of [{priority:0},{show_on_map:false},{status:'pending'}, {status:'disabled'}])
    assert.equal(project(changes),null);
  for (const patch of [{is_visible:false},{event_name:''},{event_local_date:'2026-02-30'},{id:null}])
    assert.equal(list(project({events:[{...row,...patch}]})).length,0);
  assert.equal(project({events:[row,row]}).issues.length,2);
  assert.equal(list(project({events:[row,row]})).length,0);
  assert.equal(list(project({})).length,1);
});

test('overnight local event expires at the exact end, including across years',()=>{
  const e = list(project({}))[0];
  assert.equal(e.endMs,Date.parse('2027-01-01T01:15:00+08:00'));
  assert.equal(e.lastDate,'2027-01-01');
  assert.equal(list(project({}),e.endMs).length,0);
  assert.equal(list(project({}),e.endMs-1).length,1);
  assert.equal(times({...row,event_end_time:null},host).endMs,Date.parse('2026-12-31T16:00:00Z'));
  assert.equal(times(row,{country_code:'US'}),null);
  const legacy = times({event_date:{toMillis:()=>now},event_time:'9:30 - 13:05'},host);
  assert.equal(legacy.date,'2026-12-31');
  assert.equal(legacy.start,'09:30');
  assert.equal(legacy.end,'13:05');
  assert.equal(times({...row,event_time_zone:'America/New_York'},host).endMs,Date.parse('2027-01-01T06:15Z'));
});

test('a linked venue supplies the city, while private addresses stay private',()=>{
  const event = {...row,is_offsite:true,venue_merchant_id:'hall',venue_address:'台中市 Venue'};
  const organizers = project({events:[event],education_no_public_location:true});
  const linked = projectMerchant('hall',{...host,events:[],title:'Hall',city:'臺中市'},bucket);
  const items = new Map([['main',organizers],['hall',linked]]);
  assert.equal(catalogue(items,new Set(),now)[0].city,'taichung');
  items.delete('hall');
  assert.equal(catalogue(items,new Set(),now)[0].address,'');
  assert.equal(list(project({visit_policy:'no_visit'}))[0].address,'');
  assert.equal(list(project({events:[{...event,venue_merchant_id:null}]}))[0].city,'taichung');
});

test('only approved crops, protocols and hosts are used',()=>{
  const good = photo('main','a',0).url;
  assert.ok(photoPath(good,bucket,'main','a'));
  const queued = good.replace('a_web_12345_0','photojobabcdefghijkl_photo_1');
  assert.equal(photoPath(queued,bucket,'main','a'),'merchants/main/events/photojobabcdefghijkl_photo_1.jpg');
  for (const bad of [queued.replace('_photo_', '_source_photo_'),queued.replace('main','another'),
    queued.replace('photojob','junk'),queued.replace('photo_1','photo_7'),queued.replace(bucket,'different')])
    assert.equal(photoPath(bad,bucket,'main','a'),'');
  for (const value of [good.replace('_web_','_source_'),good.replace('main','another'),good.replace(bucket,'different'),
    good.replace('googleapis.com','example.org'),good.replace('_web_','_%2F'),'%'])
    assert.equal(photoPath(value,bucket,'main','a'),'');
  for (const value of ['javascript:alert(1)','data:text/html,hello','https://user:pass@host.example',good])
    assert.equal(external(value),'');
  assert.equal(external('example.com/signup'),'https://example.com/signup');
});

test('public HTML, feed and sitemap agree and exclude private data and executable descriptions',async()=>{
  const input = samples(now);
  const record = input.merchants.get('sample-0').events[0];
  record.description = '</script><script>alert(1)</script> $& "safe"';
  const out = await build({...input,...settings});
  const body = await read(out,'/index.html');
  assert.match(await read(out, '/dist/output.css'), /--page-bg:\s*#f8f4e7\b/i);
  assert.ok(out.files.has('/images/background-eventpage.svg'));
  assert.ok(!out.files.has('/images/background-guidepage.svg'));
  assert.match(body, /class="event-background"/);
  for (const platform of ['ios','android']) {
    const badge='/images/'+platform+'-download.png';
    assert.ok(out.files.has(badge) && body.split('</header>')[0].includes('src="'+badge+'"'));
  }
  const cards=[...body.matchAll(/<article class="listing"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length,6);
  for (const [,card] of cards) {
    const links=[...card.matchAll(/<a class="([^"]+)" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.equal(links.length,2);
    assert.match(links[0][1],/^card-image poster /);
    assert.equal(links[1][1],'card-title');
    assert.equal(links[0][2],links[1][2]);
    assert.doesNotMatch(links[0][3]+links[1][3],/<time|class="(when|place|cost)"/);
  }
  assert.ok(body.includes('class="wordmark" href="https://yellow.grapes.com.tw/"'));
  assert.ok(body.includes('href="/" aria-current="page"'));
  assert.ok(body.includes('href="https://guides.grapes.com.tw/"'));
  assert.doesNotMatch(body, /\/about\/|關於我們|About Us/);
  for (const path of ['merchant-claim/', 'privacy', 'terms']) {
    assert.ok(body.includes('href="https://yellow.grapes.com.tw/'+path+'"'));
  }
  assert.doesNotMatch(body, /\/download\/|\/store-config\.js|calendar-title|品酒會、餐酒會與葡萄酒課程/);
  assert.match(body, /<main [^>]+>\s*<form id="filters" hidden>/);
  assert.match(body,/data-days="7" aria-pressed="false"/);
  assert.match(body,/data-days="30" aria-pressed="false"/);
  assert.match(body,/id="custom".*aria-pressed="false"/);
  assert.match(body,/id="view-map"/);
  assert.match(body, /<h1><span data-lang="zh">近期活動/);
  assert.doesNotMatch(body, /<h1>.*葡萄酒活動/);
  const feed = JSON.parse(await read(out,'/upcoming-events.json'));
  assert.equal(feed.events.length,6);
  assert.equal(out.state.published.length,7);
  assert.deepEqual(out.failures,[]);
  const first = feed.events[0];
  assert.ok(body.includes(first.path));
  assert.ok(!body.includes('PRIVATE_OWNER'));
  assert.equal(first.fee,1600);
  assert.equal(feed.events[3].fee,null);
  assert.equal(feed.events[5].fee,0);
  assert.equal(first.description,undefined);
  assert.ok(out.files.has(first.thumb));
  const html = await read(out,first.path+'index.html');
  for (const page of [body, await read(out,'/taipei/index.html'), html]) {
    assert.match(page, /class="has-store-badges section-page"/);
    assert.match(page, /name="theme-color" content="#F8F4E7"/);
    const header = page.split('</header>')[0];
    assert.doesNotMatch(header, /回到首頁|>Home</);
    assert.match(header, /href="\/" aria-current="page">.*葡萄酒活動.*Wine Events/);
  }
  assert.match(html,/rel="canonical" href="https:\/\/yellow-grapes-events-dev.web.app\/event\//);
  assert.ok(html.includes('href="https://yellow.grapes.com.tw/merchant/?id=sample-0&amp;event=tasting&amp;open=app"'));
  assert.ok(html.includes('data-share-url="'+settings.origin+first.path+'"'));
  assert.match(html,/og:image/);
  assert.doesNotMatch(html,/<script>alert|FAKE_TOKEN|PRIVATE_OWNER|firebasestorage|_web_12345/);
  assert.ok(html.includes('&lt;/script&gt;'));
  const schema = JSON.parse(html.match(/application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(schema.description,record.description);
  assert.equal(schema.location.name,first.venue);
  assert.equal(schema.image.length,2);
  assert.ok((await read(out,'/sitemap.xml')).includes(first.path));
  const archived = await read(out,'/event/'+input.previous.published[0]+'/index.html');
  assert.match(archived,/Event ended/);
  assert.doesNotMatch(archived,/class="register"|application\/ld\+json/);
  assert.match(await read(out,'/robots.txt'),/Disallow/);
});

test('production shares and copies the verified link, keeping the app button separate',async()=>{
  const out = await build({merchants:new Map([['main',project({})]]),now,...target('yellow-grapes-prod')});
  const path = '/event/'+out.state.published[0]+'/';
  const html = await read(out,path+'index.html');
  const link = 'https://yellow.grapes.com.tw/merchant/?id=main&event=a';
  const canonical = 'https://events.grapes.com.tw'+path;
  assert.ok(html.includes('rel="canonical" href="'+canonical+'"'));
  assert.ok(html.includes('class="app" href="'+link.replace('&','&amp;')+'&amp;open=app"'));
  const shareUrl = html.match(/id="share" data-share-url="([^"]+)"/)[1].replaceAll('&amp;','&');
  assert.equal(shareUrl,link);

  let click;
  const copied = {hidden:true};
  const elements = {
    main:{}, '.detail':{dataset:{end:Infinity}}, '#copied':copied,
    '#share':{dataset:{shareUrl},addEventListener:(name,handler)=>{ click = handler; }},
    'link[rel=canonical]':{href:canonical},
  };
  const received = [];
  const navigator = {
    share:({url})=>received.push(url),
    clipboard:{writeText:url=>received.push(url)},
  };
  require('node:vm').runInNewContext(await read(out,'/events.js'),{
    navigator, window:{addEventListener(){}}, setInterval(){}, setTimeout(){},
    document:{querySelector:s=>elements[s],querySelectorAll:()=>[],addEventListener(){}},
  });
  await click();
  delete navigator.share;
  await click();
  assert.equal(copied.hidden,false);
  assert.deepEqual(received,[link,link]);
  // Cached detail pages from before the rollout still have a usable share button.
  delete elements['#share'].dataset.shareUrl;
  await click();
  assert.equal(received[2],canonical);
});

test('the map link and QR are present only on calendar pages',async()=>{
  const output = await build({...samples(now),...settings});
  for (const path of ['/index.html','/taipei/index.html']) {
    const page = await read(output,path);
    assert.ok(page.includes('id="view-map" href="https://yellow.grapes.com.tw/map/events/"'));
    assert.match(page, /id="view-map"[^>]*>\s*<img src="\/images\/logo\.svg" width="16" height="23" alt="">/);
    assert.ok(page.includes('src="/event-map-qr.png"'));
  }
  assert.ok(output.files.has('/event-map-qr.png'));
  assert.ok(output.files.has('/images/logo.svg'));
  const detail = await read(output,'/event/'+output.state.published[0]+'/index.html');
  assert.doesNotMatch(detail,/id="view-map"/);
});

test('no automatic import of past listings, stable URLs, expiry, rescheduling and withdrawal',async()=>{
  const opts = {merchants:new Map([['main',project({})]]),now,...target('yellow-grapes-prod')};
  const active = await build(opts);
  const key = active.state.published[0];
  const path = '/event/'+key+'/index.html';
  assert.ok(active.files.has(path));
  const past = {...opts,now:active.nextEnd};
  assert.equal((await build(past)).files.has(path),false);
  const archive = await build({...past,previous:active.state});
  assert.ok(archive.files.has(path));
  assert.ok(!archive.files.has('/taipei/index.html'));
  const edit = {...row,event_name:'New name',event_local_date:'2027-02-01'};
  opts.merchants.set('main',project({events:[edit]}));
  const moved = await build({...past,previous:archive.state});
  assert.ok((await read(moved,path)).includes('New name'));
  assert.ok((await read(moved,'/upcoming-events.json')).includes('New name'));
  opts.merchants.set('main',project({events:[{...edit,is_visible:false}]}));
  const hidden = await build({...past,previous:moved.state});
  assert.ok(!hidden.files.has(path));
  assert.ok(!(await read(hidden,'/sitemap.xml')).includes(key));
  assert.match(await read(hidden,'/404.html'),/Event unavailable/);
});

test('cache reuse, price text and a broken photo cannot prevent withdrawal',async()=>{
  const input = {...samples(now),...settings};
  const first = await build(input);
  input.previous = first.state;
  let loads = 0;
  input.load = async()=>{loads++;throw new Error('missing image');};
  const second = await build(input);
  assert.equal(loads,0);
  assert.deepEqual(first.state.manifest,second.state.manifest);
  input.merchants.delete('sample-0');
  const remaining = input.merchants.get('sample-1').events[0];
  remaining.files = ['other'];
  remaining.admission = 'Pay at the door';
  const third = await build(input);
  assert.equal(third.failures.length,1);
  assert.ok(!third.state.published.includes(first.state.published[1]));
  assert.match(await read(third,'/index.html'),/Pay at the door/);
});
