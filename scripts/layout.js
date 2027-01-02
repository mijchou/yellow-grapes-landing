'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { siteOrigin, locales, pages } = require('./legal.config');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The active document language selects the matching span, including before first paint.
function copy(zh, en) {
  return `<span data-lang="zh">${escapeHtml(zh)}</span><span data-lang="en">${escapeHtml(en)}</span>`;
}

const stores = {
  ios: 'https://apps.apple.com/app/id6784374207',
  android: 'https://play.google.com/store/apps/details?id=tw.com.grapes.yellow',
};
const badgeFiles = Object.keys(stores).map(platform => `images/${platform}-download.png`);
const landingImages = [...badgeFiles, 'images/map-pattern.png'];
const guideBackground = 'images/background-guidepage.svg';
const guideImages = [...badgeFiles, guideBackground];
const eventImages = [...badgeFiles, 'images/background-eventpage.svg'];
const badgeImages = {
  ios: '<img src="/images/ios-download.png" width="360" height="120" alt="Download on the App Store" data-alt-zh="在 App Store 下載">',
  android: '<img src="/images/android-download.png" width="360" height="120" alt="Get it on Google Play" data-alt-zh="在 Google Play 下載">',
};
const storeBadges = `
          <a href="${stores.ios}" data-store="ios">
            ${badgeImages.ios}
          </a>
          <a href="${stores.android}" data-store="android">
            ${badgeImages.android}
          </a>`;
const eventSite = 'https://events.grapes.com.tw/';
const guideOrigin = 'https://guides.grapes.com.tw';
const themeColor = '#F8F4E7';
const headerPages = [
  { path: '/guides/', zh: '選店指南', en: 'Guides', destination: guideOrigin + '/', aliases: ['/creator-column/'] },
  { path: '/wine-events/', zh: '葡萄酒活動', en: 'Wine Events', destination: eventSite, aliases: ['/monthly-events/'] },
  { path: '/merchant-claim/', zh: '認領店家', en: 'Claim Your Business' },
  { path: '/about/', zh: '關於我們', en: 'About Us', hidden: true },
];
const sections = headerPages.filter(page => !page.hidden);

function pageFiles({ path, aliases = [] }) {
  return [path, ...aliases].map(url => url.slice(1) + 'index.html');
}

const policies = [
  { path: pages.privacy.path, zh: '隱私權', en: 'Privacy' },
  { path: pages.terms.path, zh: '服務條款', en: 'Terms' },
];

function links(items, path, landingBase) {
  return items.map(({ path: url, zh, en, destination }) => {
    const current = path === url ? ' aria-current="page"' : '';
    const href = destination ? (landingBase && current ? '/' : destination) : landingBase + url;
    return `        <a href="${href}"${current}>${copy(zh, en)}</a>`;
  }).join('\n');
}

function header(path, landingBase, badges) {
  // Each platform keeps a single link when the header switches to mobile badges.
  const platformLink = (platform, label) => {
    const content = badges ? `<span>${label}</span>${badgeImages[platform]}` : label;
    return `<a href="${stores[platform]}" data-store="${platform}">${content}</a>`;
  };
  const separator = badges ? '<span> / </span>' : ' / ';
  return `  <header class="site-header${path === '/' ? ' home-header' : ''}">
    <div class="frame masthead label">
      <div class="brand">
        <a class="wordmark" href="${landingBase}/" lang="en">YELLOW GRAPES</a>
        <span class="platforms" lang="en">${platformLink('ios', 'iOS')}${separator}${platformLink('android', 'Android')}</span>
      </div>
      <nav class="header-links">
${links(sections, path, landingBase)}
      </nav>
      <button type="button" id="langToggle" hidden></button>
    </div>
  </header>`;
}

function footer(path, landingBase) {
  return `  <footer class="site-footer">
    <div class="frame">
      <section class="footer-column footer-downloads" aria-labelledby="downloads-title">
        <h2 id="downloads-title" class="label">${copy('下載 Yellow Grapes', 'Download Yellow Grapes')}</h2>
        <div class="downloads">${storeBadges}</div>
      </section>
      <nav class="footer-column" aria-labelledby="policies-title">
        <h2 id="policies-title" class="label">${copy('政策與條款', 'Policies')}</h2>
${links(policies, path, landingBase)}
      </nav>
      <section class="footer-column" aria-labelledby="follow-title">
        <h2 id="follow-title" class="label">${copy('關注我們', 'Follow Us')}</h2>
        <a href="https://www.instagram.com/yellowgrapes.app/" target="_blank" rel="noopener noreferrer">Instagram</a>
        <a href="https://www.threads.com/@yellowgrapes.app" target="_blank" rel="noopener noreferrer">Threads</a>
      </section>
      <section class="footer-column" id="contact" aria-labelledby="contact-title">
        <h2 id="contact-title" class="label">${copy('連絡我們', 'Contact Us')}</h2>
        <a href="mailto:contact@grapes.com.tw">contact@grapes.com.tw</a>
      </section>
      <p class="copyright">${copy('版權所有', 'Copyright')} © 2026 Torsade Technologies Company Limited</p>
    </div>
  </footer>`;
}

// Share each asset hash across all the pages in a build.
const assetVersions = new Map();
function assetUrl(file, versioned) {
  if (!versioned) return '/' + file;
  if (!assetVersions.has(file)) {
    const bytes = readFileSync(join(__dirname, '..', file));
    assetVersions.set(file, createHash('sha256').update(bytes).digest('hex').slice(0, 12));
  }
  return `/${file}?v=${assetVersions.get(file)}`;
}

// Only the page template passes markup. Text from the legal documents is escaped first.
function layout({ path, title, description, head = '', main, languages, initial, landingBase = '', canonical = siteOrigin + path }) {
  const section = sections.some(page => page.path === path);
  const badges = path === '/' || section;
  const classes = [badges && 'has-store-badges', section && 'section-page'].filter(Boolean).join(' ');
  const background = {
    '/': '',
    '/guides/': 'guide-background',
    '/wine-events/': 'event-background',
  }[path] ?? 'map-pattern';
  return `<!doctype html>
<!-- Generated by scripts/${policies.some(page => page.path === path) ? 'build-legal' : 'build-home'}.js and scripts/layout.js. -->
<html lang="${locales[initial].htmlLang}" data-languages="${languages.join(' ')}"${classes ? ` class="${classes}"` : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1${badges ? ', viewport-fit=cover' : ''}">
  <meta name="theme-color" content="${themeColor}">
  <title data-zh="${escapeHtml(title.zh)}" data-en="${escapeHtml(title.en)}">${escapeHtml(title[initial])}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="icon" type="image/png" sizes="1024x1024" href="/logo/app-icon.png?v=2">
  <link rel="apple-touch-icon" href="/logo/app-icon.png?v=2">
  <link rel="preload" href="/fonts/urbanist-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${assetUrl('dist/output.css', badges)}">
  <script src="${assetUrl('site.js', badges)}"></script>${landingBase ? '' : '\n  <script defer src="/store-config.js"></script>'}
${head}
</head>
<body id="top"${background ? ` class="${background}"` : ''}>
  <a class="skip-link" href="#main">${copy('跳至主要內容', 'Skip to content')}</a>
${header(path, landingBase, badges)}
${main}
${footer(path, landingBase)}
</body>
</html>
`;
}

module.exports = { assetUrl, copy, escapeHtml, headerPages, pageFiles, stores, badgeFiles, landingImages,
  guideBackground, guideImages, eventImages, storeBadges, layout, guideOrigin, themeColor };
