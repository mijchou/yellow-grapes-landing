'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { renderHome, renderHeaderPage, renderEventMap } = require('./build-home');
const { headerPages, pageFiles } = require('./layout');
const { renderPage, parseDoc } = require('./build-legal');
const { pages } = require('./legal.config');

const home = renderHome();
const navigationPages = headerPages.map(renderHeaderPage);
const source = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

function documentWith(zh, en) {
  return parseDoc({
    exists: true,
    id: 'example',
    data: () => ({
      articles_zh: zh, articles_en: en, current_version: 5,
      updated_at: { toDate: () => new Date('2026-04-03T12:00:00Z') },
    }),
  }, 'example');
}

const chinese = [{ title: '說明', body: '第一段。' }];
const english = [{ title: 'Policy & scope', body: 'First paragraph.\n\n## Detail\nA < B\nNext line.' }];

test('new guide URLs wait for Firebase before showing an unavailable page', async () => {
  const fallback = source('404.html');
  const reader = source('guides/reader.js');
  assert.ok(fallback.includes('<script>' + reader + '</script>'));
  assert.match(fallback, /正在載入指南….*Loading guide…/);
  for (const status of [200, 404, 503]) {
    const pending = { hidden: true }, unavailable = { hidden: false };
    const title = { dataset: { zh: '找不到頁面', en: 'Page unavailable' } };
    const canonical = { href: 'https://yellow.grapes.com.tw/guides/new/' };
    const article = { querySelector() {}, querySelectorAll() { return []; }, isEqualNode: () => false };
    const main = {
      isConnected: true, hasAttribute: name => name === 'data-missing',
      querySelector: key => key === '[data-loading]' ? pending : unavailable,
      replaceWith(node) { this.isConnected = node !== article; },
    };
    const document = {
      documentElement: { lang: 'zh-Hant' }, getElementById: () => main,
      querySelector: key => key === 'title' ? title : key === 'link[rel="canonical"]' ? canonical : null,
    };
    const parsed = {
      querySelector: key => key === 'title' ? { dataset: { zh: '新指南', en: 'New guide' } }
        : key === 'main#main' ? article : canonical,
    };
    let respond;
    vm.runInNewContext(reader, {
      window: { addEventListener() {} }, document,
      location: new URL(canonical.href), AbortController, setTimeout, clearTimeout,
      fetch: () => new Promise(resolve => { respond = resolve; }),
      DOMParser: class { parseFromString() { return parsed; } },
    });
    assert.equal(pending.hidden, false);
    assert.equal(unavailable.hidden, true);
    assert.match(document.title, /選店指南/);
    document.documentElement.lang = 'en';
    respond({ status, ok: status === 200, text: async () => '' });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(main.isConnected, status !== 200);
    assert.equal(document.title, status === 200 ? 'New guide' : 'Page unavailable');
    if (status !== 200) {
      assert.equal(pending.hidden, true);
      assert.equal(unavailable.hidden, false);
    }
  }
});

