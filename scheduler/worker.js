import {decodeFeatureDocument,effectiveFeatures,notificationEnabled} from '../src/features.js';
// Cloudflare Worker Cron Trigger. Server-only code, never bundled into the web app.
// Firestore uses a restricted Firebase Auth account (role=scheduler); FCM uses
// the messaging-only service account. Neither grants access to confidential care.
import {config,serviceToken,selectDevice,fcmMessage} from '../functions/api/push.js';
const OFFSETS=[2880,1440,600,300,120];
const SUPPLY_OFFSETS=[10080,4320,1440];
const str=(d,k)=>d?.fields?.[k]?.stringValue||'';
const ts=(d,k)=>Date.parse(d?.fields?.[k]?.timestampValue||'');
const boolean=(d,k)=>d?.fields?.[k]?.booleanValue===true;
const validId=x=>typeof x==='string'&&x.length>0&&x.length<=500&&!x.includes('/');
const equal=(field,value)=>({fieldFilter:{field:{fieldPath:field},op:'EQUAL',value:{stringValue:value}}});
const due=(field,now)=>({compositeFilter:{op:'AND',filters:[{fieldFilter:{field:{fieldPath:field},op:'GREATER_THAN_OR_EQUAL',value:{timestampValue:'2000-01-01T00:00:00.000Z'}}},{fieldFilter:{field:{fieldPath:field},op:'LESS_THAN_OR_EQUAL',value:{timestampValue:new Date(now).toISOString()}}}]}});
const iso=n=>new Date(n).toISOString();
const STATUS_TEXT={signed_up:'Signed up',confirmed:'Attending',running_late:'Running late',on_my_way:'On my way',here:'Here',cannot_attend:'Not attending'};
export function reminderDecision(start,oldDue,now,offsets=OFFSETS){
 const offset=offsets.find(m=>start-m*60000===oldDue);
 const next=offsets.map(m=>start-m*60000).find(t=>t>now)||null;
 // Don't deliver old reminders after a long outage, following cancellation,
 // or after the shift starts. A 30-minute grace allows a modest queue backlog.
 return {send:offset!==undefined&&oldDue<=now&&now-oldDue<=30*60000&&now<start,next};
}
let cachedAuth;
async function signIn(env,c){
 const now=Date.now();
 if(cachedAuth?.email===env.FIREBASE_SCHEDULER_EMAIL&&cachedAuth.project===c.project_id&&cachedAuth.expires>now+120000)return cachedAuth.token;
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:env.FIREBASE_SCHEDULER_EMAIL,password:env.FIREBASE_SCHEDULER_PASSWORD,returnSecureToken:true})});
 if(!r.ok)throw new Error('Scheduler sign-in failed.');
 const d=await r.json();if(!d.idToken)throw new Error('Scheduler sign-in failed.');
 cachedAuth={email:env.FIREBASE_SCHEDULER_EMAIL,project:c.project_id,token:d.idToken,expires:now+Number(d.expiresIn||3600)*1000};return d.idToken;
}
export async function processScheduled(env,now=Date.now()){
 const c=config(env);if(!c||!env.FIREBASE_WEB_API_KEY||!env.FIREBASE_SCHEDULER_EMAIL||!env.FIREBASE_SCHEDULER_PASSWORD)throw new Error('Scheduler secrets are missing.');
 const token=await signIn(env,c);
 const base='https://firestore.googleapis.com/v1/projects/'+c.project_id+'/databases/(default)/documents';
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const get=async(path)=>{const r=await fetch(base+'/'+path,{headers});if(r.status===404)return null;if(!r.ok)throw new Error('Scheduler read denied.');return r.json();};
 const features=effectiveFeatures(decodeFeatureDocument(await get('siteSettings/features')));
 async function queryRows(collectionId,filter,count){
  const r=await fetch(base+':runQuery',{method:'POST',headers,body:JSON.stringify({structuredQuery:{from:[{collectionId}],where:filter,limit:count}})});
  if(!r.ok)throw new Error('Scheduler query denied.');
  return (await r.json()).map(x=>x.document).filter(Boolean);
 }
 const pathOf=d=>d.name.split('/documents/')[1];
 async function claim(d,field,next){
  const p=new URLSearchParams({'currentDocument.updateTime':d.updateTime,'updateMask.fieldPaths':field});
  const r=await fetch(base+'/'+pathOf(d)+'?'+p,{method:'PATCH',headers,body:JSON.stringify({fields:{[field]:next===null?{nullValue:null}:{timestampValue:iso(next)}}})});
  return r.ok;
 }
 async function remove(d){
  const p=new URLSearchParams({'currentDocument.updateTime':d.updateTime});
  const r=await fetch(base+'/'+pathOf(d)+'?'+p,{method:'DELETE',headers});
  return r.ok;
 }
 let access=null,accepted=0,failed=0,processed=0;
 async function notify(uid,kind,override){
  if(!validId(uid)||!notificationEnabled(kind,features))return;
  // The eligibility path has no documents. The rule authorizes a get only
  // for an approved recipient. Missing=404 lets us check approval without
  // granting the scheduler access to users' private profile fields.
  const probe=await fetch(base+'/notificationEligibility/'+encodeURIComponent(uid),{headers});
  if(probe.status!==404)return;
  const devices=await queryRows('pushDevices',equal('uid',uid),3);
  for(const d of devices){
   const chosen=selectDevice(d,kind,uid,false,now);if(!chosen||chosen.owner!==uid)continue;
   if(!access)access=await serviceToken(c);
   const message=override||(kind==='volunteer'?{title:'Volunteer reminder',body:'Check My shifts and confirm or update your volunteer status.',page:'volunteers'}:kind==='community'?{title:'New community activity',body:'Someone reacted to or commented on your post. Open Member Community to view it.',page:'community'}:kind==='help'?{title:'Helping Hands update',body:'There is new activity on your request or offer. Open My activity on Helping Hands.',page:'help'}:{title:'New private message',body:'Open the Community messages tab to read it.',page:'community'});
   try{const r=await fetch('https://fcm.googleapis.com/v1/projects/'+c.project_id+'/messages:send',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(fcmMessage(chosen.token,message))});if(r.ok)accepted++;else failed++;}catch{failed++;}
  }
 }
 // Every sixth minute has a dedicated low-cost supplies queue, keeping the
 // prior odd-minute admin broadcast safely below the Worker subrequest limit.
 if(Math.floor(now/60000)%6===5){
  if(!features.notifications||!features.refreshments)return {processed,accepted,failed};
  try{
   const pledges=await queryRows('refreshmentPledges',due('nextReminderAt',now),2);
   for(const p of pledges){
    try{
     const id=str(p,'needId'),uid=str(p,'uid');if(!validId(id)||!validId(uid))continue;
     const n=await get('refreshmentNeeds/'+encodeURIComponent(id));
     const active=n&&str(n,'status')==='open'&&boolean(n,'reminders')&&Number(p.fields?.quantity?.integerValue)>0;
     const dec=active?reminderDecision(ts(n,'dueAt'),ts(p,'nextReminderAt'),now,SUPPLY_OFFSETS):{send:false,next:null};
     if(!await claim(p,'nextReminderAt',dec.next))continue;processed++;
     if(dec.send)await notify(uid,'volunteer',{title:'Refreshment contribution reminder',body:'Check My Church for your upcoming supply contribution.',page:'dashboard'});
    }catch{failed++;}
   }
  }catch{failed++;}
  try{
   const needs=await queryRows('refreshmentNeeds',due('nextCheckAt',now),1);
   for(const n of needs){
    const active=str(n,'status')==='open'&&boolean(n,'reminders');
    const dec=active?reminderDecision(ts(n,'dueAt'),ts(n,'nextCheckAt'),now,SUPPLY_OFFSETS):{send:false,next:null};
    if(!await claim(n,'nextCheckAt',dec.next))continue;processed++;
    const shortage=Number(n.fields?.quantity?.integerValue)-Number(n.fields?.reserved?.integerValue)-Number(n.fields?.pledged?.integerValue);
    if(dec.send&&shortage>0&&['volunteer','donation','optional'].includes(str(n,'mode')))await notify(str(n,'createdBy'),'volunteer',{title:'Refreshment supplies still needed',body:'Check your refreshment list for unfilled supply requests.',page:'children&section=refreshments'});
   }
  }catch{failed++;}
  return {processed,accepted,failed};
 }
 // Alternate work queues so even a cold-start invocation remains below the
 // 50 external subrequest cap. Odd-minute ticks: one cleanup + one admin job.
 if(Math.floor(now/60000)%2===1){
  if(features.help)try{
   const expired=await queryRows('helpListings',due('expiresAt',now),1);
   for(const row of expired){
    const expires=row.fields?.expiresAt?.timestampValue;
    if(!expires||ts(row,'expiresAt')>now)continue;
    const fields={status:{stringValue:'expired'},title:{stringValue:'Expired advertisement'},description:{stringValue:''},availability:{stringValue:''},photos:{arrayValue:{values:[]}},notifyRequested:{booleanValue:false},expiresAt:{nullValue:null},expiredAt:{timestampValue:expires}};
    const params=new URLSearchParams({'currentDocument.updateTime':row.updateTime});
    for(const field of Object.keys(fields))params.append('updateMask.fieldPaths',field);
    const result=await fetch(base+'/'+pathOf(row)+'?'+params,{method:'PATCH',headers,body:JSON.stringify({fields})});
    if(result.ok)processed++;else failed++;
   }
  }catch{failed++;}
  if(notificationEnabled('volunteerAdmin',features))try{
   const rows=await queryRows('volunteerAdminNotifications',due('dueAt',now),1);
   for(const row of rows){
    const status=str(row,'status'),uid=str(row,'uid'),sid=str(row,'shiftId');
    const allowed=Object.hasOwn(STATUS_TEXT,status)&&validId(uid)&&validId(sid)&&now-ts(row,'dueAt')<=3600000;
    if(!await remove(row))continue;
    processed++;
    if(!allowed)continue;
    const devices=await queryRows('pushDevices',{fieldFilter:{field:{fieldPath:'preferences.volunteerAdmin'},op:'EQUAL',value:{booleanValue:true}}},20);
    const eligibility=new Map();
    for(const d of devices){
     const chosen=selectDevice(d,'volunteerAdmin','',false,now);if(!chosen)continue;
     if(!eligibility.has(chosen.owner)){const r=await fetch(base+'/adminNotificationEligibility/'+encodeURIComponent(chosen.owner),{headers});eligibility.set(chosen.owner,r.status===404);}
     if(!eligibility.get(chosen.owner))continue;
     if(!access)access=await serviceToken(c);
     try{const r=await fetch('https://fcm.googleapis.com/v1/projects/'+c.project_id+'/messages:send',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(fcmMessage(chosen.token,{title:'Volunteer attendance update',body:'A volunteer marked '+STATUS_TEXT[status]+'. Open the admin volunteer roster for details.',page:'admin'}))});if(r.ok)accepted++;else failed++;}catch{failed++;}
    }
   }
  }catch{failed++;}
  return {processed,accepted,failed};
 }
 // Max 2 volunteer, 2 message, 1 community and 1 Helping Hands job/tick, up to 3 registered
 // devices/recipient. Bound external requests below 50 even on a cold start.
 const volunteers=(notificationEnabled('volunteer',features)?await queryRows('volunteerSignups',due('nextReminderAt',now),2):[]);
 for(const row of volunteers){
  const uid=str(row,'uid'),sid=str(row,'shiftId'),previous=ts(row,'nextReminderAt');
  if(!validId(sid)||!validId(uid)||!Number.isFinite(previous))continue;
  try{
   const shift=await get('volunteerShifts/'+encodeURIComponent(sid));
   const active=shift&&!boolean(shift,'cancelled')&&['signed_up','confirmed','running_late','on_my_way'].includes(str(row,'status'));
   const decision=active?reminderDecision(ts(shift,'startAt'),previous,now):{send:false,next:null};
   if(!await claim(row,'nextReminderAt',decision.next))continue;
   processed++;
   // Claim before sending to avoid repeated alerts if cron overlaps.
   if(decision.send)await notify(uid,'volunteer');
  }catch{failed++;}
 }
 const messages=(notificationEnabled('message',features)?await queryRows('messageNotifications',due('dueAt',now),2):[]);
 for(const row of messages){
  try{
   const uid=str(row,'uid'),fid=str(row,'friendId'),from=str(row,'fromUid');
   if(!validId(fid)||!validId(uid)||!validId(from))continue;
   const friend=await get('friendships/'+encodeURIComponent(fid));
   const allowed=friend&&str(friend,'status')==='accepted'&&[str(friend,'fromUid'),str(friend,'toUid')].includes(uid)&&[str(friend,'fromUid'),str(friend,'toUid')].includes(from)&&uid!==from;
   if(!await remove(row))continue;
   processed++;
   if(allowed&&now-ts(row,'dueAt')<=3600000)await notify(uid,'message');
  }catch{failed++;}
 }
 const community=(notificationEnabled('community',features)?await queryRows('communityNotifications',due('dueAt',now),1):[]);
 for(const row of community){
  try{
   const uid=str(row,'uid'),actor=str(row,'actorUid'),kind=str(row,'kind');
   const allowed=validId(uid)&&validId(actor)&&uid!==actor&&['reaction','comment'].includes(kind)&&now-ts(row,'dueAt')<=3600000;
   // The job was verified against its source action by Firestore rules. Claim
   // by updateTime: if a newer action replaces it, leave that newer job alone.
   if(!await remove(row))continue;
   processed++;
   if(allowed)await notify(uid,'community');
  }catch{failed++;}
 }
 const help=(notificationEnabled('help',features)?await queryRows('helpNotifications',due('dueAt',now),1):[]);
 for(const row of help){
  try{const uid=str(row,'uid'),actor=str(row,'actorUid'),kind=str(row,'kind');
   const allowed=validId(uid)&&validId(actor)&&uid!==actor&&['response','decision','message'].includes(kind)&&now-ts(row,'dueAt')<=3600000;
   if(!await remove(row))continue;
   processed++;
   if(allowed)await notify(uid,'help');
  }catch{failed++;}
 }
 return {processed,accepted,failed};
}
export default {async scheduled(controller,env,ctx){
 try{const results=await processScheduled(env,controller.scheduledTime||Date.now());console.log('LittleZBC scheduler',results);}
 catch{console.error('LittleZBC scheduler failed. Verify configuration and published rules.');}
}};
