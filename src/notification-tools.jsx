import {notificationEnabled} from './features';
import {useFeatures} from './feature-tools';
import React,{useEffect,useRef,useState} from 'react';
import {Bell,BellOff,Send} from 'lucide-react';
import {VAPID_KEY,DEFAULT_PREFERENCES,PUSH_CATEGORIES,readDevice,registerDevice,unregisterDevice,foregroundMessages,getSenderStatus,sendChurchPush} from './push-client';

export function useNotificationDevice(user,approved,onNotice,admin=false){
  const [record,setRecord]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const noticeRef=useRef(onNotice);noticeRef.current=onNotice;
  const uid=user?.uid||'';
  useEffect(()=>{
    let alive=true,stop=()=>{};
    const saved=readDevice();
    setRecord(approved&&saved?.uid===uid?saved:null);setError('');
    if(!uid||!approved||!VAPID_KEY)return;
    if(saved?.uid===uid){
      registerDevice(uid,{...saved.preferences,volunteerAdmin:admin&&saved.preferences.volunteerAdmin===true}).then(next=>{if(alive)setRecord(next);}).catch(e=>{if(alive)setError(e.message);});
    }
    foregroundMessages(data=>{if(alive&&readDevice()?.uid===uid)noticeRef.current?.((data.title||'Church update')+' — '+(data.body||''));}).then(fn=>{if(alive)stop=fn;else fn();}).catch(()=>{});
    return()=>{alive=false;stop();};
  },[uid,approved,admin]);
  async function enable(prefs){
    setBusy(true);setError('');
    try{const next=await registerDevice(uid,prefs,{ask:true});setRecord(next);}
    catch(e){setError(e.message||'Could not enable notifications.');}
    finally{setBusy(false);}
  }
  async function disable(){
    setBusy(true);setError('');
    try{await unregisterDevice(uid);setRecord(null);}
    catch(e){setError(e.message);throw e;}
    finally{setBusy(false);}
  }
  return {record:record?.uid===uid?record:null,error,busy,enable,disable};
}
export function NotificationSettings({device,admin=false}){
 const features=useFeatures();
  const [prefs,setPrefs]=useState(device.record?{...DEFAULT_PREFERENCES,volunteer:false,message:false,community:false,help:false,...device.record.preferences}:DEFAULT_PREFERENCES);
  useEffect(()=>{if(device.record)setPrefs({...DEFAULT_PREFERENCES,volunteer:false,message:false,community:false,help:false,...device.record.preferences});},[device.record]);
  return <section className="admin-panel notification-settings"><h3><Bell size={20}/> Phone notifications</h3><p className="muted">Choose the church updates you want on this device. On iPhone/iPad add LittleZBC to your Home Screen, open it there, then enable notifications. On supported Android and desktop browsers you can enable them directly.</p>
    {!VAPID_KEY&&<p className="setup-note">Notifications are not configured yet. The church administrator will enable them when hosting is ready.</p>}
    <fieldset className="notification-prefs" disabled={!VAPID_KEY||device.busy}><legend>Notification preferences</legend>{PUSH_CATEGORIES.filter(([key])=>(key!=='volunteerAdmin'||admin)&&notificationEnabled(key,features)).map(([key,label])=><label className="calendar-checkbox" key={key}><input type="checkbox" checked={prefs[key]} onChange={e=>setPrefs(old=>({...old,[key]:e.target.checked}))}/>{label}</label>)}</fieldset>
    {device.error&&<p className="field-error" role="alert">{device.error}</p>}
    <div className="editor-actions"><button type="button" className="btn btn-dark" disabled={!VAPID_KEY||device.busy} onClick={()=>device.enable({...prefs,volunteerAdmin:admin&&prefs.volunteerAdmin===true})}><Bell size={18}/> {device.busy?'Please wait…':device.record?'Save preferences':'Enable notifications'}</button>{device.record&&<button type="button" className="btn secondary-btn" disabled={device.busy} onClick={()=>device.disable().catch(()=>{})}><BellOff size={16}/> Disable on this device</button>}</div>
    {device.record&&!device.error&&<p className="account-action-status" role="status">This device is registered. Signing out will unsubscribe it.</p>}
  </section>;
}
export function usePushReady(admin,delegated=false){
  const [ready,setReady]=useState(false);
  useEffect(()=>{let alive=true;setReady(false);if(admin||delegated)getSenderStatus(!admin).then(v=>{if(alive)setReady(v&&Boolean(VAPID_KEY));});return()=>{alive=false;};},[admin,delegated]);
  return ready;
}
export function NotifyChoice({ready,label='Notify members when this is saved',defaultChecked=true,disabled=false}){
  return <div className="notification-choice"><label className="calendar-checkbox"><input name="notifyMembers" type="checkbox" key={String(ready)} defaultChecked={ready&&defaultChecked} disabled={!ready||disabled}/><Bell size={16}/>{label}</label>{!ready&&<small>Available after the Cloudflare notification sender and Firebase web push key are configured.</small>}</div>;
}
export function NotificationAdmin({user,ready}){
 const features=useFeatures();
  const available=PUSH_CATEGORIES.filter(([k])=>!['volunteer','message','community','help','volunteerAdmin'].includes(k)&&notificationEnabled(k,features));
  const [kind,setKind]=useState('announcement'),[title,setTitle]=useState(''),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
  const category=available.some(([k])=>k===kind)?kind:(available[0]?.[0]||'');
  async function send(test){
    if(!ready||busy||(!test&&!category))return;
    if(!test&&(!title.trim()||!body.trim())){setError('Enter a title and message.');return;}
    if(!test&&!window.confirm('Send this notification to all opted-in members in the selected category? Only include public church information.'))return;
    setBusy(true);setError('');setStatus('');
    try{const result=await sendChurchPush(user,test?{test:true,kind:'announcement',title:'LittleZBC test notification',body:'Your device notification connection is working.'}:{test:false,kind:category,title:title.trim(),body:body.trim()});
      setStatus(`${result.accepted} accepted by Firebase · ${result.failed} failed · ${result.skipped} skipped`);
      if(!test){setTitle('');setBody('');}
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Bell size={19}/> Push notifications</span><span className="panel-summary">{ready?'Sender ready':'Setup required'}</span></summary><div className="panel-body"><p className="muted">Send a test to your own registered devices before broadcasting. Members must opt in. The sender reports messages accepted by Firebase, not a guarantee that the phone displayed them.</p>{!ready&&<p className="setup-note">The local Vite server does not run the Cloudflare sender. Follow the notification setup in README.md before sending real messages.</p>}<button type="button" className="btn secondary-btn" disabled={!ready||busy} onClick={()=>send(true)}><Bell size={17}/> Test my registered devices</button>
    <form className="stack-form" onSubmit={e=>{e.preventDefault();send(false);}}><label>Notification category<select value={category} onChange={e=>setKind(e.target.value)} disabled={!ready||busy}>{available.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label><label>Title<input value={title} placeholder="Church update" required maxLength={120} disabled={!ready||busy} onChange={e=>setTitle(e.target.value)}/></label><label>Public message<textarea value={body} required maxLength={200} disabled={!ready||busy} onChange={e=>setBody(e.target.value)}/></label><p className="muted">Never send confidential prayer requests, member details or counseling information in notifications. Lock-screen alerts can be visible to others.</p><button className="btn btn-dark" type="submit" disabled={!ready||busy||!category}><Send size={16}/> {busy?'Sending…':'Notify opted-in members'}</button></form>
    {status&&<p role="status" className="account-action-status">{status}</p>}{error&&<p role="alert" className="field-error">{error}</p>}
  </div></details>;
}
