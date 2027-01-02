'use strict';
// Bundle the exact current landing layout and fonts with the separate Functions package.
const { cpSync } = require('node:fs');
const path = require('node:path');
const { badgeFiles } = require('../scripts/layout');
for (const asset of [
  ...badgeFiles, 'images/logo.svg',
  'scripts/hosting-release.js', 'scripts/layout.js', 'scripts/legal.config.js', 'site.js', 'dist/output.css',
  'fonts/urbanist-latin.woff2', 'fonts/OFL.txt', 'logo/app-icon.png', 'logo/logo-symbol.svg',
]) {
  cpSync(path.resolve(__dirname, '..', asset), path.resolve(__dirname, 'shared', asset));
}
