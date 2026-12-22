import {PrayerSupport} from './engagement-tools';
import {hasPermission} from './permissions';
import React,{useEffect,useMemo,useState} from 'react';
import {collection,onSnapshot,query,where,addDoc,serverTimestamp,doc,deleteDoc,updateDoc} from 'firebase/firestore';
import {Heart,Lock,Printer,ChevronDown,Search,ShieldCheck,Check,Archive} from 'lucide-react';
import {db} from './firebase';
import {canReadPrayer,prayerAccess,prayerCategory,prayerPayload,CATEGORY_LABELS,PRAYER_CATEGORIES,dateText,timestampDate,REGULAR_PUBLIC} from './prayer';

// Do not listen to the whole collection. Each Firestore query is restricted to
// a category the current role is permitted to read.
export function usePrayers(profile,user,enabled=true){
  const scope=enabled?prayerAccess(profile).join(','): '';
  const [result,setResult]=useState({scope:'',uid:'',rows:[],error:'',loading:true});
  const uid=user?.uid||'';
  useEffect(()=>{
    let active=true;
    const sets=new Map(),errors=new Set(),stops=[];
    const categories=scope.split(',').filter(Boolean);
    const filters=categories.flatMap(c=>c==='legacy'?[['private',true],['private',false]]:[['category',c]]);
    setResult({scope,uid,rows:[],error:'',loading:Boolean(db&&filters.length)});
    if(!db||!filters.length)return;
    const finish=()=>{
      if(!active)return;
      const rows=Array.from(new Map([...sets.values()].flat().map(r=>[r.id,r])).values()).sort((a,b)=>(timestampDate(b.createdAt)?.getTime()||0)-(timestampDate(a.createdAt)?.getTime()||0));
      setResult({scope,uid,rows,error:errors.size?'Some prayer requests could not be loaded. Check your connection or published security rules.':'',loading:sets.size+errors.size<filters.length});
    };
    for(const [field,value] of filters){
      const key=field+':'+value;
      stops.push(onSnapshot(query(collection(db,'prayerRequests'),where(field,'==',value)),s=>{sets.set(key,s.docs.map(d=>({...d.data(),id:d.id})));errors.delete(key);finish();},()=>{sets.delete(key);errors.add(key);finish();}));
    }
    return()=>{active=false;stops.forEach(stop=>stop());};
  },[scope,uid]);
  if(result.scope!==scope||result.uid!==uid)return {rows:[],loading:true,error:''};
  return {...result,rows:result.rows.filter(r=>canReadPrayer(profile,prayerCategory(r)))};
}

function printPrayer(row){
  const category=prayerCategory(row);
  if(category!=='regular'&&!window.confirm('This request is confidential. Print only to a secure printer and keep the printed copy private. Continue?'))return;
  document.getElementById('prayer-print-sheet')?.remove();
  const sheet=document.createElement('section');sheet.id='prayer-print-sheet';
  const lines=[['h1','Zephyr Baptist Church'],['h2',CATEGORY_LABELS[category]],['p',row.authorName||'Church member'],['p',dateText(row.createdAt)],['p',String(row.request||'')]];
  if(category!=='regular')lines.splice(2,0,['p','CONFIDENTIAL — Authorized pastoral care personnel only']);
  for(const [tag,text] of lines){const el=document.createElement(tag);el.textContent=text;sheet.appendChild(el);}
  document.body.appendChild(sheet);document.body.classList.add('printing-prayer');
  const cleanup=()=>{sheet.remove();document.body.classList.remove('printing-prayer');};
  window.addEventListener('afterprint',cleanup,{once:true});
  try{window.print();}catch(e){cleanup();throw e;}
}
const audience={regular:REGULAR_PUBLIC?'Public: anyone can read this request.':'Visible to approved church members.',counseling:'Visible only to designated counselors and pastors.',pastor:'Visible only to designated pastors.'};
export function PrayerForm({profile,user,onSaved}){
  const [category,setCategory]=useState(''),[request,setRequest]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');setSaved('');
    try{
      const data=prayerPayload(category,request);
      if(!db||profile?.status!=='approved'||!user)throw new Error('Sign in with an approved church account.');
      if(category==='regular'&&!window.confirm(REGULAR_PUBLIC?'This prayer request will be public on the website. Continue?':'This prayer request will be visible to every approved church member. Continue?'))return;
      await addDoc(collection(db,'prayerRequests'),{...data,createdBy:user.uid,authorName:profile.name||'Church member',createdAt:serverTimestamp(),status:'open'});
      setRequest('');setCategory('');setSaved('Your prayer request was submitted to the selected audience.');onSaved?.();
    }catch(e){setError(e.message||'Could not submit the prayer request.');}finally{setBusy(false);}
  }
  return <section className="prayer-composer admin-panel"><h3><Heart size={21}/> Request prayer</h3><form className="stack-form" onSubmit={submit}>
    <fieldset className="prayer-choice"><legend>Who should be able to read this?</legend>{PRAYER_CATEGORIES.map(c=><label key={c} className={'prayer-audience'+(category===c?' selected':'')}><input type="radio" name="audience" value={c} required checked={category===c} onChange={()=>setCategory(c)} disabled={busy}/><span><strong>{CATEGORY_LABELS[c]}</strong><small>{audience[c]}</small></span>{c!=='regular'&&<Lock size={17}/>}</label>)}</fieldset>
    <label>Your prayer request<textarea value={request} required maxLength={1200} onChange={e=>setRequest(e.target.value)} disabled={busy} placeholder="How can we pray for you?"/></label><p className="muted">This is not an emergency or clinical service. Share only information you have permission to share, particularly information about children.</p>
    {error&&<p className="field-error" role="alert">{error}</p>}{saved&&<p className="account-action-status" role="status">{saved}</p>}
    <button type="submit" className="btn btn-dark" disabled={busy}>{busy?'Submitting…':'Submit prayer request'}</button>
  </form></section>;
}

