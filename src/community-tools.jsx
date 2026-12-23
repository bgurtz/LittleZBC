import {useFeatures} from './feature-tools';
import {VideoLinks} from './video-tools';
import {markSeen,microStamp} from './dashboard';
import {hasPermission} from './permissions';
import React,{useState,useEffect} from 'react';
import {collection,doc,query,orderBy,limit,onSnapshot,addDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,where,writeBatch} from 'firebase/firestore';
import {Heart,ThumbsUp,HandHeart,ImagePlus,MessageCircle,Trash2,Pencil,Send,Users,ChevronDown,X} from 'lucide-react';
import {db} from './firebase';
import {compressPhoto,safePhotos,isAnnouncementPhoto,EventPhotos} from './announcement-tools';
import {dateText} from './prayer';
import {reactionCounts,unreadComments,latestCommentStamp,activityNotification} from './community';

const REACTIONS=[['like','Like',ThumbsUp],['love','Love',Heart],['praying','Praying',HandHeart]];
const who=p=>String(p?.authorName||'Church member');
const initials=name=>String(name||'Member').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
const isAdmin=p=>hasPermission(p,'communityModerate');
function identity(profile,user){return {createdBy:user.uid,authorName:profile.name||'Church member',createdAt:serverTimestamp()};}
function queueActivity(batch,post,user,kind,activityId){
 const job=activityNotification(post,user.uid,kind,activityId,serverTimestamp());
 if(job)batch.set(doc(db,'communityNotifications',job.uid),job);
}
function seenKey(uid,id){return 'littlezbc-comments-seen-v1:'+uid+':'+id;}
function readSeen(uid,id){try{return Number(localStorage.getItem(seenKey(uid,id)))||0;}catch{return 0;}}
function storeSeen(uid,id,stamp){try{localStorage.setItem(seenKey(uid,id),String(Math.max(stamp,readSeen(uid,id))));}catch{}}


