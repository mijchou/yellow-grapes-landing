'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { copy, escapeHtml, layout } = require('./layout');
const { siteOrigin } = require('./legal.config');

const title = {
  zh: 'Yellow Grapes — 一張地圖，探索台灣的葡萄酒風景',
  en: "Yellow Grapes — Discover Taiwan's wine world on one map",
};
const description = 'Explore wine bars, shops and tastings across Taiwan with Yellow Grapes. Download the map for iOS and Android.';
const image = `${siteOrigin}/images/app-map.png`;

const head = `  <!-- @ios-smart-app-banner -->
  <script defer src="/store-config.js"></script>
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

const main = `  <main class="home frame" id="main">
    <section class="intro" aria-labelledby="intro-title">
      <h1 id="intro-title">${copy('一張地圖，探索台灣的葡萄酒風景。', 'A guide to the wine bars and shops of Taiwan.')}</h1>
      <div class="downloads" id="download">
        <a href="https://apps.apple.com/app/id6784374207" data-store="ios">
          <svg viewBox="0 0 384 512" fill="currentColor" aria-hidden="true"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>
          App Store
        </a>
        <a href="https://play.google.com/store/apps/details?id=tw.com.grapes.yellow" data-store="android">
          <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M325.3 234.3 104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l220.7-221.3 60.1 60.1L104.6 499z"/></svg>
          Google Play
        </a>
      </div>
    </section>
    <p class="credit label">
      ${copy('Yellow Grapes · 第一版', 'Yellow Grapes · Edition 01')}<br>
      ${copy('由 Torsade Tech 出品', 'By Torsade Tech')}
    </p>
  </main>`;

function renderHome() {
  return layout({ path: '/', title, description, head, main, languages: ['zh', 'en'], initial: 'en' });
}

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, '../index.html'), renderHome());
}

module.exports = { renderHome };
