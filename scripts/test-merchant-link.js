const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createHash, webcrypto } = require('node:crypto');

const {
  build,
  readAndroidUrl,
  readIosUrl,
} = require('./build-store-config.js');

const merchantLanding = fs.readFileSync(
  path.resolve(__dirname, '../merchant/index.html'),
  'utf8',
);

test('the branded fallback never forces store or custom scheme navigation', () => {
  assert.match(merchantLanding, /data-yellow-grapes-merchant-landing/);
  assert.match(merchantLanding, /never redirects automatically/i);
  // Both store links and their "coming soon" placeholders use display: grid.
  assert.match(merchantLanding, /\.stores \[hidden\] \{ display: none; \}/);
  assert.doesNotMatch(
    merchantLanding,
    /(?:location\.assign|location\.href\s*=|setTimeout\s*\(|intent:|market:)/i,
  );
});

test('empty store configuration keeps both buttons disabled', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yg-store-config-'));
  const result = build(directory, {});
  assert.equal(result.iosUrl, '');
  assert.equal(result.androidUrl, '');
  const config = fs.readFileSync(path.join(directory, 'store-config.js'), 'utf8');
  assert.match(config, /YELLOW_GRAPES_IOS_APP_STORE_URL = ""/);
  assert.match(config, /YELLOW_GRAPES_ANDROID_PLAY_STORE_URL = ""/);
});

test('configured public listings are emitted together', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yg-store-config-'));
  const iosUrl = 'https://apps.apple.com/tw/app/yellow-grapes/id1234567890';
  const androidUrl =
    'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow';
  const result = build(directory, {
    IOS_APP_STORE_URL: iosUrl,
    ANDROID_PLAY_STORE_URL: androidUrl,
  });
  assert.equal(result.iosUrl, iosUrl);
  assert.equal(result.androidUrl, androidUrl);
  const config = fs.readFileSync(path.join(directory, 'store-config.js'), 'utf8');
  assert.match(config, /apps\.apple\.com/);
  assert.match(config, /play\.google\.com/);
});

test('store URL readers reject lookalike destinations', () => {
  assert.throws(
    () => readIosUrl({ IOS_APP_STORE_URL: 'https://example.com/app' }),
    /apps\.apple\.com/,
  );
  assert.throws(
    () => readAndroidUrl({ ANDROID_PLAY_STORE_URL: 'https://example.com/app' }),
    /tw\.com\.grapes\.yellow/,
  );
});

const { execFileSync, spawnSync } = require('node:child_process');

test('iOS associations and fallback build without an Android fingerprint', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yg-associations-'));
  execFileSync(process.execPath, [path.resolve(__dirname, 'build-association-files.js'), directory], { env: { ...process.env, PLAY_APP_SIGNING_CERT_SHA256: '' } });
  const ios = JSON.parse(fs.readFileSync(path.join(directory, 'apple-app-site-association'), 'utf8'));
  assert.equal(ios.applinks.details[0].components[0]['/'], '/merchant/*');
  assert.equal(fs.existsSync(path.join(directory, 'assetlinks.json')), false);
});

test('valid Android fingerprints are published; malformed values fail', () => {
  const script = path.resolve(__dirname, 'build-association-files.js');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yg-associations-'));
  const fingerprint = Array(32).fill('AB').join(':');
  execFileSync(process.execPath, [script, directory], { env: { ...process.env, PLAY_APP_SIGNING_CERT_SHA256: fingerprint } });
  const android = JSON.parse(fs.readFileSync(path.join(directory, 'assetlinks.json'), 'utf8'));
  assert.equal(android[0].target.sha256_cert_fingerprints[0], fingerprint);
  assert.notEqual(spawnSync(process.execPath, [script, directory], { env: { ...process.env, PLAY_APP_SIGNING_CERT_SHA256: 'invalid' } }).status, 0);
  execFileSync(process.execPath, [script, directory], { env: { ...process.env, PLAY_APP_SIGNING_CERT_SHA256: '' } });
  assert.equal(fs.existsSync(path.join(directory, 'assetlinks.json')), false);
});

async function follow(search, crypto = webcrypto) {
  const destinations = [];
  const location = { search, replace: url => destinations.push(url) };
  const elements = {
    shareHeading: { textContent: '在 App 中查看這間店' },
    appInfo: { hidden: false },
    merchantHelp: { hidden: false },
    merchantNote: { hidden: false },
    eventNote: { hidden: true },
    webOption: { hidden: true },
    eventPage: { href: 'https://events.grapes.com.tw/' },
  };
  const document = { getElementById: id => elements[id] };
  for (const [, inline] of merchantLanding.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)) {
    await vm.runInNewContext(inline, {
      window: { location, crypto }, document, URLSearchParams, TextEncoder,
    });
  }
  return { ...elements, destinations };
}

const sample = '?id=2394804604858983442&event=BnrmOwc9g8JxPlqyeeI1';
const published = 'https://events.grapes.com.tw/event/2216fc8ac9c08af7bfde530a/';

test('guide merchant links offer a safe way back without redirecting', async () => {
  const result = await follow('?id=shop&guide=taipei-wine-bars');
  assert.equal(result.webOption.hidden, false);
  assert.equal(result.eventPage.href, 'https://guides.grapes.com.tw/taipei-wine-bars/');
  assert.deepEqual(result.destinations, []);
  for (const query of ['guide=..', 'guide=https://other.test/', 'guide=a&guide=b']) {
    assert.equal((await follow('?id=shop&' + query)).webOption.hidden, true);
  }
});

