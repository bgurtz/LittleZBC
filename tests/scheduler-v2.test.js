import {DEFAULT_FEATURES} from '../src/features.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {processScheduled} from '../scheduler/worker.js';
const now=Date.parse('2026-12-22T20:01:00Z'),stamp=new Date(now).toISOString(),project='demo-v2';
const resp=(body,status=200)=>new Response(JSON.stringify(body),{status});
const str=stringValue=>({stringValue}),time=timestampValue=>({timestampValue});
const doc=(path,fields)=>({name:'projects/'+project+'/databases/(default)/documents/'+path,updateTime:stamp,fields});
test('odd-minute worker strips expired ad content and sends status only to opted-in current admins',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:project,client_email:'scheduler@example.test',private_key:privateKey}),FIREBASE_WEB_API_KEY:'fake',FIREBASE_SCHEDULER_EMAIL:'scheduler@example.test',FIREBASE_SCHEDULER_PASSWORD:'dummy'};
 const old=globalThis.fetch,calls=[],sent=[];
 globalThis.fetch=async(input,opts={})=>{
  const url=String(input),method=opts.method||'GET';calls.push(url);
  if(url.endsWith('/siteSettings/features'))return resp({fields:Object.fromEntries(Object.keys(DEFAULT_FEATURES).map(k=>[k,{booleanValue:true}]))});
  if(url.includes('identitytoolkit'))return resp({idToken:'fake',expiresIn:'3600'});
  if(url.includes('oauth2.googleapis.com'))return resp({access_token:'fake',expires_in:3600});
  if(url.includes(':runQuery')){
   const q=JSON.parse(opts.body).structuredQuery,c=q.from[0].collectionId;
   if(c==='helpListings'){assert.equal(q.limit,1);return resp([{document:doc('helpListings/old',{expiresAt:time(stamp),description:str('old ad')})}]);}
   if(c==='volunteerAdminNotifications'){assert.equal(q.limit,1);return resp([{document:doc('volunteerAdminNotifications/shift_member',{uid:str('member'),shiftId:str('shift'),status:str('running_late'),dueAt:time(stamp)})}]);}
   if(c==='pushDevices'){assert.equal(q.limit,20);assert.equal(q.where.fieldFilter.field.fieldPath,'preferences.volunteerAdmin');return resp(['admin','member','opt-out'].map((uid,i)=>({document:doc('pushDevices/'+i,{uid:str(uid),token:str('fcm-registration-token-'+i),updatedAt:time(stamp),preferences:{mapValue:{fields:{volunteerAdmin:{booleanValue:i!==2}}}}})})));}
  }
  if(method==='PATCH'&&url.includes('/helpListings/old')){const fields=JSON.parse(opts.body).fields;assert.equal(fields.title.stringValue,'Expired advertisement');assert.equal(fields.description.stringValue,'');assert.deepEqual(fields.photos.arrayValue.values,[]);assert.equal(fields.expiresAt.nullValue,null);assert.equal(fields.expiredAt.timestampValue,stamp);return resp({});}
  if(method==='DELETE'&&url.includes('/volunteerAdminNotifications/'))return resp({});
  if(url.includes('/adminNotificationEligibility/'))return resp({},url.endsWith('/admin')?404:403);
  if(url.includes('fcm.googleapis.com')){sent.push(JSON.parse(opts.body));return resp({name:'fake'});}
  throw Error('Unexpected request '+url);
 };
 try{assert.deepEqual(await processScheduled(env,now),{processed:2,accepted:1,failed:0});assert.equal(sent.length,1);assert.equal(sent[0].message.data.path,'/?page=admin');assert.match(sent[0].message.data.body,/Running late/);assert.ok(!sent[0].message.data.body.includes('member'));assert.ok(calls.length<50);assert.ok(!calls.some(url=>url.includes('/helpResponses/')));}
 finally{globalThis.fetch=old;}
});
