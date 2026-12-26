'use strict';

// Optional local refresh of the phone screenshots. The portal uses its original SVGs.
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
  if (!output.endsWith('.webp')) continue;
  const name = basename(output, '.webp');
  const file = pngs.get('update-' + name) ?? pngs.get(name);
  if (!file) throw new Error('Missing screenshot for ' + name);
  const source = resolve(originals, file);
  execFileSync('cwebp', ['-quiet', '-q', '90', '-sharp_yuv', '-resize', '780', '1688', source, '-o', resolve(root, output)]);
}
