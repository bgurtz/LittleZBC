import {announcementExpired,defaultAnnouncementExpiry} from './lifecycle';
import {churchToday,formatDate} from './schedule';
import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Megaphone, Plus, Pencil, Trash2, X, Maximize2, ChevronLeft, ChevronRight } from 'lucide-react';

import {PublishedVideo,VideoEditor} from './video-tools';
import { NotifyChoice } from './notification-tools';

const MAX_PHOTOS = 2;
// Small compressed previews fit within the Firestore document size limit.
const MAX_DATA_LENGTH = 215000;
const allowedTypes = ['image/jpeg','image/png','image/webp'];

export function isAnnouncementPhoto(photo) {
  return photo && typeof photo.src === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.src)
    && photo.src.length <= MAX_DATA_LENGTH && typeof photo.alt === 'string' && photo.alt.length <= 160;
}
export function safePhotos(photos) {
  return Array.isArray(photos) ? photos.filter(isAnnouncementPhoto).slice(0,MAX_PHOTOS) : [];
}
export async function compressPhoto(file) {
  if (!allowedTypes.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP picture.');
  if (!file.size || file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('The picture could not be read.');
    const canvas = document.createElement('canvas');
    let scale = Math.min(1,1200 / Math.max(img.naturalWidth,img.naturalHeight));
    for(let attempt=0;attempt<7;attempt++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      if(!ctx) throw new Error('Your browser cannot process this photo.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [0.82,0.69,0.55,0.42]){
        const src=canvas.toDataURL('image/jpeg',quality);
        if(src.startsWith('data:image/jpeg;base64,') && src.length<=MAX_DATA_LENGTH)return {src,alt:''};
      }
      scale*=0.75;
    }
    throw new Error('Could not make this image small enough. Try a different picture.');
  } finally {URL.revokeObjectURL(url);}
}

export function AnnouncementPhotos({ photos, title, onView }) {
  const pictures=safePhotos(photos);
  if(!pictures.length)return null;
  return <div className={'announcement-photos'+(pictures.length===1?' one-photo':'')}>
    {pictures.map((photo,index)=><figure key={index} className="announcement-photo">
      <button type="button" className="photo-open"
        onClick={()=>onView(pictures,index,title)}
        aria-label={`View full photo ${index+1}: ${photo.alt || title}`}>
        <span className="photo-preview-frame"><img src={photo.src} alt={photo.alt || title} loading="lazy" decoding="async"/></span>
        <span className="photo-preview-action"><Maximize2 size={15} aria-hidden="true"/> View full photo</span>
      </button>
      {photo.alt.trim() && <figcaption className="announcement-photo-caption">{photo.alt}</figcaption>}
    </figure>)}
  </div>;
}

export function AnnouncementFeed({ announcements, full=false, focusId="" }) {
  const [expanded,setExpanded] = useState(full||!!focusId);
  const [selection,setSelection] = useState(null);
  const dialog=useRef(null);
  const selected=selection?.photos[selection.index];
  function view(photos,index,title) {
    setSelection({photos,index,title});
  }
  function move(direction) {
    setSelection(current => {
      if(!current)return current;
      return {...current,index: Math.min(current.photos.length-1,Math.max(0,current.index+direction))};
    });
  }
  function close() {
    if(dialog.current?.open) dialog.current.close();
    setSelection(null);
  }
  useEffect(()=>{
    const element=dialog.current;
    if(selection && element && !element.open)element.showModal();
  },[selection]);

  useEffect(()=>{if(focusId){const el=document.getElementById('announcement-'+focusId);if(el)el.scrollIntoView({block:'start',behavior:'smooth'});}},[focusId,announcements.map(a=>a.id).join('|')]);
  const shown = (full||expanded) ? announcements : announcements.slice(0,3);
  if(!announcements.length) return full?<p className="muted">No current announcements.</p>:null;
  return <section className="church-news">
    <div className="news-heading"><span className="eyebrow">CHURCH NEWS</span><h2>Announcements</h2></div>
    <div className="news-grid">{shown.map(a=><article key={a.id} id={'announcement-'+a.id} className="news-card">
      <h3>{a.title}</h3>
      <p>{a.body}</p>
      <AnnouncementPhotos photos={a.photos} title={a.title} onView={view}/><PublishedVideo kind="announcement" id={a.id} videoKey={a.videoKey} link={a.videoLink} text={a.body}/>
      </article>)}</div>
    {!full&&announcements.length>3 && <button type="button" className="text-link" onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer announcements':'Show more announcements'}</button>}
    <dialog className="photo-dialog" ref={dialog} aria-label="Announcement photo viewer" onClose={()=>setSelection(null)}
      onClick={e=>{if(e.target===e.currentTarget)close();}}
      onKeyDown={e=>{
        if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}
        if(e.key==='ArrowRight'){e.preventDefault();move(1);}
      }}>
      {selected && <div className="photo-viewer">
        <div className="photo-viewer-header">
          <span className="photo-viewer-title">Photo {selection.index+1} of {selection.photos.length}</span>
          <button className="photo-close" type="button" onClick={close} aria-label="Close photo"><X size={23}/></button>
        </div>
        <div className="photo-viewer-image"><img src={selected.src} alt={selected.alt || selection.title}/></div>
        {selected.alt && <p className="photo-caption">{selected.alt}</p>}
        {selection.photos.length>1 && <div className="photo-viewer-nav">
          <button type="button" disabled={selection.index===0} onClick={()=>move(-1)}><ChevronLeft size={21}/> Previous</button>
          <button type="button" disabled={selection.index===selection.photos.length-1} onClick={()=>move(1)}>Next <ChevronRight size={21}/></button>
        </div>}
      </div>}
    </dialog>
  </section>;
}

const emptyDraft = () => ({title:'',body:'',photos:[],videoLink:'',videoKey:'',videoBlob:null,preserveVideo:false,expirationDate:defaultAnnouncementExpiry()});
export function AnnouncementEditor({ announcements, onSave, onDelete, pushReady=false, now=Date.now(), editRequest=null,videoEnabled=false }) {
  const [draft,setDraft]=useState(emptyDraft);
  const [showForm,setShowForm]=useState(false),formRef=useRef(null),panelRef=useRef(null);
  const [editing,setEditing]=useState(null);
  const [busy,setBusy]=useState(false);
  const [processing,setProcessing]=useState(false),[videoProcessing,setVideoProcessing]=useState(false);
  const [error,setError]=useState('');
  const setField=(key,value)=>setDraft(d=>({...d,[key]:value}));
  function reset(){setDraft(emptyDraft());setEditing(null);setError('');}
  async function addPhotos(e){
    const files=Array.from(e.target.files||[]);
    e.target.value='';
    if(!files.length)return;
    if(files.length+draft.photos.length>MAX_PHOTOS){setError('You can include up to two pictures per announcement.');return;}
    setProcessing(true);setError('');
    try {
      const photos=await Promise.all(files.map(compressPhoto));
      setDraft(d=>({...d,photos:[...d.photos,...photos]}));
    } catch(e){setError(e.message || 'Could not process picture.');}
    finally{setProcessing(false);}
  }
  async function publish(e){
    e.preventDefault();if(videoProcessing)return;setError('');if(draft.videoPending){setError('Compress or discard the selected video before publishing.');return;}
    const title=draft.title.trim(),body=draft.body.trim();
    if(!draft.expirationDate||draft.expirationDate<churchToday()){setError('Choose an expiration date today or later.');return;}
    if(!title || !body){setError('Enter both an announcement title and details.');return;}
    const photos=draft.photos.map(p=>({...p,alt:p.alt.trim()}));
    if(photos.some(p=>!p.alt)){setError('Please describe each photo. The description will be its visible caption and accessible text.');return;}
    if(photos.length>2 || photos.some(p=>!isAnnouncementPhoto(p))){setError('One of your photos is invalid. Remove it and try again.');return;}
    const notify=pushReady&&new FormData(e.currentTarget).has('notifyMembers');
    setBusy(true);
    try{await onSave(editing,{title,body,photos,expirationDate:draft.expirationDate,videoLink:draft.videoLink,videoKey:draft.videoKey,videoBlob:draft.videoBlob,preserveVideo:draft.preserveVideo},notify);reset();setShowForm(false);}
    catch(e){setError(e.message || 'Could not save the announcement.');}
    finally{setBusy(false);}
  }
  function edit(a){setShowForm(true);setEditing(a.id);setDraft({title:a.title||'',body:a.body||'',photos:safePhotos(a.photos),videoLink:a.videoLink||'',videoKey:a.videoKey||'',videoBlob:null,preserveVideo:a.preserveVideo===true,expirationDate:a.expirationDate>=churchToday()?a.expirationDate:defaultAnnouncementExpiry()});setError('');setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),0);}
  useEffect(()=>{if(editRequest){const a=announcements.find(a=>a.id===editRequest.id);if(a){if(panelRef.current)panelRef.current.open=true;edit(a);}}},[editRequest]);
  const activeAnnouncements=announcements.filter(a=>!announcementExpired(a,now));
  async function remove(a){
    if(!window.confirm(`Delete the public announcement "${a.title}"?`))return;
    setBusy(true);setError('');
    try{await onDelete(a.id);if(editing===a.id)reset();}
    catch(e){setError(e.message || 'Could not delete the announcement.');}
    finally{setBusy(false);}
  }
  return <details className="admin-panel collapsible-panel announcement-editor" ref={panelRef}><summary><span className="panel-heading"><Megaphone size={19}/> Announcements</span><span className="panel-summary">{activeAnnouncements.length} active</span></summary><div className="panel-body">
    <div className="announcement-admin-list published-items"><div className="published-list-heading"><div><h4>Published announcements</h4><p className="muted">Review and manage the announcements currently displayed.</p></div><button type="button" className="btn btn-dark" disabled={busy||processing||videoProcessing} onClick={()=>{setShowForm(v=>!v);if(showForm)reset();else setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),0);}}><Plus size={17}/> {showForm?'Close form':'Add announcement'}</button></div>{activeAnnouncements.length?activeAnnouncements.map(a=><article key={a.id} className="published-item"><div className="published-item-main"><div className="published-item-copy"><b>{a.title}</b><small>{safePhotos(a.photos).length} photo(s) · {a.expirationDate?'Expires after '+formatDate(a.expirationDate):'No expiration set (edit to add)'}</small>{a.body&&<p className="published-excerpt">{a.body}</p>}</div><div className="editor-actions"><button className="btn secondary-btn btn-small" type="button" disabled={busy||processing||videoProcessing} onClick={()=>edit(a)}><Pencil size={14}/> Edit</button><button className="btn danger-btn btn-small" type="button" disabled={busy||processing||videoProcessing} onClick={()=>remove(a)}><Trash2 size={14}/> Delete</button></div></div></article>):<p className="muted">No announcements published yet.</p>}</div>
    {showForm&&<section className="published-form"><h3>{editing?'Edit announcement':'Publish announcement'}</h3>
    <form className="stack-form" ref={formRef} onSubmit={publish}>
      <label>Announcement title<input required maxLength={120} value={draft.title} onChange={e=>setField('title',e.target.value)} placeholder="Announcement title"/></label>
      <label>Announcement details<textarea required maxLength={4000} value={draft.body} onChange={e=>setField('body',e.target.value)} placeholder="Announcement details"/></label>
      <label>Expiration date (visible through this day, Central time)<input required type="date" min={churchToday()} value={draft.expirationDate} onChange={e=>setField('expirationDate',e.target.value)}/></label>
      <div className="photo-upload">
        <p className="photo-upload-title">Photos (optional) · {draft.photos.length}/2</p>
        <p className="muted">JPG, PNG or WebP. Pictures are compressed before publishing. The description appears below the photo and helps visitors using screen readers. Only use images the church has permission to share publicly.</p>
        {draft.photos.length<2 && <label className="file-upload"><ImagePlus size={20}/><span>{processing?'Preparing pictures…':'Choose pictures'}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||processing} onChange={addPhotos}/></label>}
        <div className="photo-drafts">{draft.photos.map((p,i)=><div className="photo-draft" key={i}>
          <img src={p.src} alt="Selected photo preview"/>
          <label>Describe photo {i+1}<input value={p.alt} maxLength={160} onChange={e=>setDraft(d=>({...d,photos:d.photos.map((photo,j)=>i===j?{...photo,alt:e.target.value}:photo)}))} placeholder="Caption shown below the photo" required disabled={busy||processing}/></label>
          <button className="btn danger-btn btn-small" type="button" disabled={busy||processing||videoProcessing} onClick={()=>setDraft(d=>({...d,photos:d.photos.filter((_,j)=>i!==j)}))}><Trash2 size={14}/> Remove photo</button>
        </div>)}</div>
      </div>
      <VideoEditor key={editing||'new'} value={draft} onChange={patch=>setDraft(d=>({...d,...patch}))} kind="announcement" enabled={videoEnabled} disabled={busy} processing={videoProcessing} onProcessing={setVideoProcessing}/>
      <NotifyChoice ready={pushReady} disabled={busy||processing||videoProcessing} label={editing?'Notify members about these changes':'Notify members when published'}/>
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="editor-actions"><button className="btn btn-dark" disabled={busy||processing||videoProcessing} type="submit">{busy?'Saving…':editing?'Save changes':'Publish announcement'}</button>{editing&&<button className="btn secondary-btn" type="button" disabled={busy||processing||videoProcessing} onClick={()=>{reset();setShowForm(false);}}>Cancel edit</button>}</div>
    </form></section>}
  </div></details>;
}

