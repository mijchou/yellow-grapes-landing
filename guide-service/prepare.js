'use strict';
const {copyFileSync, mkdirSync} = require('node:fs');
const {resolve, dirname} = require('node:path');
const {layoutImages}=require('../scripts/layout');
for (const path of [...layoutImages,'scripts/hosting-release.js', 'scripts/layout.js','scripts/legal.config.js','scripts/guides.js',
  'dist/output.css','site.js','guides/guides.css','guides/reader.js','guides/poster.js','fonts/urbanist-latin.woff2',
  'fonts/OFL.txt','logo/app-icon.png']) {
  const output=resolve(__dirname,'shared',path);
  mkdirSync(dirname(output),{recursive:true});
  copyFileSync(resolve(__dirname,'..',path),output);
}
