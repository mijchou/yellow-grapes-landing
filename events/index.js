'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { setGlobalOptions } = require('firebase-functions/v2');
const { defineString } = require('firebase-functions/params');
const { enqueue,publish,markDirty } = require('./lib/publisher');
const { target } = require('./lib/hosting');

initializeApp();
// Choose each project's runtime explicitly. The default Compute identity
// does not necessarily have the app's Firestore and Storage permissions.
setGlobalOptions({serviceAccount:defineString('WINE_EVENTS_RUNTIME_SA')});
const region = 'asia-east1';
const settings = () => target(process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT);

// Duplicate deliveries enqueue the same merchant. Bound retries during long
// outages and let the daily reconciliation recover missed writes.
function recent(handler) {
  return event => {
    if (Date.now() - Date.parse(event.time) > 6 * 3600000) {
      console.error('Expired wine event update', {eventId:event.id});
      return;
    }
    return handler(event);
  };
}

exports.queueWineEvents = onDocumentWritten({
  region, document:'merchants/{merchantId}', retry:true, maxInstances:4,
},recent(event=>enqueue(getStorage().bucket(settings().bucket),event.params.merchantId,
  event.data.before.data(),event.data.after.data())));

function queueDetails(collection) {
  return onDocumentWritten({
    region,document:'merchants/{merchantId}/'+collection+'/{eventId}',retry:true,maxInstances:2,
  },recent(event=>markDirty(getStorage().bucket(settings().bucket),event.params.merchantId)));
}
exports.queueWineEventPartners = queueDetails('event_partners');
exports.queueWineEventFormatting = queueDetails('event_description_formats');

exports.publishWineEvents = onSchedule({
  region, schedule:'every 1 minutes',timeZone:'Asia/Taipei',maxInstances:1,concurrency:1,
  memory:'1GiB',timeoutSeconds:480,
},async()=>{
  const {project,bucket} = settings();
  await publish({db:getFirestore(),bucket:getStorage().bucket(bucket),project});
});
