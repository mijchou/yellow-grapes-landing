'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { assetUrl, copy, escapeHtml, headerPages, pageFiles, storeBadges, layout, themeColor } = require('./layout');
const { siteOrigin } = require('./legal.config');

const { renderMerchantClaim } = require('./merchant-claim');

const title = {
  zh: 'Yellow Grapes — 一張地圖，探索地方、職人，與葡萄酒',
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
  <meta name="twitter:image" content="${image}">
  <script defer src="${assetUrl('feature-maps.js', true)}"></script>`;

function featureMap(name, height, zh, en) {
  return `<div class="feature-art">
        <div class="map-window" role="group" aria-labelledby="${name}-title">
          <img src="/images/main-${name}.png" width="3022" height="${height}" loading="lazy" decoding="async"
               alt="${escapeHtml(en)}" data-alt-zh="${escapeHtml(zh)}" draggable="false">
        </div>
        <div class="map-tools">
          <button type="button" class="map-play">
            <span class="when-playing">${copy('暫停', 'Pause')}</span>
            <span class="when-still">${copy('播放', 'Play')}</span>
          </button>
          <span class="map-hint">
            <span class="when-wide">${copy('左右滑動', 'Swipe to explore')}</span>
            <span class="when-close">${copy('拖曳地圖', 'Drag to explore')}</span>
          </span>
          <button type="button" class="map-zoom">
            <span class="when-wide">${copy('放大', 'Zoom in')}</span>
            <span class="when-close">${copy('縮小', 'Zoom out')}</span>
          </button>
        </div>
      </div>`;
}

const downloads = `<div class="downloads" id="download">${storeBadges}</div>`;

const mapKeywords = [
  ['Wine bar', 'Wine bars'],
  ['自然酒', 'Natural wine'],
  ['單杯酒', 'By the glass'],
  ['餐廳', 'Restaurants'],
  ['零售商', 'Retailers'],
  ['開瓶友善 BYOB', 'BYOB'],
  ['可帶外食', 'Outside food welcome'],
  ['進口商', 'Importers'],
  ['Fine wine', 'Fine wine'],
  ['量販店', 'Hypermarkets'],
  ['酒莊/生產', 'Wineries & producers'],
  ['教育/講師', 'Wine classes & instructors'],
  ['酒器專賣', 'Wine accessory shops'],
  ['酒櫃租賃', 'Wine locker rentals'],
  ['文化/社群', 'Culture & community'],
];

const main = `  <main class="home" id="main">
    <section class="intro" aria-labelledby="intro-title">
      <div class="intro-photo">
        <img src="/images/sample.webp" width="2038" height="1168" alt="" fetchpriority="high">
        <h1 id="intro-title">
          <span data-lang="zh"><span>一張地圖，</span><br class="desktop-title"><span>探索地方、</span><span>職人，</span><span>與葡萄酒。</span></span>
          <span data-lang="en"><span class="mobile-title">A guide to the places, the people and the bottles.</span><span class="desktop-title">A guide to the wine bars and shops of Taiwan.</span></span>
        </h1>
        ${downloads}
      </div>
      <div class="intro-end">
        <p class="credit label">${copy('TORSADE TECH 製作 | 2026', 'BY TORSADE TECH | 2026')}</p>
        <a class="explore label" href="#taiwan">
          ${copy('往下探索', 'Explore')}
          <svg aria-hidden="true" width="16" height="24" viewBox="0 0 16 24" fill="none" stroke="currentColor">
            <path d="M8 1v21m-6-6 6 6 6-6"/>
          </svg>
        </a>
      </div>
    </section>
    <section id="taiwan" aria-labelledby="map-title">
      <div class="taiwan" id="wine-map">
        <div class="feature-copy">
          <p class="feature-label label">${copy('地圖', 'The map')}</p>
          <h2 id="map-title">${copy('走吧！輕鬆喝一杯。', 'Let’s go for a glass of wine.')}</h2>
          <p>${copy(
            '收錄了台灣各地的葡萄酒好地點，隨時找地方坐下來喝杯酒、吃頓飯，或挑瓶酒帶回家。',
            'Discover wine spots across Taiwan. Find a place to sit down for a glass, enjoy a meal or pick up a bottle to take home.',
          )}</p>
        </div>
        <ul class="map-keywords chip-list" role="list">
${mapKeywords.map(([zh, en], index) =>
    `          <li style="--step: ${index}">${copy(zh, en)}</li>`).join('\n')}
        </ul>
        <div class="taiwan-art">
          <img src="/images/map-background.svg" width="2541" height="3564" decoding="async"
               alt="Wine bars and shops across Taiwan" data-alt-zh="台灣各地的葡萄酒吧與酒舖">
        </div>
      </div>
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
      ${featureMap('events', 1642, '台北各店家名稱下方列出的品酒會與課程日期',
        'Tasting dates and classes listed under venues in Taipei')}
    </section>
    <section class="feature feature-map" aria-labelledby="byob-title">
      <div class="feature-copy">
        <p class="feature-label label">${copy('自帶酒 BYOB', 'BYOB')}</p>
        <h2 id="byob-title">${copy('想帶自己的酒去餐廳？', 'Bringing your own wine?')}</h2>
        <p>${copy(
          '在地圖上找可以自帶酒的餐廳，看看開瓶費怎麼算、店家有沒有提供酒杯。',
          'Find restaurants that welcome your own bottle, check corkage fees and see which ones provide wine glasses.',
        )}</p>
      </div>
      ${featureMap('byob', 1644, '台北自帶酒餐廳地圖，標示開瓶費與是否提供酒杯',
        'Taipei restaurants with corkage fees and wine glass availability')}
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
  if (page.path === '/merchant-claim/') return renderMerchantClaim(page);
  if (page.destination) {
    return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${page.zh} · ${page.en} — Yellow Grapes</title>
  <link rel="canonical" href="${page.destination}">
  <meta name="theme-color" content="${themeColor}">
  <style>html { background: ${themeColor}; color: #383839 }</style>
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
    head:'  <meta name="robots" content="noindex">\n  <link rel="stylesheet" href="/guides/guides.css">\n  <script defer src="/guides/poster.js"></script>',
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
