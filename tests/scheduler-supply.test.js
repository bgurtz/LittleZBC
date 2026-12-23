import {DEFAULT_FEATURES} from '../src/features.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {processScheduled} from '../scheduler/worker.js';
test('refreshment scheduler checks bounded queues and sends generic opt-in reminders',async()=>{
 const now=Date.parse('2026-12-22T20:05:00Z'),stamp=new Date(now).toISOString(),project='demo-supply',due=new Date(now+86400000).toISOString();
 const resp=(body,status=200)=>new Response(JSON.stringify(body),{status});
 const str=stringValue=>({stringValue}),time=timestampValue=>({timestampValue}),num=n=>({integerValue:String(n)}),bool=booleanValue=>({booleanValue});
 const doc=(path,fields)=>({name:'projects/'+project+'/databases/(default)/documents/'+path,updateTime:stamp,fields});
 const need=doc('refreshmentNeeds/need',{status:str('open'),mode:str('volunteer'),reminders:bool(true),dueAt:time(due),nextCheckAt:time(stamp),quantity:num(10),reserved:num(2),pledged:num(3),createdBy:str('teacher')});
 const pledge=doc('refreshmentPledges/need_member',{needId:str('need'),uid:str('member'),quantity:num(3),nextReminderAt:time(stamp)});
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
    if(c==='refreshmentPledges'){assert.equal(q.limit,2);return resp([{document:pledge}]);}
    if(c==='refreshmentNeeds'){assert.equal(q.limit,1);return resp([{document:need}]);}
    if(c==='pushDevices'){assert.equal(q.limit,3);const uid=q.where.fieldFilter.value.stringValue;return resp([true,false].map((on,i)=>({document:doc('pushDevices/'+uid+i,{uid:str(uid),token:str('fcm-registration-token-'+uid+i),updatedAt:time(stamp),preferences:{mapValue:{fields:{volunteer:bool(on)}}}})})));}
   }
   if(method==='PATCH'&&(url.includes('/refreshmentNeeds/')||url.includes('/refreshmentPledges/'))){const f=JSON.parse(opts.body).fields;assert.equal(Object.values(f)[0].nullValue,null);return resp({});}
   if(url.endsWith('/refreshmentNeeds/need'))return resp(need);
   if(url.includes('/notificationEligibility/'))return resp({},404);
   if(url.includes('fcm.googleapis.com')){sent.push(JSON.parse(opts.body));return resp({name:'fake'});}
   throw Error('Unexpected request '+url);
 };
 try{
  assert.deepEqual(await processScheduled(env,now),{processed:2,accepted:2,failed:0});
  assert.equal(sent.length,2);
  assert.deepEqual(sent.map(s=>s.message.data.path),['/?page=dashboard','/?page=children&section=refreshments']);
  assert.ok(sent.every(s=>!s.message.data.body.includes('teacher')&&!s.message.data.body.includes('member')));
  assert.ok(calls.length<50);
 }finally{globalThis.fetch=old;}
});
