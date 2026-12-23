'use strict';

// Operator control uses the same generation preconditions as the worker.
// Only the two named media buckets are allowed. Never modify a merchant.
const { initializeApp } = require('firebase-admin/app');
const { getStorage } = require('firebase-admin/storage');
const { target } = require('./lib/hosting');
const control = require('./lib/control');

async function main() {
  const [project,action] = process.argv.slice(2);
  const {bucket:name} = target(project);
  const bucket = getStorage(initializeApp({projectId:project})).bucket(name);
  const changes = new Map([
    ['enable',{enabled:true,force:true}],
    ['pause',{enabled:false}],
    ['refresh',{force:true}],
  ]);
  if (changes.has(action)) {
    await control.update(bucket,()=>changes.get(action));
  } else if (action !== 'status') {
    throw new Error('Expected a project and one of status, enable, pause, refresh');
  }
  const {state} = await control.read(bucket);
  const {enabled=false,initialized=false,lastSuccess,lastFailure,lockUntil,revisionHash,nextEnd} = state;
  console.log({project,enabled,initialized,lastSuccess,lastFailure,lockUntil,revisionHash,nextEnd,
    pending:state.pending?.length || 0});
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
