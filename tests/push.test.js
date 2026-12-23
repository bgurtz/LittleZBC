import {DEFAULT_FEATURES} from '../src/features.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {authorize,validateMessage,selectDevice,fcmMessage,onRequestGet,onRequestPost} from '../functions/api/push.js';
const project='demo-littlezbc';
const authToken='x.'+Buffer.from(JSON.stringify({sub:'admin',aud:project,iss:'https://securetoken.google.com/'+project})).toString('base64url')+'.x';
const makeRequest=(token=authToken,body={kind:'event',title:'Service change',body:'Tap to see the calendar.'})=>new Request('https://church.example/api/push',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Origin:'https://church.example'},body:JSON.stringify(body)});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
const user=(role,status='approved')=>({fields:{role:{stringValue:role},status:{stringValue:status}}});
function device(uid,token,preferences={event:true},when=new Date()){
 return {fields:{uid:{stringValue:uid},token:{stringValue:token},updatedAt:{timestampValue:when.toISOString()},preferences:{mapValue:{fields:Object.fromEntries(Object.entries(preferences).map(([k,v])=>[k,{booleanValue:v}]))}}}};
}
test('sender authorizes via Firestore using the original ID token, not a decoded claim alone',async()=>{
 let seen;
 const approved=await authorize(makeRequest(),project,async(url,options)=>{seen={url,options};return response(user('admin'));});
 assert.equal(approved,'admin');assert.match(seen.url,/\/users\/admin$/);assert.equal(seen.options.headers.Authorization,'Bearer '+authToken);
 for(const r of [response(user('member')),response(user('admin','pending')),response({},403)])assert.equal(await authorize(makeRequest(),project,async()=>r),null);
 assert.equal(await authorize(makeRequest('forged'),project,async()=>{throw new Error('should not fetch');}),null);
});
test('sender bounds fields, categories and link destinations; no private category supported',()=>{
 assert.equal(validateMessage({kind:'pastor',title:'Secret',body:'Secret'}),null);
 assert.equal(validateMessage({kind:'event',title:'x'.repeat(121),body:'x'}),null);
 const message=validateMessage({kind:'hours',title:' Update ',body:' Check the hours. '});
 assert.equal(message.page,'home');assert.equal(message.title,'Update');
 const payload=fcmMessage('device-token',message);
 assert.equal(payload.message.data.path,'/?page=home');assert.equal(payload.message.data.body,'Check the hours.');
});
test('device selection respects preferences, test mode and stale registrations',()=>{
 const token='x'.repeat(50);
 assert.deepEqual(selectDevice(device('member',token),'event','admin',false),{token,owner:'member'});
 assert.equal(selectDevice(device('member',token,{event:false}),'event','admin',false),null);
 assert.equal(selectDevice(device('member',token),'event','admin',true),null);
 assert.ok(selectDevice(device('admin',token,{event:false}),'event','admin',true));
 assert.equal(selectDevice(device('member',token,{event:true},new Date('2000-01-01')),'event','admin',false),null);
});
test('unconfigured sender returns setup status and refuses sends',async()=>{
 assert.deepEqual(await (await onRequestGet({env:{}})).json(),{configured:false});
 const r=await onRequestPost({request:makeRequest(),env:{}});assert.equal(r.status,503);
});
test('mock end-to-end: authorized sender skips pending devices, honors opt-outs, and reports FCM acceptance',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:project,client_email:'test@example.test',private_key:privateKey})};
 const old=globalThis.fetch,sends=[];
 const opted='a'.repeat(30),pending='b'.repeat(30),disabled='c'.repeat(30);
 globalThis.fetch=async (input,options={})=>{
  const url=String(input);
  if(url.endsWith('/siteSettings/features'))return response({fields:Object.fromEntries(Object.keys(DEFAULT_FEATURES).map(k=>[k,{booleanValue:true}]))});
  if(url.endsWith('/users/admin'))return response(user('admin'));
  if(url.includes('oauth2.googleapis.com/token'))return response({access_token:'fake-oauth',expires_in:3600});
  if(url.includes('/pushDevices?')){assert.equal(options.headers.Authorization,'Bearer '+authToken);return response({documents:[device('member',opted),device('pending',pending),device('disabled',disabled,{event:false})],nextPageToken:'next-page'});}
  if(url.endsWith('/users/member'))return response(user('member'));
  if(url.endsWith('/users/pending'))return response(user('member','pending'));
  if(url.includes('fcm.googleapis.com')){assert.equal(options.headers.Authorization,'Bearer fake-oauth');sends.push(JSON.parse(options.body));return response({name:'mock-message-id'});}
  throw new Error('Unexpected mock call '+url);
 };
 try{
  const r=await onRequestPost({request:makeRequest(),env});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{accepted:1,failed:0,skipped:2,nextCursor:'next-page'});
  assert.equal(sends.length,1);assert.equal(sends[0].message.token,opted);
 }finally{globalThis.fetch=old;}
});
test('delegated broadcast requires explicit permission and a restricted scheduler reader; no raw device access for staff',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:project,client_email:'delegate@example.test',private_key:privateKey}),FIREBASE_WEB_API_KEY:'test',FIREBASE_SCHEDULER_EMAIL:'scheduler@example.test',FIREBASE_SCHEDULER_PASSWORD:'test-password'};
 const old=globalThis.fetch,sends=[];let permitted=false;
 globalThis.fetch=async(url,options={})=>{
  url=String(url);
  if(url.endsWith('/siteSettings/features'))return response({fields:Object.fromEntries(Object.keys(DEFAULT_FEATURES).map(k=>[k,{booleanValue:true}]))});
  if(url.endsWith('/users/admin'))return response({fields:{...user('member').fields,permissions:{mapValue:{fields:{notifications:{booleanValue:permitted}}}}}});
  if(url.includes('accounts:signInWithPassword'))return response({idToken:'restricted-token',localId:'scheduler'});
  if(url.endsWith('/users/scheduler'))return response(user('scheduler'));
  if(url.includes('oauth2.googleapis.com/token'))return response({access_token:'fake-delegated-oauth',expires_in:3600});
  if(url.includes('/pushDevices?')){assert.equal(options.headers.Authorization,'Bearer restricted-token');return response({documents:[device('member','a'.repeat(35)),device('pending','b'.repeat(35))]});}
  if(url.includes('/notificationEligibility/')){assert.equal(options.headers.Authorization,'Bearer restricted-token');return response({},url.endsWith('/member')?404:403);}
  if(url.includes('fcm.googleapis.com')){sends.push(JSON.parse(options.body));return response({name:'message'});}
  throw Error('unexpected '+url);
 };
 try{
  assert.equal((await onRequestPost({request:makeRequest(),env})).status,403);
  permitted=true;
  const missing={FIREBASE_SERVICE_ACCOUNT:env.FIREBASE_SERVICE_ACCOUNT};
  assert.equal((await onRequestPost({request:makeRequest(),env:missing})).status,503);
  const result=await onRequestPost({request:makeRequest(),env});
  assert.equal(result.status,200);assert.equal((await result.json()).accepted,1);assert.equal(sends.length,1);
  assert.equal(await authorize(makeRequest(),project),null);
 }finally{globalThis.fetch=old;}
});
