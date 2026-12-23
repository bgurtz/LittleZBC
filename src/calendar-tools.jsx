import {useFeatures} from './feature-tools';
import {PublishedVideo,VideoLinks} from './video-tools';
import {EventBookmark,rememberExport} from './bookmarks';
import {eventArchived,occurrenceEnded} from './lifecycle';
import React, {useEffect,useMemo,useRef,useState} from 'react';
import {CalendarDays,CalendarPlus,ChevronLeft,ChevronRight,Clock,MapPin,ArrowRight,Plus,Pencil,Bell,Users,ImagePlus,Trash2,X,Printer,ClipboardList} from 'lucide-react';
import {collection,doc,onSnapshot,setDoc,serverTimestamp,deleteDoc,writeBatch} from 'firebase/firestore';
import {db} from './firebase';
import {NotifyChoice} from './notification-tools';
import {churchToday,formatDate} from './schedule';
import {REMINDERS,CATEGORIES,addDays,monthStart,shiftMonth,monthCells,normalizeEvent,occurrences,upcomingEvents,eventTime,validateEvent,exportEvent,reminderValues,legacyTime,googleCalendarUrl} from './calendar';
import {compressPhoto,isAnnouncementPhoto,safePhotos,EventPhotos} from './announcement-tools';

const monthLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const shortMonth=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'});
import {RSVP_STATUSES as responses,MAX_PARTY_SIZE,rsvpPayload,partyBreakdown,summarizeRsvps,rsvpLabel} from './rsvp';

export function EventCard({event,onOpen}) {
  return <article className={'event-card calendar-event-card'+(event.cancelled?' cancelled-event':'')}>
    <div className="event-date"><b>{Number(event.date.slice(8))}</b><span>{shortMonth(event.date)}</span></div>
    <div className="calendar-card-content"><div className="calendar-tags"><span className="event-category">{event.category}</span>{event.cancelled&&<span className="cancelled-tag">Cancelled</span>}{event.repeat==='weekly'&&<span className="event-category">Weekly</span>}</div>
    <button type="button" className="event-title-button" onClick={()=>onOpen(event)}><h3>{event.title}</h3></button>
    <p className="calendar-card-description">{event.description||'Join us for this church gathering.'}</p><small><Clock size={13}/> {eventTime(event)}</small>{event.location&&<small><MapPin size={13}/> {event.location}</small>}
    <button className="text-link calendar-card-link" type="button" onClick={()=>onOpen(event)}>Event details <ArrowRight size={15}/></button></div>
  </article>;
}

