import React,{useState} from 'react';
import { UserRound, MapPin, Mail, Phone, Save, ShieldCheck, X } from 'lucide-react';
import { profileFields, profilePayload } from './profile';
import { memberRole } from './schedule';
import { careRole } from './prayer';
import {EmailAuthProvider, reauthenticateWithCredential, updatePassword} from 'firebase/auth';
import {authErrorMessage} from './account';

export function ProfileEditor({ profile, onSave, own=false, loginEmail, onCancel }) {
  const [draft,setDraft]=useState(()=>profileFields(profile));
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const change=(key,value)=>{setDraft(d=>({...d,[key]:value}));setMessage('');};
  const field=(key,label,type='text',maxLength=120,autoComplete,required=false)=><label>{label}<input name={key} type={type} maxLength={maxLength} autoComplete={own?autoComplete:'off'} required={required} value={draft[key]} onChange={e=>change(key,e.target.value)} disabled={busy}/></label>;
  async function submit(e){
    e.preventDefault();setError('');setMessage('');
    try{
      const payload=profilePayload(draft);
      setBusy(true);
      await onSave(payload);
      setMessage('Profile updated successfully.');
    }catch(e){setError(e.message||'Could not save profile.');}
    finally{setBusy(false);}
  }
  return <div className="profile-editor">
    <div className="profile-header"><span className="profile-avatar"><UserRound size={28}/></span><div><h3>{profile.name || 'Your profile'}</h3><span className={'status-tag '+(profile.status==='approved'?'status-approved':'status-pending')}>{memberRole(profile)} · {profile.status==='approved'?'Approved':'Pending approval'}{careRole(profile)!=='none'?' · '+(careRole(profile)==='pastor'?'Pastor':'Counselor'):''}</span></div></div>
    <p className="muted"><ShieldCheck size={15}/> Personal contact details are private to this account and authorized administrators. Only fill in information you want the church office to have.</p>
    <form className="stack-form profile-form" onSubmit={submit}>
      <div className="profile-fields">{field('firstName','First name','text',75,'given-name',true)}{field('lastName','Last name','text',75,'family-name',true)}</div>
      <div className="profile-fields">{field('phone','Phone number','tel',40,'tel')}{field('contactEmail','Contact email','email',254,'email')}</div>
      <div className="login-email-note"><Mail size={17}/><div><b>Sign-in email</b><span>{loginEmail || profile.email || 'Not provided'}</span><small>Updating your contact email does not change your login address.</small></div></div>
      <h4><MapPin size={16}/> Mailing address (optional)</h4>
      {field('address','Street address','text',160,'address-line1')}
      {field('address2','Apartment, suite or unit','text',100,'address-line2')}
      <div className="profile-fields address-city">{field('city','City','text',80,'address-level2')}{field('state','State','text',40,'address-level1')}{field('zip','ZIP code','text',20,'postal-code')}</div>
      <label>Preferred contact method<select name="preferredContact" value={draft.preferredContact} disabled={busy} onChange={e=>change('preferredContact',e.target.value)}><option value="email">Email</option><option value="phone">Phone call</option><option value="text">Text message</option><option value="none">No preference</option></select></label>
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="profile-success" role="status">{message}</p>}
      <div className="editor-actions"><button className="btn btn-dark" disabled={busy} type="submit"><Save size={16}/> {busy?'Saving…':'Save profile'}</button>{onCancel&&<button className="btn secondary-btn" disabled={busy} type="button" onClick={onCancel}><X size={16}/> Close</button>}</div>
    </form>
  </div>;
}

export function PasswordEditor({user}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function save(e){
  e.preventDefault();const form=e.currentTarget,fd=new FormData(form),current=String(fd.get('current')),password=String(fd.get('password')),confirm=String(fd.get('confirm'));
  setError('');setMessage('');
  if(password.length<12||password!==confirm){setError('Choose at least 12 characters and enter the same new password twice.');return;}
  setBusy(true);
  try{await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,current));await updatePassword(user,password);form.reset();setMessage('Your password was changed.');}
  catch(e){setError(e.code==='auth/requires-recent-login'?'Sign out and sign in again before changing your password.':authErrorMessage(e));}
  finally{setBusy(false);}
 }
 if(!user?.providerData.some(p=>p.providerId==='password'))return <section className="admin-panel"><h3>Password</h3><p className="muted">You sign in with an external provider. Manage your password through that provider.</p></section>;
 return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><ShieldCheck size={19}/> Change my password</span></summary><div className="panel-body"><form className="stack-form" onSubmit={save}><label>Current password<input type="password" name="current" autoComplete="current-password" required disabled={busy}/></label><label>New password (at least 12 characters)<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required disabled={busy}/></label><label>Confirm new password<input type="password" name="confirm" autoComplete="new-password" required disabled={busy}/></label>{error&&<p role="alert" className="field-error">{error}</p>}{message&&<p className="profile-success" role="status">{message}</p>}<button type="submit" className="btn btn-dark" disabled={busy}>{busy?'Changing…':'Change password'}</button></form></div></details>;
}
