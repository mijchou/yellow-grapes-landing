'use strict';

const { createServer } = require('node:http');
const { extname } = require('node:path');
const { gunzipSync } = require('node:zlib');
const { samples } = require('./test/fixtures');
const { build } = require('./lib/build');
const port = Number(process.env.PORT || 4174);
const origin = 'http://127.0.0.1:'+port;
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2',
  '.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.xml':'application/xml','.json':'application/json'};

async function preview() {
  const output = await build({...samples(),origin});
  if (output.failures.length) throw new Error('Preview media failed');
  createServer(async(req,res)=>{
    let path = req.url.split('?')[0];
    if (path.endsWith('/')) path += 'index.html';
    if (output.files.has(path+'/index.html')) return res.writeHead(302,{Location:path+'/'}).end();
    const exists = output.files.has(path);
    if (!exists) path = '/404.html';
    const file = output.files.get(path);
    res.writeHead(exists?200:404,{'Content-Type':types[extname(path)]||'text/plain','Cache-Control':'no-store'});
    res.end(gunzipSync(await file.get()));
  }).listen(port,'127.0.0.1',()=>console.log('Sample calendar at '+origin));
}
preview();
