import {decodeFeatureDocument,effectiveFeatures,notificationEnabled} from '../../src/features.js';
// Cloudflare Pages Function. This file is server-only: NEVER import it in src.
// FIREBASE_SERVICE_ACCOUNT is a Cloudflare encrypted secret, not a VITE_ variable.
const TOKEN_URL='https://oauth2.googleapis.com/token';
const KINDS={announcement:'announcements',hours:'home',event:'events',help:'help'};
const SCOPES='https://www.googleapis.com/auth/firebase.messaging';
const enc=new TextEncoder();
function b64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
function jwtPart(data){return b64url(enc.encode(JSON.stringify(data)));}
function decodePart(value){return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));}
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export function config(env){
  try {
    const c=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||'');
    if(typeof c.project_id!=='string'||!/^[-a-z0-9]{4,63}$/.test(c.project_id)||!c.client_email||!c.private_key)return null;
    return c;
  }catch{return null;}
}
let cached;
export async function serviceToken(c,scope=SCOPES){
  const now=Math.floor(Date.now()/1000);
  if(cached?.email===c.client_email&&cached.scope===scope&&cached.project===c.project_id&&cached.expires>now+90)return cached.token;
  const key=Uint8Array.from(atob(c.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),ch=>ch.charCodeAt(0));
  const imported=await crypto.subtle.importKey('pkcs8',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const unsigned=jwtPart({alg:'RS256',typ:'JWT'})+'.'+jwtPart({iss:c.client_email,scope,aud:TOKEN_URL,iat:now,exp:now+3600});
  const sig=b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',imported,enc.encode(unsigned))));
  const resp=await fetch(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+sig})});
  if(!resp.ok)throw new Error('Could not authorize the notification service.');
  const data=await resp.json();
  if(!data.access_token)throw new Error('Could not authorize the notification service.');
  cached={email:c.client_email,scope,project:c.project_id,token:data.access_token,expires:now+Math.min(Number(data.expires_in)||3600,3600)};
  return cached.token;
}
function firestoreBase(project){return 'https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/databases/(default)/documents';}
const bearer=token=>({Authorization:'Bearer '+token});
function stringField(fields,key){return fields?.[key]?.stringValue||'';}
// A decoded JWT is NOT trusted on its own. Firestore verifies its signature,
// expiry, issuer and audience on the authenticated read of the caller's profile.
export async function authorizeContext(request,project,fetcher=fetch){
  const match=request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/);
  if(!match||match[1].length>8192)return null;
  const token=match[1];let claims;
  try{claims=decodePart(token.split('.')[1]);}catch{return null;}
  const uid=claims.sub;
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/')||claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project)return null;
  const res=await fetcher(firestoreBase(project)+'/users/'+encodeURIComponent(uid),{headers:bearer(token)});
  if(!res.ok)return null;
  const doc=await res.json();
  const role=stringField(doc.fields,'role');
  if(stringField(doc.fields,'status')!=='approved'||!['member','admin','owner'].includes(role))return null;
  return {uid,admin:['admin','owner'].includes(role),notifications:doc.fields?.permissions?.mapValue?.fields?.notifications?.booleanValue===true,announcements:doc.fields?.permissions?.mapValue?.fields?.announcements?.booleanValue===true,specialHours:doc.fields?.permissions?.mapValue?.fields?.specialHours?.booleanValue===true};
}
export async function authorize(request,project,fetcher=fetch){
  const actor=await authorizeContext(request,project,fetcher);return actor?.admin?actor.uid:null;
}
export function validateMessage(body){
  if(!body||!Object.hasOwn(KINDS,body.kind)||typeof body.title!=='string'||typeof body.body!=='string')return null;
  const title=body.title.trim(),message=body.body.trim();
  if(!title||title.length>120||!message||message.length>200)return null;
  const cursor=body.cursor;
  if(cursor!==undefined&&(typeof cursor!=='string'||cursor.length>4096))return null;
  return {kind:body.kind,title:body.kind==='help'?'New Helping Hands activity':title,body:body.kind==='help'?'A member has shared a new request or offer. Open the board to learn more.':message,test:body.test===true,cursor:cursor||'',page:body.kind==='announcement'&&typeof body.itemId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(body.itemId)?'announcements&item='+body.itemId:KINDS[body.kind]};
}
export function selectDevice(document,kind,uid,test,now=Date.now()){
  const f=document?.fields,token=stringField(f,'token'),owner=stringField(f,'uid');
  const updated=Date.parse(f?.updatedAt?.timestampValue||'');
  if(!owner||owner.includes('/')||owner.length>128||token.length<20||token.length>4096||!Number.isFinite(updated)||updated<now-90*86400000)return null;
  if(test?owner!==uid:f?.preferences?.mapValue?.fields?.[kind]?.booleanValue!==true)return null;
  return {token,owner};
}
export function fcmMessage(token,message){
  const path='/?page='+message.page;
  return {message:{token,data:{title:message.title,body:message.body,path},webpush:{headers:{TTL:'3600',Urgency:'normal'}}}};
}

