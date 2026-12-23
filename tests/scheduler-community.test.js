import {DEFAULT_FEATURES} from '../src/features.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {processScheduled} from '../scheduler/worker.js';
const project='demo-littlezbc',now=Date.parse('2026-12-21T20:00:00Z'),stamp=new Date(now).toISOString();
const resp=(value,status=200)=>new Response(JSON.stringify(value),{status});
const string=stringValue=>({stringValue});
const time=timestampValue=>({timestampValue});
const doc=(path,fields)=>({name:'projects/'+project+'/databases/(default)/documents/'+path,updateTime:stamp,fields});
test('scheduler: bounded batch, authorized community recipients only, generic alerts, no private content reads',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:project,client_email:'scheduler@example.test',private_key:privateKey}),FIREBASE_WEB_API_KEY:'fake',FIREBASE_SCHEDULER_EMAIL:'scheduler@example.test',FIREBASE_SCHEDULER_PASSWORD:'dummy'};
 const calls=[],sent=[];
 const old=globalThis.fetch;
 globalThis.fetch=async(input,opts={})=>{
  const url=String(input),method=opts.method||'GET';calls.push({url,method});
  if(url.endsWith('/siteSettings/features'))return resp({fields:Object.fromEntries(Object.keys(DEFAULT_FEATURES).map(k=>[k,{booleanValue:true}]))});
  if(url.includes('identitytoolkit'))return resp({idToken:'mock-id',expiresIn:'3600'});
  if(url.includes('oauth2.googleapis.com'))return resp({access_token:'mock-fcm-access',expires_in:3600});
  if(url.includes(':runQuery')){
   const q=JSON.parse(opts.body).structuredQuery,c=q.from[0].collectionId;
   if(c==='volunteerSignups'||c==='messageNotifications')return resp([]);
   if(c==='communityNotifications'){
    assert.equal(q.limit,1);
    return resp(['author'].map(uid=>({document:doc('communityNotifications/'+uid,{uid:string(uid),actorUid:string('friend'),kind:string('comment'),dueAt:time(stamp)})})));
   }
   if(c==='helpNotifications'){
    assert.equal(q.limit,1);
    return resp([{document:doc('helpNotifications/disabled',{uid:string('disabled'),actorUid:string('friend'),kind:string('response'),dueAt:time(stamp)})}]);
   }
   if(c==='pushDevices'){
    const uid=q.where.fieldFilter.value.stringValue;
    return resp([true,false].map((enabled,i)=>({document:doc('pushDevices/'+i,{uid:string(uid),token:string('fcm-registration-token-'+i),updatedAt:time(stamp),preferences:{mapValue:{fields:{community:{booleanValue:enabled}}}}})})));
   }
  }
  if(method==='DELETE'&&(url.includes('/communityNotifications/')||url.includes('/helpNotifications/'))){assert.match(url,/currentDocument.updateTime/);return resp({});}
  if(url.includes('/notificationEligibility/'))return resp({},url.endsWith('/author')?404:403);
  if(url.includes('fcm.googleapis.com')){sent.push(JSON.parse(opts.body));return resp({name:'mock-message'});}
  throw new Error('Unexpected request '+url);
 };
 try{const result=await processScheduled(env,now);assert.deepEqual(result,{processed:2,accepted:1,failed:0});assert.equal(sent.length,1);assert.equal(sent[0].message.data.path,'/?page=community');assert.match(sent[0].message.data.body,/reacted to or commented/);assert.ok(calls.length<50);assert.equal(calls.filter(c=>c.url.includes('/posts/')).length,0);}
 finally{globalThis.fetch=old;}
});
