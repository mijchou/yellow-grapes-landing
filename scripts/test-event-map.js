'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { renderEventMap } = require('./build-home');
const { publicFiles } = require('./assemble-site');
const { stores } = require('./layout');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');

test('the calendar app link has an exact iOS association and a public web fallback', () => {
  const html = renderEventMap();
  assert.equal(read('map/events/index.html'), html);
  assert.match(html, /href="https:\/\/yellow\.grapes\.com\.tw\/map\/events\/"/);
  for (const url of Object.values(stores)) assert.ok(html.includes(url));
  for (const file of ['map/events/index.html', 'map/events/redirect.js']) assert.ok(publicFiles.includes(file));
  assert.ok(read('scripts/build-association-files.js').includes("'/': '/map/events/'"));
});

test('browser fallback goes to the appropriate store or leaves both links available', () => {
  for (const [userAgent,platform,maxTouchPoints,expected] of [
    ['iPhone','iPhone',5,stores.ios],
    ['iPad','iPad',5,stores.ios],
    ['Macintosh','MacIntel',5,stores.ios],
    ['Android','Linux',5,stores.android],
    ['Macintosh','MacIntel',0,null],
    ['Windows','Win32',1,null],
  ]) {
    let destination = null;
    vm.runInNewContext(read('map/events/redirect.js'), {
      navigator:{ userAgent, platform, maxTouchPoints },
      document:{
        addEventListener:(name,cb)=>cb(),
        querySelector:selector=>({href:stores[selector.match(/data-store="(ios|android)"/)[1]]}),
      },
      location:{replace:url=>{ destination = url; }},
    });
    assert.equal(destination, expected, userAgent);
  }
});
