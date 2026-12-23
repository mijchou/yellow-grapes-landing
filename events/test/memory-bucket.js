'use strict';

// Model Storage's generation preconditions. Fail any attempt to save outside
// the two private publisher objects.
const { strict:assert } = require('node:assert');
function memoryBucket(name) {
  const files = new Map();
  const fail = code=>{throw Object.assign(new Error(String(code)),{code});};
  return {name,file(path,options={}) {
    return {
      async getMetadata() {
        const file=files.get(path);
        if (!file) fail(404);
        return [{generation:file.generation}];
      },
      async download() {
        const file=files.get(path);
        if (!file || options.generation && options.generation!==file.generation) fail(404);
        return [file.data];
      },
      async save(data,opts) {
        assert.ok(['_event_publisher/control.json','_event_publisher/current.json.gz'].includes(path));
        const current=files.get(path)?.generation || 0;
        if (path.endsWith('.json') && opts.preconditionOpts.ifGenerationMatch!==current) fail(412);
        files.set(path,{data:Buffer.from(data),generation:String(Number(current)+1)});
      },
    };
  }};
}
module.exports = {memoryBucket};
