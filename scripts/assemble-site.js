const { cpSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('./build-store-config');
const { pages } = require('./legal.config');
const { headerPages, pageFiles, badgeFiles } = require('./layout');

const { claimImages } = require('./merchant-claim');

const root = resolve(__dirname, '..');
// Keep source artwork and build scripts out of the public site.
const publicFiles = [
  'index.html', '404.html', 'CNAME',
  'creator-column/index.html', 'guides/reader.js', 'guides/poster.js', 'guides/guides.css',
  ...headerPages.flatMap(pageFiles),
  'site.js', 'dist/output.css', 'logo/app-icon.png',
  'images/sample.webp', 'images/map-background.svg',
  'images/app-map.png', ...badgeFiles,
  'images/desktop-events.png', 'images/mobile-events.png',
  'images/desktop-byo.png', 'images/mobile-byo.png',
  'fonts/urbanist-latin.woff2', 'fonts/OFL.txt',
  'manager-invite/index.html', 'manager-invite/redirect.js',
  'merchant-claim/claim.css', 'merchant-claim/claim.js', ...claimImages,
  'merchant/index.html', 'delete-account/index.html',
  'map/events/index.html', 'map/events/redirect.js',
];

function assemble(output, env, legalDir = root) {
  mkdirSync(output, { recursive: true });
  for (const file of publicFiles) {
    cpSync(resolve(root, file), resolve(output, file));
  }
  for (const { path, outFile } of Object.values(pages)) {
    const source = resolve(legalDir, outFile);
    cpSync(source, resolve(output, outFile));
    // Keep the canonical URLs and serve bookmarks that include a trailing slash.
    cpSync(source, resolve(output, path.slice(1), 'index.html'));
  }
  build(output, env);
  execFileSync(process.execPath, [
    resolve(__dirname, 'build-association-files.js'), resolve(output, '.well-known'),
  ], { stdio: 'inherit', env });
}

if (require.main === module) assemble(resolve(process.argv[2] || '_site'), process.env);

module.exports = { assemble, publicFiles };