export function EventPhotos({photos,title}) {
  const [selection,setSelection]=useState(null);
  const ref=useRef(null);
  useEffect(()=>{if(selection && ref.current && !ref.current.open)ref.current.showModal();},[selection]);
  const photo=selection?.photos[selection.index];
  function close(){ref.current?.close();setSelection(null);}
  function move(n){setSelection(s=>s?{...s,index:Math.max(0,Math.min(s.photos.length-1,s.index+n))}:s);}
  return <><AnnouncementPhotos photos={photos} title={title} onView={(pictures,index)=>setSelection({photos:pictures,index})}/><dialog ref={ref} className="photo-dialog" aria-label="Event photo preview" onClose={()=>setSelection(null)} onClick={e=>{if(e.target===e.currentTarget)close();}} onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1);}}>{photo&&<div className="photo-viewer"><div className="photo-viewer-header"><span className="photo-viewer-title">Photo {selection.index+1} of {selection.photos.length}</span><button type="button" className="photo-close" aria-label="Close photo" onClick={close}><X size={23}/></button></div><div className="photo-viewer-image"><img src={photo.src} alt={photo.alt||title}/></div><p className="photo-caption">{photo.alt}</p>{selection.photos.length>1&&<div className="photo-viewer-nav"><button type="button" disabled={selection.index===0} onClick={()=>move(-1)}><ChevronLeft size={21}/> Previous</button><button type="button" disabled={selection.index===selection.photos.length-1} onClick={()=>move(1)}>Next <ChevronRight size={21}/></button></div>}</div>}</dialog></>;
}
