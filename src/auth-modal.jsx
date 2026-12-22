import React,{useEffect,useState} from 'react';
import {Church,KeyRound,Mail,ArrowLeft,X} from 'lucide-react';
import {RESET_CONFIRMATION,authErrorMessage} from './account';

// Member email is retained when moving between login and recovery. Passwords
// are uncontrolled inputs and the form is remounted on each screen change.
export function AuthModal({mode,setMode,onClose,onLogin,onRegister,onGoogle,onReset,busy}) {
  const [remember,setRemember]=useState(true);
  const [email,setEmail]=useState('');
  const [sending,setSending]=useState(false);
  const [confirmation,setConfirmation]=useState('');
  const [error,setError]=useState('');
  const locked=busy||sending;
  const reset=mode==='reset',register=mode==='register';

  useEffect(()=>{
    function key(e){if(e.key==='Escape'&&!locked)onClose();}
    document.addEventListener('keydown',key);
    return()=>document.removeEventListener('keydown',key);
  },[locked,onClose]);

  function go(next) {
    setConfirmation('');setError('');setMode(next);
  }
  async function submitReset(e) {
    e.preventDefault();setSending(true);setError('');setConfirmation('');
    try {await onReset(email);setConfirmation(RESET_CONFIRMATION);}
    catch(e){setError(e.message||'Could not request a password reset.');}
    finally{setSending(false);}
  }

  async function submitCredentials(e){
    e.preventDefault();setError('');setConfirmation('');
    try{await (register?onRegister:onLogin)(e);}catch(e){setError(e.message||authErrorMessage(e));}
  }
  async function google(){setError('');try{await onGoogle(remember);}catch(e){setError(e.message||authErrorMessage(e));}}
  return <div className="modal-backdrop account-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!locked)onClose();}}>
    <div className="auth-modal account-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-heading">
      <button className="modal-close account-close" type="button" onClick={onClose} disabled={locked} aria-label="Close"><X/></button>
      <span className="modal-icon">{reset?<KeyRound/>:<Church/>}</span>
      <span className="eyebrow">LITTLEZBC MEMBER ACCESS</span>
      <h2 id="account-modal-heading">{reset?'Reset your password':register?'Join our church community.':'Welcome back.'}</h2>
      <p>{reset?'Enter the email address you use to sign in. We’ll request a secure password reset link.':register?'Create an account. An administrator will review your request.':'Sign in to connect with your church family.'}</p>
      <form key={mode} onSubmit={reset?submitReset:submitCredentials} className="account-form">
        {register&&<div className="profile-fields"><label>First name<input name="firstName" autoComplete="given-name" maxLength={75} required disabled={locked}/></label><label>Last name<input name="lastName" autoComplete="family-name" maxLength={75} required disabled={locked}/></label></div>}
        <label>Sign-in email<input name="email" type="email" value={email} onChange={e=>{setEmail(e.target.value);setError('');setConfirmation('');}} placeholder="Email address" autoComplete="username" maxLength={254} required disabled={locked}/></label>
        {!reset&&<label>Password<input name="password" type="password" placeholder={register?'At least 6 characters':'Enter your password'} onChange={()=>setError('')} autoComplete={register?'new-password':'current-password'} minLength={register?6:undefined} required disabled={locked}/></label>}
        {!reset&&<label className="calendar-checkbox"><input type="checkbox" name="remember" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Keep me signed in on this device</label>}
        {!register&&!reset&&<button className="forgot-password" type="button" disabled={locked} onClick={()=>go('reset')}>Forgot your password?</button>}
        {error&&<p role="alert" className="field-error">{error}</p>}
        {reset&&confirmation&&<div className="password-confirmation" role="status"><Mail size={21}/><div><b>Check your email</b><p>{confirmation}</p></div></div>}
        <button className="btn btn-dark full account-primary" type="submit" disabled={locked||(reset&&Boolean(confirmation))}>{locked?'Please wait…':reset?'Send password reset email':register?'Request membership':'Sign in'}</button>
      </form>
      {reset?<><p className="account-provider-note">Use Continue with Google to sign in with a Google account. If you've forgotten your Google password, use Google's account recovery.</p><button type="button" className="account-return" disabled={locked} onClick={()=>go('login')}><ArrowLeft size={17}/> Back to sign in</button></>:<>
        <div className="or-line"><span>or</span></div><button type="button" className="google-btn account-google" onClick={google} disabled={locked}>Continue with Google</button>
        <div className="account-switch"><p>{register?'Already registered?':"Don't have an account?"}</p><button type="button" className="btn account-switch-action" disabled={locked} onClick={()=>go(register?'login':'register')}>{register?'Sign in':'Request access'}</button></div>
      </>}
    </div>
  </div>;
}
