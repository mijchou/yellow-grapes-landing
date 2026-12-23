'use strict';

// Read-only preflight. Print counts and repair IDs, never document bodies or URLs.
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { collect, readState } = require('./lib/publisher');
const { target } = require('./lib/hosting');
const { build,download } = require('./lib/build');

async function main() {
  const settings = target(process.argv[2]);
  const app = initializeApp({projectId:settings.project});
  const bucket = getStorage(app).bucket(settings.bucket);
  const previous = await readState(bucket);
  const merchants = await collect(getFirestore(app),bucket.name,previous,[],true);
  const report = await build({...settings,merchants,previous:previous || {},now:Date.now(),
    load:path=>download(bucket,path)});
  const next = new Set(report.state.published);
  const issues = [...merchants.values()].filter(entry=>entry.issues.length)
    .map(({id,issues})=>({merchant:id,issues}));
  const withdrawals = (previous?.published||[]).filter(key=>!next.has(key));
  console.log(JSON.stringify({project:settings.project,site:settings.site,merchants:merchants.size,
    listings:next.size,files:report.files.size,compressedBytes:report.total,
    feedBytes:report.files.get('/upcoming-events.json').size,
    failedPhotos:report.failures,withdrawals,issues},null,2));
  if (issues.length || report.failures.length) process.exitCode = 2;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
