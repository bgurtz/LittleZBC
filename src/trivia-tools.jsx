import React,{useState,useEffect} from 'react';
import {BookOpen,Check,ChevronDown,CalendarDays,BarChart3} from 'lucide-react';
import {collection,doc,onSnapshot,query,where,orderBy,limit,addDoc,setDoc,updateDoc,deleteDoc,runTransaction,serverTimestamp} from 'firebase/firestore';
import {db} from './firebase';
import {useList} from './ministry-tools';
import {KEYS,BANK_SIZE,triviaRound,nextRound,planCadence,segmentAt,questionFor,questionByKey,validQuestion,countAnswer,totalAnswers,emptyTriviaCounts} from './trivia';
let bankPromise;
function useBank(){
 const [state,setState]=useState({bank:null,error:''}),[retry,setRetry]=useState(0);
 useEffect(()=>{let live=true;if(!bankPromise)bankPromise=fetch('/data/bible-trivia-v1.json').then(r=>{if(!r.ok)throw Error('The question bank could not be loaded.');return r.json();}).then(bank=>{if(!Array.isArray(bank)||bank.length!==BANK_SIZE)throw Error('The question bank is incomplete.');return bank;}).catch(e=>{bankPromise=null;throw e;});bankPromise.then(bank=>{if(live)setState({bank,error:''});},e=>{if(live)setState({bank:null,error:e.message});});return()=>{live=false;};},[retry]);
 return {...state,retry:()=>setRetry(v=>v+1)};
}
function useDocument(parts,enabled=true){
 const key=parts.join('/'),[state,setState]=useState({key:'',data:null,loading:true,error:''});
 useEffect(()=>{setState({key,data:null,loading:enabled,error:''});if(!enabled||!db)return;let live=true;const stop=onSnapshot(doc(db,...parts),s=>{if(live)setState({key,data:s.exists()?s.data():null,loading:false,error:''});},e=>{if(live)setState({key,data:null,loading:false,error:e.message});});return()=>{live=false;stop();};},[key,enabled]);
 return state.key===key?state:{data:null,loading:enabled,error:''};
}
function timeLabel(ms){return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(ms));}
function useAction(){const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');return {busy,message,error,async run(fn,msg){setBusy(true);setMessage('');setError('');try{await fn();setMessage(msg||'Saved.');return true;}catch(e){setError(e.message||'Unable to save.');return false;}finally{setBusy(false);}}};}
function Feedback({action}){return <>{action.error&&<p className="field-error" role="alert">{action.error}</p>}{action.message&&<p className="account-action-status" role="status">{action.message}</p>}</>;}
function ReadStatus({data}){return data.error?<p className="field-error" role="alert">{data.error}</p>:data.loading?<p className="muted">Loading…</p>:null;}
function ResultBars({question,counts}){
 if(!question)return <p className="muted">Question details unavailable.</p>;
 const total=totalAnswers(counts);
 return <div className="trivia-results"><p><b>{total}</b> participant{total===1?'':'s'} · <b>{counts?.[KEYS[question.correct]]||0}</b> correct</p>{question.options.map((o,i)=>{const n=counts?.[KEYS[i]]||0,pct=total?Math.round(n/total*100):0;return <div key={i} className={'trivia-result-row'+(i===question.correct?' correct':'')}><div><span>{i===question.correct&&<Check size={15}/>} {o}</span><b>{n} · {pct}%</b></div><progress value={n} max={total||1} aria-label={o+': '+n+' answers'}/></div>;})}<p className="muted">Correct answer: <b>{question.options[question.correct]}</b> · {question.reference}</p></div>;
}
function RoundView({user,round,bank,manage=false,enabled=true,previous=false}){
 const override=useDocument(['triviaOverrides',round.id]),result=useDocument(['triviaRounds',round.id]),ballot=useDocument(['triviaRounds',round.id,'answers',user.uid],!previous&&!manage&&enabled);
 const action=useAction(),[selected,setSelected]=useState(''),question=result.data?questionByKey(result.data.questionKey,bank,override.data):questionFor(round,bank,override.data);
 const choice=ballot.data?.choice,answered=KEYS.includes(choice),loading=override.loading||result.loading||(!previous&&!manage&&ballot.loading),error=override.error||result.error||(!previous&&!manage&&ballot.error);
 useEffect(()=>setSelected(''),[round.id,question?.questionKey,question?.id,override.data?.revision]);
 async function answer(){
  const picked=selected;if(!KEYS.includes(picked)||!question||!enabled)return;
  await action.run(()=>runTransaction(db,async tx=>{
   const configRef=doc(db,'triviaSettings','main'),p=doc(db,'triviaRounds',round.id),v=doc(db,'triviaRounds',round.id,'answers',user.uid),o=doc(db,'triviaOverrides',round.id),settingsRef=doc(db,'siteSettings','public');
   const [config,poll,vote,over,settings]=await Promise.all([tx.get(configRef),tx.get(p),tx.get(v),tx.get(o),tx.get(settingsRef)]);
   if(settings.data()?.engagement?.trivia===false)throw Error('Bible trivia is currently paused.');
   const active=triviaRound(config.data(),Date.now());
   if(active.id!==round.id||active.endMs!==round.endMs)throw Error('A new challenge has started. Open the new question.');
   const current=questionFor(active,bank,over.data());
   if(!current||current.questionKey!==question.questionKey)throw Error('The question changed. Review the new question.');
   if(vote.exists())throw Error('You already answered this challenge.');
   if(poll.exists()&&poll.data().questionKey!==current.questionKey)throw Error('The question changed. Refresh and try again.');
   const next=countAnswer(poll.data()?.counts,picked);
   if(poll.exists())tx.update(p,{counts:next,updatedAt:serverTimestamp()});
   else tx.set(p,{startMs:active.startMs,endMs:active.endMs,questionKey:current.questionKey,counts:next,updatedAt:serverTimestamp()});
   tx.set(v,{choice:picked,createdAt:serverTimestamp()});
  }),'Answer recorded.');
 }
 return <article className="trivia-challenge"><div className="dashboard-row-title"><span className={'stock-tag '+(previous?'':'good')}>{previous?'Previous round':manage?'Current challenge':'Current challenge'}</span><small>{previous?'Ended '+timeLabel(round.endMs):'Ends '+timeLabel(round.endMs)}</small></div>
 {error?<p className="field-error">Unable to load challenge: {error}</p>:loading?<p>Loading challenge…</p>:!question?<p>Question unavailable. Refresh and try again.</p>:<><small className="muted">{question.category||'Custom question'}</small><h3>{question.question}</h3>{previous||manage?<ResultBars question={question} counts={result.data?.counts}/>:<><div className="trivia-options">{question.options.map((o,i)=><button type="button" aria-pressed={answered?choice===KEYS[i]:selected===KEYS[i]} disabled={answered||action.busy||!enabled} className={'btn '+(answered&&i===question.correct?'trivia-correct':answered&&choice===KEYS[i]?'trivia-wrong':selected===KEYS[i]?'btn-dark':'secondary-btn')} key={i} onClick={()=>setSelected(KEYS[i])}>{o}</button>)}</div>{answered?<p role="status"><b>{choice===KEYS[question.correct]?'Correct!':'Correct answer: '+question.options[question.correct]}</b> · {question.reference}. Come back for the next challenge.</p>:<button className="btn btn-dark trivia-submit" disabled={!selected||action.busy||!enabled} onClick={answer}>{action.busy?'Submitting…':'Submit answer'}</button>}</>}</>}
 <Feedback action={action}/></article>;
}
function HistoryRow({row,bank}){const [open,setOpen]=useState(false);const custom=useDocument(['triviaOverrides',row.id],open&&!row.questionKey.startsWith('bank:'));const q=questionByKey(row.questionKey,bank,custom.data);
 return <details className="life-record life-block life-poll" onToggle={e=>setOpen(e.currentTarget.open)}><summary><strong>{q?.question||(row.questionKey.startsWith('bank:')?'Bible challenge':'Custom challenge')}</strong><small>{timeLabel(row.startMs)} · {totalAnswers(row.counts)} participants</small></summary>{open&&(custom.error?<p className="field-error">{custom.error}</p>:custom.loading?<p>Loading question…</p>:<ResultBars question={q} counts={row.counts}/>)}</details>;
}
const blank=()=>({question:'',options:['','','',''],correct:0,reference:''});
function Customize({user,config,now,bank}){
 const action=useAction(),[editing,setEditing]=useState(null),[draft,setDraft]=useState(blank),[showArchived,setShowArchived]=useState(false),[search,setSearch]=useState(''),[showSchedule,setShowSchedule]=useState(false);
 const drafts=useList(()=>query(collection(db,'triviaQuestions'),orderBy('createdAt','desc'),limit(100)),user.uid+'-trivia-drafts');
 const current=triviaRound(config,now),next=nextRound(config,now);
 const currentOverride=useDocument(['triviaOverrides',current.id]),nextOverride=useDocument(['triviaOverrides',next.id]);
 const currentResult=useDocument(['triviaRounds',current.id]);
 const scheduleQuestion=(q,round)=>{if(!confirm('Use this custom question for '+timeLabel(round.startMs)+'? Existing answers cannot be replaced.'))return;return action.run(async()=>{
  const data=validQuestion(q),ref=doc(db,'triviaOverrides',round.id),rr=doc(db,'triviaRounds',round.id),cr=doc(db,'triviaSettings','main');
  await runTransaction(db,async tx=>{const [live,res]=await Promise.all([tx.get(cr),tx.get(rr)]);const scheduled=triviaRound(live.data(),round.startMs);if(scheduled.id!==round.id||scheduled.endMs!==round.endMs||Date.now()>=round.endMs)throw Error('The schedule changed. Choose the current or next round again.');if(res.exists())throw Error('Members have already answered this round. Schedule the next one instead.');tx.set(ref,{...data,startMs:round.startMs,endMs:round.endMs,revision:crypto.randomUUID(),updatedAt:serverTimestamp(),createdBy:user.uid});});
 },'Custom question scheduled.');};
 async function save(e){e.preventDefault();const ok=await action.run(async()=>{const data=validQuestion(draft);if(editing)await updateDoc(doc(db,'triviaQuestions',editing),data);else await addDoc(collection(db,'triviaQuestions'),{...data,active:true,createdAt:serverTimestamp()});},editing?'Question updated.':'Custom question saved. Expand it below to publish or schedule.');if(ok){setEditing(null);setDraft(blank());}}
 function select(q){setEditing(q.id);setDraft(validQuestion(q));requestAnimationFrame(()=>document.getElementById('trivia-draft-form')?.scrollIntoView({block:'start'}));}
 const cancelOverride=(r)=>{if(confirm('Remove this custom question and use the automatic question instead?'))action.run(()=>deleteDoc(doc(db,'triviaOverrides',r.id)),'Automatic question restored.');};
 const list=drafts.rows.filter(q=>(q.active||showArchived)&&(!search||[q.question,q.reference].some(x=>String(x).toLowerCase().includes(search.toLowerCase()))));
 return <section className="admin-panel"><div className="dashboard-card-heading"><h3>Custom questions</h3><button className="text-link" onClick={()=>setShowSchedule(v=>!v)}>{showSchedule?'Hide schedule':'View schedule'}</button></div>
 {showSchedule&&<div className="life-record life-block">{[[current,currentOverride,'Current round'],[next,nextOverride,'Next round']].map(([r,o,label])=><div className="overview-food" key={r.id}><span><b>{label} · {timeLabel(r.startMs)}</b><small>{o.loading?'Loading…':o.error?'Unable to load':o.data?.question||questionFor(r,bank,null)?.question||'Automatic question'}</small>{o.data&&<span className="stock-tag warn">Custom override</span>}</span>{o.data&&<button className="btn secondary-btn btn-small" disabled={action.busy||r.id===current.id&&!!currentResult.data} onClick={()=>cancelOverride(r)}>Remove</button>}</div>)}</div>}
 <form id="trivia-draft-form" className="stack-form" onSubmit={save}><h4>{editing?'Edit custom question':'Create a custom question'}</h4><label>Question<input required maxLength={180} value={draft.question} onChange={e=>setDraft(v=>({...v,question:e.target.value}))}/></label>{draft.options.map((o,i)=><label key={i}>Answer {i+1}<input required maxLength={100} value={o} onChange={e=>setDraft(v=>({...v,options:v.options.map((x,j)=>j===i?e.target.value:x)}))}/></label>)}<label>Correct answer<select value={draft.correct} onChange={e=>setDraft(v=>({...v,correct:Number(e.target.value)}))}>{draft.options.map((o,i)=><option key={i} value={i}>{i+1}. {o||'Answer '+(i+1)}</option>)}</select></label><label>Bible reference<input required maxLength={120} value={draft.reference} onChange={e=>setDraft(v=>({...v,reference:e.target.value}))}/></label><div className="editor-actions"><button className="btn btn-dark" disabled={action.busy}>Save custom question</button>{editing&&<button type="button" className="btn secondary-btn" onClick={()=>{setEditing(null);setDraft(blank());}}>Cancel edit</button>}</div></form>
 <Feedback action={action}/><label>Search custom questions<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Question or Bible reference"/></label><label className="calendar-checkbox"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/> Include archived drafts</label><ReadStatus data={drafts}/>
 {list.map(q=><details className="life-record life-block life-poll" key={q.id}><summary><strong>{q.question}</strong><small>{q.reference}{q.active?'':' · Archived'}</small></summary><ul>{q.options.map((o,i)=><li key={i}>{o}{i===q.correct?' ✓ Correct':''}</li>)}</ul><div className="editor-actions">{q.active&&<><button className="btn btn-dark" disabled={action.busy||currentResult.loading||!!currentResult.error||!!currentResult.data} onClick={()=>scheduleQuestion(q,current)}>Publish current round</button><button className="btn secondary-btn" disabled={action.busy} onClick={()=>scheduleQuestion(q,next)}>Schedule next round</button><button className="btn secondary-btn" disabled={action.busy} onClick={()=>select(q)}>Edit</button></>}<button className="btn secondary-btn" disabled={action.busy} onClick={()=>action.run(()=>updateDoc(doc(db,'triviaQuestions',q.id),{active:!q.active}),q.active?'Draft archived. Scheduled copies are unchanged.':'Draft restored.')}>{q.active?'Archive':'Restore'}</button></div>{currentResult.data&&q.active&&<small className="muted">Current challenge has answers; schedule a future round instead.</small>}</details>)}
 {!drafts.loading&&!list.length&&<p className="muted">No matching custom questions. Automatic Bible trivia needs no setup.</p>}</section>;
}
function TriviaAdmin({user,config,now,bank,enabled}){
 const action=useAction(),current=segmentAt(config,now),pending=config?.next&&config.next.startMs>now?config.next:null,[mode,setMode]=useState(pending?.mode||current.mode),[history,setHistory]=useState(false);
 const rounds=useList(()=>query(collection(db,'triviaRounds'),orderBy('startMs','desc'),limit(60)),user.uid+'-trivia-history',history);
 useEffect(()=>setMode(pending?.mode||current.mode),[pending?.mode,current.mode]);
 const save=()=>action.run(async()=>{await runTransaction(db,async tx=>{const ref=doc(db,'triviaSettings','main'),snap=await tx.get(ref),planned=planCadence(snap.data(),Date.now(),mode);const existingNext=nextRound(snap.data(),Date.now()),newNext=nextRound(planned,Date.now());const scheduled=await tx.get(doc(db,'triviaOverrides',existingNext.id));if(scheduled.exists()&&(existingNext.id!==newNext.id||existingNext.endMs!==newNext.endMs))throw Error('Remove the next scheduled custom question before changing the frequency.');tx.set(ref,{...planned,updatedAt:serverTimestamp()});});},'Frequency saved. Changes take effect at the next daily boundary.');
 return <><section className="admin-panel"><h3><BookOpen size={20}/> Automatic Bible trivia</h3><p><b>750 questions</b> · {enabled?'Member trivia is on':'Member trivia is off'} · {current.mode==='twice'?'Every 12 hours':'Daily'}</p><p className="muted">The built-in bank rotates without repeats until all questions have been used. Custom questions replace the automatic question for that round. Turn member trivia on or off using the Church Life feature settings above.</p><label>Frequency<select value={mode} onChange={e=>setMode(e.target.value)}><option value="daily">One challenge each day</option><option value="twice">One challenge every 12 hours</option></select></label><button className="btn btn-dark" disabled={action.busy} onClick={save}>Save frequency</button>{pending&&<p className="muted">Scheduled: {pending.mode==='twice'?'Every 12 hours':'Daily'} from {timeLabel(pending.startMs)}.</p>}<Feedback action={action}/><small>Daily resets at 6:00 UTC (midnight Central Standard Time or 1 AM Central Daylight Time). The second daily round begins 12 hours later.</small></section>
 <RoundView user={user} bank={bank} round={triviaRound(config,now)} manage enabled={enabled}/>
 <RoundView user={user} bank={bank} round={triviaRound(config,triviaRound(config,now).startMs-1)} previous manage/>
 <Customize user={user} bank={bank} config={config} now={now}/>
 <section className="admin-panel"><button className="btn secondary-btn" onClick={()=>setHistory(v=>!v)}>{history?'Hide':'Show'} recent completed challenge results</button>{history&&<><p className="muted">The most recent 60 rounds with submitted answers. Ended rounds are archived automatically.</p><ReadStatus data={rounds}/>{rounds.rows.filter(r=>r.endMs<=now).map(r=><HistoryRow key={r.id} bank={bank} row={r}/>)}{!rounds.loading&&!rounds.rows.some(r=>r.endMs<=now)&&<p>No completed rounds with answers yet.</p>}</>}</section></>;
}
export function AutomaticTrivia({user,manage,now,enabled=true}){
 const cfg=useDocument(['triviaSettings','main']),{bank,error,retry}=useBank();
 if(error)return <section className="admin-panel"><p className="field-error">{error}</p><button className="btn secondary-btn" onClick={retry}>Retry</button></section>;
 if(cfg.error)return <section className="admin-panel"><p className="field-error">Unable to load trivia settings: {cfg.error}</p></section>;
 if(cfg.loading||!bank)return <section className="admin-panel"><p>Loading Bible trivia…</p></section>;
 const config=cfg.data,round=triviaRound(config,now),last=triviaRound(config,round.startMs-1);
 return manage?<TriviaAdmin user={user} config={config} now={now} bank={bank} enabled={enabled}/>:<section className="admin-panel"><h2>Daily Bible challenge</h2><p className="muted">Choose one answer. Everyone gets the same challenge, and only shared totals appear after the round ends.</p><RoundView key={round.id} user={user} round={round} bank={bank} enabled={enabled}/><RoundView key={last.id+'-previous'} user={user} round={last} bank={bank} previous/></section>;
}
