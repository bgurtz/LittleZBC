import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_FEATURES,FEATURE_GROUPS,normalizeFeatures,effectiveFeatures,pageEnabled,lifeFeatures,responsibilityEnabled,notificationEnabled,decodeFeatureDocument} from '../src/features.js';
import {processScheduled} from '../scheduler/worker.js';
test('small church defaults keep accounts, ministry and celebrations; optional modules off',()=>{
 let f=effectiveFeatures();
 for(const key of ['calendar','volunteer','children','refreshments','fellowship','announcements','prayer','celebrations','notifications','scripture','giving'])assert.equal(f[key],true,key);
 for(const key of ['community','messaging','help','pantry','testimonies','polls','trivia'])assert.equal(f[key],false,key);
 assert.equal(pageEnabled('profile',f),true);assert.equal(pageEnabled('dashboard',f),true);assert.equal(pageEnabled('community',f),false);
 assert.deepEqual(lifeFeatures(f),{celebrations:true,testimonies:false,polls:false,trivia:false});
 assert.deepEqual(normalizeFeatures({trivia:'true',unknown:true}),DEFAULT_FEATURES);
 assert.equal(FEATURE_GROUPS.flatMap(g=>g[1]).length,Object.keys(DEFAULT_FEATURES).length);
});
test('dependency pauses do not mutate stored choices; re-enabling restores chosen features',()=>{
 for(const missing of ['calendar','volunteer']){
   const stored={...DEFAULT_FEATURES,[missing]:false};
   let f=effectiveFeatures(stored);
   assert.equal(f.fellowship,false);assert.equal(f.refreshments,false);assert.equal(stored.fellowship,true);assert.equal(stored.refreshments,true);
   assert.equal(pageEnabled('fellowship',f),false);
   assert.equal(responsibilityEnabled(['Refreshments','children','refreshments','snacks'],f),false);
   f=effectiveFeatures({...stored,[missing]:true});assert.equal(f.fellowship,true);assert.equal(f.refreshments,true);
 }
 assert.equal(effectiveFeatures({...DEFAULT_FEATURES,children:false,pantry:true}).pantry,false);
 assert.equal(effectiveFeatures({...DEFAULT_FEATURES,children:false}).refreshments,false);
 assert.equal(effectiveFeatures({...DEFAULT_FEATURES,children:true,pantry:false}).refreshments,true);
});
test('optional community and messaging can be independently switched on',()=>{
 for(const key of ['community','messaging']){
  const f=effectiveFeatures({...DEFAULT_FEATURES,[key]:true});
  assert.equal(pageEnabled('community',f),true);
  assert.equal(notificationEnabled(key==='community'?'community':'message',f),true);
  assert.equal(notificationEnabled(key==='community'?'message':'community',f),false);
 }
 const f=effectiveFeatures({...DEFAULT_FEATURES,notifications:false});
 for(const key of ['announcement','hours','event','volunteer','message','community','help','volunteerAdmin'])assert.equal(notificationEnabled(key,f),false);
});
test('Firestore features schema includes every switch and dependencies',()=>{
 const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 for(const k of Object.keys(DEFAULT_FEATURES))assert.ok(rules.includes("'"+k+"'"),k);
 assert.match(rules,/key != 'fellowship' \|\| \(rawFeature\('calendar'\) && rawFeature\('volunteer'\)\)/);
 assert.match(rules,/key != 'refreshments' \|\| \(rawFeature\('children'\) && rawFeature\('volunteer'\) && rawFeature\('calendar'\)\)/);
 assert.match(rules,/id != 'features' \|\| validFeatures/);
 assert.deepEqual(decodeFeatureDocument({fields:{calendar:{booleanValue:false},community:{booleanValue:true}}}),{...DEFAULT_FEATURES,calendar:false,community:true});
});
test('disabled notification and optional feature queues are not queried',async()=>{
 const now=Date.parse('2026-12-23T20:00:00Z'),old=globalThis.fetch,calls=[];
 const env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:'demo-feature-test',client_email:'scheduler@example.test',private_key:'mock-test'}),FIREBASE_WEB_API_KEY:'mock',FIREBASE_SCHEDULER_EMAIL:'mock-feature-test@example.test',FIREBASE_SCHEDULER_PASSWORD:'mock'};
 globalThis.fetch=async input=>{const url=String(input);calls.push(url);
  if(url.includes('identitytoolkit'))return new Response(JSON.stringify({idToken:'mock',expiresIn:'3600'}));
  if(url.endsWith('/siteSettings/features'))return new Response(JSON.stringify({fields:{notifications:{booleanValue:false},volunteer:{booleanValue:false},help:{booleanValue:false}}}));
  throw Error('Unexpected request: '+url);
 };
 try{assert.deepEqual(await processScheduled(env,now),{processed:0,accepted:0,failed:0});assert.equal(calls.filter(s=>s.includes(':runQuery')).length,0);}finally{globalThis.fetch=old;}
});
