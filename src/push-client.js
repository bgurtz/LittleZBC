import {doc,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {app,db,firebaseConfig} from './firebase';

export const VAPID_KEY=String(import.meta.env.VITE_FIREBASE_VAPID_KEY||'').trim();
export const PUSH_CATEGORIES=[['announcement','Announcements'],['hours','Special church hours'],['event','Calendar events and changes'],['volunteer','Volunteer reminders'],['message','Private message alerts'],['community','Reactions and comments on my posts'],['help','Helping Hands and Give & Share'],['volunteerAdmin','Volunteer attendance updates (administrators)']];
export const DEFAULT_PREFERENCES={announcement:true,hours:true,event:true,volunteer:true,message:true,community:true,help:true,volunteerAdmin:false};
const KEY='littlezbc-notification-device-v1';

export function readDevice(){
  try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch{return null;}
}
function storeDevice(value){
  if(value)localStorage.setItem(KEY,JSON.stringify(value));else localStorage.removeItem(KEY);
}
export function canUseNotifications(){return typeof window!=='undefined'&&window.isSecureContext&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;}
export async function getSenderStatus(delegated=false){
  try{const r=await fetch('/api/push',{cache:'no-store'});if(!r.ok||!(r.headers.get('content-type')||'').includes('application/json'))return false;const data=await r.json();return (delegated?data.delegatedConfigured:data.configured)===true;}catch{return false;}
}
function normalizedPrefs(prefs){return Object.fromEntries(PUSH_CATEGORIES.map(([key])=>[key,prefs?.[key]===true]));}
async function messagingRegistration(){
  if(!app||!VAPID_KEY)throw new Error('Notifications are not configured yet.');
  if(!canUseNotifications())throw new Error('Notifications are unavailable in this browser. On iPhone or iPad, add the website to your Home Screen and open it there.');
  const {getMessaging,isSupported,getToken,deleteToken}=await import('firebase/messaging');
  if(!await isSupported())throw new Error('This browser does not support Firebase web notifications.');
  const url=new URL('/firebase-messaging-sw.js',location.origin);
  url.searchParams.set('config',JSON.stringify(firebaseConfig));
  const registration=await navigator.serviceWorker.register(url,{scope:'/'});
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('The notification service worker did not activate. Refresh and try again.')),15000))]);
  const messaging=getMessaging(app);
  return {messaging,getToken,deleteToken,registration};
}
export async function registerDevice(uid,prefs,{ask=false}={}){
  if(!db||!uid||!VAPID_KEY)throw new Error('The notification service has not been configured.');
  if(!canUseNotifications())throw new Error('This browser does not support notifications. On iPhone/iPad, open the site from the Home Screen.');
  // User permission must be requested directly from the button gesture.
  const permission=Notification.permission==='granted'?'granted':ask?await Notification.requestPermission():Notification.permission;
  if(permission!=='granted')throw new Error('Notifications are not allowed. Enable them in your browser/device settings.');
  // Verify this device can store its own registration information before saving a token.
  const check=KEY+'-check';localStorage.setItem(check,'1');localStorage.removeItem(check);
  const previous=readDevice();
  const {messaging,getToken,deleteToken,registration}=await messagingRegistration();
  // If another person previously used this browser, revoke its old FCM token.
  if(previous?.uid&&previous.uid!==uid)await deleteToken(messaging);
  const token=await getToken(messaging,{vapidKey:VAPID_KEY,serviceWorkerRegistration:registration});
  if(!token)throw new Error('Could not register this device for notifications.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),n=>n.toString(16).padStart(2,'0')).join('');
  const preferences=normalizedPrefs(prefs),record={uid,id:hash,preferences,savedAt:Date.now()};
  // Refresh at least daily, or when the token/preferences change.
  const unchanged=previous?.uid===uid&&previous?.id===hash&&JSON.stringify(previous.preferences)===JSON.stringify(preferences)&&Date.now()-previous.savedAt<86400000;
  if(!unchanged)await setDoc(doc(db,'pushDevices',hash),{uid,token,preferences,updatedAt:serverTimestamp()});
  else return previous;
  storeDevice(record);
  if(previous?.uid===uid&&previous.id!==hash){
    try{await deleteDoc(doc(db,'pushDevices',previous.id));}catch{/* Old token is invalid or will age out. */}
  }
  return record;
}
export async function unregisterDevice(uid){
  const record=readDevice();
  if(!record||record.uid!==uid)return;
  let removed=false,revoked=false;
  try{await deleteDoc(doc(db,'pushDevices',record.id));removed=true;}catch{}
  try{if(app){const {getMessaging,deleteToken,isSupported}=await import('firebase/messaging');if(await isSupported())revoked=await deleteToken(getMessaging(app));}}catch{}
  if(!removed&&!revoked)throw new Error('Unable to unsubscribe this device. Disable notifications in your browser settings and try again.');
  storeDevice(null);
}
export async function foregroundMessages(handler){
  if(!app||!VAPID_KEY||!canUseNotifications())return ()=>{};
  const {getMessaging,onMessage,isSupported}=await import('firebase/messaging');
  if(!await isSupported())return ()=>{};
  return onMessage(getMessaging(app),message=>handler(message.data||{}));
}

// Each authenticated request sends one small batch to respect the free-plan
// function limits. Never retry a failed batch automatically: delivery may be partial.
export async function sendChurchPush(user,payload,fetcher=fetch){
  if(!user)throw new Error('Sign in as an administrator.');
  const token=await user.getIdToken();
  let accepted=0,failed=0,skipped=0,cursor='',batches=0;
  do{
    let response,data;
    try{
      response=await fetcher('/api/push',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...payload,cursor})});
      data=await response.json();
      if(!response.ok)throw new Error(data.error||'Notification request failed.');
    }catch(e){throw new Error(`${accepted} accepted before a notification error. ${e.message||'Check sender configuration.'} A failed batch may already have sent some messages; do not blindly retry.`);}
    accepted+=Number(data.accepted)||0;failed+=Number(data.failed)||0;skipped+=Number(data.skipped)||0;cursor=data.nextCursor||'';batches++;
    if(batches>=30&&cursor)throw new Error(`${accepted} accepted, but the registration list exceeds this release's batch limit.`);
  }while(cursor);
  return {accepted,failed,skipped};
}