function AttendanceReport({event,members}){
  const [rows,setRows]=useState(null),[error,setError]=useState(''),[filter,setFilter]=useState('all');
  useEffect(()=>{
    setRows(null);setError('');setFilter('all');
    return onSnapshot(collection(db,'events',event.id,'occurrences',event.date,'rsvps'),s=>{setRows(s.docs.map(d=>({uid:d.id,...d.data()})));setError('');},e=>{setRows(null);setError('Could not load RSVP responses. '+e.message);});
  },[event.id,event.date]);
  const person=uid=>members.find(m=>m.id===uid)?.name||'Member account';
  const totals=summarizeRsvps(rows||[]);
  const visible=(rows||[]).filter(r=>filter==='all'||r.status===filter).sort((a,b)=>person(a.uid).localeCompare(person(b.uid)));
  function print(){
    const w=window.open('','_blank','width=850,height=800');
    if(!w){setError('Allow pop-ups to print the RSVP report.');return;}
    const d=w.document;d.title='LittleZBC RSVP attendance report';
    const add=(tag,text,parent=d.body)=>{const e=d.createElement(tag);e.textContent=text;parent.append(e);return e;};
    const css=d.createElement('style');css.textContent='body{font:14px Arial;color:#222;padding:25px}h1{font-size:24px}table{width:100%;border-collapse:collapse;margin-top:18px}td,th{border:1px solid #aaa;padding:8px;text-align:left}th{background:#eee}p{line-height:1.5}';d.head.append(css);
    add('h1','RSVP attendance – '+event.title);add('p',formatDate(event.date)+(event.cancelled?' · Cancelled':'')+' · Administrator report');
    for(const [id,label] of responses){const t=totals[id];add('p',label+': '+t.responses+' responses · '+t.adults+' adults · '+t.children+' children'+(t.unknown?' · '+t.unknown+' unspecified (older RSVP)':'')+' · '+t.total+' total');}
    const table=d.createElement('table');d.body.append(table);
    const cols=['Member','Response','Adults','Children','Unspecified','Total'];const tr=d.createElement('tr');table.append(tr);cols.forEach(c=>add('th',c,tr));
    for(const row of visible){const p=partyBreakdown(row),tr=d.createElement('tr');table.append(tr);[person(row.uid),rsvpLabel(row.status),p.unknown?'—':p.adults,p.unknown?'—':p.children,p.unknown||'—',p.total].forEach(v=>add('td',String(v),tr));}
    add('p','Report filter: '+(filter==='all'?'All responses':rsvpLabel(filter))+'. Keep this member attendance report private.');w.focus();w.print();
  }
  return <section className="rsvp-admin"><h4><ClipboardList size={18}/> RSVP attendance report</h4><p className="muted">{event.title} · {formatDate(event.date)}{event.cancelled?' · Cancelled':''}. Only administrators can see individual responses.</p>
    {error&&<p role="alert" className="field-error">{error}</p>}
    {rows===null?<p>{error?'Attendance report unavailable.':'Loading attendance…'}</p>:<>
    <div className="rsvp-counts">{responses.map(([id,label])=>{const t=totals[id];return <div key={id}><b>{t.responses}</b><span>{label} responses</span>{id!=='declined'&&<><strong>{t.total} people</strong><small>{t.adults} adults · {t.children} children</small>{t.unknown>0&&<small>{t.unknown} unspecified (older RSVP)</small>}</>}</div>;})}</div>
    <div className="rsvp-report-actions"><label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Everyone</option>{responses.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><button type="button" className="btn secondary-btn" onClick={print}><Printer size={17}/> Print report</button></div>
    {visible.length?<div className="rsvp-report-scroll"><table className="rsvp-report-table"><thead><tr>{['Member','Response','Adults','Children','Unspecified','Total'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{visible.map(row=>{const p=partyBreakdown(row);return <tr key={row.uid}><th scope="row">{person(row.uid)}</th><td><span className={'rsvp-status '+row.status}>{rsvpLabel(row.status)}</span></td><td>{p.unknown?'—':p.adults}</td><td>{p.unknown?'—':p.children}</td><td>{p.unknown||'—'}</td><td>{p.total}</td></tr>;})}</tbody></table></div>:<p className="muted">No matching RSVPs yet.</p>}
    {totals.going.unknown+totals.maybe.unknown>0&&<p className="muted">Older RSVPs recorded only total people. The adult/child split is unknown until those members update their responses.</p>}
    </>}
  </section>;
}

export function RsvpPanel({event,user,approved,admin,members}) {
  const [own,setOwn]=useState(undefined),[error,setError]=useState(''),[busy,setBusy]=useState(false),[adults,setAdults]=useState(1),[children,setChildren]=useState(0),[showList,setShowList]=useState(false),[saved,setSaved]=useState('');
  const userId=user?.uid;
  const path=['events',event.id,'occurrences',event.date,'rsvps'];
  useEffect(()=>{
    if(!db||!approved||!userId||!event.rsvpEnabled||event.specialHours)return;
    return onSnapshot(doc(db,...path,userId),s=>{const value=s.exists()?s.data():null;setOwn(value);if(value?.partySize>0){const p=partyBreakdown(value);setAdults(p.unknown||p.adults);setChildren(p.children);}},e=>{setError('Could not load your RSVP. '+e.message);});
  },[event.id,event.date,event.rsvpEnabled,event.specialHours,userId,approved]);
  if(!event.rsvpEnabled||event.specialHours)return null;
  if(!approved)return <div className="rsvp-panel"><p>Approved church members can RSVP after signing in.</p></div>;
  const locked=event.cancelled||event.date<churchToday()||(event.fellowship&&occurrenceEnded(event));
  async function respond(status){
    if(!db||!userId)return;setBusy(true);setError('');setSaved('');
    try{const batch=writeBatch(db),index=doc(db,'users',userId,'rsvpRefs',event.key);batch.set(doc(db,...path,userId),{...rsvpPayload(status,adults,children),updatedAt:serverTimestamp()});if(status==='declined')batch.delete(index);else batch.set(index,{eventId:event.id,date:event.date,savedAt:serverTimestamp()});await batch.commit();setSaved('Your RSVP has been saved.');}catch(e){setError('Could not save your RSVP. '+e.message);}finally{setBusy(false);}
  }
  async function clear(){setBusy(true);setError('');setSaved('');try{const batch=writeBatch(db);batch.delete(doc(db,...path,userId));batch.delete(doc(db,'users',userId,'rsvpRefs',event.key));await batch.commit();setAdults(1);setChildren(0);setSaved('Your RSVP was removed.');}catch(e){setError('Could not remove your RSVP. '+e.message);}finally{setBusy(false);}}
  const label=responses.find(([id])=>id===own?.status)?.[1],breakdown=partyBreakdown(own);
  return <section className="rsvp-panel"><h3><Users size={19}/> RSVP</h3>
    {!locked?<><p>{own===undefined?'Loading your response…':label?('Your response: '+label+(breakdown.total?' · '+breakdown.total+' people':'')):'Let the church know if you can make it.'}</p>
    {breakdown.unknown>0&&<p className="muted">Your previous RSVP included only the total. Please adjust the adults and children before saving it again.</p>}
    <div className="rsvp-party-fields">{[['Adults',adults,setAdults],['Children',children,setChildren]].map(([label,value,set])=><label key={label}>{label}<select value={value} onChange={e=>{set(Number(e.target.value));setSaved('');}} disabled={busy||own===undefined}>{Array.from({length:MAX_PARTY_SIZE+1},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label>)}</div><p className="rsvp-party-total"><Users size={16}/> Total: <b>{adults+children} people</b> · Include yourself</p>
    <div className="rsvp-options">{responses.map(([id,label])=><button key={id} type="button" className={'btn '+(own?.status===id?'btn-dark':'secondary-btn')} disabled={busy||own===undefined||(id!=='declined'&&(adults+children<1||adults+children>MAX_PARTY_SIZE))} aria-pressed={own?.status===id} onClick={()=>respond(id)}>{label}</button>)}</div>{adults+children>MAX_PARTY_SIZE&&<p className="field-error">Maximum {MAX_PARTY_SIZE} people per RSVP.</p>}{saved&&<p className="account-action-status" role="status">{saved}</p>}{own&&<button type="button" className="text-link" disabled={busy} onClick={clear}>Remove my RSVP</button>}</>:<p>RSVPs are closed.{label?(' Your response: '+label+'.'):''}</p>}
    {admin&&<><button type="button" className="btn secondary-btn" onClick={()=>setShowList(v=>!v)}><ClipboardList size={17}/> {showList?'Hide RSVP report':'View RSVP report'}</button>{showList&&<AttendanceReport event={event} members={members}/>}</>}
    {error&&<p role="alert" className="field-error">{error}</p>}
  </section>;
}

export function EventAdminRsvp({event,members}){
 const dates=occurrences([event],event.date,event.repeat==='weekly'?event.repeatUntil:event.date);
 const [date,setDate]=useState(()=>dates.find(d=>d.date>=churchToday()&&!d.cancelled)?.date||dates.at(-1)?.date||event.date);
 const selected=dates.find(d=>d.date===date)||dates[0];
 return <div className="event-admin-rsvp"><label>Event date<select value={selected?.date||date} onChange={e=>setDate(e.target.value)}>{dates.map(d=><option key={d.date} value={d.date}>{formatDate(d.date)}{d.cancelled?' (cancelled)':''}</option>)}</select></label>{selected&&<AttendanceReport key={selected.key} event={selected} members={members}/>}</div>;
}

function EventDetails({event,onClose,user,approved,admin,members,onToggleOccurrence,pushReady}) {
  const features=useFeatures();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const section=useRef(null);
  useEffect(()=>{section.current?.scrollIntoView({behavior:'smooth',block:'start'});},[event.key]);
  async function toggle(){
    if(!window.confirm(event.cancelled?`Restore ${event.title} on ${formatDate(event.date)}?`:`Cancel ${event.title} on ${formatDate(event.date)} only?`))return;
    setBusy(true);setError('');try{await onToggleOccurrence(event.id,event.date,event.cancelled,pushReady&&window.confirm('Notify members about this event date change?'),event.title);}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function download(){setError('');try{exportEvent(event);if(approved&&user)rememberExport(user,event).catch(e=>setError('Calendar file downloaded; could not save to My Church: '+e.message));}catch(e){setError(e.message);}}
  let googleLink='';try{googleLink=googleCalendarUrl(event);}catch{}
  return <section className="event-detail" ref={section} aria-label="Selected event"><div className="event-detail-heading"><div><div className="calendar-tags"><span className="event-category">{event.category}</span>{event.cancelled&&<span className="cancelled-tag">Cancelled</span>}</div><h3>{event.title}</h3></div><button type="button" className="calendar-icon-button" onClick={onClose} aria-label="Close event details"><X size={23}/></button></div>
    <div className="event-meta"><p><CalendarDays size={19}/>{formatDate(event.date)}</p><p><Clock size={19}/>{eventTime(event)}{!event.allDay&&event.startTime?' · Central time':''}</p><p><MapPin size={19}/>{event.location||'Zephyr Baptist Church'}</p></div>
    {event.description&&<p className="event-description">{event.description}</p>}
    {event.fellowship&&approved&&features.fellowship&&<a className="btn secondary-btn" href="/?page=fellowship">Open fellowship meal &amp; contribution list</a>}<EventPhotos photos={event.photos} title={event.title}/>{event.specialHours?<PublishedVideo kind="special" id={event.specialId} videoKey={event.videoKey} link={event.videoLink}/>:<VideoLinks text={event.description}/>}
    {event.cancelled?<p className="field-error">This gathering is cancelled. If you previously added it to your personal calendar, remove it there as well.</p>:<div className="event-export"><h4><Bell size={18}/> Personal calendar</h4>{event.reminders.length>0&&<ul className="calendar-reminder-list">{REMINDERS.filter(([n])=>event.reminders.includes(n)).map(([n,label])=><li key={n}>{label}</li>)}</ul>}{!event.allDay&&!event.startTime&&<p className="muted">The exact time is not set. This will be exported as an all-day placeholder without alerts.</p>}<button className="btn btn-dark add-calendar-btn" type="button" onClick={download}><CalendarPlus size={20}/> Add to my calendar</button><p className="muted">Open the downloaded calendar file and save it in your phone’s calendar. Check that alerts are enabled; some calendar apps change or ignore imported alerts. This saves this date only and won’t automatically update if the church changes it.</p>{googleLink&&<><a className="btn secondary-btn google-calendar-fallback" href={googleLink} target="_blank" rel="noreferrer">Open in Google Calendar</a><p className="muted">Google Calendar link alternative: use your calendar’s default alerts or set reminders there. Preset alerts are included in the calendar file above.</p></>}</div>}
    {approved&&user&&!event.cancelled&&<EventBookmark key={event.key} user={user} event={event}/>}
    <RsvpPanel key={event.key+'_'+String(approved)+'_'+String(admin)+'_'+(user?.uid||'')} event={event} user={user} approved={approved} admin={admin} members={members}/>
    {admin&&!event.specialHours&&event.repeat==='weekly'&&!event.seriesCancelled&&<div className="occurrence-admin"><button type="button" className="btn secondary-btn" disabled={busy} onClick={toggle}>{event.cancelled?'Restore this date':'Cancel this date only'}</button><small>Manage the entire series in Admin → Church calendar.</small></div>}
    {error&&<p className="field-error" role="alert">{error}</p>}
  </section>;
}

export function ChurchCalendar({events,specialHours,churchInfo,user,approved,admin,members,initialSelection,onToggleOccurrence,onManage,pushReady=false,now=Date.now()}) {
  const today=churchToday();
  const [view,setView]=useState(initialSelection?'month':'upcoming');
  const [month,setMonth]=useState(monthStart(initialSelection?.date||today));
  const [selectedDate,setSelectedDate]=useState(initialSelection?.date||today);
  const [selection,setSelection]=useState(initialSelection?.key||'');
  const [showMore,setShowMore]=useState(false);
  const cells=useMemo(()=>monthCells(month),[month]);
  const monthEvents=useMemo(()=>occurrences(events,cells[0],cells.at(-1),specialHours).filter(e=>!occurrenceEnded(e,now)),[events,specialHours,cells,now]);
  const allUpcoming=useMemo(()=>occurrences(events,today,addDays(today,365),specialHours).filter(e=>!occurrenceEnded(e,now)),[events,specialHours,today,now]);
  const selected=useMemo(()=>{
    if(!selection)return null;
    // Resolve the chosen date against current snapshots, including edits/cancellations.
    const date=selection.slice(-10);
    const selected=occurrences(events,date,date,specialHours).find(e=>e.key===selection);
    return selected&&!occurrenceEnded(selected,now)?{...selected,location:selected.location||churchInfo.address,seriesCancelled:events.find(e=>e.id===selected.id)?.cancelled===true}:null;
  },[events,specialHours,selection,churchInfo.address,now]);
  function open(e){setSelection(e.key);}
  function navigate(delta){const next=shiftMonth(month,delta);setMonth(next);setSelectedDate(next===monthStart(today)?today:next);setSelection('');}
  function goToday(){setMonth(monthStart(today));setSelectedDate(today);setSelection('');}
  const dayEvents=monthEvents.filter(e=>e.date===selectedDate);
  const visible=view==='month'?dayEvents:showMore?allUpcoming.slice(0,100):allUpcoming.slice(0,15);
  return <div className="calendar-page"><div className="calendar-toolbar"><div className="calendar-switch" aria-label="Calendar view"><button type="button" className={view==='upcoming'?'active':''} aria-pressed={view==='upcoming'} onClick={()=>{setView('upcoming');setSelection('');}}>Upcoming</button><button type="button" className={view==='month'?'active':''} aria-pressed={view==='month'} onClick={()=>{setView('month');setSelection('');}}>Month</button></div>{admin&&<button className="btn btn-dark" type="button" onClick={onManage}><Plus size={17}/> Manage events</button>}</div>
    {view==='month'&&<section className="month-calendar" aria-label="Monthly church calendar"><div className="month-toolbar"><button type="button" className="calendar-icon-button" aria-label="Previous month" onClick={()=>navigate(-1)}><ChevronLeft/></button><h3>{monthLabel(month)}</h3><button type="button" className="calendar-icon-button" aria-label="Next month" onClick={()=>navigate(1)}><ChevronRight/></button><button type="button" className="calendar-today" onClick={goToday}>Today</button></div><div className="calendar-grid">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><div className="calendar-weekday" key={day}>{day}</div>)}{cells.map(date=>{const entries=monthEvents.filter(e=>e.date===date);return <button type="button" key={date} className={'calendar-day'+(date.slice(0,7)!==month.slice(0,7)?' outside':'')+(date===today?' today':'')+(date===selectedDate?' selected':'')} aria-label={`${formatDate(date)}, ${entries.length} events`} aria-pressed={date===selectedDate} onClick={()=>{setSelectedDate(date);if(date.slice(0,7)!==month.slice(0,7))setMonth(monthStart(date));setSelection('');}}><span>{Number(date.slice(8))}</span>{entries.length>0&&<span className={'calendar-dot'+(entries.every(e=>e.cancelled)?' cancelled-dot':'')}>{entries.length}<span className="calendar-dot-label"> event{entries.length===1?'':'s'}</span></span>}</button>;})}</div><p className="calendar-hint">Tap a date to see its events.</p></section>}
    {selected&&<EventDetails pushReady={pushReady} key={selected.key} event={selected} user={user} approved={approved} admin={admin} members={members} onClose={()=>setSelection('')} onToggleOccurrence={onToggleOccurrence}/>}
    <h3 className="calendar-list-heading">{view==='month'?formatDate(selectedDate):'Coming up'}</h3>
    {visible.length?<div className="event-list">{visible.map(event=><EventCard key={event.key} event={event} onOpen={open}/>)}</div>:<div className="empty-state"><CalendarDays/><b>{view==='month'?'Nothing scheduled on this date.':'No upcoming events have been posted.'}</b><span>{view==='month'?'Choose another date to explore the calendar.':'Check back soon for new church gatherings.'}</span></div>}
    {view==='upcoming'&&allUpcoming.length>15&&<button type="button" className="text-link" onClick={()=>setShowMore(v=>!v)}>{showMore?'Show fewer events':'Show more events'}</button>}
    {view==='upcoming'&&showMore&&allUpcoming.length>100&&<p className="muted">Showing the next 100 events. Use Month to see additional dates.</p>}
  </div>;
}

const emptyDraft=address=>({title:'',description:'',location:address||'',date:churchToday(),startTime:'',endTime:'',allDay:false,category:'Other',repeat:'none',repeatUntil:'',reminders:[1440,120,30],rsvpEnabled:false,photos:[]});
export function EventManager({events,churchInfo,onSave,onCancel,focus,pushReady=false,members=[],now=Date.now()}) {
  const [draft,setDraft]=useState(()=>emptyDraft(churchInfo.address)),[editing,setEditing]=useState(null),[open,setOpen]=useState(false),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[processing,setProcessing]=useState(false),[error,setError]=useState(''),[showPast,setShowPast]=useState(false);
  const ref=useRef(null),formRef=useRef(null);
  const [report,setReport]=useState(null),[showForm,setShowForm]=useState(false);
  useEffect(()=>{if(focus){setOpen(true);ref.current?.scrollIntoView({behavior:'smooth',block:'start'});}},[focus]);
  const field=(key,value)=>setDraft(d=>({...d,[key]:value}));
  const reset=()=>{setDraft(emptyDraft(churchInfo.address));setEditing(null);setError('');};
  function template(service){
    const original=emptyDraft(churchInfo.address),startDay=service==='wednesday'?3:0;
    const date=addDays(original.date,(startDay-new Date(original.date+'T12:00:00Z').getUTCDay()+7)%7);
    const title={sundayMorning:'Sunday morning worship',sundayEvening:'Sunday evening worship',wednesday:'Wednesday gathering'}[service];
    setDraft({...original,...legacyTime(churchInfo[service]),title,category:'Worship',date,repeat:'weekly',repeatUntil:addDays(date,364)});
    setError('');
  }
  function edit(raw){const e=normalizeEvent(raw);if(!e)return;setShowForm(true);setEditing(e.id);setDraft({...emptyDraft(churchInfo.address),...e,photos:safePhotos(e.photos),reminders:reminderValues(e.reminders)});setError('');setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),0);}
  async function addPhotos(e){const files=Array.from(e.target.files||[]);e.target.value='';if(!files.length)return;if(files.length+draft.photos.length>2){setError('Choose up to two photos per event.');return;}setProcessing(true);setError('');try{const next=await Promise.all(files.map(compressPhoto));setDraft(d=>({...d,photos:[...d.photos,...next]}));}catch(e){setError(e.message);}finally{setProcessing(false);}}
  async function save(e){e.preventDefault();setError('');const problem=validateEvent(draft);if(problem){setError(problem);return;}const photos=draft.photos.map(p=>({...p,alt:p.alt.trim()}));if(photos.some(p=>!p.alt||!isAnnouncementPhoto(p))){setError('Enter a short description for each valid photo.');return;}const notify=pushReady&&new FormData(e.currentTarget).has('notifyMembers');setBusy(true);try{await onSave(editing,{title:draft.title.trim(),description:draft.description.trim(),location:draft.location.trim(),date:draft.date,category:draft.category,allDay:draft.allDay,startTime:draft.allDay?'':draft.startTime,endTime:draft.allDay?'':draft.endTime,time:'',repeat:draft.repeat,repeatUntil:draft.repeat==='weekly'?draft.repeatUntil:'',reminders:draft.allDay?[]:reminderValues(draft.reminders),rsvpEnabled:draft.rsvpEnabled,photos},notify);reset();setShowForm(false);}catch(e){setError(e.message||'Could not save event.');}finally{setBusy(false);}}
  async function cancel(e){if(!window.confirm(e.cancelled?`Restore "${e.title}"?`:`Cancel the ${e.repeat==='weekly'?'entire series':'event'} "${e.title}"? It will remain visible as cancelled.`))return;setBusy(true);setError('');try{await onCancel(e.id,!e.cancelled,pushReady&&window.confirm('Notify members about this event change?'),e.title);}catch(e){setError(e.message);}finally{setBusy(false);}}
  const listed=events.map(normalizeEvent).filter(Boolean).filter(e=>(!eventArchived(e,now))&&`${e.title} ${e.location||''} ${e.category}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.date.localeCompare(b.date));
  return <details className="admin-panel collapsible-panel calendar-manager" ref={ref} open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary><span className="panel-heading"><CalendarDays size={19}/> Church calendar</span><span className="panel-summary">{upcomingEvents(events).length} upcoming dates</span></summary><div className="panel-body">    <div className="announcement-admin-list published-items"><div className="published-list-heading"><div><h4>Published calendar events</h4><p className="muted">Edit, cancel or open the RSVP report for an event.</p></div><button type="button" className="btn btn-dark" onClick={()=>{setShowForm(v=>!v);if(showForm)reset();else setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),0);}}><Plus size={17}/> {showForm?'Close event form':'Add event'}</button></div><div className="event-admin-filters"><input aria-label="Search events" placeholder="Search events" value={search} onChange={e=>setSearch(e.target.value)}/><span className="muted">Completed and cancelled events are in Archives.</span></div>{listed.length?listed.map(e=><article className={'published-item'+(e.cancelled?' inactive':'')} key={e.id}><div className="published-item-main"><div className="published-item-copy"><b>{e.title}</b><small>{formatDate(e.date)} · {eventTime(e)}{e.repeat==='weekly'?` · weekly through ${formatDate(e.repeatUntil)}`:''}</small>{e.cancelled&&<span className="cancelled-tag">Cancelled</span>}{e.rsvpEnabled&&<span className="rsvp-enabled-tag"><Users size={13}/> RSVP enabled</span>}</div><div className="editor-actions"><button type="button" className="btn secondary-btn btn-small" onClick={()=>setReport(report===e.id?null:e.id)}><ClipboardList size={15}/> {report===e.id?'Hide RSVP report':'RSVP report'}</button>{e.fellowship?<span className="muted">Manage meal in Fellowship (enable it in Admin if paused)</span>:<button type="button" className="btn secondary-btn btn-small" disabled={busy||processing} onClick={()=>edit(e)}><Pencil size={14}/> Edit</button>}<button type="button" className="btn secondary-btn btn-small" disabled={busy||processing} onClick={()=>cancel(e)}>{e.cancelled?'Restore':e.repeat==='weekly'?'Cancel series':'Cancel event'}</button></div></div>{report===e.id&&<EventAdminRsvp key={e.id} event={e} members={members}/>}</article>):<p className="muted">No matching published events.</p>}<p className="muted">For a single recurring date, open it in Events and select Cancel this date only. Special hours are edited in the Special events &amp; hours card.</p></div>{showForm&&<form className="stack-form event-form" ref={formRef} onSubmit={save}><h3>{editing?'Edit event':'Add a calendar event'}</h3>{!editing&&<label>Quick fill from church hours<select value="" disabled={busy||processing} onChange={e=>{if(e.target.value)template(e.target.value);}}><option value="">Choose a service (optional)</option><option value="sundayMorning">Sunday morning</option><option value="sundayEvening">Sunday evening</option><option value="wednesday">Wednesday</option></select></label>}<fieldset disabled={busy||processing} className="event-form-fieldset"><label>Event title<input required maxLength={120} value={draft.title} onChange={e=>field('title',e.target.value)} placeholder="Easter Sunday service"/></label><label>Category<select value={draft.category} onChange={e=>field('category',e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Date<input type="date" required value={draft.date} disabled={!!editing} onChange={e=>field('date',e.target.value)}/></label><label className="calendar-checkbox"><input type="checkbox" checked={draft.allDay} onChange={e=>field('allDay',e.target.checked)}/> All-day event</label>{!draft.allDay&&<div className="profile-fields"><label>Start time (Central)<input type="time" required value={draft.startTime} onChange={e=>field('startTime',e.target.value)}/></label><label>End time (Central)<input type="time" required value={draft.endTime} onChange={e=>field('endTime',e.target.value)}/></label></div>}
    <label>Repeat<select value={draft.repeat} disabled={!!editing} onChange={e=>field('repeat',e.target.value)}><option value="none">One-time event</option><option value="weekly">Every week on the same day</option></select></label>{draft.repeat==='weekly'&&<label>Repeat through<input required type="date" value={draft.repeatUntil} disabled={!!editing} onChange={e=>field('repeatUntil',e.target.value)}/></label>}{editing&&<p className="muted">To reschedule to a different date or change a series pattern, cancel the original and publish a new event. This keeps old RSVPs attached to their original dates.</p>}
    <label>Location<input maxLength={200} value={draft.location} onChange={e=>field('location',e.target.value)}/></label><label>Event details<textarea maxLength={4000} value={draft.description} onChange={e=>field('description',e.target.value)} placeholder="Information for attendees; YouTube or Facebook video link optional"/></label>
    <label className="calendar-checkbox"><input type="checkbox" checked={draft.rsvpEnabled} onChange={e=>field('rsvpEnabled',e.target.checked)}/> Allow approved members to RSVP</label>
    {!draft.allDay&&<fieldset className="calendar-reminders"><legend><Bell size={17}/> Personal calendar reminders</legend><p className="muted">Included when a visitor adds the event to their calendar. These are not church push notifications.</p><div className="reminder-options">{REMINDERS.map(([minutes,label])=><label className="calendar-checkbox" key={minutes}><input type="checkbox" checked={draft.reminders.includes(minutes)} onChange={e=>field('reminders',e.target.checked?[...draft.reminders,minutes]:draft.reminders.filter(n=>n!==minutes))}/>{label}</label>)}</div></fieldset>}
    <div className="photo-upload"><p className="photo-upload-title">Event photos (optional) · {draft.photos.length}/2</p><p className="muted">Use pictures approved for public sharing. JPG, PNG or WebP, compressed before publishing.</p>{draft.photos.length<2&&<label className="file-upload"><ImagePlus size={20}/><span>{processing?'Preparing pictures…':'Choose pictures'}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos}/></label>}<div className="photo-drafts">{draft.photos.map((p,i)=><div className="photo-draft" key={i}><img src={p.src} alt="Selected preview"/><label>Describe photo {i+1}<input required maxLength={160} value={p.alt} onChange={e=>field('photos',draft.photos.map((photo,j)=>i===j?{...photo,alt:e.target.value}:photo))}/></label><button type="button" className="btn danger-btn btn-small" onClick={()=>field('photos',draft.photos.filter((_,j)=>i!==j))}><Trash2 size={14}/> Remove</button></div>)}</div></div>
    </fieldset><NotifyChoice ready={pushReady} disabled={busy||processing} label="Notify members about this calendar event"/>{error&&<p className="field-error" role="alert">{error}</p>}<div className="editor-actions"><button className="btn btn-dark" type="submit" disabled={busy||processing}>{busy?'Saving…':editing?'Save event changes':'Publish event'}</button>{editing&&<button type="button" className="btn secondary-btn" disabled={busy||processing} onClick={()=>{reset();setShowForm(false);}}>Cancel edit</button>}</div></form>}
</div></details>;
}
