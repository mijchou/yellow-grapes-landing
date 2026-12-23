'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getStorage}=require('firebase-admin/storage');
const {getFirestore}=require('firebase-admin/firestore');
const {projectID}=require('firebase-functions/params');
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {onDocumentWritten}=require('firebase-functions/v2/firestore');
const {adminAction,panelOnly}=require('./admin');
const {Invalid}=require('./model');
const {publish,queueMerchant}=require('./publisher');
initializeApp();
const options={region:'asia-east1',maxInstances:3,
  serviceAccount:projectID.equals('yellow-grapes-prod').thenElse(
    'guide-worker@yellow-grapes-prod.iam.gserviceaccount.com',
    '860981281238-compute@developer.gserviceaccount.com')};
function context() {
  const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  if(!['yellow-grapes-dev','yellow-grapes-prod'].includes(project)) throw new Error('Unknown guide project');
  // In production the worker has no write permission on the app database.
  // Only the fixed merchant lookup can read from it.
  const records=project==='yellow-grapes-prod'?getFirestore('yellow-guides'):getFirestore();
  const db={
    collection:name=>records.collection(name),
    doc:path=>records.doc(path),
    runTransaction:fn=>records.runTransaction(fn),
    merchantRows:ids=>{
      const source=getFirestore();
      return source.getAll(...ids.map(id=>source.collection('merchants').doc(id)),
        {fieldMask:['title','status','priority','show_on_map','photos']});
    }
  };
  return {db,bucket:getStorage().bucket(project+'-media'),project};
}
exports.guideAdmin=onCall({...options,enforceAppCheck:true,memory:'1GiB',timeoutSeconds:120},async req=>{
  if(!panelOnly(req.auth)) throw new HttpsError('permission-denied','僅限後台管理員');
  const {db,bucket}=context();
  try{return await adminAction(db,bucket,req.auth.uid,req.data);}
  catch(error) {
    if(error instanceof Invalid) throw new HttpsError('invalid-argument',error.message);
    console.error('Guide operation failed',error.name,error.code||'');
    throw new HttpsError('internal','無法完成操作，請稍後再試。');
  }
});
exports.queueGuideMerchant=onDocumentWritten({...options,document:'merchants/{id}'},async event=>{
  const fields=snap=>{
    const data=snap?.data()||{};
    return JSON.stringify([data.title,data.status,data.priority,data.show_on_map,data.photos]);
  };
  if(fields(event.data?.before)!==fields(event.data?.after)) await queueMerchant(context().db,event.params.id);
});
exports.publishGuides=onSchedule({...options,schedule:'every 1 minutes',maxInstances:1,memory:'2GiB',timeoutSeconds:480},async()=>{
  const {db,bucket,project}=context();
  await publish(db,bucket,project);
});

exports.guidePublic=onRequest({
  region:'asia-east1',maxInstances:5,invoker:'public',
  serviceAccount:projectID.equals('yellow-grapes-prod').thenElse(
    'guide-reader@yellow-grapes-prod.iam.gserviceaccount.com',
    '860981281238-compute@developer.gserviceaccount.com')
},(req,res)=>{
  const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  if(project!=='yellow-grapes-prod') return res.status(404).end();
  return require('./public').serve(getStorage().bucket(project+'-media'),req,res);
});

// Publish immediately after an editorial action. Lease updates do not retrigger
// a publication. The minute scheduler still recovers interrupted jobs.
exports.onGuideRequested=onDocumentWritten({...options,document:'guideJobs/current',
  database:projectID.equals('yellow-grapes-prod').thenElse('yellow-guides','(default)'),
  maxInstances:2,memory:'2GiB',timeoutSeconds:480},async event=>{
  const after=event.data?.after.data();
  if(!after?.pending || after.generation===event.data?.before.data()?.generation) return;
  const {db,bucket,project}=context();
  await publish(db,bucket,project);
});
