'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { copy, escapeHtml, headerPages, pageFiles, stores, layout } = require('./layout');
const { siteOrigin } = require('./legal.config');

const title = {
  zh: 'Yellow Grapes — 一張地圖，探索台灣的葡萄酒風景',
  en: "Yellow Grapes — Discover Taiwan's wine world on one map",
};
const description = 'Explore wine bars, shops and tastings across Taiwan with Yellow Grapes. Download the map for iOS and Android.';
const image = `${siteOrigin}/images/app-map.png`;

const head = `  <!-- @ios-smart-app-banner -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Yellow Grapes">
  <meta property="og:title" content="${escapeHtml(title.en)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${siteOrigin}/">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="472">
  <meta property="og:image:height" content="982">
  <meta property="og:image:alt" content="Yellow Grapes showing wine merchants across Taipei, Taiwan">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title.en)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${image}">`;

const downloads = `<div class="downloads" id="download">
        <a href="${stores.ios}" data-store="ios">
          <svg viewBox="0 0 384 512" fill="currentColor" aria-hidden="true"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>
          App Store
        </a>
        <a href="${stores.android}" data-store="android">
          <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M325.3 234.3 104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l220.7-221.3 60.1 60.1L104.6 499z"/></svg>
          Google Play
        </a>
      </div>`;

const main = `  <main class="home" id="main">
    <section class="intro frame" aria-labelledby="intro-title">
      <h1 id="intro-title">${copy('一張地圖，探索台灣的葡萄酒風景。', 'A guide to the wine bars and shops of Taiwan.')}</h1>
      ${downloads}
      <div class="intro-end">
        <p class="credit label">${copy('TORSADE TECH 製作 | 2026', 'BY TORSADE TECH | 2026')}</p>
        <a class="explore label" href="#wine-map">
          ${copy('往下探索', 'Explore')}
          <svg aria-hidden="true" width="16" height="24" viewBox="0 0 16 24" fill="none" stroke="currentColor">
            <path d="M8 1v21m-6-6 6 6 6-6"/>
          </svg>
        </a>
      </div>
    </section>
    <section class="feature feature-map" id="wine-map" aria-labelledby="map-title">
      <div class="feature-copy">
        <p class="feature-label label">${copy('地圖', 'The map')}</p>
        <h2 id="map-title">${copy('走吧！輕鬆喝一杯。', 'Let’s go for a glass of wine.')}</h2>
        <p>${copy(
          '在地圖上找地方坐下來喝杯酒、吃頓飯，或挑瓶酒帶回家。',
          'Use the map to find a spot for a glass of wine, sit down for a meal or pick up a bottle to take home.',
        )}</p>
      </div>
      <img src="/images/map-square.png" width="939" height="939" loading="lazy" decoding="async"
           alt="Wine bars and shops along Taipei’s metro lines" data-alt-zh="台北捷運沿線的葡萄酒吧與酒舖">
    </section>
    <section class="feature feature-events" aria-labelledby="events-title">
      <div class="feature-copy">
        <p class="feature-label label">${copy('活動', 'Events')}</p>
        <h2 id="events-title">${copy('最近有什麼葡萄酒活動？', 'What wine events are coming up?')}</h2>
        <p>${copy(
          '參加活動認識葡萄酒、認識新朋友，一起度過愉快的週末下午。',
          'Spend a weekend afternoon learning about wine and making new friends at a tasting.',
        )}</p>
      </div>
      <img src="/images/map-events-long.png" width="1630" height="1217" loading="lazy" decoding="async"
           alt="Tasting dates and classes listed under venues in Taipei" data-alt-zh="台北各店家名稱下方列出的品酒會與課程日期">
    </section>
  </main>`;

function renderHome() {
  return layout({ path: '/', title, description, head, main, languages: ['zh', 'en'], initial: 'en' });
}

function renderEventMap() {
  return layout({
    path: '/map/events/',
    title: { zh: '活動地圖 — Yellow Grapes', en: 'Event map — Yellow Grapes' },
    description: 'Open the Yellow Grapes event map.',
    head: '  <meta name="robots" content="noindex">\n  <script defer src="/map/events/redirect.js"></script>',
    languages: ['zh','en'], initial: 'zh',
    main: `  <main id="main" class="frame page-intro">
      <h1>${copy('在 Yellow Grapes 查看活動地圖', 'Open the event map in Yellow Grapes')}</h1>
      <p>${copy('安裝或更新後，請回到葡萄酒活動頁面，再點一次「查看地圖」。', 'After installing or updating the app, return to Wine Events and tap “View map” again.')}</p>
      ${downloads}
      <a href="https://events.grapes.com.tw/">${copy('返回葡萄酒活動','Back to Wine Events')}</a>
    </main>`,
  });
}

function renderHeaderPage(page) {
  if (page.path === '/guides/') return require('./guides').collection([]);
  if (page.destination) {
    return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${page.zh} · ${page.en} — Yellow Grapes</title>
  <link rel="canonical" href="${page.destination}">
  <style>html { background: #f7f4ea; color: #383839 }</style>
  <meta http-equiv="refresh" content="0; url=${page.destination}">
</head>
<body><a href="${page.destination}">${page.zh} · ${page.en} →</a></body>
</html>
`;
  }
  return layout({
    path: page.path,
    title: { zh: `${page.zh} — Yellow Grapes`, en: `${page.en} — Yellow Grapes` },
    description: `${page.en} from Yellow Grapes. Coming soon.`,
    head: '  <meta name="robots" content="noindex">',
    languages: ['zh', 'en'],
    initial: 'en',
    main: `  <main class="page-intro frame" id="main">
    <p class="label">${copy('即將推出，敬請期待。', 'Coming soon')}</p>
  </main>`,
  });
}

if (require.main === module) {
  // Run the reader as the fallback is parsed. The last approved snapshot may
  // still have an older reader and no HTML for a newly published guide.
  const reader = fs.readFileSync(path.join(__dirname, '../guides/reader.js'), 'utf8');
  fs.writeFileSync(path.join(__dirname, '../404.html'), layout({
    path:'/404.html',languages:['zh','en'],initial:'zh',
    title:{zh:'找不到頁面 — Yellow Grapes',en:'Page unavailable — Yellow Grapes'},
    description:'Yellow Grapes',
    head:'  <meta name="robots" content="noindex">\n  <link rel="stylesheet" href="/guides/guides.css">',
    main:`<main id="main" class="guide-index" data-missing>
    <section class="guide-empty">
      <p data-loading hidden role="status">${copy('正在載入指南…','Loading guide…')}</p>
      <p data-unavailable>${copy('這個頁面目前無法瀏覽。','This page is unavailable.')}</p>
      <a href="/guides/">← ${copy('選店指南','Guides')}</a>　 <a href="/">${copy('首頁','Home')}</a>
    </section></main>
    <script>${reader}</script>`,
  }));

  fs.writeFileSync(path.join(__dirname, '../creator-column/index.html'), renderHeaderPage({
    zh: '選店指南', en: 'Guides', destination: '/guides/',
  }));
  fs.writeFileSync(path.join(__dirname, '../index.html'), renderHome());
  fs.writeFileSync(path.join(__dirname, '../map/events/index.html'), renderEventMap());
  for (const page of headerPages) {
    const html = renderHeaderPage(page);
    for (const file of pageFiles(page)) {
      const output = path.join(__dirname, '..', file);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, html);
    }
  }
}

module.exports = { renderHome, renderHeaderPage, renderEventMap };
