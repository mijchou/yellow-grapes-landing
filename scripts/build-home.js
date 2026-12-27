'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { copy, escapeHtml, headerPages, pageFiles, storeBadges, layout, sectionColor } = require('./layout');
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
  <meta name="twitter:image" content="${image}">`;

const downloads = `<div class="downloads" id="download">${storeBadges}</div>`;

const mapKeywords = copy(
  'Wine bar・自然酒・單杯酒・餐廳・零售商・開瓶友善 BYOB・可帶外食・進口商・Fine wine・量販店・酒莊/生產・教育/講師・酒器專賣・酒櫃租賃・文化/社群',
  'Wine bars・Natural wine・By the glass・Restaurants・Retailers・BYOB・Outside food welcome・Importers・Fine wine・Hypermarkets・Wineries & producers・Wine classes & instructors・Wine accessory shops・Wine locker rentals・Culture & community',
);

const main = `  <main class="home" id="main">
    <section class="intro" aria-labelledby="intro-title">
      <div class="intro-copy">
        <h1 id="intro-title">
          <span data-lang="zh">一張地圖，<br class="desktop-title">探索地方、職人，與葡萄酒。</span>
          <span data-lang="en"><span class="mobile-title">A guide to the places, the people and the bottles.</span><span class="desktop-title">A guide to the wine bars and shops of Taiwan.</span></span>
        </h1>
        <div class="intro-art">
          <img src="/images/hero-map-light-blue.webp" width="3018" height="2498" alt="" fetchpriority="high">
        </div>
        ${downloads}
      </div>
      <div class="intro-end frame">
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
      <div class="map-marquee">
        <div class="map-keywords">${mapKeywords}</div>
        <svg class="map-wave" aria-hidden="true" width="100%" height="56">
          <defs><path id="keyword-wave"/></defs>
          <text dy=".35em"><textPath href="#keyword-wave"><tspan></tspan><animate
            attributeName="startOffset" begin="indefinite" repeatCount="indefinite"/></textPath></text>
        </svg>
        <button type="button" class="map-motion">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path class="pause" d="M5 3h2v10H5zm4 0h2v10H9z"/>
            <path class="play" d="M5 2.5 13 8l-8 5.5z"/>
          </svg>
        </button>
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
      <img src="/images/map-events-long.png" width="1630" height="1217" loading="lazy" decoding="async"
           alt="Tasting dates and classes listed under venues in Taipei" data-alt-zh="台北各店家名稱下方列出的品酒會與課程日期">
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
      <img src="/images/map-byob.png" width="1157" height="891" loading="lazy" decoding="async"
           alt="Taipei restaurants with corkage fees and wine glass availability" data-alt-zh="台北自帶酒餐廳地圖，標示開瓶費與是否提供酒杯">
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
  <meta name="theme-color" content="${sectionColor}">
  <style>html { background: ${sectionColor}; color: #383839 }</style>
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
