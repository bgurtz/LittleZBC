import {useFeatures} from './feature-tools';
import {LISTING_DAYS,listingExpiry,listingStatus,listingActive,expiresAfter,timestampMs} from './lifecycle';
import React,{useState,useEffect,useMemo,useRef} from 'react';
import {HandHeart,Gift,Plus,Search,MessageCircle,Send,Check,ShieldCheck,Bell,ImagePlus,Trash2,ChevronDown} from 'lucide-react';
import {addDoc,collection,doc,getDoc,onSnapshot,query,where,orderBy,limit,serverTimestamp,updateDoc,writeBatch,Timestamp} from 'firebase/firestore';
import {db} from './firebase';
import {compressPhoto,EventPhotos,isAnnouncementPhoto} from './announcement-tools';
import {dateText} from './prayer';
import {sendChurchPush} from './push-client';
import {HELP_CATEGORIES,SHARE_CATEGORIES,BOARD_TYPES,BOARD_STATUS,RESPONSE_STATUS,isShare,categoriesFor,responseId,listingPayload,canRespond,canTransitionResponse,helpNotification} from './help-board';

const empty=kind=>({kind,title:'',description:'',availability:'',category:categoriesFor(kind)[0],adultConfirmed:false,notifyRequested:false,photos:[],expiryDays:7});
const order=rows=>[...rows].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
const mapRows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
function useBoardRows(makeQuery,deps){
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{setRows([]);setLoading(true);setError('');return onSnapshot(makeQuery(),s=>{setRows(mapRows(s));setLoading(false);setError('');},e=>{setError(e.message);setLoading(false);});},deps);
 return {rows,error,loading};
}
function queue(batch,r,id,actor,kind,activityId=id){
 const job=helpNotification(r,id,actor,kind,activityId,serverTimestamp());
 if(job)batch.set(doc(db,'helpNotifications',job.uid),job);
}
function ChildcareNotice(){return <div className="help-safety" role="note"><ShieldCheck size={20}/><div><b>Childcare safety</b><p>Adults only for arranging babysitting. Parents or guardians must independently vet caregivers, agree on supervision and emergency contacts, and follow church safeguarding policies. Church membership or approval is not a background check. Never post a child’s name, picture, school, address or schedule on the board.</p></div></div>;}
function BoardForm({kind,user,profile,onDone,existing}){
 const features=useFeatures();
 const [draft,setDraft]=useState(()=>existing?{...empty(existing.kind),...existing,photos:existing.photos||[]}:empty(kind)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const field=(k,v)=>setDraft(d=>({...d,[k]:v}));
 async function photo(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;setBusy(true);setError('');try{const p=await compressPhoto(file);field('photos',[{...p,alt:'Item offered for sharing'}]);}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{
  const payload=listingPayload(features.notifications?draft:{...draft,notifyRequested:false});if(payload.photos.length>1||payload.photos.some(p=>!isAnnouncementPhoto(p)))throw new Error('Choose a valid item picture.');
  if(existing){const {kind,...changes}=payload;await updateDoc(doc(db,'helpListings',existing.id),{...changes,updatedAt:serverTimestamp()});}
  else await addDoc(collection(db,'helpListings'),{...payload,expiryDays:Number(draft.expiryDays),expiresAt:Timestamp.fromMillis(expiresAfter(draft.expiryDays)),createdBy:user.uid,authorName:profile.name||'Church member',status:'open',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  onDone();
 }catch(e){setError(e.message||'Unable to save listing.');}finally{setBusy(false);}}
 return <form className="stack-form help-form" onSubmit={submit}>
  <h3>{existing?'Edit listing':BOARD_TYPES[draft.kind]}</h3>
  <label>Category<select disabled={!!existing||busy} value={draft.category} onChange={e=>{field('category',e.target.value);field('adultConfirmed',false);}}>{categoriesFor(draft.kind).map(c=><option key={c}>{c}</option>)}</select></label>
  <label>Title<input required maxLength={120} value={draft.title} onChange={e=>field('title',e.target.value)} placeholder={draft.kind==='request'?'Need help with my yard':draft.kind==='offer'?'Available for small home repairs':'A useful item for another family'}/></label>
  <label>Details<textarea required maxLength={1200} value={draft.description} onChange={e=>field('description',e.target.value)} placeholder="Describe the help or item. Keep addresses and contact details private."/></label>
  {!existing?<label>Keep this advertisement active for<select value={draft.expiryDays} onChange={e=>field('expiryDays',Number(e.target.value))}>{LISTING_DAYS.map(n=><option key={n} value={n}>{n} days</option>)}</select></label>:<p className="muted">Expires: {Number.isFinite(listingExpiry(existing))?dateText(new Date(listingExpiry(existing))):'Date unavailable'}. Editing does not extend the listing.</p>}
  <label>General availability (optional)<input maxLength={120} value={draft.availability} onChange={e=>field('availability',e.target.value)} placeholder="Weekends, evenings, flexible…"/></label>
  {draft.category==='Babysitting'&&<><ChildcareNotice/><label className="calendar-checkbox"><input type="checkbox" required checked={draft.adultConfirmed} onChange={e=>field('adultConfirmed',e.target.checked)}/> I am an adult and understand that parents/guardians must independently screen caregivers and agree to arrangements.</label></>}
  {draft.kind==='give'&&<div className="photo-upload"><p className="muted">Optional item photo (do not include children, addresses or identifying documents).</p>{draft.photos.length?<div className="help-item-preview"><img src={draft.photos[0].src} alt={draft.photos[0].alt}/><button type="button" className="btn secondary-btn" onClick={()=>field('photos',[])}><Trash2 size={15}/> Remove photo</button></div>:<label className="file-upload"><ImagePlus size={19}/> Add item photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={photo}/></label>}</div>}
  {features.notifications&&<label className="calendar-checkbox"><input type="checkbox" checked={draft.notifyRequested} onChange={e=>field('notifyRequested',e.target.checked)}/> Ask an administrator to send a generic board alert to opted-in members</label>}
  <p className="muted">This is a free, volunteer-based board — not a marketplace, emergency service or vetted contractor/childcare service. Never include private contact information, children's details or payment requests in a listing.</p>
  {error&&<p className="field-error" role="alert">{error}</p>}
  <div className="editor-actions"><button className="btn btn-dark" disabled={busy}>{busy?'Saving…':existing?'Save changes':'Publish listing'}</button><button type="button" className="btn secondary-btn" onClick={onDone} disabled={busy}>Cancel</button></div>
 </form>;
}

function ResponseThread({listing,response,user,profile}){
 const features=useFeatures();
 const {rows,error:loadError,loading}=useBoardRows(()=>query(collection(db,'helpResponses',response.id,'messages'),orderBy('createdAt','desc'),limit(40)),[response.id]);
 const [body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function send(e){e.preventDefault();if(!body.trim())return;setBusy(true);setError('');try{
  const ref=doc(collection(db,'helpResponses',response.id,'messages')),batch=writeBatch(db);
  batch.set(ref,{fromUid:user.uid,body:body.trim(),createdAt:serverTimestamp()});
  if(features.notifications)queue(batch,response,response.id,user.uid,'message',ref.id);await batch.commit();setBody('');
 }catch(e){setError(e.message);}finally{setBusy(false);}}
 return <div className="help-thread"><h4><MessageCircle size={17}/> Private coordination</h4><p className="muted">Only you and the other participant can read these messages through the app. The church does not verify arrangements or caregiver qualifications. Latest 40 messages shown.</p>
  {loadError&&<p className="field-error">{loadError}</p>}{loading?<p className="muted">Loading…</p>:<div className="help-messages">{[...rows].reverse().map(m=><div className={'help-message'+(m.fromUid===user.uid?' own':'')} key={m.id}><b>{m.fromUid===user.uid?'You':'Other participant'}</b><p>{m.body}</p><small>{dateText(m.createdAt)}</small></div>)}</div>}
  {listing?.status==='open'&&<form className="comment-form" onSubmit={send}><textarea required maxLength={1000} value={body} onChange={e=>setBody(e.target.value)} placeholder="Coordinate privately…" aria-label="Private coordination message"/><button className="btn btn-dark" disabled={busy||!body.trim()} aria-label="Send coordination message"><Send size={18}/></button></form>}
  {error&&<p className="field-error">{error}</p>}
 </div>;
}
function ResponseRow({listing,r,user,profile}){
 const features=useFeatures();
 const [thread,setThread]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const own=listing.createdBy===user.uid;
 async function transition(status){
  if(!canTransitionResponse(r,user.uid,status,listing.status))return;
  if(status==='withdrawn'&&!window.confirm('Withdraw your response? Private coordination will close.'))return;
  setBusy(true);setError('');try{const batch=writeBatch(db);batch.update(doc(db,'helpResponses',r.id),{status,updatedAt:serverTimestamp()});if(features.notifications)queue(batch,r,r.id,user.uid,'decision');await batch.commit();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <div className="help-response"><div className="help-response-heading"><b>{own?r.respondentName:'Your response'}</b><span className={'help-status '+r.status}>{RESPONSE_STATUS[r.status]||r.status}</span></div>
  {r.note&&<p>{r.note}</p>}{listing.category==='Babysitting'&&r.adultConfirmed&&<small className="muted">Respondent self-confirmed adult status; qualifications are not verified.</small>}
  <div className="editor-actions">{own&&r.status==='pending'&&listing.status==='open'&&<><button type="button" className="btn btn-dark btn-small" disabled={busy} onClick={()=>transition('accepted')}>Accept</button><button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>transition('declined')}>Decline</button></>}{own&&r.status==='accepted'&&listing.status==='open'&&<button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>transition('declined')}>End arrangement</button>}{!own&&['pending','accepted'].includes(r.status)&&listing.status==='open'&&<button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>transition('withdrawn')}>Withdraw</button>}{r.status==='accepted'&&!['hidden','expired'].includes(listing.status)&&<button type="button" className="btn btn-dark btn-small" onClick={()=>setThread(v=>!v)}><MessageCircle size={15}/> {thread?'Close messages':'Private messages'}</button>}</div>
  {thread&&r.status==='accepted'&&!['hidden','expired'].includes(listing.status)&&<ResponseThread listing={listing} response={r} user={user} profile={profile}/>}
  {error&&<p className="field-error">{error}</p>}
 </div>;
}
function ListingCard({listing,user,profile,responses,initialOpen=false}){
 const features=useFeatures();
 const [expanded,setExpanded]=useState(initialOpen),[edit,setEdit]=useState(false),[note,setNote]=useState(''),[adult,setAdult]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const own=listing.createdBy===user.uid,related=responses.filter(r=>r.listingId===listing.id),mine=related.find(r=>r.respondentUid===user.uid);
 const respondLabel={request:'I can help',offer:'Request this help',give:'Interested in this item',wanted:'I have this item'}[listing.kind];
 async function respond(e){e.preventDefault();setBusy(true);setError('');try{
   if(!canRespond(listing,user.uid))throw new Error('This listing is not available.');
   if(listing.category==='Babysitting'&&!adult)throw new Error('Confirm adult status before responding.');
   const id=responseId(listing.id,user.uid),ref=doc(db,'helpResponses',id),batch=writeBatch(db);
   const r={listingId:listing.id,ownerUid:listing.createdBy,respondentUid:user.uid,respondentName:profile.name||'Church member',note:note.trim(),adultConfirmed:listing.category==='Babysitting',status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
   if(mine?.status==='withdrawn')batch.update(ref,{status:'pending',note:r.note,adultConfirmed:r.adultConfirmed,updatedAt:serverTimestamp()});else batch.set(ref,r);
   if(features.notifications)queue(batch,r,id,user.uid,'response');await batch.commit();setNote('');setAdult(false);
 }catch(e){setError(e.message||'Could not send your response.');}finally{setBusy(false);}}
 async function close(status){if(!window.confirm(status==='fulfilled'?'Mark this listing fulfilled and move it out of the active board?':'Cancel this listing and remove it from the active board?'))return;setBusy(true);setError('');try{await updateDoc(doc(db,'helpListings',listing.id),{status,updatedAt:serverTimestamp()});}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <article id={'help-'+listing.id} className={'help-listing '+(listing.status!=='open'?' archived':'')}>
  <div className="help-listing-top"><span className={'help-type '+listing.kind}>{BOARD_TYPES[listing.kind]}</span><span className="help-status">{BOARD_STATUS[listing.status]}</span></div>
  <h3>{listing.title}</h3><p className="help-description">{listing.description}</p>
  <div className="help-meta"><span>{listing.category}</span>{listing.availability&&<span>{listing.availability}</span>}<span>Posted by {listing.authorName||'Church member'}</span><span>{dateText(listing.createdAt)}</span>{Number.isFinite(listingExpiry(listing))&&listing.status==='open'&&<span>Expires {dateText(new Date(listingExpiry(listing)))}</span>}</div>
  <EventPhotos photos={listing.photos} title="Community sharing item"/>
  {listing.category==='Babysitting'&&<p className="muted help-childcare-mini"><ShieldCheck size={15}/> Parents/guardians must independently vet caregivers; adult self-confirmation is not verification.</p>}
  <div className="editor-actions">
   {own&&listing.status==='open'&&<><button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>{setEdit(v=>!v);setExpanded(false);}}> {edit?'Close edit':'Edit'}</button><button type="button" className="btn btn-dark btn-small" disabled={busy} onClick={()=>close('fulfilled')}><Check size={15}/> Mark fulfilled</button><button type="button" className="btn secondary-btn btn-small" disabled={busy} onClick={()=>close('closed')}>Cancel listing</button></>}
   {(own||mine||canRespond(listing,user.uid))&&!['hidden','expired'].includes(listing.status)&&<button type="button" className="btn secondary-btn" onClick={()=>{setExpanded(v=>!v);setEdit(false);}}>{expanded?'Close responses':own?'Responses ('+related.length+')':mine?'My response · '+RESPONSE_STATUS[mine.status]:respondLabel}</button>}
  </div>
  {edit&&own&&<BoardForm kind={listing.kind} existing={listing} user={user} profile={profile} onDone={()=>setEdit(false)}/>}
  {expanded&&<div className="help-response-box">
   {related.map(r=><ResponseRow key={r.id} listing={listing} r={r} user={user} profile={profile}/>)}
   {own&&!related.length&&<p className="muted">No responses yet.</p>}
   {!own&&canRespond(listing,user.uid)&&(!mine||mine.status==='withdrawn')&&<form className="stack-form" onSubmit={respond}>
    <label>Optional private note<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Tell the poster a little about your availability or interest."/></label>
    {listing.category==='Babysitting'&&<><ChildcareNotice/><label className="calendar-checkbox"><input type="checkbox" checked={adult} required onChange={e=>setAdult(e.target.checked)}/> I am an adult and understand independent caregiver screening is required.</label></>}
    <button className="btn btn-dark" disabled={busy}>{busy?'Sending…':respondLabel}</button>
   </form>}
  </div>}
  {error&&<p className="field-error" role="alert">{error}</p>}
 </article>;
}

export function HelpBoard({user,profile,now=Date.now(),initialItem=''}){
 const [tab,setTab]=useState('help'),[kind,setKind]=useState(null),[search,setSearch]=useState(''),[category,setCategory]=useState('all'),[activity,setActivity]=useState('all');
 const [history,setHistory]=useState([]),[status,setStatus]=useState('');
 const base=useBoardRows(()=>query(collection(db,'helpListings'),where('status','==','open'),limit(120)),[user.uid]);
 const own=useBoardRows(()=>query(collection(db,'helpListings'),where('createdBy','==',user.uid),limit(100)),[user.uid]);
 const incoming=useBoardRows(()=>query(collection(db,'helpResponses'),where('ownerUid','==',user.uid),limit(150)),[user.uid]);
 const outgoing=useBoardRows(()=>query(collection(db,'helpResponses'),where('respondentUid','==',user.uid),limit(150)),[user.uid]);
 const responses=[...incoming.rows,...outgoing.rows];
 const missing=useMemo(()=>[...new Set(outgoing.rows.map(r=>r.listingId))].filter(id=>!base.rows.some(r=>r.id===id)&&!own.rows.some(r=>r.id===id)).slice(0,40),[outgoing.rows,base.rows,own.rows]);
 const missingKey=missing.join('|');
 useEffect(()=>{let alive=true;if(tab!=='mine'){setHistory([]);return;}Promise.all(missing.map(async id=>{try{const s=await getDoc(doc(db,'helpListings',id));return s.exists()?{...s.data(),id}:null;}catch{return null;}})).then(rows=>{if(alive)setHistory(rows.filter(Boolean));});return()=>{alive=false;};},[tab,missingKey]);
 const all=order([...new Map([...history,...base.rows,...own.rows].map(r=>[r.id,r])).values()]).map(l=>listingStatus(l,now)==='expired'?{...l,status:'expired',title:'Expired advertisement',description:'',photos:[],availability:''}:l);
 const visible=all.filter(l=>(tab==='mine'?(own.rows.some(r=>r.id===l.id)||responses.some(r=>r.listingId===l.id))&&(activity==='all'||(activity==='open'?l.status==='open':l.status!=='open')):l.status==='open'&&isShare(l.kind)===(tab==='share'))&&(category==='all'||l.category===category)&&[l.title,l.description,l.authorName,l.category].join(' ').toLowerCase().includes(search.toLowerCase()));
 useEffect(()=>{if(initialItem&&visible.length)document.getElementById('help-'+initialItem)?.scrollIntoView({block:'start'});},[initialItem,visible.length]);
 const loading=base.loading||own.loading||incoming.loading||outgoing.loading;
 const errors=[['Active listings',base.error],['My listings',own.error],['Incoming responses',incoming.error],['My responses',outgoing.error]].filter(([,e])=>e).map(([source,e])=>source+': '+e);
 function choose(next){setTab(next);setKind(null);setCategory('all');setSearch('');setStatus('');}
 return <div className="help-board"><nav className="help-tabs" aria-label="Helping Hands navigation">{[['help','Helping Hands',HandHeart],['share','Give & Share',Gift],['mine','My activity',MessageCircle]].map(([id,label,Icon])=><button key={id} type="button" className={'btn '+(tab===id?'btn-dark':'secondary-btn')} onClick={()=>choose(id)}><Icon size={19}/> {label}</button>)}</nav>
  {tab!=='mine'&&<div className="help-board-intro"><h3>{tab==='help'?'Offer or request practical help':'Give away or request a useful item'}</h3><p>{tab==='help'?'Help with yards, repairs, rides, meals and more.': 'Share freely with other church families. No sales or payment requests.'}</p><div className="help-primary-actions">{(tab==='help'?[['request','Request help'],['offer','Offer help']]:[['give','Offer an item'],['wanted','Request an item']]).map(([v,l])=><button key={v} type="button" className={'btn '+(kind===v?'secondary-btn':'btn-dark')} onClick={()=>{setKind(kind===v?null:v);setStatus('');}}><Plus size={18}/> {l}</button>)}</div></div>}
  {tab!=='mine'&&<p className="muted">New advertisements expire automatically after 3, 7, 10 or 30 days.</p>}
  {kind&&<BoardForm key={kind} kind={kind} user={user} profile={profile} onDone={()=>{setKind(null);}}/>}
  <div className="help-filters"><label><Search size={16}/> Search<input type="search" placeholder="Title, person or details" value={search} onChange={e=>setSearch(e.target.value)}/></label>{tab!=='mine'?<label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{(tab==='share'?SHARE_CATEGORIES:HELP_CATEGORIES).map(c=><option key={c}>{c}</option>)}</select></label>:<label>Status<select value={activity} onChange={e=>setActivity(e.target.value)}><option value="all">All activity</option><option value="open">Open</option><option value="history">Archived / closed</option></select></label>}</div>
  {tab==='mine'&&outgoing.rows.some(r=>!all.some(l=>l.id===r.listingId))&&<p className="muted">Some older or moderated listings are no longer available.</p>}
  {errors.length>0&&<p role="alert" className="field-error">Unable to load some board information: {errors[0]}</p>}
  {status&&<p role="status">{status}</p>}
  {loading&&!visible.length?<div className="empty-state">Loading board…</div>:visible.length?<div className="help-list">{visible.map(l=><ListingCard key={l.id} listing={l} user={user} profile={profile} responses={responses} initialOpen={l.id===initialItem}/>)}</div>:<div className="empty-state"><HandHeart/><b>{tab==='mine'?'No matching activity yet':'No matching listings yet'}</b><span>{tab==='mine'?'Your requests, offers and responses will appear here.':'Be the first to share or ask for help.'}</span></div>}
 </div>;
}

function HelpAdminContent({user,pushReady,now=Date.now()}){
 const data=useBoardRows(()=>query(collection(db,'helpListings'),orderBy('createdAt','desc'),limit(150)),[]);
 const [search,setSearch]=useState(''),[filter,setFilter]=useState('open'),[busy,setBusy]=useState(''),[message,setMessage]=useState('');
 const legacy=data.rows.filter(l=>!('expiresAt' in l)&&l.status!=='expired'&&Number.isFinite(timestampMs(l.createdAt)));
 const listed=data.rows.map(l=>listingStatus(l,now)==='expired'?{...l,status:'expired',title:'Expired advertisement',description:'',photos:[],availability:''}:l).filter(l=>(filter==='all'||filter==='notice'?filter==='all'||l.notifyRequested&&l.status==='open':l.status===filter)&&[l.title,l.description,l.category,l.authorName].join(' ').toLowerCase().includes(search.toLowerCase()));
 async function migrateLegacy(){setBusy('legacy');setMessage('');try{const batch=writeBatch(db);for(const l of legacy.slice(0,100))batch.update(doc(db,'helpListings',l.id),{expiryDays:30,expiresAt:Timestamp.fromMillis(timestampMs(l.createdAt)+30*86400000)});await batch.commit();setMessage('Applied a 30-day expiration to '+Math.min(legacy.length,100)+' existing listings.');}catch(e){setMessage(e.message);}finally{setBusy('');}}
 async function moderate(l,status){if(!window.confirm(status==='hidden'?'Hide this listing from other members?':'Restore this listing to the active board?'))return;setBusy(l.id);setMessage('');try{await updateDoc(doc(db,'helpListings',l.id),{status,updatedAt:serverTimestamp()});setMessage(status==='hidden'?'Listing hidden.':'Listing restored.');}catch(e){setMessage(e.message);}finally{setBusy('');}}
 async function broadcast(l){if(!pushReady||!window.confirm('Send a generic Helping Hands alert to opted-in members?'))return;setBusy(l.id);setMessage('');try{
  const result=await sendChurchPush(user,{kind:'help',title:'New Helping Hands activity',body:'A member has shared a new request or offer. Open the board to learn more.'});
  if(result.failed===0)await updateDoc(doc(db,'helpListings',l.id),{notifyRequested:false,updatedAt:serverTimestamp()});
  setMessage(result.accepted+' accepted · '+result.failed+' failed · '+result.skipped+' skipped. Phone delivery is not guaranteed.');
 }catch(e){setMessage(e.message);}finally{setBusy('');}}
 return <div className="panel-body"><p className="muted">Review member board posts and requested group alerts. Private coordination remains between the participating members; administrators can hide abusive listings but cannot read their private threads.</p><div className="help-filters"><label>Search<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Title or member"/></label><label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Active listings</option><option value="notice">Requested group alerts</option><option value="fulfilled">Fulfilled</option><option value="closed">Cancelled</option><option value="hidden">Hidden</option><option value="expired">Expired</option><option value="all">All listings</option></select></label></div>
  {legacy.length>0&&<button className="btn secondary-btn" disabled={!!busy} onClick={migrateLegacy}>Apply 30-day expiry to {Math.min(legacy.length,100)} old listings</button>}
  {(message||data.error)&&<p role="status">{message||data.error}</p>}
  {data.loading?<p>Loading…</p>:listed.length?listed.map(l=><article className="published-item" key={l.id}><div className="help-listing-top"><span className="help-type">{BOARD_TYPES[l.kind]}</span><span className="help-status">{BOARD_STATUS[l.status]}</span></div><h3>{l.title}</h3><p className="help-description">{l.description}</p><p className="muted">{l.authorName} · {l.category} · {dateText(l.createdAt)}</p>{l.notifyRequested&&l.status==='open'&&<p className="help-notice-request"><Bell size={15}/> Group alert requested</p>}<div className="editor-actions">{!['hidden','expired'].includes(l.status)&&<button type="button" className="btn secondary-btn" disabled={!!busy} onClick={()=>moderate(l,'hidden')}>Hide listing</button>}{l.status==='hidden'&&<button type="button" className="btn secondary-btn" disabled={!!busy} onClick={()=>moderate(l,'open')}>Restore listing</button>}{l.notifyRequested&&l.status==='open'&&<button type="button" className="btn btn-dark" disabled={!pushReady||!!busy} onClick={()=>broadcast(l)}><Bell size={16}/> Notify members</button>}</div></article>):<p className="muted">No matching listings.</p>}
  {!pushReady&&<p className="muted">Group push alerts require the Cloudflare notification sender setup.</p>}
 </div>;
}
export function HelpBoardAdmin({user,pushReady,now}){const [open,setOpen]=useState(false);return <details className="admin-panel collapsible-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary><span className="panel-heading"><HandHeart size={19}/> Helping Hands &amp; Give &amp; Share</span><span className="panel-summary">Moderation &amp; alerts <ChevronDown size={18} className="collapse-icon"/></span></summary>{open&&<HelpAdminContent user={user} pushReady={pushReady} now={now}/>}</details>;}
