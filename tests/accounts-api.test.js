import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {onRequestGet,onRequestPost} from '../functions/api/accounts.js';
const project='demo-church';
const account={project_id:project,client_email:'auth-only@example.test',private_key:generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey};
const env={ACCOUNT_ADMIN_SERVICE_ACCOUNT:JSON.stringify(account)};
const token='x.'+Buffer.from(JSON.stringify({sub:'admin',aud:project,iss:'https://securetoken.google.com/'+project,auth_time:Math.floor(Date.now()/1000)})).toString('base64url')+'.x';
const request=body=>new Request('https://church.example/api/accounts',{method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://church.example','Content-Type':'application/json'},body:JSON.stringify(body)});
const res=(body,status=200)=>new Response(JSON.stringify(body),{status});
const profile=(role,status)=>({fields:{role:{stringValue:role},status:{stringValue:status}},updateTime:'2026-12-22T00:00:00Z'});
test('server account actions refuse missing setup, ordinary members, or protected accounts',async()=>{
 assert.equal((await onRequestPost({request:request({action:'delete',uid:'test'}),env:{}})).status,503);
 assert.deepEqual(await (await onRequestGet({env})).json(),{configured:true});
 const old=globalThis.fetch;let calls=[];
 try{
  globalThis.fetch=async url=>{calls.push(String(url));return res(profile('member','approved'));};
  assert.equal((await onRequestPost({request:request({action:'delete',uid:'test'}),env})).status,403);
  assert.equal(calls.length,1);
  globalThis.fetch=async url=>String(url).endsWith('/users/admin')?res(profile('admin','approved')):res(profile('owner','approved'));
  assert.equal((await onRequestPost({request:request({action:'password',uid:'test',password:'LongEnoughPass12'}),env})).status,403);
 }finally{globalThis.fetch=old;}
});
test('mock service sends password only to Authentication and staged delete leaves blocked tombstone',async()=>{
 const old=globalThis.fetch,operations=[],commits=[];
 let status='approved';
 globalThis.fetch=async(url,options={})=>{
  url=String(url);
  if(url.endsWith('/users/admin')){assert.equal(options.headers.Authorization,'Bearer '+token);return res(profile('admin','approved'));}
  if(url.endsWith('/users/test'))return res(profile('member',status));
  if(url.includes('oauth2.googleapis.com/token'))return res({access_token:'auth-only',expires_in:3600});
  if(url.includes('identitytoolkit.googleapis.com/v1/projects/')){assert.equal(options.headers.Authorization,'Bearer auth-only');operations.push({url,body:JSON.parse(options.body)});return res({localId:'test'});}
  if(url.endsWith(':runQuery')){assert.equal(options.headers.Authorization,'Bearer '+token);return res([]);}
  if(url.endsWith(':commit')){assert.equal(options.headers.Authorization,'Bearer '+token);commits.push(...JSON.parse(options.body).writes);return res({});}
  throw Error('Unexpected request '+url);
 };
 try{
  const pw=await onRequestPost({request:request({action:'password',uid:'test',password:'LongEnoughPass12'}),env});
  assert.deepEqual(await pw.json(),{ok:true});assert.match(operations[0].url,/accounts:update$/);
  assert.equal(operations[0].body.password,'LongEnoughPass12');assert.equal(commits.length,0);
  assert.equal((await onRequestPost({request:request({action:'delete',uid:'test'}),env})).status,403);
  status='deleting';const del=await onRequestPost({request:request({action:'delete',uid:'test'}),env});
  assert.equal(del.status,200);assert.match(operations[1].url,/accounts:delete$/);assert.equal(commits.at(-1).update.fields.status.stringValue,'deleted');assert.equal(commits.at(-1).update.fields.email,undefined);
 }finally{globalThis.fetch=old;}
});
