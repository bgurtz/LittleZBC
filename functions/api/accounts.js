// Cloudflare Pages function: admin Authentication actions. Only this dedicated
// auth-only credential can change/delete Authentication accounts. Firestore
// cleanup uses the verified actor's ID token, not broad database IAM privileges.
import {config,authorize,serviceToken} from './push.js';
const authConfig=env=>config({FIREBASE_SERVICE_ACCOUNT:env.ACCOUNT_ADMIN_SERVICE_ACCOUNT});
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const validUid=u=>typeof u==='string'&&/^[^/\s]{1,128}$/.test(u);
const field=(d,k)=>d?.fields?.[k]?.stringValue||'';
const headers=token=>({Authorization:'Bearer '+token,'Content-Type':'application/json'});
export function validAccountAction(b){
 if(!b||!validUid(b.uid))return null;
 if(b.action==='delete'&&Object.keys(b).every(k=>['action','uid'].includes(k)))return {action:b.action,uid:b.uid};
 if(b.action==='password'&&typeof b.password==='string'&&b.password.length>=12&&b.password.length<=128&&Object.keys(b).every(k=>['action','uid','password'].includes(k)))return {action:b.action,uid:b.uid,password:b.password};
 return null;
}
export function recentAuth(token,now=Date.now()){
 try{const p=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0))));return Number.isFinite(p.auth_time)&&p.auth_time*1000<=now+60000&&now-p.auth_time*1000<=600000;}catch{return false;}
}
export function canTarget(actor,target,action){
 return validUid(actor)&&validUid(target?.uid)&&target.uid!==actor&&['member','admin'].includes(target.role)&&
  (action==='delete'?target.status==='deleting':['pending','approved','suspended'].includes(target.status));
}
export async function onRequestGet({env}){return reply({configured:Boolean(authConfig(env))});}
export async function onRequestPost({request,env}){
 const c=authConfig(env);if(!c)return reply({error:'Account service is not configured. Use the reset-email option or set up the server account service.'},503);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Origin not allowed.'},403);
 if(!(request.headers.get('Content-Type')||'').includes('application/json')||Number(request.headers.get('Content-Length')||0)>3000)return reply({error:'Invalid request.'},400);
 let action;try{const raw=await request.text();if(raw.length>3000)return reply({error:'Invalid request.'},400);action=validAccountAction(JSON.parse(raw));}catch{return reply({error:'Invalid request.'},400);}
 if(!action)return reply({error:'Invalid account action.'},400);
 try{
  const actor=await authorize(request,c.project_id);
  if(!actor)return reply({error:'Approved administrator access is required.'},403);
  const token=request.headers.get('Authorization').slice(7);
  if(!recentAuth(token))return reply({error:'For your security, sign out and sign in again, then retry within 10 minutes.'},403);
  const base='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(c.project_id)+'/databases/(default)/documents';
  const targetPath='users/'+encodeURIComponent(action.uid);
  const read=await fetch(base+'/'+targetPath,{headers:headers(token)});
  if(!read.ok)return reply({error:'Account not found or not accessible.'},404);
  const target=await read.json();
  if(!canTarget(actor,{uid:action.uid,role:field(target,'role'),status:field(target,'status')},action.action))return reply({error:'This account cannot be changed. The owner, scheduler and your own account are protected.'},403);
  const identity='https://identitytoolkit.googleapis.com/v1/projects/'+encodeURIComponent(c.project_id)+'/accounts:';
  const access=await serviceToken(c,'https://www.googleapis.com/auth/identitytoolkit');
  if(action.action==='password'){
   const result=await fetch(identity+'update',{method:'POST',headers:headers(access),body:JSON.stringify({localId:action.uid,password:action.password,validSince:String(Math.floor(Date.now()/1000))})});
   if(!result.ok)return reply({error:'The authentication service did not accept this password change. Check the member’s provider and account-service configuration.'},502);
   return reply({ok:true});
  }
  // Collect bounded associated data before deleting the Auth identity.
  const query=async (collectionId,limit)=>{
   const r=await fetch(base+':runQuery',{method:'POST',headers:headers(token),body:JSON.stringify({structuredQuery:{from:[{collectionId}],where:{fieldFilter:{field:{fieldPath:'uid'},op:'EQUAL',value:{stringValue:action.uid}}},limit}})});
   if(!r.ok)throw Error('Cleanup query denied.');
   return (await r.json()).map(x=>x.document).filter(Boolean);
  };
  const devices=await query('pushDevices',101),signups=await query('volunteerSignups',351);
  if(devices.length>100||signups.length>350||devices.length+signups.length>240)return reply({error:'This account has too many linked records for one safe cleanup. The account remains locked; contact the project owner to complete cleanup.'},409);
  const authResult=await fetch(identity+'delete',{method:'POST',headers:headers(access),body:JSON.stringify({localId:action.uid})});
  if(!authResult.ok){let code='';try{code=(await authResult.json())?.error?.message||'';}catch{}if(code!=='USER_NOT_FOUND')return reply({error:'Authentication deletion failed. The member remains locked; retry after checking server setup.'},502);}
  const root='projects/'+c.project_id+'/databases/(default)/documents/';
  const writes=[
   ...devices.map(d=>({delete:d.name})),
   ...signups.map(d=>({update:{name:d.name,fields:{name:{stringValue:'Deleted member'}}},updateMask:{fieldPaths:['name']}})),
   {delete:root+'socialProfiles/'+action.uid},
   {delete:root+'celebrations/'+action.uid},
   {delete:root+'ministryStaff/'+action.uid},
   {update:{name:root+'users/'+action.uid,fields:{name:{stringValue:'Deleted member'},role:{stringValue:'member'},status:{stringValue:'deleted'}}},updateTransforms:[{fieldPath:'deletedAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{updateTime:target.updateTime}}
  ];
  // Small atomic batches keep per-request Firestore rule document lookups bounded.
  // Tombstone is the final write, so any partial failure remains retryable.
  for(let i=0;i<writes.length;i+=8){
   const cleanup=await fetch(base+':commit',{method:'POST',headers:headers(token),body:JSON.stringify({writes:writes.slice(i,i+8)})});
   if(!cleanup.ok)return reply({error:'Authentication was removed, but profile cleanup is incomplete. The account remains locked; retry deletion to finish.'},502);
  }
  return reply({ok:true,devicesRemoved:devices.length,signupsAnonymized:signups.length});
 }catch{return reply({error:'The account operation could not be completed. Check the secure account-service settings and retry.'},502);}
}
