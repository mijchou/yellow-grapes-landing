'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { renderHome } = require('./build-home');
const { renderPage, parseDoc } = require('./build-legal');
const { pages } = require('./legal.config');

const home = renderHome();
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

test('the tracked homepage is current and has one responsive set of links', () => {
  assert.equal(home, source('index.html'));
  assert.doesNotMatch(home, /<form|<template|script\.google\.com|#waitlist|href="#map"/);
  assert.match(home, /<!-- @ios-smart-app-banner -->/);
  for (const url of [
    'https://apps.apple.com/app/id6784374207',
    'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow',
  ]) assert.equal(home.split(`href="${url}"`).length, 2, url);
  assert.doesNotMatch(home, /<h1[^>]*>Yellow Grapes/i);
  assert.match(home, /由 Torsade Tech 出品/);
});

test('the footer groups policies and contact links, with Home on the header wordmark only', () => {
  const policies = Object.values(pages).map(page => renderPage(page, documentWith(chinese, english)));
  for (const html of [home, ...policies]) {
    const [content, footer] = html.split('<footer');
    assert.match(content, /<header[^>]*>[\s\S]*href="#contact"[\s\S]*<\/header>/);
    assert.doesNotMatch(content, /id="contact"/);
    assert.doesNotMatch(footer, /href="\/"/);
    const nav = footer.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.match(nav, /政策與條款[\s\S]*Policies/);
    assert.match(nav, /href="\/privacy"[\s\S]*href="\/terms"/);
    const contact = footer.match(/<section[^>]*id="contact"[^>]*tabindex="-1"[^>]*>([\s\S]*?)<\/section>/)[1];
    assert.match(contact, /聯絡我們[\s\S]*Contact[\s\S]*>Instagram<[\s\S]*>Threads<[\s\S]*>email</);
    for (const [url, label] of [
      ['mailto:support@yellow.grapes.com.tw', 'email'],
      ['https://www.instagram.com/yellowgrapes.app/', 'Instagram'],
      ['https://www.threads.com/@yellowgrapes.app', 'Threads'],
    ]) {
      assert.equal(html.split(`href="${url}"`).length, 2, url);
      assert.ok(contact.includes(`href="${url}"`));
      assert.ok(contact.includes(`>${label}</a>`));
    }
  }
});

for (const page of Object.values(pages)) {
  test(`${page.path} keeps the shared navigation, both translations and version`, () => {
    const html = renderPage(page, documentWith(chinese, english));
    assert.ok(html.includes(`rel="canonical" href="https://yellow.grapes.com.tw${page.path}"`));
    for (const document of [html, home]) {
      assert.match(document, /src="\/site.js"/);
      assert.match(document, /href="\/dist\/output.css"/);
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
function openPage({ saved, available = 'zh en', stores = {} } = {}) {
  const root = { dataset: { languages: available } };
  const toggle = { setAttribute() {}, addEventListener(_, fn) { this.click = fn; } };
  const elements = {
    title: { dataset: { en: 'Terms', zh: '服務條款' } },
    '[data-store="ios"]': { href: 'default-ios' },
    '[data-store="android"]': { href: 'default-android' },
  };
  const document = {
    documentElement: root,
    getElementById: () => toggle,
    querySelector: key => elements[key],
    addEventListener: (_, fn) => fn(),
  };
  const localStorage = {
    getItem: key => localStorage[key],
    setItem: (key, value) => { localStorage[key] = value; },
    'yg-lang': saved,
  };
  vm.runInNewContext(source('site.js'), { document, localStorage, navigator: { language: 'en' }, window: stores });
  return { document, root, toggle, localStorage, elements };
}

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

test('both configured listings override their respective fallback URLs', () => {
  const ios = 'https://apps.apple.com/tw/app/id6784374207';
  const android = 'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow&hl=en';
  const { elements } = openPage({ stores: {
    YELLOW_GRAPES_IOS_APP_STORE_URL: ios,
    YELLOW_GRAPES_ANDROID_PLAY_STORE_URL: android,
  } });
  assert.equal(elements['[data-store="ios"]'].href, ios);
  assert.equal(elements['[data-store="android"]'].href, android);
  const fallback = openPage();
  assert.equal(fallback.elements['[data-store="ios"]'].href, 'default-ios');
  assert.equal(fallback.elements['[data-store="android"]'].href, 'default-android');
});
