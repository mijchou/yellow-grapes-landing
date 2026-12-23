'use strict';
const {copyFileSync, mkdirSync} = require('node:fs');
const {resolve, dirname} = require('node:path');
for (const path of ['scripts/layout.js','scripts/legal.config.js','scripts/guides.js',
  'dist/output.css','site.js','guides/guides.css','guides/reader.js','fonts/urbanist-latin.woff2']) {
  const output=resolve(__dirname,'shared',path);
  mkdirSync(dirname(output),{recursive:true});
  copyFileSync(resolve(__dirname,'..',path),output);
}
