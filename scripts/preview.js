'use strict';

// Serve only public assets, with the same extensionless legal URLs as GitHub Pages.
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve } = require('node:path');
const { publicFiles } = require('./assemble-site');
const { pages, siteOrigin } = require('./legal.config');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const routes = new Map([
  ['/store-config.js', 'store-config.js'],
  ['/manager-invite/store-config.js', 'store-config.js'],
]);
for (const file of publicFiles) {
  routes.set('/' + file, file);
  if (file.endsWith('index.html')) {
    const directory = '/' + file.slice(0, -'index.html'.length);
    routes.set(directory, file);
    if (directory !== '/') routes.set(directory.slice(0, -1), file);
  }
}
for (const { path, outFile } of Object.values(pages)) {
  routes.set(path, outFile);
  routes.set(path + '/', outFile);
  routes.set(path + '/index.html', outFile);
  routes.set('/' + outFile, outFile);
}

const demo = process.argv.includes('--guides') ?
  require('./preview-guides').demo(process.env.GUIDE_PREVIEW_IMAGES) : new Map();
if (demo.size) {
  const {guideBackground} = require('./layout');
  routes.set('/' + guideBackground, guideBackground);
  routes.set('/reader.js', 'guides/reader.js');
  routes.set('/poster.js', 'guides/poster.js');
  routes.set('/guides.css', 'guides/guides.css');
}
const port = Number(process.env.PORT || 4173);
createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  if (demo.has(path)) {
    const data = demo.get(path);
    return response.writeHead(200, {
      'Content-Type': Buffer.isBuffer(data) ? 'image/jpeg' : types['.html'],
      'Cache-Control': 'no-store', 'X-Robots-Tag':'noindex',
    }).end(data);
  }
  const file = routes.get(path);
  if (!file) return response.writeHead(404).end('Unknown page');
  try {
    const data = await readFile(resolve(__dirname, '..', file));
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'text/plain', 'Cache-Control': 'no-store' });
    response.end(data);
  } catch (error) {
    const policy = Object.values(pages).find(page => page.outFile === file);
    if (policy && error.code === 'ENOENT') {
      // A clean checkout may not have local Firestore snapshots yet.
      return response.writeHead(302, { Location: siteOrigin + policy.path, 'Cache-Control': 'no-store' }).end();
    }
    console.error(error.message);
    response.writeHead(404).end('File missing.');
  }
}).listen(port, '127.0.0.1', () => console.log(`Preview at http://127.0.0.1:${port}/`));
