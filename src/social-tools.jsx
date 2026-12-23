import {useFeatures} from './feature-tools';
import {VideoLinks} from './video-tools';
import React,{useEffect,useState} from 'react';
import {collection,doc,query,where,orderBy,limit,onSnapshot,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch} from 'firebase/firestore';
import {Users,UserRound,MessageCircle,UserPlus,Send,ArrowLeft,Camera} from 'lucide-react';
import {db} from './firebase';
import {compressPhoto} from './announcement-tools';
import {dateText} from './prayer';
import {markSeen,microStamp} from './dashboard';
import {CommunityFeed} from './community-tools';
export const friendId=(a,b)=>[a,b].sort().join('_');
const personName=p=>p?.displayName||'Church member';
function subscribe(q,set,error){return onSnapshot(q,s=>set(s.docs.map(d=>({...d.data(),id:d.id}))),e=>error(e.message));}
export function MemberCommunity({profile,user,initialPage="feed"}){
 const features=useFeatures();
 const [people,setPeople]=useState([]),[sent,setSent]=useState([]),[received,setReceived]=useState([]),[page,setPage]=useState(initialPage),[target,setTarget]=useState(user.uid),[error,setError]=useState(''),[search,setSearch]=useState('');
 useEffect(()=>{
   const self=doc(db,'socialProfiles',user.uid);
   let valid=true;
   const off=onSnapshot(self,s=>{if(valid&&!s.exists())setDoc(self,{displayName:profile.name||'Church member',bio:'',avatar:'',updatedAt:serverTimestamp()}).catch(e=>setError(e.message));},e=>setError(e.message));
   const a=subscribe(query(collection(db,'socialProfiles'),limit(150)),setPeople,setError);
   const b=features.messaging?subscribe(query(collection(db,'friendships'),where('fromUid','==',user.uid)),setSent,setError):()=>{};
   const c=features.messaging?subscribe(query(collection(db,'friendships'),where('toUid','==',user.uid)),setReceived,setError):()=>{};
   return()=>{valid=false;off();a();b();c();};
 },[user.uid,features.messaging]);
 const friends=features.messaging?[...sent,...received]:[],own=people.find(p=>p.id===user.uid),selected=people.find(p=>p.id===target);
 const other=f=>f.fromUid===user.uid?f.toUid:f.fromUid;
 const chosenFriend=friends.find(f=>other(f)===target);
 function view(uid){setTarget(uid);setPage('profile');setError('');}
 function chat(uid){setTarget(uid);setPage('chat');setError('');}
 async function friendAction(uid,action){setError('');try{const ref=doc(db,'friendships',friendId(user.uid,uid));if(action==='request')await setDoc(ref,{fromUid:user.uid,toUid:uid,status:'pending',createdAt:serverTimestamp()});else if(action==='accept')await updateDoc(ref,{status:'accepted'});else if(window.confirm('Remove this friend request or friendship? Private messages will no longer be accessible.'))await deleteDoc(ref);}catch(e){setError(e.message);}}
 const controls=(uid,f)=>uid===user.uid||!features.messaging?null:<div className="editor-actions">{!f?<button className="btn secondary-btn" onClick={()=>friendAction(uid,'request')}><UserPlus size={16}/> Add friend</button>:f.status==='pending'?<>{f.toUid===user.uid?<button className="btn btn-dark" onClick={()=>friendAction(uid,'accept')}>Accept request</button>:<span className="muted">Request sent</span>}<button className="btn secondary-btn" onClick={()=>friendAction(uid,'remove')}>Cancel / decline</button></>:<><button className="btn btn-dark" onClick={()=>chat(uid)}><MessageCircle size={17}/> Message</button><button className="btn secondary-btn" onClick={()=>friendAction(uid,'remove')}>Remove friend</button></>}</div>;
 const tabs=[...(features.community?[['feed','Feed']]:[]),['directory','Members'],['profile','My page & photo'],...(features.messaging?[['friends','Friends'],['inbox','Messages']]:[])];
 const current=tabs.some(([id])=>id===page)||(features.messaging&&page==='chat')?page:tabs[0][0];
 return <div className="social-shell"><nav className="social-tabs" aria-label="Community navigation">{tabs.map(([id,label])=><button className={'btn '+(current===id?'btn-dark':'secondary-btn')} key={id} onClick={()=>{if(id==='profile')setTarget(user.uid);setPage(id);setError('');}}>{label}{id==='friends'&&received.filter(f=>f.status==='pending').length>0?' ('+received.filter(f=>f.status==='pending').length+')':''}</button>)}</nav>{error&&<p className="field-error" role="alert">{error}</p>}
 {current==='feed'&&features.community&&<CommunityFeed profile={profile} user={user} onProfile={view} people={people}/>}
 {current==='directory'&&<section className="admin-panel"><h3><Users size={19}/> Community members</h3><p className="muted">Find members who have visited the community. Only approved members can view these pages; private contact information stays in My profile.</p><input type="search" placeholder="Search by name" aria-label="Search community members" value={search} onChange={e=>setSearch(e.target.value)}/>{people.filter(p=>personName(p).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>personName(a).localeCompare(personName(b))).map(p=><div className="social-person" key={p.id}><Avatar p={p}/><button className="text-link" onClick={()=>view(p.id)}>{personName(p)}{p.id===user.uid?' (you)':''}</button>{p.id!==user.uid&&controls(p.id,friends.find(f=>other(f)===p.id))}</div>)}</section>}
 {current==='profile'&&<><section className="admin-panel social-profile-card"><Avatar p={selected} large/><h2>{personName(selected)}{target===user.uid?' · My page':''}</h2><p>{selected?.bio}</p>{target===user.uid?<EditSocial key={user.uid} person={own} profile={profile} user={user}/>:controls(target,chosenFriend)}</section>{features.prayer&&<RegularPrayers uid={target}/>} {features.community&&<CommunityFeed key={target} profile={profile} user={user} wallUid={target} onProfile={view} people={people}/>}</>}
 {features.messaging&&(current==='friends'||current==='inbox')&&<section className="admin-panel"><h3>{page==='friends'?'Friend requests & friends':'Private messages'}</h3>{(page==='friends'?friends:friends.filter(f=>f.status==='accepted')).map(f=>{const uid=other(f),p=people.find(p=>p.id===uid);return <div className="social-person" key={f.id}><Avatar p={p}/><button className="text-link" onClick={()=>view(uid)}>{personName(p)}</button>{controls(uid,f)}</div>;})}{!friends.length&&<p className="muted">Visit Members to add a friend.</p>}<p className="muted">Messages are available only to the two accepted friends. Notifications never include message text.</p></section>}
 {features.messaging&&current==='chat'&&chosenFriend?.status==='accepted'&&<Chat key={chosenFriend.id} friendship={chosenFriend} user={user} person={selected} onBack={()=>setPage('inbox')}/>}
 {features.messaging&&current==='chat'&&chosenFriend?.status!=='accepted'&&<p className="muted">This conversation is no longer available.</p>}
 </div>;
}
function Avatar({p,large=false}){return <span className={'social-avatar '+(large?'large':'')}>{p?.avatar?<img src={p.avatar} alt="Profile photo"/>:<UserRound size={large?42:22}/>}</span>;}
function EditSocial({person,profile,user}){
 const [bio,setBio]=useState(person?.bio||''),[avatar,setAvatar]=useState(person?.avatar||''),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 useEffect(()=>{setBio(person?.bio||'');setAvatar(person?.avatar||'');},[person?.bio,person?.avatar]);
 async function photo(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;setBusy(true);setStatus('');try{const photo=await compressPhoto(file);const image=new Image();image.src=photo.src;await image.decode();const canvas=document.createElement('canvas');const scale=Math.min(1,192/Math.max(image.naturalWidth,image.naturalHeight));canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);setAvatar(canvas.toDataURL('image/jpeg',.7));}catch(e){setStatus(e.message);}finally{setBusy(false);}}
 async function save(e){e.preventDefault();setBusy(true);try{await setDoc(doc(db,'socialProfiles',user.uid),{displayName:profile.name||'Church member',bio:bio.trim(),avatar,updatedAt:serverTimestamp()});setStatus('Profile picture and bio saved.');}catch(e){setStatus(e.message);}finally{setBusy(false);}}
 return <section className="community-profile-editor"><h3>Edit my profile picture</h3><form className="stack-form" onSubmit={save}><p className="muted">Your name, photo and bio are visible to approved members. Do not include private contact or counseling details.</p><label>Bio<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={500}/></label><label className="file-upload"><Camera size={21}/> {avatar?'Replace profile picture':'Add profile picture'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={photo}/></label>{avatar&&<><img className="social-avatar-preview" src={avatar} alt="Profile photo preview"/><button type="button" className="btn secondary-btn" onClick={()=>setAvatar('')}>Remove profile picture</button></>}<button className="btn btn-dark" disabled={busy}>{busy?'Please wait…':'Save profile picture and bio'}</button>{status&&<p role="status">{status}</p>}</form></section>;
}
export function AccountPhotoEditor({user,profile}){
 const [person,setPerson]=useState(null),[ready,setReady]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setReady(false);return onSnapshot(doc(db,'socialProfiles',user.uid),snap=>{setPerson(snap.exists()?snap.data():null);setReady(true);},e=>{setError(e.message);setReady(true);});},[user.uid]);
 return <section className="admin-panel account-picture"><Avatar p={person} large/>{error?<p className="field-error">{error}</p>:ready?<EditSocial person={person} user={user} profile={profile}/>:<p>Loading profile picture…</p>}</section>;
}
function RegularPrayers({uid}){
 const [rows,setRows]=useState([]),[error,setError]=useState('');
 useEffect(()=>subscribe(query(collection(db,'prayerRequests'),where('category','==','regular'),where('createdBy','==',uid),limit(20)),setRows,setError),[uid]);
 return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading">Regular prayer requests</span><span className="panel-summary">{rows.filter(r=>r.status!=='archived').length} active</span></summary><div className="panel-body">{error?<p className="field-error">{error}</p>:rows.filter(r=>r.status!=='archived').map(r=><article key={r.id} className="social-prayer"><p>{r.request}</p><small>{dateText(r.createdAt)}</small></article>)}<p className="muted">Confidential counseling and pastor-only requests never appear on member pages.</p></div></details>;
}
function Chat({friendship,user,person,onBack}){
 const features=useFeatures();
 const [messages,setMessages]=useState([]),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[count,setCount]=useState(30);
 const recipient=friendship.fromUid===user.uid?friendship.toUid:friendship.fromUid;
 useEffect(()=>subscribe(query(collection(db,'friendships',friendship.id,'messages'),orderBy('createdAt','desc'),limit(count)),setMessages,setError),[friendship.id,count]);
 useEffect(()=>{if(messages.length)markSeen('chat',user.uid,friendship.id,Math.max(...messages.map(m=>microStamp(m.createdAt))));},[messages,user.uid,friendship.id]);
 async function send(e){e.preventDefault();if(!body.trim())return;setBusy(true);setError('');try{const message=doc(collection(db,'friendships',friendship.id,'messages'));const batch=writeBatch(db);batch.set(message,{fromUid:user.uid,toUid:recipient,body:body.trim(),createdAt:serverTimestamp()});if(features.notifications)batch.set(doc(db,'messageNotifications',friendship.id+'_'+user.uid),{friendId:friendship.id,messageId:message.id,fromUid:user.uid,uid:recipient,dueAt:serverTimestamp()});await batch.commit();setBody('');}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <section className="admin-panel social-chat"><button className="text-link" onClick={onBack}><ArrowLeft size={17}/> Messages</button><h3>{personName(person)}</h3>{messages.length===count&&<button className="text-link" onClick={()=>setCount(n=>n+30)}>Load older messages</button>}<div className="chat-messages">{[...messages].reverse().map(m=><div key={m.id} className={'chat-bubble '+(m.fromUid===user.uid?'own':'')}><p>{m.body}</p><VideoLinks text={m.body}/><small>{dateText(m.createdAt)}</small></div>)}</div><form className="comment-form" onSubmit={send}><textarea aria-label="Private message" required maxLength={1500} value={body} onChange={e=>setBody(e.target.value)} placeholder="Write a private message…"/><button className="btn btn-dark" disabled={busy||!body.trim()} aria-label="Send message"><Send size={18}/></button></form>{error&&<p className="field-error">{error}</p>}<p className="muted">In-app messages arrive live. Phone alerts are generic and require the notification scheduler.</p></section>;
}