function PrayerCard({row,profile,user}){
  const category=prayerCategory(row),confidential=category!=='regular';
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[expanded,setExpanded]=useState(false);
  const canModerate=profile?.status==='approved'&&(confidential?canReadPrayer(profile,category):hasPermission(profile,'prayerModerate')||row.createdBy===user?.uid);
  async function changeStatus(next){
    setBusy(true);setError('');
    try{await updateDoc(doc(db,'prayerRequests',row.id),{status:next|| (row.status==='archived'?'open':'archived')});}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function remove(){
    if(!window.confirm('Permanently remove this prayer request?'))return;
    setBusy(true);setError('');
    try{await deleteDoc(doc(db,'prayerRequests',row.id));}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <details onToggle={e=>setExpanded(e.currentTarget.open)} className={'prayer-card'+(confidential?' confidential':'')}><summary><div className="prayer-card-heading"><span className={'prayer-category '+(confidential?'secure':'')}>{confidential&&<Lock size={13}/>} {CATEGORY_LABELS[category]}</span><strong>{row.authorName||'Church member'}</strong><small>{dateText(row.createdAt)}{row.status==='archived'?' · Archived':row.status==='answered'?' · Answered':''}{!confidential?' · '+(row.prayedCount||0)+' prayed':''}</small></div><ChevronDown className="collapse-icon" size={22}/></summary><div className="prayer-card-body"><p>{row.request}</p>{expanded&&!confidential&&row.status!=='archived'&&user&&profile?.status==='approved'&&<PrayerSupport row={row} user={user}/>}<div className="editor-actions"><button type="button" className="btn secondary-btn" onClick={()=>{try{printPrayer(row);}catch{setError('Printing is unavailable on this device.');}}}><Printer size={17}/> Print request</button>{canModerate&&<>{!confidential&&row.status!=='archived'&&<button type="button" className="btn secondary-btn" disabled={busy} onClick={()=>changeStatus(row.status==='answered'?'open':'answered')}><Check size={16}/> {row.status==='answered'?'Reopen request':'Mark answered'}</button>}<button className="btn secondary-btn" type="button" disabled={busy} onClick={()=>changeStatus()}><Archive size={16}/> {row.status==='archived'?'Restore':'Archive'}</button><button className="btn danger-btn" type="button" disabled={busy} onClick={remove}>Delete</button></>}</div>{error&&<p role="alert" className="field-error">{error}</p>}</div></details>;
}
export function PrayerList({data,profile,user,compact=false,onOpen,initialCategory='all',autoScroll=false}){
  const allowed=prayerAccess(profile),[category,setCategory]=useState(prayerAccess(profile).includes(initialCategory)?initialCategory:'all'),[search,setSearch]=useState(''),[archived,setArchived]=useState(false),[answered,setAnswered]=useState(false),[count,setCount]=useState(12);
  useEffect(()=>{if(autoScroll)document.querySelector('.prayer-list-panel')?.scrollIntoView({block:'start',behavior:'smooth'});},[autoScroll]);
  const rows=data.rows.filter(r=>canReadPrayer(profile,prayerCategory(r))&&(category==='all'||category===prayerCategory(r))&&(archived||r.status!=='archived')&&(!answered||r.status==='answered')&&(!search||[r.authorName,r.request].some(v=>String(v||'').toLowerCase().includes(search.toLowerCase()))));
  return <section className="prayer-list-panel"><div className="prayer-list-heading"><h3><Heart size={21}/> {compact?'Prayer request center':'Prayer requests'}</h3>{compact&&<button className="text-link" type="button" onClick={onOpen}>Open full prayer page</button>}</div>
    <p className="muted">{allowed.includes('pastor')?'Pastoral care access: regular, counseling and pastor-only requests. Previous requests are restricted to pastors.':allowed.includes('counseling')?'Counseling access: regular and counseling requests. Pastor-only requests are not visible.':REGULAR_PUBLIC?'Regular requests are public. Confidential requests require a separate care designation.':'Regular requests are visible to approved members. Confidential requests require a separate care designation.'}</p>
    {data.error&&<p className="field-error" role="alert">{data.error}</p>}
    {!compact&&<div className="prayer-filters"><label>Category<select value={category} onChange={e=>{setCategory(e.target.value);setCount(12);}}><option value="all">All available requests</option>{allowed.map(c=><option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</select></label><label>Search requests<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setCount(12);}} placeholder="Search name or prayer"/></label><label className="calendar-checkbox"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/> Include archived</label><label className="calendar-checkbox"><input type="checkbox" checked={answered} onChange={e=>setAnswered(e.target.checked)}/> Answered only</label></div>}
    {data.loading?<p className="muted">Loading requests…</p>:rows.length?<div className="prayer-cards">{rows.slice(0,compact?4:count).map(row=><PrayerCard key={row.id} row={row} profile={profile} user={user}/>)}</div>:<div className="empty-state"><Heart size={25}/><b>No requests to display.</b></div>}
    {!compact&&rows.length>count&&<button className="text-link" type="button" onClick={()=>setCount(n=>n+12)}>Show more prayer requests ({rows.length-count} remaining)</button>}
    {compact&&rows.length>4&&<button className="text-link" type="button" onClick={onOpen}>View all {rows.length} requests</button>}
  </section>;
}
