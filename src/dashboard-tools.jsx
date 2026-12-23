import React,{useEffect,useMemo,useState,useRef} from 'react';
import {useFeatures} from './feature-tools';
import {pageEnabled,responsibilityEnabled} from './features';
import {Bell,CalendarDays,MessageCircle,UserRound,Users,Heart,HandHeart,Package,Apple,Baby,Megaphone,Lock,Settings,ArrowRight,BookOpen,Clock,ChevronDown,Home,Menu} from 'lucide-react';
import {collection,doc,onSnapshot,query,where,orderBy,limit,setDoc,deleteDoc,serverTimestamp,Timestamp,getDoc} from 'firebase/firestore';
import { db } from './firebase';
import {useList,useMyPledges,useUpcomingNeeds} from './ministry-tools';
import {formatDate,formatTime,churchToday} from './schedule';
import {eventTime} from './calendar';
import {partyBreakdown,rsvpLabel} from './rsvp';
import {activeSignup,STATUS_LABELS,allowedVolunteerStatus,millis} from './volunteer';
import {changeSignup} from './volunteer-tools';
import {dashboardEvents,eventCommitments,responsibilityLinks,seenStamp,microStamp,recentIncoming,dueLabel} from './dashboard';
import {positionsFor,POSITIONS,childScope,hasPermission} from './permissions';
import {scriptureAt} from './scripture';
import {needActive} from './ministry';
import {ChurchLifeSummary} from './engagement-tools';
import {WaysToHelp} from './overview-tools';
import {FellowshipCommitments} from './fellowship-tools';
const ICONS={users:Users,megaphone:Megaphone,calendar:CalendarDays,hand:HandHeart,children:Baby,pantry:Package,snacks:Apple,settings:Settings,lock:Lock};
const mapRows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
function useRsvps(user,events,references){
 const ids=new Set(references.map(e=>e.eventId+'_'+e.date));
 const targets=events.filter(e=>e.rsvpEnabled&&!e.specialHours&&ids.has(e.key)).slice(0,250),key=targets.map(e=>e.key).join('|');
 const [state,setState]=useState({key:'',responses:{},error:'',pending:true});
 useEffect(()=>{let live=true,loaded=0;const responses={};let error='';setState({key,responses:{},error:'',pending:targets.length>0});const initial=new Set();
 const update=(e,value,failed)=>{if(!live)return;if(value)responses[e.key]=value;else delete responses[e.key];if(failed)error='Some RSVP responses could not be loaded.';initial.add(e.key);setState({key,responses:{...responses},error,pending:initial.size<targets.length});};
 const stops=targets.map(e=>onSnapshot(doc(db,'events',e.id,'occurrences',e.date,'rsvps',user.uid),s=>update(e,s.exists()?s.data():null),()=>update(e,null,true)));
 return()=>{live=false;stops.forEach(f=>f());};},[key,user.uid]);
 return state.key===key?state:{responses:{},error:'',pending:true};
}
function useSocialActivity(user,features){
 const from=useList(()=>query(collection(db,'friendships'),where('fromUid','==',user.uid),limit(80)),user.uid+'-from',features.messaging);
 const to=useList(()=>query(collection(db,'friendships'),where('toUid','==',user.uid),limit(80)),user.uid+'-to',features.messaging);
 const own=useList(()=>query(collection(db,'posts'),where('createdBy','==',user.uid),limit(40)),user.uid+'-own-posts',features.community);
 const friends=(features.messaging?[...from.rows,...to.rows]:[]).filter(f=>f.status==='accepted').slice(0,40);
 const posts=(features.community?[...own.rows]:[]).sort((a,b)=>microStamp(b.createdAt)-microStamp(a.createdAt)).slice(0,12);
 const [messages,setMessages]=useState({}),[comments,setComments]=useState({}),[reactions,setReactions]=useState({}),[err,setErr]=useState(false);
 const friendKey=friends.map(f=>f.id).sort().join('|'),postKey=posts.map(p=>p.id).sort().join('|');
 useEffect(()=>{let live=true;setMessages({});const stops=friends.map(f=>onSnapshot(query(collection(db,'friendships',f.id,'messages'),orderBy('createdAt','desc'),limit(1)),s=>{if(live)setMessages(v=>({...v,[f.id]:s.docs[0]?.data()||null}));},()=>{if(live)setErr(true);}));return()=>{live=false;stops.forEach(f=>f());};},[friendKey,user.uid]);
 useEffect(()=>{let live=true;setComments({});setReactions({});const stops=posts.flatMap(p=>[onSnapshot(query(collection(db,'posts',p.id,'comments'),orderBy('createdAt','desc'),limit(30)),s=>{if(live)setComments(v=>({...v,[p.id]:mapRows(s)}));},()=>{if(live)setErr(true);}),onSnapshot(query(collection(db,'posts',p.id,'reactions'),limit(40)),s=>{if(live)setReactions(v=>({...v,[p.id]:mapRows(s)}));},()=>{if(live)setErr(true);})]);return()=>{live=false;stops.forEach(f=>f());};},[postKey,user.uid]);
 const unread=friends.filter(f=>recentIncoming(messages[f.id],user.uid,seenStamp('chat',user.uid,f.id))).length;
 const commentCount=posts.reduce((sum,p)=>sum+(comments[p.id]||[]).filter(c=>c.createdBy!==user.uid&&microStamp(c.createdAt)>seenStamp('comments',user.uid,p.id)).length,0);
 const reactionCount=posts.reduce((sum,p)=>sum+(reactions[p.id]||[]).filter(r=>r.id!==user.uid&&microStamp(r.updatedAt)>seenStamp('reactions',user.uid,p.id)).length,0);
 return {unread,commentCount,reactionCount,requests:to.rows.filter(f=>f.status==='pending').length,error:err||from.error||to.error||own.error};
}
function DashboardCard({title,icon:Icon,count,children,action,label}){
 return <section className="dashboard-card"><div className="dashboard-card-heading"><h2><Icon size={22}/>{title}</h2>{count!==undefined&&<span className="dashboard-count">{count}</span>}</div>{children}{action&&<button className="text-link" onClick={action}>{label||'View all'} <ArrowRight size={16}/></button>}</section>;
}
export function Dashboard({lifeSettings,user,profile,events,specialHours,announcements,scripture,now,classes,go,focus}){
 const features=useFeatures();
 const [avatar,setAvatar]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(''),[showAll,setShowAll]=useState(false);
 useEffect(()=>{setAvatar('');return onSnapshot(doc(db,'socialProfiles',user.uid),s=>setAvatar(s.exists()?s.data().avatar||'':''),()=>{});},[user.uid]);
 useEffect(()=>{if(focus==='alerts')document.getElementById('dashboard-alerts')?.scrollIntoView({behavior:'smooth',block:'start'});},[focus]);
 const today=churchToday(new Date(now)),all=useMemo(()=>features.calendar?dashboardEvents(events,specialHours,today,now):[],[events,specialHours,today,now,features.calendar]);
 const bookmarks=useList(()=>query(collection(db,'users',user.uid,'savedEvents'),where('date','>=',today),orderBy('date'),limit(250)),user.uid+'-bookmarks-'+today,features.calendar);
 const refs=useList(()=>query(collection(db,'users',user.uid,'rsvpRefs'),where('date','>=',today),orderBy('date'),limit(500)),user.uid+'-rsvp-refs-'+today,features.calendar);
 const rsvps=useRsvps(user,all,[...refs.rows,...bookmarks.rows]);
 const commitments=eventCommitments(all,rsvps.responses,bookmarks.rows);
 const [migration,setMigration]=useState(''),[scan,setScan]=useState(0);const completedScan=useRef(0);
 const candidates=all.filter(e=>e.rsvpEnabled&&!e.specialHours&&!e.cancelled);
 const candidateKey=candidates.map(e=>e.key).join('|');
 useEffect(()=>{if(!candidates.length||refs.loading||refs.error)return;let active=true;const key='littlezbc-rsvp-index-v2:'+user.uid;let previous=false;try{previous=localStorage.getItem(key)==='done';}catch{}if(previous&&scan===completedScan.current)return;
  async function migrate(){setMigration('Checking existing RSVPs…');let failed=false;const known=new Set(refs.rows.map(r=>r.eventId+'_'+r.date));const toCheck=candidates.filter(e=>!known.has(e.key)).slice(0,180);
   for(let i=0;i<toCheck.length;i+=15){if(!active)return;await Promise.all(toCheck.slice(i,i+15).map(async e=>{try{const s=await getDoc(doc(db,'events',e.id,'occurrences',e.date,'rsvps',user.uid));if(s.exists()&&['going','maybe'].includes(s.data().status))await setDoc(doc(db,'users',user.uid,'rsvpRefs',e.key),{eventId:e.id,date:e.date,savedAt:serverTimestamp()});}catch{failed=true;}}));}
   if(active){completedScan.current=scan;if(!failed)try{localStorage.setItem(key,'done');}catch{}setMigration(failed?'Some older RSVPs could not be checked. You can retry.':toCheck.length>=180?'Checked the first 180 upcoming RSVP dates.':'');}
  }migrate();return()=>{active=false;};
 },[user.uid,candidateKey,refs.loading,scan]);

 const signups=useList(()=>query(collection(db,'volunteerSignups'),where('uid','==',user.uid),limit(250)),user.uid+'-volunteer',features.volunteer);
 const shifts=useList(()=>query(collection(db,'volunteerShifts'),where('endAt','>=',Timestamp.fromMillis(Date.now())),orderBy('endAt'),limit(150)),user.uid+'-shifts',features.volunteer);
 const pledge=useMyPledges(user,features.refreshments),needs=useUpcomingNeeds(user,features.refreshments);
 const myShift=new Map(signups.rows.filter(activeSignup).map(s=>[s.shiftId,s]));
 const service=shifts.rows.filter(s=>!s.cancelled&&millis(s.endAt)>now&&myShift.has(s.id)).sort((a,b)=>millis(a.startAt)-millis(b.startAt));
 const ownPledges=new Map(pledge.rows.filter(p=>p.quantity>0).map(p=>[p.needId,p]));
 const contributions=needs.rows.filter(n=>ownPledges.has(n.id)&&needActive(n,now));
 const activity=useSocialActivity(user,features),activityCount=activity.unread+activity.requests+activity.commentCount+activity.reactionCount;
 const verse=features.scripture?scriptureAt(scripture,new Date(now)):null,links=responsibilityLinks(profile).filter(l=>responsibilityEnabled(l,features)),titles=positionsFor(profile).map(k=>POSITIONS.find(([id])=>id===k)?.[1]).filter(Boolean);
 const assigned=classes.filter(c=>c.active&&childScope(profile).includes(c.id));
 const headline=profile.firstName||profile.name?.split(' ')[0]||'friend';
 async function status(s,v){setBusy(s.id);setMessage('');try{await changeSignup(s,user,profile,v,false,user.uid,features.notifications);setMessage('Volunteer status saved.');}catch(e){setMessage(e.message);}finally{setBusy('');}}
 const attention=service.filter(s=>myShift.get(s.id)?.status==='signed_up').length;
 const errors=[refs.error,rsvps.error,bookmarks.error,signups.error,shifts.error,pledge.error,needs.error].filter(Boolean);
 return <div className="member-dashboard"><section className="dashboard-welcome"><button className="dashboard-avatar" aria-label="My profile" onClick={()=>go('profile')}>{avatar?<img src={avatar} alt="Your profile photo"/>:<UserRound size={36}/>}</button><div><span className="eyebrow">MY CHURCH</span><h1>Welcome, {headline}!</h1><p>{formatDate(today)} · Zephyr Baptist Church</p></div><button className="dashboard-bell" aria-label={'Church alerts: '+activityCount} onClick={()=>document.getElementById('dashboard-alerts')?.scrollIntoView({behavior:'smooth'})}><Bell size={25}/>{activityCount>0&&<span>{activityCount}</span>}</button></section>
 <section className="dashboard-alerts" id="dashboard-alerts"><div><h2><Bell size={19}/> Church updates</h2><p>{activityCount?'You have new community activity.':attention?'You have a volunteer commitment to confirm.':announcements.length&&features.announcements?'See the latest news from your church.':'You’re up to date.'}</p>{activity.error&&<small>Some activity could not be checked.</small>}</div><div className="activity-links">{features.messaging&&<button onClick={()=>go('community',{section:'inbox'})}><MessageCircle size={16}/> {activity.unread||0} unread conversations <ArrowRight size={14}/></button>}{features.announcements&&announcements.length>0&&<button onClick={()=>go('announcements')}><Megaphone size={16}/> Read church news <ArrowRight size={14}/></button>}{features.messaging&&activity.requests>0&&<button onClick={()=>go('community',{section:'friends'})}>{activity.requests} friend requests <ArrowRight size={14}/></button>}{features.community&&(activity.commentCount>0||activity.reactionCount>0)&&<button onClick={()=>go('community',{section:'profile'})}>{activity.commentCount} new comments · {activity.reactionCount} reactions <ArrowRight size={14}/></button>}</div>{attention>0&&<p className="dashboard-attention">{attention} volunteer commitment{attention===1?' needs':'s need'} confirmation.</p>}</section>

 {links.length>0&&<section className="dashboard-responsibilities"><div className="dashboard-card-heading"><h2><Settings size={22}/> My responsibilities</h2></div>{(titles.length||hasPermission(profile,'memberApprove'))&&<p className="responsibility-labels">{[...(profile.role==='admin'||profile.role==='owner'?['Administrator']:[]),...titles].join(' · ')}{assigned.length?' · '+assigned.map(c=>c.name).join(', '):''}</p>}<div className="dashboard-shortcuts">{links.map(([label,page,section,icon])=>{const Icon=ICONS[icon]||Settings;return <button className="dashboard-shortcut" key={label} onClick={()=>go(page,{section})}><Icon size={22}/><span>{label}</span><ArrowRight size={15}/></button>})}</div><p className="muted">Only your assigned tools appear here. Confidential requests open on the separate protected Prayer page.</p></section>}
 {(features.volunteer||features.fellowship||features.help)&&<WaysToHelp user={user} events={events} now={now} shifts={shifts.rows} shiftError={shifts.error} shiftLoading={shifts.loading} needs={needs.rows} needError={needs.error} needLoading={needs.loading} go={go}/>}
 {verse&&<section className="dashboard-scripture"><span className="eyebrow"><BookOpen size={16}/> TODAY'S SCRIPTURE</span><blockquote>“{verse.text}”</blockquote><small>{verse.reference}{verse.custom?'':' · KJV'}</small></section>}
 {message&&<p className="account-action-status" role="status">{message}</p>}{errors.length>0&&<p className="field-error" role="alert">Some commitments could not be loaded: {errors[0]}</p>}
 <div className="dashboard-columns">{features.volunteer&&<DashboardCard title="My volunteer commitments" icon={HandHeart} count={service.length+contributions.length} action={()=>go('volunteers',{section:'mine'})} label="My volunteer opportunities">{signups.loading||shifts.loading?<p className="muted">Loading commitments…</p>:service.length+contributions.length===0?<p className="muted">No upcoming commitments. Find a way to serve when you can.</p>:null}{service.slice(0,showAll?100:4).map(s=>{const signup=myShift.get(s.id);return <div className="dashboard-list-row" key={s.id}><div className="dashboard-row-title"><b>{s.title}</b><span className={'volunteer-status '+signup.status}>{STATUS_LABELS[signup.status]}</span></div><small>{formatDate(s.date)} · {formatTime(s.start)}</small><div className="dashboard-inline-actions">{['confirmed','running_late','on_my_way','here','cannot_attend'].filter(v=>allowedVolunteerStatus(signup,v,s.startAt,now)).map(v=><button key={v} className={'btn btn-small '+(v==='confirmed'?'btn-dark':'secondary-btn')} disabled={!!busy} onClick={()=>status(s,v)}>{STATUS_LABELS[v]}</button>)}</div></div>})}{contributions.slice(0,showAll?100:4).map(n=><div className="dashboard-list-row" key={n.id}><b>{n.title} · {ownPledges.get(n.id).quantity} {n.unit}</b><small>{n.className} · {formatDate(n.date)} · {formatTime(n.time)}</small><span className="stock-tag warn">{dueLabel(n.dueAt,now)||'Pledged'}</span></div>)}{service.length+contributions.length>4&&!showAll&&<button className="text-link" onClick={()=>setShowAll(true)}>Show more</button>}</DashboardCard>}
 {features.calendar&&<DashboardCard title="My upcoming events" icon={CalendarDays} count={commitments.length} action={()=>go('events')} label="Browse church calendar">{rsvps.pending||bookmarks.loading||refs.loading?<p className="muted">Checking your upcoming RSVPs…</p>:!commitments.length?<p className="muted">RSVP or save a church event to see it here.</p>:null}{commitments.slice(0,showAll?100:5).map(e=>{const p=partyBreakdown(e.rsvp);return <button className="dashboard-event-link dashboard-list-row" key={e.key} onClick={()=>go('events',e)}><div className="dashboard-row-title"><b>{e.title}</b><span className={'stock-tag '+(e.cancelled?'danger':e.rsvp?.status==='going'?'good':'warn')}>{e.cancelled?'Cancelled':e.rsvp?rsvpLabel(e.rsvp.status):'Saved'}</span></div><small>{formatDate(e.date)} · {eventTime(e)}</small>{p.total>0&&<small>{p.unknown?p.total+' people':p.adults+' adults · '+p.children+' children'}</small>}<span className="text-link">Event details <ArrowRight size={15}/></span></button>})}{commitments.length>5&&!showAll&&<button className="text-link" onClick={()=>setShowAll(true)}>Show more</button>}{migration&&<p role="status" className="muted">{migration}</p>}{!migration.startsWith('Checking')&&<button className="text-link" onClick={()=>setScan(v=>v+1)}>Check older RSVPs</button>}</DashboardCard>}</div>
 {features.announcements&&announcements.length>0&&<DashboardCard title="Church news" icon={Megaphone} action={()=>go('announcements')} label="Read all church announcements">{announcements.slice(0,3).map(a=><div className="dashboard-list-row" key={a.id}><button className="text-link" onClick={()=>go('announcements',{item:a.id})}>{a.title} <ArrowRight size={16}/></button><p className="dashboard-news">{a.body}</p></div>)}</DashboardCard>}
 <ChurchLifeSummary user={user} now={now} go={go} settings={lifeSettings}/>{features.fellowship&&<FellowshipCommitments user={user} events={events} now={now} go={go}/>}<section><div className="dashboard-card-heading"><h2>Quick access</h2></div><div className="dashboard-shortcuts">{[['Church news','announcements',Megaphone],['Community','community',MessageCircle],['Prayer','prayer',Heart],['Calendar','events',CalendarDays],['Volunteer','volunteers',HandHeart],['Fellowship','fellowship',Apple],['Helping Hands','help',Users],['My profile','profile',UserRound],['Children','children',Baby]].filter(([,page])=>pageEnabled(page,features)).map(([label,page,Icon])=><button className="dashboard-shortcut" key={page} onClick={()=>go(page,{section:page==='children'?'roster':''})}><Icon size={22}/><span>{label}</span><ArrowRight size={15}/></button>)}</div></section></div>;
}
export function MobileMemberNav({active,go,onMore}){const features=useFeatures();const tabs=[['dashboard','My Church',Home],...(features.calendar?[['events','Events',CalendarDays]]:[]),...(features.prayer?[['prayer','Prayer',Heart]]:pageEnabled('community',features)?[['community','Community',MessageCircle]]:[]),['alerts','Alerts',Bell],['more','More',Menu]];return <nav className="member-bottom-nav" aria-label="Member navigation" style={{gridTemplateColumns:'repeat('+tabs.length+',minmax(0,1fr))'}}>{tabs.map(([page,label,Icon])=><button key={page} className={active===page?'active':''} aria-current={active===page?'page':undefined} onClick={()=>page==='more'?onMore():page==='alerts'?go('dashboard',{section:'alerts'}):go(page)}><Icon size={22}/><span>{label}</span></button>)}</nav>;}