test('existing event shares replace the fallback with the published event URL', async () => {
  const result = await follow(sample);
  assert.deepEqual(result.destinations, [published]);
  assert.equal(result.appInfo.hidden, true);
  assert.equal(result.eventPage.href, published);
});

test('event links decode both IDs once and always go to the calendar domain', async () => {
  const ids = ['台北 & #2', '50%+?"🍇'];
  const search = new URLSearchParams({ event: ids[1], id: ids[0], next: 'https://example.com/' });
  const key = createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0, 24);
  const result = await follow('?' + search);
  assert.deepEqual(result.destinations, ['https://events.grapes.com.tw/event/' + key + '/']);
});

test('the calendar app button offers a manual return without a redirect loop', async () => {
  const result = await follow(sample + '&open=app');
  assert.deepEqual(result.destinations, []);
  assert.equal(result.appInfo.hidden, false);
  assert.equal(result.webOption.hidden, false);
  assert.equal(result.eventPage.href, published);
  assert.equal(result.shareHeading.textContent, '在 App 中查看這場活動');
  assert.equal(result.merchantHelp.hidden, true);
  assert.equal(result.eventNote.hidden, false);
});

test('merchant shares and ambiguous or invalid IDs stay on the merchant page', async () => {
  for (const search of [
    '?id=m', '?event=e', '?id=m&event=', '?id=&event=e', sample + '&id=m',
    sample + '&event=e', '?id=m&event=..', '?id=bad%2Fid&event=e',
    '?id=m&event=__invalid__', '?id=m&event=' + 'x'.repeat(129),
  ]) {
    const result = await follow(search);
    assert.deepEqual(result.destinations, [], search);
    assert.equal(result.webOption.hidden, true, search);
    assert.equal(result.appInfo.hidden, false, search);
  }
});

test('without Web Crypto, the calendar and store options remain available', async () => {
  const result = await follow(sample, {});
  assert.deepEqual(result.destinations, []);
  assert.equal(result.eventPage.href, 'https://events.grapes.com.tw/');
  assert.equal(result.webOption.hidden, false);
  assert.equal(result.appInfo.hidden, false);
});

test('assembled artifact contains merchant fallback, assets, and empty store config', t => {
  const { assemble } = require('./assemble-site');
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'yg-site-artifact-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const directory = path.join(fixture, 'public');
  // A clean checkout has no generated legal pages or Firestore credentials.
  fs.writeFileSync(path.join(fixture, 'terms.html'), 'terms');
  fs.writeFileSync(path.join(fixture, 'privacy.html'), 'privacy');
  assemble(directory, {}, fixture);
  assert.match(fs.readFileSync(path.join(directory, 'merchant/index.html'), 'utf8'), /data-yellow-grapes-merchant-landing/);
  assert.match(fs.readFileSync(path.join(directory, 'store-config.js'), 'utf8'), /YELLOW_GRAPES_IOS_APP_STORE_URL = ""/);
  assert.ok(fs.existsSync(path.join(directory, 'logo/app-icon.png')));
  assert.ok(fs.existsSync(path.join(directory, 'site.js')));
  assert.ok(fs.existsSync(path.join(directory, 'dist/output.css')));
  assert.ok(fs.existsSync(path.join(directory, 'fonts/urbanist-latin.woff2')));
  assert.ok(fs.existsSync(path.join(directory, 'fonts/OFL.txt')));
  assert.deepEqual(fs.readdirSync(path.join(directory, 'images')).sort(), [
    'android-download.png', 'app-map.png', 'desktop-byo.png', 'desktop-events.png', 'ios-download.png',
    'map-huge.svg', 'map-pattern.png', 'mobile-byo.png', 'mobile-events.png', 'portal-1.svg', 'portal-2.svg', 'portal-3.svg', 'sample.webp',
  ]);
  assert.ok(!fs.existsSync(path.join(directory, 'merchant-claim/images/area5-3.webp')));
  for (const route of ['terms', 'privacy']) {
    assert.equal(fs.readFileSync(path.join(directory, route + '.html'), 'utf8'), route);
    assert.equal(fs.readFileSync(path.join(directory, route, 'index.html'), 'utf8'), route);
  }
  const read = file => fs.readFileSync(path.join(directory, file), 'utf8');
  for (const file of ['index.html', 'about/index.html']) {
    assert.ok(read(file).includes('href="https://events.grapes.com.tw/"'), file);
  }
  for (const [alias, target] of [['guides',''], ['creator-column',''], ['guides/places-001','places-001/'],
    ['guides/test0001','test0001/'], ['guides/test0002','test0002/']]) {
    assert.ok(read(alias+'/index.html').includes('content="0; url=https://guides.grapes.com.tw/'+target+'"'));
  }
  for (const alias of ['monthly-events', 'wine-events']) {
    assert.ok(read(alias+'/index.html').includes('content="0; url=https://events.grapes.com.tw/"'));
  }
  assert.ok(fs.existsSync(path.join(directory, '.well-known/apple-app-site-association')));
  for (const name of ['download', 'events', 'scripts']) {
    assert.equal(fs.existsSync(path.join(directory, name)), false);
  }
});
