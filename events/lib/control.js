'use strict';

// The publisher has no Firestore write permissions. Compare-and-swap on a
// private Storage object guards both pending IDs and the worker's lease.
const { setTimeout: delay } = require('node:timers/promises');
const path = '_event_publisher/control.json';

async function read(bucket) {
  const file = bucket.file(path);
  let metadata;
  try {
    [metadata] = await file.getMetadata();
  } catch (error) {
    if (Number(error.code) === 404) return {generation:0,state:{}};
    throw error;
  }
  const generation = metadata.generation;
  const [bytes] = await bucket.file(path,{generation}).download();
  return {generation,state:JSON.parse(bytes.toString())};
}

async function update(bucket, mutate) {
  for (let n=0; ; n++) {
    try {
      const {state,generation} = await read(bucket);
      const patch = mutate(state);
      if (!patch) return null;
      const next = {...state,...patch};
      await bucket.file(path).save(JSON.stringify(next),{
        resumable:false, preconditionOpts:{ifGenerationMatch:generation},
        metadata:{cacheControl:'private,no-store',contentType:'application/json'},
      });
      return next;
    } catch (error) {
      // A new generation can replace the one we were about to read or write.
      if (n >= 6 || ![404,412,429].includes(Number(error.code))) throw error;
      await delay((50+Math.random()*100)*2**n);
    }
  }
}

module.exports = { read, update, path };
