'use strict';

// Optional local refresh when screenshots change. The site builds from the checked-in WebPs.
const { execFileSync } = require('node:child_process');
const { mkdirSync, readdirSync } = require('node:fs');
const { basename, resolve } = require('node:path');
const { claimImages } = require('./merchant-claim');

const root = resolve(__dirname, '..');
const originals = resolve(root, 'images/merchant-claim');
const pngs = new Map(readdirSync(originals)
  .filter(file => /\.png$/i.test(file))
  .map(file => [file.slice(0, -4), file]));
mkdirSync(resolve(root, 'merchant-claim/images'), { recursive: true });
for (const output of claimImages) {
  const name = basename(output, '.webp');
  const desktop = name === 'area5-3';
  const file = pngs.get('update-' + name) ?? pngs.get(name);
  if (!file) throw new Error('Missing screenshot for ' + name);
  const source = resolve(originals, file);
  const resize = desktop ? [] : ['-resize', '780', '1688'];
  execFileSync('cwebp', ['-quiet', '-q', '90', '-sharp_yuv', ...resize, source, '-o', resolve(root, output)]);
}