test('the homepage has working store links in the masthead, hero and footer', () => {
  assert.equal(home, source('index.html'));
  assert.doesNotMatch(home, /<form|<template|script\.google\.com|#waitlist|href="#map"/);
  assert.match(home, /<!-- @ios-smart-app-banner -->/);
  for (const url of [
    'https://apps.apple.com/app/id6784374207',
    'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow',
  ]) assert.equal(home.split(`href="${url}"`).length, 4, url);
  assert.match(heroText(home), /一張地圖，探索地方、職人，與葡萄酒。/);
  assert.match(home, /<span class="mobile-title">A guide to the places, the people and the bottles\.<\/span>/);
  assert.match(home, /<span class="desktop-title">A guide to the wine bars and shops of Taiwan\.<\/span>/);
  const [header, hero] = home.split('</section>')[0].split('</header>');
  for (const platform of ['ios', 'android']) {
    for (const region of [header, hero]) assert.ok(region.includes(`src="/images/${platform}-download.png"`));
  }
  assert.doesNotMatch(home, /<h1[^>]*>Yellow Grapes/i);
  assert.doesNotMatch(home, /第一版|Edition 01/);
});

function versionedPath(file) {
  const bytes = fs.readFileSync(path.join(__dirname, '..', file));
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  return `/${file}?v=${version}`;
}

test('the homepage requests the current builds of its stylesheet and scripts', () => {
  for (const file of ['dist/output.css', 'site.js']) {
    assert.ok(home.includes(`"${versionedPath(file)}"`), file);
  }
});

function heroText(html) {
  return html.split('</section>')[0].replace(/<[^>]*>/g, '');
}

test('the hero has downloads under the headline and a credit beside Explore', () => {
  const [intro, map] = home.split('</section>');
  assert.match(intro, /<img src="\/images\/sample\.webp" width="2038" height="1168" alt="" fetchpriority="high"/);
  assert.match(intro, /<\/h1>\s*<div class="downloads" id="download">/);
  assert.match(intro, /<div class="intro-end">\s*<p[^>]*>.*TORSADE TECH 製作 \| 2026.*BY TORSADE TECH \| 2026.*<\/p>\s*<a class="explore/);
  assert.match(intro, /href="#taiwan">\s*<span data-lang="zh">往下探索<\/span><span data-lang="en">Explore<\/span>\s*<svg/);
  assert.doesNotMatch(heroText(intro), /找間葡萄酒吧坐坐|Find a wine bar, pick up a bottle/);
  assert.doesNotMatch(intro, /intro-copy|map-background/);
  assert.match(map, /id="taiwan"/);
  assert.doesNotMatch(map, /TORSADE TECH|class="downloads"/);
});

test('the Taiwan map, events and BYOB keep bilingual text before each image', () => {
  const [, map, events, byob] = home.split('</section>');
  assert.doesNotMatch(home, /map-taipei/);
  assert.match(map, /id="wine-map"/);
  assert.match(map, /臺灣葡萄酒地點/);
  assert.match(map, /從淡水海岸邊、澎湖小島上、彰化農村間、背山面海的花東，直至屏東市區與恆春，都有許多值得專門跑一趟造訪，好好享受葡萄酒與生活的地點。/);
  assert.match(map, /width="2541" height="3564"/);
  assert.match(map, /alt="Wine bars and shops across Taiwan" data-alt-zh="台灣各地的葡萄酒吧與酒舖"/);
  assert.match(events, /最近有什麼葡萄酒活動？/);
  assert.match(events, /參加活動認識葡萄酒、認識新朋友，一起度過愉快的週末下午。/);
  assert.match(events, /width="1446" height="1130"/);
  assert.match(byob, /想帶自己的酒去餐廳？/);
  assert.match(byob, /width="1418" height="1286"/);
  for (const [section, image] of [[map, 'map-background.svg'], [events, 'mobile-events.png'], [byob, 'mobile-byo.png']]) {
    assert.match(section, /<h2[^>]*><span data-lang="zh">[^<]+<\/span><span data-lang="en">[^<]+<\/span><\/h2>/);
    assert.match(section, /<p><span data-lang="zh">[^<]+<\/span><span data-lang="en">[^<]+<\/span><\/p>/);
    assert.ok(section.indexOf(`<img src="/images/${image}`) > section.lastIndexOf('</p>'));
    assert.match(section, /alt="[^"]+" data-alt-zh="[^"]+"/);
  }
});

test('Events and BYOB use static pictures matched to the desktop layout', () => {
  const { publicFiles } = require('./assemble-site');
  const [, , events, byob] = home.split('</section>');
  const media = '(min-width: 48rem) and (min-height: 30rem), (min-width: 60rem)';
  assert.ok(source('src/input.css').includes(`@media ${media} {`));
  assert.doesNotMatch(home, /feature-maps\.js|map-window|map-tools/);
  for (const [section, name] of [[events, 'events'], [byob, 'byo']]) {
    const picture = section.match(/<picture class="feature-art">([\s\S]*?)<\/picture>/)[1];
    assert.ok(picture.includes(`<source media="${media}"`));
    assert.match(picture, /<source [^>]*width="3010" height="1630"/);
    for (const [size, attribute] of [['desktop', 'srcset'], ['mobile', 'src']]) {
      const file = `images/${size}-${name}.png`;
      assert.ok(publicFiles.includes(file));
      assert.ok(picture.includes(`${attribute}="${versionedPath(file)}"`));
    }
  }
});

test('the Taiwan map precedes the 15 bilingual keywords in mobile reading order', () => {
  const map = home.split('</section>')[1];
  assert.ok(map.lastIndexOf('</p>') < map.indexOf('class="taiwan-art"'));
  assert.ok(map.indexOf('<img src="/images/map-background.svg"') < map.indexOf('class="map-keywords'));
  const list = map.match(/<ul class="map-keywords[^"]*"[^>]*>([\s\S]*?)<\/ul>/)[1];
  const rows = [...list.matchAll(/<li style="--step: (\d+)"><span data-lang="zh">([^<]+)<\/span><span data-lang="en">([^<]+)<\/span><\/li>/g)];
  assert.deepEqual(rows.map(row => Number(row[1])), Array.from({ length: 15 }, (_, i) => i));
  assert.equal(rows.map(row => row[2]).join('・'), 'Wine bar・自然酒・單杯酒・餐廳・零售商・開瓶友善 BYOB・可帶外食・進口商・Fine wine・量販店・酒莊/生產・教育/講師・酒器專賣・酒櫃租賃・文化/社群');
  assert.equal(new Set(rows.map(row => row[3])).size, 15);
  assert.equal(rows[1][3], 'Natural wine');
  assert.equal(rows[2][3], 'By the glass');
});

test('standalone app pages use the same yellow as the shared layout', () => {
  for (const file of ['merchant/index.html', 'manager-invite/index.html', 'delete-account/index.html']) {
    const html = source(file);
    assert.match(html, /name="theme-color" content="#F5E9CD"/);
    assert.match(html, /background:\s*#f5e9cd/i);
  }
});

test('header destinations and aliases have current bilingual pages', () => {
  for (const [index, page] of headerPages.entries()) {
    const html = navigationPages[index];
    for (const file of pageFiles(page)) assert.equal(html, source(file));
    if (page.destination) {
      assert.match(html, /http-equiv="refresh" content="0; url=https:\/\/events\.grapes\.com\.tw\/"/);
      assert.match(html, /name="theme-color" content="#F5E9CD"/);
      assert.doesNotMatch(html, /Coming soon/);
      continue;
    }
    assert.ok(html.includes(`rel="canonical" href="https://yellow.grapes.com.tw${page.path}"`));
    if (page.hidden) assert.ok(!html.includes(`href="${page.path}"`));
    else assert.ok(html.includes(`href="${page.path}" aria-current="page"`));
    if (page.path === '/guides/') {
      assert.match(html, /<h1>.*選店指南.*Guides/);
      assert.match(source('creator-column/index.html'), /content="0; url=\/guides\/"/);
      continue;
    }
    if (page.path === '/merchant-claim/') {
      assert.match(html, /<h1 id="claim-title">/);
      assert.doesNotMatch(html, /Coming soon\.|noindex|即將推出/);
      continue;
    }
    assert.doesNotMatch(html, /<h1/);
    assert.match(html, /<main[^>]*>\s*<p class="label">.*即將推出，敬請期待。.*Coming soon.*<\/p>\s*<\/main>/);
  }
});

test('the owner guide links six sections and serves the requested screenshots in order', () => {
  const { publicFiles } = require('./assemble-site');
  const html = source('merchant-claim/index.html');
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1];
  const sections = [...main.matchAll(/<section id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  const ids = ['claim', 'listing', 'events', 'team', 'web', 'partnership'];
  assert.deepEqual(sections.map(match => match[1]), ids);
  assert.deepEqual([...main.matchAll(/href="#([^"]+)"/g)].map(match => match[1]), ids);
  assert.match(html, /data-languages="zh en"/);
  assert.doesNotMatch(main, /您|[{}]/);
  assert.match(main, /<h1[^>]*>.*認領店家，隨時發佈資訊與活動。.*<\/h1>\s*<p class="claim-overview">.*在 Yellow Grapes 完成店家認領後/);
  assert.match(main, /<div class="claim-invitation">\s*<h2[^>]*>.*<\/h2>\s*<p><span data-lang="zh">我們正在邀請首批店家成為我們的合作伙伴，一起帶大家認識你的店、認識葡萄酒。/);
  for (const [i, [, id, body]] of sections.entries()) {
    const shots = [...body.matchAll(/<img src="\/((?:merchant-claim\/images\/|images\/portal-)[^"]+)"[^>]+>/g)];
    assert.equal(shots.length, [4, 4, 4, 4, 5, 1][i], id);
    const figures = [...body.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/g)];
    assert.equal(figures.length, shots.length, id);
    for (const [j, [tag, file]] of shots.entries()) {
      const figure = figures[j][1];
      const caption = figure.match(/^\s*<figcaption>([\s\S]*?)<\/figcaption>/);
      assert.ok(caption && figure.indexOf(tag) >= caption[0].length, file);
      if (id === 'partnership') {
        assert.match(caption[1], /貴賓款待計畫・籌備中.*Member Benefits Program/);
        assert.doesNotMatch(caption[1], /<p>/);
      } else {
        assert.match(caption[1], /<p><span data-lang="zh">[^<]+<\/span><span data-lang="en">[^<]+<\/span><\/p>/, file);
      }
      if (id === 'web' && j >= 2) {
        const portalOrder = ['images/portal-1.svg', 'images/portal-3.svg', 'images/portal-2.svg'];
        assert.equal(file, portalOrder[j - 2]);
        assert.ok(figure.includes(`href="/${file}" aria-haspopup="dialog"`));
        const [, width, height] = source(file).match(/<svg width="(\d+)" height="(\d+)"/);
        assert.ok(tag.includes(`width="${width}" height="${height}"`));
      } else {
        assert.equal(file, 'merchant-claim/images/area' + (i + 1) + '-' + (i === 5 ? 2 : j + 1) + '.webp');
      }
      assert.match(tag, /alt="[^"]+" data-alt-zh="[^"]+"/);
      assert.ok(publicFiles.includes(file), file);
    }
  }
  assert.ok(!publicFiles.some(file => file.startsWith('images/merchant-claim/')));
  assert.match(main, /<summary>.*立即認領.*Start your claim/);
  for (const store of ['ios', 'android']) assert.ok(main.includes('data-store="' + store + '"'));
  assert.match(main, /href="https:\/\/golden\.grapes\.com\.tw\/"/);
  const web = sections.find(([, id]) => id === 'web')[2];
  assert.match(web, /class="claim-count">1<\/span> \/ 3<\/span>/);
  const [phones, stack] = web.split('class="portal-stack"');
  assert.equal(phones.match(/<figure>/g).length, 2);
  assert.equal(stack.match(/class="claim-image portal-preview"/g).length, 3);
  assert.match(main, /<dialog id="portal-viewer"[\s\S]*?關閉預覽.*Close preview/);
  assert.match(main, /href="mailto:contact@grapes\.com\.tw"/);
});

test('all pages share the masthead switch, navigation and separate social and contact links', () => {
  const policies = Object.values(pages).map(page => renderPage(page, documentWith(chinese, english)));
  const localPages = navigationPages.filter((_, i) => !headerPages[i].destination);
  for (const html of [home, ...localPages, renderEventMap(), source('404.html'), ...policies]) {
    const [content, footer] = html.split('<footer');
    const section = html.includes('id="claim-title"') || html.includes('class="guide-index">');
    const badges = html === home || section;
    assert.equal(content.includes('class="site-header home-header"'), html === home);
    assert.equal(content.includes('has-store-badges'), badges);
    assert.equal(content.includes('section-page'), section);
    assert.equal(content.includes('viewport-fit=cover'), badges);
    assert.equal(content.match(/name="theme-color" content="([^"]+)"/)[1], '#F5E9CD');
    const header = content.match(/<header[^>]*>([\s\S]*?)<\/header>/)[1];
    const platforms = header.match(/<span class="platforms"[^>]*>.*<\/span>/)[0];
    assert.equal(platforms.replace(/<[^>]+>/g, ''), 'iOS / Android');
    assert.deepEqual([...platforms.matchAll(/data-store="(\w+)"/g)].map(match => match[1]), ['ios', 'android']);
    for (const platform of ['ios', 'android']) {
      assert.equal(platforms.includes(`src="/images/${platform}-download.png"`), badges);
    }
    assert.match(header, /<nav class="header-links">[\s\S]*<\/nav>\s*<button[^>]*id="langToggle"/);
    assert.doesNotMatch(header, /#contact|每月活動|Monthly Events|下載 Yellow Grapes|\/download\//);
    assert.deepEqual([...header.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
      ['/', 'https://apps.apple.com/app/id6784374207', 'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow',
        '/guides/', 'https://events.grapes.com.tw/', '/merchant-claim/']);
    assert.match(header, /class="wordmark" href="\/" lang="en">YELLOW GRAPES<\/a>/);
    assert.doesNotMatch(header, /回到首頁|>Home</);
    assert.equal((header.match(/aria-current="page"/g) || []).length, section ? 1 : 0);
    assert.match(header, /href="\/guides\/"[^>]*>.*選店指南.*Guides/);
    assert.match(header, /href="https:\/\/events\.grapes\.com\.tw\/"[^>]*>.*葡萄酒活動.*Wine Events/);
    assert.match(header, /href="\/merchant-claim\/"[^>]*>.*認領店家.*Claim Your Business/);
    assert.doesNotMatch(header, /\/about\/|關於我們|About Us/);
    assert.doesNotMatch(content, /id="contact"/);
    assert.doesNotMatch(footer, /href="\/"/);
    assert.match(footer, /下載 Yellow Grapes.*Download Yellow Grapes/);
    for (const platform of ['ios', 'android']) {
      assert.ok(footer.includes(`data-store="${platform}">`));
      assert.ok(footer.includes(`src="/images/${platform}-download.png"`));
    }
    const nav = footer.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.match(nav, /政策與條款[\s\S]*Policies/);
    assert.match(nav, /href="\/privacy"[\s\S]*href="\/terms"/);
    const follow = footer.match(/<section[^>]*aria-labelledby="follow-title"[^>]*>([\s\S]*?)<\/section>/)[1];
    const contact = footer.match(/<section[^>]*id="contact"[^>]*>([\s\S]*?)<\/section>/)[1];
    assert.ok(footer.indexOf(follow) < footer.indexOf(contact));
    assert.match(follow, /關注我們.*Follow Us/);
    assert.match(contact, /連絡我們.*Contact Us/);
    const email = 'contact@grapes.com.tw';
    assert.ok(contact.includes(`href="mailto:${email}">${email}</a>`));
    assert.doesNotMatch(follow, /mailto:/);
    for (const [url, label] of [
      ['https://www.instagram.com/yellowgrapes.app/', 'Instagram'],
      ['https://www.threads.com/@yellowgrapes.app', 'Threads'],
    ]) {
      assert.equal(html.split(`href="${url}"`).length, 2, url);
      assert.ok(follow.includes(`href="${url}"`));
      assert.ok(follow.includes(`>${label}</a>`));
    }
  }
});

for (const page of Object.values(pages)) {
  test(`${page.path} keeps the shared navigation, both translations and version`, () => {
    const html = renderPage(page, documentWith(chinese, english));
    assert.ok(html.includes(`rel="canonical" href="https://yellow.grapes.com.tw${page.path}"`));
    for (const document of [html, home]) {
      assert.match(document, /src="\/site\.js(?:\?v=[a-f0-9]+)?"/);
      assert.match(document, /href="\/dist\/output\.css(?:\?v=[a-f0-9]+)?"/);
      assert.match(document, /<a class="wordmark" href="\/" lang="en">YELLOW GRAPES<\/a>/);
      assert.doesNotMatch(document, /製作於|Crafted in 2026/);
      assert.match(document, /id="langToggle"/);
    }
    assert.match(html, /<noscript>.*display: block/);
    assert.match(html, /第 5 版/);
    assert.match(html, /· v5/);
    assert.match(html, /第一段。/);
    assert.match(html, /Policy &amp; scope/);
    assert.match(html, /<h3>Detail<\/h3>/);
    assert.match(html, /A &lt; B<br \/>Next line\./);
  });
}

test('an unavailable translation has a notice, and a blank policy fails the build', () => {
  const empty = [{ title: ' ', body: '' }];
  const one = documentWith(chinese, empty);
  assert.deepEqual(one.populated, ['zh']);
  const html = renderPage(pages.privacy, one);
  assert.match(html, /lang="zh-Hant" data-languages="zh"/);
  assert.match(html, /class="legal-missing"/);
  assert.throws(() => documentWith(empty, []), /blank page/);
});

// Run the small browser script offline, with just the controls it uses.
function openPage({ saved, available = 'zh en', stores = {}, images = [], homepage = false, scrollY = 0,
  hostname = 'yellow.grapes.com.tw', pathname = '/', themeColor = '#F5E9CD', cookies = { value: '' } } = {}) {
  const root = { dataset: { languages: available } };
  const toggle = { setAttribute() {}, addEventListener(_, fn) { this.click = fn; } };
  const elements = {
    title: { dataset: { en: 'Terms', zh: '服務條款' } },
    '.home-header': homepage ? { classList: { toggle(name, enabled) { this[name] = enabled; } } } : null,
    'meta[name="theme-color"]': { content: themeColor },
    '[data-store="ios"]': [{ href: 'default-ios' }, { href: 'default-ios' }],
    '[data-store="android"]': [{ href: 'default-android' }, { href: 'default-android' }],
  };
  const document = {
    documentElement: root,
    get cookie() { return cookies.value; },
    set cookie(value) {
      cookies.lastWrite = value;
      cookies.value = value.split(';')[0];
    },
    getElementById: () => toggle,
    querySelector: key => elements[key],
    querySelectorAll: key => key === 'img[data-alt-zh]' ? images : elements[key] || [],
    addEventListener: (_, fn) => fn(),
  };
  const localStorage = {
    getItem: key => localStorage[key],
    setItem: (key, value) => { localStorage[key] = value; },
    'yg-lang': saved,
  };
  const listeners = {};
  const window = { ...stores, scrollY, location: { hostname, pathname }, addEventListener: (key, fn) => { listeners[key] = fn; } };
  vm.runInNewContext(source('site.js'), { document, localStorage, navigator: { language: 'en' }, window });
  return { document, root, toggle, localStorage, elements, window, listeners,
    restore: () => listeners.pageshow({ persisted: true }) };
}

test('older guide snapshots use the current paper color for the browser toolbar', () => {
  const getComputedStyle = () => ({ getPropertyValue: key => key === '--page-bg' ? ' #f5e9cd ' : '' });
  for (const pathname of ['/guides/', '/guides/places-001/']) {
    const page = openPage({ pathname, themeColor: '#EBF9FF', stores: { getComputedStyle } });
    assert.equal(page.elements['meta[name="theme-color"]'].content, '#f5e9cd');
  }
});

test('only the homepage header clears at the top, including after scrolling and Back', () => {
  const page = openPage({ homepage: true });
  const header = page.elements['.home-header'];
  const theme = page.elements['meta[name="theme-color"]'];
  assert.equal(theme.content, '#F5E9CD');
  assert.equal(header.classList['is-scrolled'], false);
  page.window.scrollY = 1;
  page.listeners.scroll();
  assert.equal(header.classList['is-scrolled'], true);
  assert.equal(theme.content, '#F5E9CD');
  page.window.scrollY = -2; // Overscroll on touch devices.
  page.listeners.scroll();
  assert.equal(header.classList['is-scrolled'], false);
  assert.equal(theme.content, '#F5E9CD');
  page.window.scrollY = 200;
  page.restore();
  assert.equal(header.classList['is-scrolled'], true);
  assert.equal(theme.content, '#F5E9CD');
  assert.equal(openPage({ homepage: true, scrollY: 100 }).elements['.home-header'].classList['is-scrolled'], true);
  assert.equal(openPage().listeners.scroll, undefined);
});

test('the last explicit choice follows navigation, a later visit and browser Back across sites', () => {
  const cookies = { value: '' };
  const home = openPage({ cookies });
  assert.equal(cookies.lastWrite, undefined);
  home.toggle.click();
  assert.match(cookies.lastWrite, /^yg-lang=zh; Domain=grapes\.com\.tw; Path=\/; Max-Age=31536000; SameSite=Lax; Secure$/);
  const guides = openPage({ cookies, hostname: 'guides.grapes.com.tw', saved: 'en' });
  assert.equal(guides.root.lang, 'zh-Hant');
  const events = openPage({ cookies, hostname: 'events.grapes.com.tw' });
  assert.equal(events.root.lang, 'zh-Hant');
  events.toggle.click();
  assert.equal(openPage({ cookies, saved: 'zh' }).root.lang, 'en');
  home.restore();
  assert.equal(home.root.lang, 'en');
  assert.equal(home.document.title, 'Terms');
  assert.equal(home.toggle.textContent, '中');
});

test('an existing selection migrates, but browser defaults and missing translations never replace it', () => {
  const cookies = { value: '' };
  openPage({ saved: 'zh', cookies });
  assert.equal(cookies.value, 'yg-lang=zh');
  cookies.value = 'other=1; yg-lang=zh; last=2';
  const policy = openPage({ cookies, available: 'en' });
  assert.equal(policy.root.lang, 'en');
  assert.equal(cookies.value, 'other=1; yg-lang=zh; last=2');
  assert.equal(openPage({ cookies, hostname: 'guides.grapes.com.tw' }).root.lang, 'zh-Hant');
  assert.equal(openPage({ cookies: { value: 'yg-lang=zh-invalid' } }).root.lang, 'en');
});

test('when cookies are unavailable the per-site switch still works', () => {
  const cookies = {
    get value() { throw new Error('blocked'); },
    set value(_) { throw new Error('blocked'); },
  };
  const page = openPage({ cookies, saved: 'zh' });
  assert.equal(page.root.lang, 'zh-Hant');
  page.toggle.click();
  assert.equal(page.localStorage['yg-lang'], 'en');
  assert.equal(page.root.lang, 'en');
});

test('a missing translation falls back without overwriting the previous language', () => {
  const page = openPage({ saved: 'zh', available: 'en' });
  assert.equal(page.root.lang, 'en');
  assert.equal(page.localStorage['yg-lang'], 'zh');
  const both = openPage({ saved: 'zh' });
  assert.equal(both.document.title, '服務條款');
  both.toggle.click();
  assert.equal(both.root.lang, 'en');
  assert.equal(both.document.title, 'Terms');
  assert.equal(both.localStorage['yg-lang'], 'en');
  both.toggle.click();
  assert.equal(both.root.lang, 'zh-Hant');
});

test('map image descriptions follow the saved language and language switch', () => {
  const image = { alt: 'Wine bars', dataset: { altZh: '葡萄酒吧' } };
  const { toggle } = openPage({ saved: 'zh', images: [image] });
  assert.equal(image.alt, '葡萄酒吧');
  toggle.click();
  assert.equal(image.alt, 'Wine bars');
  toggle.click();
  assert.equal(image.alt, '葡萄酒吧');
});

test('both configured listings override their respective fallback URLs', () => {
  const ios = 'https://apps.apple.com/tw/app/id6784374207';
  const android = 'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow&hl=en';
  const { elements } = openPage({ stores: {
    YELLOW_GRAPES_IOS_APP_STORE_URL: ios,
    YELLOW_GRAPES_ANDROID_PLAY_STORE_URL: android,
  } });
  for (const link of elements['[data-store="ios"]']) assert.equal(link.href, ios);
  for (const link of elements['[data-store="android"]']) assert.equal(link.href, android);
  const fallback = openPage();
  for (const link of fallback.elements['[data-store="ios"]']) assert.equal(link.href, 'default-ios');
  for (const link of fallback.elements['[data-store="android"]']) assert.equal(link.href, 'default-android');
});
