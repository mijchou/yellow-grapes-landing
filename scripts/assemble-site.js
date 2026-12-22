const { cpSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('./build-store-config');

const root = resolve(__dirname, '..');
// Keep source artwork and build scripts out of the public site.
const publicFiles = [
  'index.html', 'CNAME',
  'site.js', 'dist/output.css', 'logo/app-icon.png', 'images/app-map.png',
  'fonts/urbanist-latin.woff2', 'fonts/OFL.txt',
  'manager-invite/index.html', 'manager-invite/redirect.js',
  'merchant/index.html', 'delete-account/index.html',
];

function assemble(output, env, legalDir = root) {
  mkdirSync(output, { recursive: true });
  for (const file of publicFiles) {
    cpSync(resolve(root, file), resolve(output, file));
  }
  for (const file of ['privacy.html', 'terms.html']) {
    cpSync(resolve(legalDir, file), resolve(output, file));
  }
  build(output, env);
  execFileSync(process.execPath, [
    resolve(__dirname, 'build-association-files.js'), resolve(output, '.well-known'),
  ], { stdio: 'inherit', env });
}

if (require.main === module) assemble(resolve(process.argv[2] || '_site'), process.env);

module.exports = { assemble, publicFiles };
