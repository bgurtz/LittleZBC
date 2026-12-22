import React,{useEffect,useState} from 'react';
import {doc,onSnapshot,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {db} from './firebase';
export function EventBookmark({user,event}){
 const [saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const ref=doc(db,'users',user.uid,'savedEvents',event.key);
 useEffect(()=>onSnapshot(ref,s=>setSaved(s.exists()),e=>setError(e.message)),[user.uid,event.key]);
 return <div><button type="button" className="btn secondary-btn" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{if(saved)await deleteDoc(ref);else await setDoc(ref,{eventId:event.id,date:event.date,savedAt:serverTimestamp()});}catch(e){setError(e.message);}finally{setBusy(false);}}}>{saved?'Remove from My Church':'Save event to My Church'}</button>{error&&<p role="alert" className="field-error">{error}</p>}</div>;
}
export async function rememberExport(user,event){if(!user)return;await setDoc(doc(db,'users',user.uid,'savedEvents',event.key),{eventId:event.id,date:event.date,savedAt:serverTimestamp()});}
