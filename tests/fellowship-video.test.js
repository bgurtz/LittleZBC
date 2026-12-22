import test from 'node:test';
import assert from 'node:assert/strict';
import {mealPlan,mealItemPayload,mealPledgeTotal} from '../src/fellowship.js';
import {videoLink,textVideoLinks,videoDimensions,videoKeyValid,validateVideoLink,MAX_VIDEO_BYTES} from '../src/video.js';
import {onRequest,videoHeaderValid,rangeFor,referenceState} from '../functions/api/video.js';
import {validateMessage,fcmMessage} from '../functions/api/push.js';
import {cleanup} from '../video-cleanup/worker.js';
const now=Date.parse('2026-12-22T15:00:00Z'),meal={title:'Sunday lunch',date:'2026-12-27',start:'12:00',end:'13:00',setup:2,setupStart:'11:00',cleanup:3,cleanupEnd:'14:00',location:'Church',description:'Everyone is welcome'};
test('meal produces one canonical RSVP event and two ordinary volunteer shifts without duplicated times',()=>{
 const p=mealPlan(meal,now);assert.equal(p.event.fellowship,true);assert.equal(p.event.rsvpEnabled,true);assert.equal(p.event.rsvpCloseAt[meal.date].toISOString(),'2026-12-27T19:00:00.000Z');assert.deepEqual(p.shifts.map(s=>[s.capacity,s.start,s.end]),[[2,'11:00','12:00'],[3,'13:00','14:00']]);assert.equal(mealPlan({...meal,setup:0,cleanup:0},now).shifts.length,0);assert.throws(()=>mealPlan({...meal,setupStart:'12:30'},now));assert.throws(()=>mealPlan({...meal,cleanup:41},now));assert.throws(()=>mealPlan({...meal,date:'2026-12-21'},now));
});
test('food list validates quantity and categories; partial pledge cannot exceed availability',()=>{
 const p=mealItemPayload({title:'Chili',unit:'servings',category:'Main dish',quantity:'10',notes:'Bring warm'});assert.equal(p.quantity,10);assert.throws(()=>mealItemPayload({...p,quantity:0}));assert.throws(()=>mealItemPayload({...p,category:'unknown'}));assert.equal(mealPledgeTotal({...p,pledged:6},2,4),8);assert.equal(mealPledgeTotal({...p,pledged:6},2,0),4);assert.throws(()=>mealPledgeTotal({...p,pledged:6},2,7));
});
test('video links allow only the exact supported HTTPS domains and canonical YouTube IDs',()=>{
 assert.equal(videoLink('https://youtu.be/dQw4w9WgXcQ?t=10').href,'https://www.youtube.com/watch?v=dQw4w9WgXcQ');assert.match(videoLink('https://youtube.com/shorts/dQw4w9WgXcQ').embed,/youtube-nocookie/);assert.equal(videoLink('https://www.facebook.com/watch/?v=123').provider,'Facebook');assert.equal(videoLink('https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ'),null);assert.equal(videoLink('javascript:alert(1)'),null);assert.equal(videoLink('https://youtube.com@evil.test/watch?v=dQw4w9WgXcQ'),null);assert.equal(textVideoLinks('See https://youtu.be/dQw4w9WgXcQ. https://www.youtube.com/watch?v=dQw4w9WgXcQ').length,1);assert.throws(()=>validateVideoLink('http://youtube.com/watch?v=dQw4w9WgXcQ'));
});
test('video size calculations preserve portrait orientation and constrain output to 720p',()=>{
 assert.deepEqual(videoDimensions(3840,2160),[1280,720]);assert.deepEqual(videoDimensions(1080,1920),[720,1280]);assert.deepEqual(videoDimensions(640,360),[640,360]);assert.equal(MAX_VIDEO_BYTES,20971520);assert.throws(()=>videoDimensions(0,0));
});
test('video API rejects unsafe object keys, invalid containers and invalid byte ranges',()=>{
 assert.ok(videoKeyValid('announcement/abc/00000000-0000-4000-8000-000000000000.mp4'));assert.equal(videoKeyValid('announcement/../secret.mp4'),false);
 const b=new Uint8Array([0,0,0,20,102,116,121,112,0,0,0,0]);assert.ok(videoHeaderValid(b,'video/mp4'));assert.equal(videoHeaderValid(b,'video/webm'),false);
 assert.deepEqual(rangeFor('bytes=2-8',10),{offset:2,length:7});assert.deepEqual(rangeFor('bytes=-3',10),{offset:7,length:3});assert.throws(()=>rangeFor('bytes=20-',10));assert.throws(()=>rangeFor('bytes=0-1,3-4',10));
});
test('announcement push targets only a validated announcement ID',()=>{
 const valid=validateMessage({kind:'announcement',title:'Update',body:'Read it',itemId:'abc-123'});assert.equal(fcmMessage('token',valid).message.data.path,'/?page=announcements&item=abc-123');assert.equal(validateMessage({kind:'announcement',title:'Update',body:'Read it',itemId:'abc&section=other'}).page,'announcements');
});
const project='demo-video',key='announcement/abc/00000000-0000-4000-8000-000000000000.mp4';
const token='x.'+Buffer.from(JSON.stringify({sub:'staff',aud:project,iss:'https://securetoken.google.com/'+project})).toString('base64url')+'.x';
const resp=(fields,status=200)=>new Response(JSON.stringify({fields}),{status});
const str=stringValue=>({stringValue}),bool=booleanValue=>({booleanValue});
test('public video must be referenced by live content; expiration preserves only archive storage',async()=>{
 let expiration='2026-12-23',preserve=false,attached=key;
 const fetcher=async()=>resp({videoKey:str(attached),expirationDate:str(expiration),preserveVideo:bool(preserve)});
 assert.deepEqual(await referenceState(project,key,now,fetcher),{referenced:true,active:true,preserve:false});
 expiration='2026-12-21';preserve=true;assert.deepEqual(await referenceState(project,key,now,fetcher),{referenced:true,active:false,preserve:true});
 attached='';assert.deepEqual(await referenceState(project,key,now,fetcher),{referenced:false,active:false,preserve:false});
});
test('R2 upload endpoint requires approved staff, enabled config, size limit and allowed kind',async()=>{
 let role='member',allowed=false,enabled=true,stored=0,bytes=0;
 const env={FIREBASE_PROJECT_ID:project,VIDEO_BUCKET:{list:async()=>({objects:bytes?[{size:bytes}]:[],truncated:false}),put:async(k,b)=>{assert.match(k,/^announcement\/abc\//);stored+=b.length;}}};
 const old=globalThis.fetch;globalThis.fetch=async(u,opts)=>String(u).endsWith('/users/staff')?resp({role:str(role),status:str('approved'),permissions:{mapValue:{fields:{announcements:bool(allowed)}}}}):resp({videoUploadsEnabled:bool(enabled)});
 const make=(kind='announcement',body=new Uint8Array([0,0,0,20,102,116,121,112,0,0,0,0]),headers={})=>new Request('https://test.example/api/video?kind='+kind+'&id=abc',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'video/mp4',...headers},body});
 try{
  assert.equal((await onRequest({request:make(),env:{}})).status,503);
  assert.equal((await onRequest({request:make(),env})).status,403);
  allowed=true;assert.equal((await onRequest({request:make('special'),env})).status,403);assert.equal((await onRequest({request:make('community'),env})).status,400);
  enabled=false;assert.equal((await onRequest({request:make(),env})).status,403);enabled=true;
  assert.equal((await onRequest({request:make('announcement',undefined,{'Content-Length':String(MAX_VIDEO_BYTES+1)}),env})).status,413);
  assert.equal((await onRequest({request:make('announcement',new Uint8Array(12)),env})).status,415);
  bytes=8_000_000_000;assert.equal((await onRequest({request:make(),env})).status,409);bytes=0;
  const r=await onRequest({request:make(),env});assert.equal(r.status,201);assert.ok(videoKeyValid((await r.json()).key));assert.equal(stored,12);
 }finally{globalThis.fetch=old;}
});
test('cleanup deletes only confirmed expired or unattached files, preserves active and explicitly kept files',async()=>{
 const ids=['expired','keep','active','removed','error','new'];const make=id=>'announcement/'+id+'/00000000-0000-4000-8000-000000000000.mp4';const deleted=[];
 const env={FIREBASE_PROJECT_ID:project,VIDEO_BUCKET:{get:async()=>null,list:async()=>({objects:ids.map(id=>({key:make(id),uploaded:new Date(now-(id==='new'?1000:2*86400000))})),truncated:false}),delete:async(k)=>deleted.push(k)}};
 const old=globalThis.fetch;globalThis.fetch=async(u)=>{const id=String(u).split('/').at(-1);if(id==='error')return resp({},503);if(id==='removed')return resp({},404);return resp({videoKey:str(make(id)),expirationDate:str(id==='active'?'2026-12-23':'2026-12-20'),preserveVideo:bool(id==='keep')});};
 try{assert.equal((await cleanup(env,now)).deleted,2);assert.deepEqual(deleted.filter(k=>k!=='_cleanup_cursor'),[make('expired'),make('removed')]);}finally{globalThis.fetch=old;}
});
test('public playback serves a requested byte range only when its exact parent is active',async()=>{
 const old=globalThis.fetch;let active=true,gets=0;globalThis.fetch=async()=>resp({videoKey:str(active?key:'other'),expirationDate:str('2099-01-01')});
 const env={FIREBASE_PROJECT_ID:project,VIDEO_BUCKET:{head:async()=>({size:12}),get:async(k,opts)=>{gets++;assert.equal(k,key);assert.deepEqual(opts.range,{offset:2,length:4});return {body:new Uint8Array([1,2,3,4])};}}};
 const request=new Request('https://test.example/api/video?key='+encodeURIComponent(key),{headers:{Range:'bytes=2-5'}});
 try{const r=await onRequest({request,env});assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 2-5/12');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[1,2,3,4]);active=false;assert.equal((await onRequest({request,env})).status,404);assert.equal(gets,1);}finally{globalThis.fetch=old;}
});
