import {setPersistence,indexedDBLocalPersistence,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence} from 'firebase/auth';
// Firebase persists auth tokens, not passwords. Select storage only at explicit
// sign-in; do not change a restored session-only choice during app startup.
function browserStore(name){
 try{const store=window[name],key='littlezbc-auth-storage-check';store.setItem(key,'1');store.removeItem(key);return true;}catch{return false;}
}
function indexedStore(){
 return new Promise(resolve=>{
  let finished=false,req;const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);resolve(ok);};
  const timer=setTimeout(()=>finish(false),1500);
  try{req=indexedDB.open('littlezbc-auth-storage-check',1);req.onupgradeneeded=()=>req.result.createObjectStore('check');
   req.onerror=()=>finish(false);req.onblocked=()=>finish(false);
   req.onsuccess=()=>{const database=req.result;if(finished){database.close();return;}try{const tx=database.transaction('check','readwrite');tx.objectStore('check').put('1','probe');tx.objectStore('check').delete('probe');tx.oncomplete=()=>{database.close();finish(true);};tx.onerror=tx.onabort=()=>{database.close();finish(false);};}catch{database.close();finish(false);}};
  }catch{finish(false);}
 });
}
export async function configureSession(auth,remember){
 if(remember){
  if(await indexedStore()){try{await setPersistence(auth,indexedDBLocalPersistence);return true;}catch{}}
  if(browserStore('localStorage')){try{await setPersistence(auth,browserLocalPersistence);return true;}catch{}}
 }
 if(browserStore('sessionStorage')){try{await setPersistence(auth,browserSessionPersistence);return !remember;}catch{}}
 await setPersistence(auth,inMemoryPersistence);return false;
}