function PhotoInput({photos,setPhotos,busy,setProcessing,setError}){
  async function add(e){
    const files=Array.from(e.target.files||[]);e.target.value='';
    if(!files.length)return;
    if(photos.length+files.length>2){setError('Add up to two pictures per post.');return;}
    setProcessing(true);setError('');
    try{const compressed=await Promise.all(files.map(compressPhoto));setPhotos(old=>[...old,...compressed]);}
    catch(e){setError(e.message||'Could not load photos.');}finally{setProcessing(false);}
  }
  return <div className="community-photos">{photos.length<2&&<label className="community-photo-button"><ImagePlus size={19}/> Add photos <span>{photos.length}/2</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={add}/></label>}
    {photos.length>0&&<div className="photo-drafts">{photos.map((photo,index)=><div className="photo-draft" key={index}><img src={photo.src} alt="Selected photo"/><label>Describe photo<input maxLength={160} required value={photo.alt} disabled={busy} onChange={e=>setPhotos(old=>old.map((p,i)=>i===index?{...p,alt:e.target.value}:p))}/></label><button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>setPhotos(old=>old.filter((_,i)=>i!==index))}><Trash2 size={15}/> Remove</button></div>)}</div>}
  </div>;
}
function CommunityAvatar({person,name,small=false}){return <span className={'community-avatar'+(small?' small':'')}>{person?.avatar?<img src={person.avatar} alt="" loading="lazy"/>:initials(name)}</span>;}
function PostEditor({profile,user,post,onDone,wallUid,people=[]}){
  const [body,setBody]=useState(post?.body||''),[photos,setPhotos]=useState(()=>safePhotos(post?.photos)),[busy,setBusy]=useState(false),[processing,setProcessing]=useState(false),[error,setError]=useState('');
  async function save(e){
    e.preventDefault();setError('');
    const text=body.trim(),pictures=photos.map(p=>({...p,alt:p.alt.trim()}));
    if(!text&&!pictures.length){setError('Write a message or add a picture.');return;}
    if(text.length>1500||pictures.length>2||pictures.some(p=>!p.alt||!isAnnouncementPhoto(p))){setError('Keep the message within 1,500 characters and describe each picture.');return;}
    setBusy(true);
    try{
      if(post)await updateDoc(doc(db,'posts',post.id),{body:text,photos:pictures,updatedAt:serverTimestamp()});
      else await addDoc(collection(db,'posts'),{...identity(profile,user),body:text,photos:pictures,wallUid:wallUid||user.uid});
      setBody('');setPhotos([]);onDone?.();
    }catch(e){setError(e.message||'Unable to save your post.');}finally{setBusy(false);}
  }
  return <form className={'community-composer'+(post?' editing-post':'')} onSubmit={save}>
    <div className="community-author"><CommunityAvatar person={people.find(p=>p.id===user.uid)} name={profile.name}/><div><strong>{profile.name||'Church member'}</strong><small>{post?'Editing your post':'Share with approved church members'}</small></div></div>
    <textarea aria-label="Write a post" value={body} maxLength={1500} placeholder="Share a thought, a testimony or a moment from church…" onChange={e=>setBody(e.target.value)} disabled={busy||processing}/>
    <PhotoInput photos={photos} setPhotos={setPhotos} busy={busy||processing} setProcessing={setProcessing} setError={setError}/>
    {error&&<p className="field-error" role="alert">{error}</p>}
    <div className="community-compose-actions"><small>{processing?'Preparing pictures…':body.length+'/1500'}</small><button className="btn btn-dark" disabled={busy||processing} type="submit">{busy?'Saving…':post?'Save changes':'Share post'} <Send size={16}/></button>{post&&<button className="btn secondary-btn" type="button" onClick={onDone} disabled={busy||processing}>Cancel</button>}</div>
  </form>;
}
function Comment({postId,comment,user,profile,people=[]}){
  const own=comment.createdBy===user.uid,admin=isAdmin(profile);
  const [edit,setEdit]=useState(false),[body,setBody]=useState(comment.body||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function change(e){e.preventDefault();if(!body.trim())return;setBusy(true);setError('');try{await updateDoc(doc(db,'posts',postId,'comments',comment.id),{body:body.trim(),updatedAt:serverTimestamp()});setEdit(false);}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function remove(){if(!window.confirm('Delete this comment?'))return;setBusy(true);setError('');try{await deleteDoc(doc(db,'posts',postId,'comments',comment.id));}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <article className="community-comment"><CommunityAvatar small person={people.find(p=>p.id===comment.createdBy)} name={who(comment)}/><div className="comment-content"><div className="comment-bubble"><b>{who(comment)}</b>{edit?<form onSubmit={change}><textarea aria-label="Edit comment" maxLength={500} required value={body} onChange={e=>setBody(e.target.value)} disabled={busy}/><div className="editor-actions"><button className="btn btn-dark btn-small" disabled={busy}>Save</button><button type="button" className="btn secondary-btn btn-small" onClick={()=>setEdit(false)} disabled={busy}>Cancel</button></div></form>:<p>{comment.body}</p>}</div><div className="comment-meta"><small>{dateText(comment.createdAt)}</small>{own&&!edit&&<button type="button" onClick={()=>{setBody(comment.body);setEdit(true);}}>Edit</button>}{(own||admin)&&<button type="button" disabled={busy} onClick={remove}>Delete</button>}</div>{error&&<p role="alert" className="field-error">{error}</p>}</div></article>;
}
function Comments({post,user,profile,comments,loading,people=[]}){
 const features=useFeatures();
  const [body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[count,setCount]=useState(30);
  async function submit(e){e.preventDefault();const text=body.trim();if(!text)return;setBusy(true);setError('');try{
    const ref=doc(collection(db,'posts',post.id,'comments')),batch=writeBatch(db);
    batch.set(ref,{...identity(profile,user),body:text});if(features.notifications)queueActivity(batch,post,user,'comment',ref.id);await batch.commit();setBody('');
  }catch(e){setError(e.message||'Could not send comment.');}finally{setBusy(false);}}
  return <div className="community-comments">{loading?<p className="muted">Loading comments…</p>:comments.length?<>{comments.length>count&&<button type="button" className="text-link" onClick={()=>setCount(n=>n+30)}>Load older comments ({comments.length-count} more)</button>}{comments.slice(0,count).reverse().map(c=><Comment key={c.id} postId={post.id} comment={c} profile={profile} user={user} people={people}/>)}</>:<p className="muted">Be the first to comment.</p>}
    <form className="comment-form" onSubmit={submit}><CommunityAvatar small person={people.find(p=>p.id===user.uid)} name={profile.name}/><textarea aria-label="Write a comment" placeholder="Write a comment…" value={body} maxLength={500} onChange={e=>setBody(e.target.value)} disabled={busy} required/><button className="btn btn-dark" type="submit" aria-label="Send comment" disabled={busy||!body.trim()}><Send size={18}/></button></form>{error&&<p className="field-error" role="alert">{error}</p>}
  </div>;
}
function PostCard({post,profile,user,onProfile,people=[]}){
 const features=useFeatures();
  const [reactions,setReactions]=useState([]),[reactionLoaded,setReactionLoaded]=useState(false),[comments,setComments]=useState([]),[commentLoaded,setCommentLoaded]=useState(false),[showComments,setShowComments]=useState(false),[showReactions,setShowReactions]=useState(''),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [seen,setSeen]=useState(()=>readSeen(user.uid,post.id));
  const own=post.createdBy===user.uid,admin=isAdmin(profile);
  useEffect(()=>onSnapshot(collection(db,'posts',post.id,'reactions'),s=>{setReactions(s.docs.map(d=>({...d.data(),id:d.id})));setReactionLoaded(true);},()=>{setError('Reactions could not be loaded.');setReactionLoaded(false);}),[post.id]);
  // One comment listener per loaded post powers both the exact count and open
  // discussion. Do not attach another listener when the comment panel is opened.
  useEffect(()=>onSnapshot(query(collection(db,'posts',post.id,'comments'),orderBy('createdAt','desc')),s=>{setComments(s.docs.map(d=>({...d.data(),id:d.id})));setCommentLoaded(true);},()=>{setError('Comments could not be loaded.');setCommentLoaded(false);}),[post.id]);
  useEffect(()=>{setSeen(readSeen(user.uid,post.id));},[user.uid,post.id]);
  useEffect(()=>{if(showComments&&commentLoaded){const stamp=latestCommentStamp(comments);storeSeen(user.uid,post.id,stamp);setSeen(v=>Math.max(v,stamp));}},[showComments,commentLoaded,comments,user.uid,post.id]);
  useEffect(()=>{if(showReactions&&reactionLoaded)markSeen('reactions',user.uid,post.id,Math.max(0,...reactions.map(r=>microStamp(r.updatedAt))));},[showReactions,reactionLoaded,reactions,user.uid,post.id]);
  const mine=reactions.find(r=>r.id===user.uid)?.kind,counts=reactionCounts(reactions);
  const unread=unreadComments(comments,user.uid,seen).length;
  function reactionName(r){return people.find(p=>p.id===r.id)?.displayName||r.authorName||(r.id===user.uid?profile.name:'Church member');}
  async function react(kind){if(busy||!reactionLoaded)return;setBusy(true);setError('');try{
    const ref=doc(db,'posts',post.id,'reactions',user.uid);
    if(mine===kind)await deleteDoc(ref);
    else{const batch=writeBatch(db);batch.set(ref,{kind,authorName:profile.name||'Church member',updatedAt:serverTimestamp()});if(features.notifications)queueActivity(batch,post,user,'reaction',user.uid);await batch.commit();}
  }catch(e){setError(e.message||'Could not save reaction.');}finally{setBusy(false);}}
  async function remove(){if(!window.confirm('Remove this community post? Its comments and reactions will no longer be accessible.'))return;setBusy(true);setError('');try{await deleteDoc(doc(db,'posts',post.id));}catch(e){setError(e.message);}finally{setBusy(false);}}
  if(editing)return <PostEditor profile={profile} user={user} post={post} people={people} onDone={()=>setEditing(false)}/>;
  return <article className="community-post"><div className="community-post-header"><div className="community-author"><CommunityAvatar person={people.find(p=>p.id===post.createdBy)} name={who(post)}/><div><button type="button" className="text-link social-name" onClick={()=>onProfile?.(post.createdBy)}>{who(post)}</button><small>{dateText(post.createdAt)}{post.updatedAt?' · Edited':''}</small></div></div>{(own||admin)&&<details className="post-menu"><summary aria-label="Post actions">•••</summary><div>{own&&<button type="button" onClick={()=>setEditing(true)}><Pencil size={15}/> Edit post</button>}<button type="button" disabled={busy} onClick={remove}><Trash2 size={15}/> Delete post</button></div></details>}</div>
    {post.body&&<p className="community-post-body">{post.body}</p>}<VideoLinks text={post.body}/>
    <EventPhotos photos={post.photos} title="Community post photo"/>
    <div className="community-reaction-totals" aria-label="Reaction and comment counts">{REACTIONS.map(([kind,label,Icon])=><button type="button" className={'reaction-total '+kind+(showReactions===kind?' active':'')} key={kind} disabled={!reactionLoaded} aria-expanded={showReactions===kind} onClick={()=>setShowReactions(old=>old===kind?'':kind)} aria-label={label+' reactions: '+(reactionLoaded?counts[kind]:'loading')+', view members'}><Icon size={15}/><b>{reactionLoaded?counts[kind]:'—'}</b> {kind==='praying'?'Praying':label}</button>)}</div>
    {showReactions&&<div className="reaction-people"><div className="reaction-people-heading"><b>{REACTIONS.find(([k])=>k===showReactions)?.[1]} · {counts[showReactions]} members</b><button type="button" className="calendar-icon-button" aria-label="Close reaction list" onClick={()=>setShowReactions('')}><X size={18}/></button></div>{counts[showReactions]===0?<p className="muted">No reactions of this type yet.</p>:<ul>{reactions.filter(r=>r.kind===showReactions).sort((a,b)=>reactionName(a).localeCompare(reactionName(b))).map(r=><li key={r.id}><button type="button" className="text-link" onClick={()=>onProfile?.(r.id)}>{reactionName(r)}{r.id===user.uid?' (you)':''}</button></li>)}</ul>}</div>}
    <div className="community-reactions">{REACTIONS.map(([kind,label,Icon])=><button key={kind} type="button" aria-pressed={mine===kind} className={mine===kind?'chosen':''} disabled={busy||!reactionLoaded} onClick={()=>react(kind)}><Icon size={18}/> <span>{label}</span></button>)}<button className={(showComments?'chosen ':'')+(!showComments&&unread?'unread-comments':'')} type="button" onClick={()=>setShowComments(v=>!v)} aria-expanded={showComments}><MessageCircle size={18} fill={!showComments&&unread?'currentColor':'none'}/> <span>Comments <b>{commentLoaded?comments.length:'—'}</b></span>{!showComments&&unread>0&&<span className="new-comments-badge">{unread} new</span>}</button></div>
    {error&&<p role="alert" className="field-error">{error}</p>}{showComments&&<Comments post={post} user={user} profile={profile} comments={comments} loading={!commentLoaded} people={people}/>}
  </article>;
}
export function CommunityFeed({profile,user,wallUid,onProfile,people=[]}){
  const [posts,setPosts]=useState([]),[count,setCount]=useState(12),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{
    if(!db)return;
    setLoading(true);
    const accept=s=>{setPosts(s.docs.map(d=>({...d.data(),id:d.id})));setLoading(false);setError('');};
    const fail=()=>{setError('Could not load community posts. Check the published Firebase rules.');setLoading(false);};
    if(!wallUid)return onSnapshot(query(collection(db,'posts'),orderBy('createdAt','desc'),limit(count)),accept,fail);
    let recent=[],legacy=[];
    const sync=()=>{setPosts([...new Map([...recent,...legacy].map(p=>[p.id,p])).values()].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));setLoading(false);};
    const a=onSnapshot(query(collection(db,'posts'),where('wallUid','==',wallUid),limit(count)),s=>{recent=s.docs.map(d=>({...d.data(),id:d.id}));sync();},fail);
    const b=onSnapshot(query(collection(db,'posts'),where('createdBy','==',wallUid),limit(count)),s=>{legacy=s.docs.map(d=>({...d.data(),id:d.id})).filter(p=>!p.wallUid);sync();},fail);
    return()=>{a();b();};
  },[count,user.uid,wallUid]);
  return <div className="community-feed"><PostEditor profile={profile} user={user} wallUid={wallUid} people={people}/><div className="community-feed-heading"><h3>{wallUid?"Member page posts":"Church family feed"}</h3><span><Users size={16}/> Members only</span></div>{error&&<p className="field-error" role="alert">{error}</p>}{loading&&!posts.length?<div className="empty-state">Loading community posts…</div>:posts.length?<div className="community-posts">{posts.map(p=><PostCard key={p.id} post={p} profile={profile} user={user} onProfile={onProfile} people={people}/>)}</div>:<div className="empty-state"><MessageCircle/><b>Share the first church family update.</b></div>}{posts.length>=count&&<button type="button" className="btn secondary-btn" onClick={()=>setCount(n=>n+12)}>Load older posts</button>}</div>;
}
