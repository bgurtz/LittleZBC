import {PublishedVideo,VideoEditor} from './video-tools';
import {specialEnded} from './lifecycle';
import React, { useEffect,useRef,useState } from 'react';
import { CalendarDays, Check, ChevronDown, Search, Users, Plus, Pencil, Trash2, X, KeyRound, ShieldCheck } from 'lucide-react';
import { ProfileEditor } from './profile-tools';
import { NotifyChoice } from './notification-tools';
import { resetEmail } from './account';
import {POSITIONS,PERMISSION_GROUPS,isFullAdmin,hasPermission,positionsFor,childScope,accessPayload,canManageAccount,canEditMemberContact} from './permissions';
import { careRole, canChangeCareRole } from './prayer';
import { churchToday, filterMembers, formatDate, formatTime, memberRole, sortHours, upcomingHours, validateHours } from './schedule';

const statusLabel={approved:'Approved',pending:'Pending approval',suspended:'Suspended',deleting:'Deletion pending',deleted:'Deleted'};
function AccessEditor({member,classes,onSave}){
 const [role,setRole]=useState(member.role),[positions,setPositions]=useState(()=>positionsFor(member)),[permissions,setPermissions]=useState(()=>({...member.permissions})),[classIds,setClassIds]=useState(()=>childScope(member)),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{setRole(member.role);setPositions(positionsFor(member));setPermissions({...member.permissions});setClassIds(childScope(member));},[member.role,member.careRole,member.permissions,member.positions,member.classIds]);
 const toggle=(value,checked,set)=>set(old=>checked?[...new Set([...old,value])]:old.filter(v=>v!==value));
 async function save(e){e.preventDefault();if(!window.confirm('Save positions, permissions and class assignments for '+member.name+'? Pastoral designations grant confidential prayer access.'))return;setBusy(true);setMessage('');try{await onSave(member,accessPayload({role,positions,permissions,classIds},member));setMessage('Positions and permissions updated.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 return <details className="permission-editor"><summary><ShieldCheck size={17}/> Positions &amp; permissions <ChevronDown size={17}/></summary><form className="stack-form permission-form" onSubmit={save}><label>Account access<select value={role} disabled={member.role==='owner'||busy} onChange={e=>setRole(e.target.value)}>{member.role==='owner'?<option value="owner">Protected owner</option>:<><option value="member">Member / staff</option><option value="admin">Administrator (full operational access)</option></>}</select></label><fieldset className="permission-group"><legend>Church positions (select all that apply)</legend>{POSITIONS.map(([key,label])=><label className="calendar-checkbox" key={key}><input type="checkbox" checked={positions.includes(key)} onChange={e=>toggle(key,e.target.checked,setPositions)}/>{label}</label>)}<p className="muted">Pastor and Counselor control confidential prayer access. Other positions are titles, not automatic privileges.</p></fieldset>{role==='member'&&positions.some(k=>['teacher','aide'].includes(k))&&<button type="button" className="btn secondary-btn" onClick={()=>setPermissions(old=>({...old,childView:true,childAttendance:true,childCheckin:true,...(positions.includes('teacher')?{childEnroll:true,childEdit:true}:{}),pantryView:true,pantryManage:true,pantryReserve:true,refreshmentManage:true,refreshmentVolunteer:true,pantryReports:true}))}>Apply suggested teacher / aide permissions</button>}{role==='member'?PERMISSION_GROUPS.map(([label,items])=><fieldset className="permission-group" key={label}><legend>{label}</legend>{items.map(([key,text])=><label className="calendar-checkbox" key={key}><input type="checkbox" checked={permissions[key]===true} onChange={e=>setPermissions(old=>({...old,[key]:e.target.checked}))}/>{text}</label>)}</fieldset>):<p className="muted">Administrators retain every operational permission, as requested. Confidential pastor/counselor access still needs a position designation. Stored staff permissions apply if demoted to member.</p>}
 <fieldset className="permission-group"><legend>Assigned children’s classes</legend><p className="muted">Class-scoped permissions apply only to chosen classes. Manage all classes and child records grants church-wide access.</p>{classes.length?classes.map(c=><label className="calendar-checkbox" key={c.id}><input type="checkbox" checked={classIds.includes(c.id)} onChange={e=>toggle(c.id,e.target.checked,setClassIds)}/>{c.name}{!c.active?' (archived)':''}</label>):<p className="muted">Create classes in Children’s ministry first.</p>}</fieldset><p className="muted">Grant only necessary access. Changing roles, suspending accounts, direct password changes and permanent account deletion remain administrator-only.</p><button className="btn btn-dark" disabled={busy}>Save positions &amp; permissions</button>{message&&<p role="status">{message}</p>}</form></details>;
}
function MemberAccountActions({member,actorProfile,currentUserId,saveAccess,resetPassword,changeStatus,accountAction,serverReady,classes}){
 const full=isFullAdmin(actorProfile);
 const canAccess=full&&member.id!==currentUserId&&member.status==='approved'&&['member','admin','owner'].includes(member.role);
 const canManage=canManageAccount(actorProfile,currentUserId,member);
 const canFinish=full&&member.id!==currentUserId&&member.status==='deleting'&&['member','admin'].includes(member.role);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[passwordOpen,setPasswordOpen]=useState(false),[password,setPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState('');
 let validEmail=false;try{resetEmail(member.email);validEmail=true;}catch{}
 async function execute(key,fn){setBusy(key);setError('');setMessage('');try{const result=await fn();setMessage(result||'Saved.');}catch(e){setError(e.message||'Account operation failed.');}finally{setBusy('');}}
 async function sendReset(){if(!validEmail||!window.confirm('Send a password reset link to '+member.email+'? The member chooses their new password.'))return;await execute('reset',async()=>{await resetPassword(member);return 'Reset requested. Ask the member to check their inbox and spam folder.';});}
 async function direct(e){e.preventDefault();if(password.length<12||password!==confirmPassword){setError('Enter matching passwords of at least 12 characters.');return;}if(!window.confirm('Change the sign-in password? The member should change it privately afterward. Never send passwords by email or text.'))return;await execute('password',async()=>{await accountAction({action:'password',uid:member.id,password});setPassword('');setConfirmPassword('');setPasswordOpen(false);return 'Password changed. Ask the member to sign in and change it privately.';});}
 async function toggle(){const next=member.status==='suspended'?'approved':'suspended';if(!window.confirm(next==='approved'?'Reactivate this member’s app access?':'Suspend this member’s app access?'))return;await execute('status',async()=>{await changeStatus(member,next);return next==='approved'?'Member reactivated.':'Member suspended.';});}
 async function deletion(){if(!canFinish&&window.prompt('Permanent deletion locks this account, removes sign-in identity and personal profile when the secure server is configured. Historical church records can remain. Type DELETE to continue.')!=='DELETE')return;if(canFinish&&!window.confirm('Complete permanent deletion of this account?'))return;
  await execute('delete',async()=>{if(!canFinish)await changeStatus(member,'deleting');if(!serverReady)return 'Account locked for deletion. Finish once the secure account service is configured, or remove Authentication in Firebase Console and finish cleanup after hosting.';await accountAction({action:'delete',uid:member.id});return 'Authentication account removed and personal profile cleared.';});
 }
 return <div className="member-account-actions"><span className="role-label">{memberRole(member)}{member.id===currentUserId?' (you)':''}{member.role==='owner'?' · protected':''}{positionsFor(member).length?' · '+positionsFor(member).map(k=>POSITIONS.find(([id])=>id===k)?.[1]).join(', '):''}</span>
 {full&&validEmail&&!['deleted','deleting'].includes(member.status)&&<div className="member-account-buttons"><button type="button" className="btn secondary-btn account-action-btn" disabled={!!busy} onClick={sendReset}><KeyRound size={16}/> {busy==='reset'?'Requesting…':'Send password reset'}</button></div>}
 {canAccess&&<AccessEditor key={member.id} member={member} classes={classes} onSave={saveAccess}/>}
 {canManage&&<details className="permission-editor account-danger"><summary>Account actions <ChevronDown size={16}/></summary><div className="editor-actions">{['approved','suspended'].includes(member.status)&&<button className="btn secondary-btn btn-small" disabled={!!busy} onClick={toggle}>{member.status==='suspended'?'Reactivate account':'Suspend account'}</button>}<button type="button" className="btn secondary-btn btn-small" disabled={!serverReady||!!busy} onClick={()=>setPasswordOpen(v=>!v)}>Change password</button><button className="btn danger-btn btn-small" disabled={!!busy} onClick={deletion}>Delete account</button></div>{!serverReady&&<p className="muted">Direct password changes and final Authentication deletion require the secure account service on hosting. Reset emails and app suspension work locally.</p>}{passwordOpen&&serverReady&&<form className="stack-form" onSubmit={direct}><label>New password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><p className="muted">Prefer a reset email. Direct change requires your administrator sign-in within the past 10 minutes; the new password is not stored in Firestore.</p><button className="btn btn-dark" disabled={!!busy}>Change password</button></form>}</details>}
 {canFinish&&<div className="account-danger"><p className="muted">This member has been locked for deletion. Authentication cleanup must finish.</p><button className="btn danger-btn" disabled={!serverReady||!!busy} onClick={deletion}>Finish permanent deletion</button>{!serverReady&&<p className="muted">Secure account service required (see README).</p>}</div>}
 {error&&<p className="field-error" role="alert">{error}</p>}{message&&<p className="account-action-status" role="status">{message}</p>}</div>;
}
export function MemberManager({members,approveMember,currentUserId,actorProfile,saveProfile,resetPassword,saveAccess,changeStatus,accountAction,serverReady,classes}){
 const [search,setSearch]=useState(''),[status,setStatus]=useState('all'),[selectedId,setSelectedId]=useState(null);
 const selected=members.find(m=>m.id===selectedId),editPanel=useRef(null);
 useEffect(()=>{if(selectedId)editPanel.current?.scrollIntoView({behavior:'smooth',block:'start'});},[selectedId]);
 const canEdit=m=>!['deleted','deleting'].includes(m.status)&&canEditMemberContact(actorProfile,currentUserId,m);
 const filtered=filterMembers(members,search,status),pending=members.filter(m=>m.status==='pending').length;
 return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Users size={21}/> Members &amp; approvals</span><span className="panel-summary">{members.filter(m=>m.status!=='deleted').length} accounts · {pending} pending <ChevronDown size={20}/></span></summary><div className="panel-body"><div className="member-filters"><label className="search-box"><span>Search members</span><div><Search size={17}/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, email, phone or position"/></div></label><label>Account status<select value={status} onChange={e=>setStatus(e.target.value)}>{[['all','Active / pending / suspended'],...Object.entries(statusLabel)].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div><p className="muted">Approved administrators assign multiple church positions, permission checkboxes and classes. No one can change their own privileges or delete the protected owner.</p><p className="muted">Showing {filtered.length} accounts · Administrators first, then surname</p>{selected&&canEdit(selected)&&<section className="member-edit-panel" ref={editPanel}><h4>Edit member profile</h4><ProfileEditor key={selected.id} profile={selected} loginEmail={selected.email} own={selected.id===currentUserId} onSave={payload=>saveProfile(selected.id,payload)} onCancel={()=>setSelectedId(null)}/></section>}
 {filtered.length?<div className="member-scroll">{filtered.map(m=><div className="member-row enhanced-member" key={m.id}><div className="member-identity"><b>{m.name||'Unnamed member'}</b>{m.email&&<small>Sign-in email: {m.email}</small>}{m.phone&&<small>{m.phone}</small>}<span className={'status-tag '+(m.status==='approved'?'status-approved':'status-pending')}>{statusLabel[m.status]||m.status}</span></div><div className="member-controls account-member-controls">{m.status==='pending'&&hasPermission(actorProfile,'memberApprove')&&<button className="btn btn-dark account-action-btn" onClick={()=>approveMember(m)}><Check size={16}/> Approve</button>}{canEdit(m)&&<button className="btn secondary-btn account-action-btn" onClick={()=>setSelectedId(m.id)}><Pencil size={16}/> Edit profile</button>}<MemberAccountActions member={m} actorProfile={actorProfile} currentUserId={currentUserId} saveAccess={saveAccess} resetPassword={resetPassword} changeStatus={changeStatus} accountAction={accountAction} serverReady={serverReady} classes={classes}/></div></div>)}</div>:<p className="muted">No matching accounts.</p>}</div></details>;
}

export function SpecialHoursPublic({ entries, now=Date.now() }) {
  const next = upcomingHours(entries).filter(e=>!specialEnded(e,now));
  if (!next.length) return null;
  return <section className="special-hours-public" aria-label="Special event hours">
    <h4><CalendarDays size={17}/> Special event hours</h4>
    {next.map(e => <article key={e.id}><span className="special-badge">Special event</span><strong>{e.label}</strong><span>{formatDate(e.date)}</span><span>{formatTime(e.start)} – {formatTime(e.end)}</span><PublishedVideo kind="special" id={e.id} videoKey={e.videoKey} link={e.videoLink}/></article>)}
  </section>;
}

const newHours = () => ({date:'',start:'',end:'',label:'',videoLink:'',videoKey:'',videoBlob:null,preserveVideo:false});
export function SpecialHoursEditor({ entries, onChange, pushReady=false,now=Date.now(),videoEnabled=false }) {
  const [draft,setDraft] = useState(newHours);
  const [videoProcessing,setVideoProcessing]=useState(false);
  const [editing,setEditing] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const today = churchToday();
  const ordered = sortHours(entries).filter(e=>!specialEnded(e,now));
  const reset = () => {setDraft(newHours());setEditing(null);setError('');};
  const field = (name,value) => setDraft(prev => ({...prev,[name]:value}));
  async function submit(e) {
    e.preventDefault();if(videoProcessing)return;if(draft.videoPending){setError('Compress or discard the selected video before saving.');return;}
    const {videoPending,...rest}=draft;const values = {...rest,label:draft.label.trim() || 'Special event'};
    const issue = validateHours(values);
    if(issue) {setError(issue);return;}
    if(specialEnded(values,now)){setError('Choose a special event that has not ended.');return;}
    const notify=pushReady&&new FormData(e.currentTarget).has('notifyMembers');
    setError('');setBusy(true);
    try {
      const id = editing || crypto.randomUUID();
      await onChange({kind:editing?'edit':'add',entry:{...values,id}},notify);
      reset();
    } catch(e) {setError(e.message || 'Could not save special hours.');} finally {setBusy(false);}
  }
  async function remove(entry) {
    if(!window.confirm(`Remove special hours for "${entry.label}"?`)) return;
    setError('');setBusy(true);
    try {await onChange({kind:'remove',entry},pushReady&&window.confirm('Notify members that these special hours were removed?'));if(editing===entry.id)reset();}
    catch(e){setError(e.message || 'Could not remove special hours.');}
    finally{setBusy(false);}
  }
  return <section className="special-hours-editor">
    <h3><CalendarDays size={19}/> Special event hours</h3>
    <p className="muted">Add one-time opening hours on any date, without changing the regular weekly schedule. Upcoming entries appear on Home and About. Times are Central time.</p>
    <form className="stack-form event-hours-form" onSubmit={submit}>
      <div className="special-hour-fields">
        <label>Event date<input type="date" required value={draft.date} onChange={e=>field('date',e.target.value)} /></label>
        <label>Starts<input type="time" required value={draft.start} onChange={e=>field('start',e.target.value)}/></label>
        <label>Ends<input type="time" required value={draft.end} onChange={e=>field('end',e.target.value)}/></label>
      </div>
      <label>Event label<input value={draft.label} maxLength={100} onChange={e=>field('label',e.target.value)} placeholder="e.g. Easter week service, special event"/></label>
      <VideoEditor key={editing||'new'} value={draft} onChange={patch=>setDraft(d=>({...d,...patch}))} kind="special" enabled={videoEnabled} disabled={busy} processing={videoProcessing} onProcessing={setVideoProcessing}/><NotifyChoice ready={pushReady} disabled={busy||videoProcessing} label="Notify members about these special hours"/>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="editor-actions"><button disabled={busy||videoProcessing} className="btn btn-dark" type="submit">{editing?<Pencil size={15}/>:<Plus size={15}/>} {busy?'Saving…':editing?'Save changes':'Add special hours'}</button>{editing && <button disabled={busy} className="btn secondary-btn" type="button" onClick={reset}><X size={15}/> Cancel edit</button>}</div>
    </form>
    <div className="special-hours-list"><h4>Active special events</h4><p className="muted">Completed events appear in Archives.</p>
      {ordered.length?ordered.map(entry=><article className="schedule-row published-item" key={entry.id}>
        <div><span className="special-badge">{entry.date<today?'Past event':'Special event'}</span><b>{entry.label}</b><small>{formatDate(entry.date)} · {formatTime(entry.start)} – {formatTime(entry.end)}</small></div>
        <div className="editor-actions"><button className="btn secondary-btn btn-small" disabled={busy||videoProcessing} type="button" onClick={()=>{setDraft({date:entry.date,start:entry.start,end:entry.end,label:entry.label,videoLink:entry.videoLink||'',videoKey:entry.videoKey||'',videoBlob:null,preserveVideo:entry.preserveVideo===true});setEditing(entry.id);setError('');}}><Pencil size={14}/> Edit</button><button className="btn danger-btn btn-small" disabled={busy||videoProcessing} type="button" onClick={()=>remove(entry)}><Trash2 size={14}/> Remove</button></div>
      </article>):<p className="muted">No special event hours have been added.</p>}
    </div>
  </section>;
}
