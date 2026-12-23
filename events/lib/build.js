'use strict';

const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
const sharp = require('sharp');
const { catalogue } = require('./model');
const { render } = require('./render');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const compress = bytes => gzipSync(bytes, {level: 9});

async function versions(bytes, cover) {
  if (bytes.length > 6*1024*1024) throw new Error('Oversize image');
  const photo = sharp(bytes,{limitInputPixels:32000000,failOn:'error'});
  const {format} = await photo.metadata();
  if (!['jpeg','png','webp'].includes(format)) throw new Error('Unsupported image');
  const fit = size => photo.clone().rotate().resize(size,size,{fit:'inside',withoutEnlargement:true});
  const files = { full:await fit(1600).webp({quality:82}).toBuffer() };
  if (cover) {
    files.thumb = await fit(600).webp({quality:75}).toBuffer();
    files.social = await photo.clone().rotate().resize(1200,630,{fit:'contain',background:'#f8f5ed'}).jpeg({quality:84}).toBuffer();
  }
  return files;
}

// The cache stores only Hosting hashes. Crop filenames are unique on every
// upload. If Hosting evicted a file, reconstruct it from the trusted source.
async function build({ merchants, previous={}, now, origin, noindex, load, refreshMedia=false }) {
  const events = catalogue(merchants,new Set(previous.published),now);
  const files = new Map();
  const media = {};
  const failures = [];
  let total = 0;
  const add = (path,bytes) => {
    if (files.has(path)) throw new Error('Duplicate output: '+path);
    const data = compress(bytes);
    total += data.length;
    files.set(path,{hash:digest(data),size:data.length,get:async()=>data});
  };

  for (const e of events) {
    e.gallery = [];
    for (const source of e.files) {
      const cover = !e.gallery.length;
      const id = digest('v1:'+source+(cover?':cover':''));
      try {
        const generate = async()=>versions(await load(source),cover);
        const cached = !refreshMedia && previous.media?.[id];
        const bytes = cached ? null : await generate();
        const paths = {};
        const entry = {};
        for (const type of cover ? ['thumb','social','full'] : ['full']) {
          const data = bytes && compress(bytes[type]);
          const { hash,size } = cached ? cached[type] : {hash:digest(data),size:data.length};
          const path = '/images/'+hash.slice(0,32)+(type==='social'?'.jpg':'.webp');
          entry[type] = {hash,size};
          paths[type] = path;
          if (files.has(path)) continue;
          total += size;
          const keep = total < 64*1024*1024 ? data : null;
          files.set(path,{hash,size,get:async()=>keep || compress((await generate())[type])});
        }
        media[id] = entry;
        e.gallery.push(paths.full);
        if (cover) { e.thumb = paths.thumb; e.social = paths.social; }
      } catch {
        // A corrupt image must never keep withdrawn listings online.
        failures.push(e.key);
      }
    }
  }
  // The shared revision is stable across no-op retries and daily reconciliation.
  const revision = digest(JSON.stringify([origin,noindex,events,'date-ranges'])).slice(0,20);
  render({origin,noindex,revision},events,add);
  const published = events.map(e=>e.key);
  const ends = events.filter(e=>!e.ended).map(e=>e.endMs);
  const nextEnd = ends.length ? Math.min(...ends) : null;
  const manifest = Object.fromEntries([...files].map(([path,item])=>[path,item.hash]));
  for (const e of events) {
    if (!manifest[e.path+'index.html'] || e.gallery.some(path=>!manifest[path])) throw new Error('Incomplete release');
  }
  return { files, failures, nextEnd, total, revision, state:{media,published,manifest} };
}

async function download(bucket,path) {
  const file = bucket.file(path);
  const [metadata] = await file.getMetadata();
  if (!(Number(metadata.size) <= 6*1024*1024) || !/^image\/(jpeg|webp|png)$/i.test(metadata.contentType))
    throw new Error('Invalid media');
  const [data] = await bucket.file(path,{generation:metadata.generation}).download();
  return data;
}

module.exports = { build, digest, download, versions };