const delegatedConfig=env=>Boolean(env.FIREBASE_WEB_API_KEY&&env.FIREBASE_SCHEDULER_EMAIL&&env.FIREBASE_SCHEDULER_PASSWORD);
async function restrictedReader(env,project){
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:env.FIREBASE_SCHEDULER_EMAIL,password:env.FIREBASE_SCHEDULER_PASSWORD,returnSecureToken:true})});
 if(!r.ok)throw Error('Restricted reader sign-in failed.');
 const {idToken,localId}=await r.json();
 if(!idToken||!localId)throw Error('Restricted reader unavailable.');
 const profile=await fetch(firestoreBase(project)+'/users/'+encodeURIComponent(localId),{headers:bearer(idToken)});
 if(!profile.ok)throw Error('Restricted reader unavailable.');
 const d=await profile.json();
 if(stringField(d.fields,'status')!=='approved'||stringField(d.fields,'role')!=='scheduler')throw Error('Reader must be the restricted scheduler account.');
 return idToken;
}
export async function onRequestGet({env}){return reply({configured:Boolean(config(env)),...(delegatedConfig(env)?{delegatedConfigured:Boolean(config(env))}:{})});}

export async function onRequestPost({request,env}){
  const c=config(env);
  if(!c)return reply({error:'Notification sender is not configured.'},503);
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Origin not allowed.'},403);
  if(!(request.headers.get('Content-Type')||'').includes('application/json'))return reply({error:'JSON required.'},415);
  if(Number(request.headers.get('Content-Length')||0)>10000)return reply({error:'Request too large.'},413);
  let message;
  try{
    const raw=await request.text();
    if(raw.length>10000)return reply({error:'Request too large.'},413);
    message=validateMessage(JSON.parse(raw));
  }catch{return reply({error:'Invalid request.'},400);}
  if(!message)return reply({error:'Invalid message.'},400);
  try {
    const actor=await authorizeContext(request,c.project_id);
    if(!actor||(!actor.admin&&!actor.notifications))return reply({error:'Church notification permission is required.'},403);
    if(!actor.admin&&!delegatedConfig(env))return reply({error:'Delegated notification sender is not configured.'},503);
    const uid=actor.uid;
    // Read Firestore with the caller's Firebase ID token, so the sender's
    // service account cannot bypass any confidential prayer or profile rules.
    const idToken=actor.admin?request.headers.get('Authorization').slice(7):await restrictedReader(env,c.project_id);
    const base=firestoreBase(c.project_id);
    const setting=await fetch(base+'/siteSettings/features',{headers:bearer(idToken)});
    if(!setting.ok&&setting.status!==404)throw Error('Unable to verify church features.');
    const features=effectiveFeatures(decodeFeatureDocument(setting.ok?await setting.json():null));
    if(!features.notifications||(!message.test&&!notificationEnabled(message.kind,features)))return reply({error:'This notification feature is turned off.'},403);
    const access=await serviceToken(c);
    // Small pages fit Cloudflare's free-plan per-request subrequest budget.
    // Two extra calls per eligible device (approval check + FCM send).
    const q=new URLSearchParams({pageSize:'15'});
    if(message.cursor)q.set('pageToken',message.cursor);
    const result=await fetch(base+'/pushDevices?'+q,{headers:bearer(idToken)});
    if(!result.ok)throw new Error('Could not read notification registrations.');
    const list=await result.json(),documents=list.documents||[];
    const eligible=documents.map(d=>selectDevice(d,message.kind,uid,message.test)).filter(Boolean);
    let accepted=0,failed=0,skipped=documents.length-eligible.length;
    const checked=new Map();
    for(const item of eligible){
      if(!checked.has(item.owner)){
        const r=await fetch(base+(actor.admin?'/users/':'/notificationEligibility/')+encodeURIComponent(item.owner),{headers:bearer(idToken)});
        if(!actor.admin){checked.set(item.owner,r.status===404?true:r.status===403?false:null);}
        else if(r.status===404){checked.set(item.owner,false);}
        else if(!r.ok){checked.set(item.owner,null);}
        else{const doc=await r.json();checked.set(item.owner,stringField(doc.fields,'status')==='approved');}
      }
      if(checked.get(item.owner)===null){failed++;continue;}
      if(!checked.get(item.owner)){skipped++;continue;}
      try{
        const sent=await fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(c.project_id)+'/messages:send',{method:'POST',headers:{...bearer(access),'Content-Type':'application/json'},body:JSON.stringify(fcmMessage(item.token,message))});
        if(sent.ok)accepted++;else failed++;
      }catch{failed++;}
    }
    return reply({accepted,failed,skipped,nextCursor:list.nextPageToken||''});
  } catch {
    // Never expose secrets, tokens, email addresses or upstream error bodies.
    return reply({error:'Notification service could not complete this batch. Check Cloudflare configuration. Some messages may already have been sent.'},502);
  }
}
