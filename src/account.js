// The owner is protected; approved administrators can manage other approved
// Member/Administrator accounts. Firestore rules enforce the same policy.
export function canChangeAccountType(actor,actorUid,target) {
  return Boolean(actorUid && target?.id && actorUid!==target.id
    && actor?.status==='approved' && ['owner','admin'].includes(actor.role)
    && target.status==='approved' && ['member','admin'].includes(target.role));
}

export const ACCOUNT_TYPES = {member:'Member',admin:'Administrator',owner:'Super Administrator'};
export const RESET_CONFIRMATION = 'If this email belongs to an account that supports password recovery, reset instructions will be sent. Check your inbox and spam folder.';

export function resetEmail(value) {
  const email=typeof value==='string'?value.trim():'';
  if(!email || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid sign-in email address.');
  }
  return email;
}

// Match the public password recovery endpoint's privacy model. Missing or
// disabled accounts must not produce a different success message.
export async function requestReset(send,value) {
  const email=resetEmail(value);
  try {
    await send(email);
  } catch(error) {
    if(['auth/user-not-found','auth/user-disabled'].includes(error?.code)) return RESET_CONFIRMATION;
    if(error?.code==='auth/too-many-requests')throw new Error('Too many reset requests. Please wait before trying again.');
    if(error?.code==='auth/network-request-failed')throw new Error('Check your internet connection and try again.');
    if(['auth/invalid-email','auth/missing-email'].includes(error?.code))throw new Error('Enter a valid sign-in email address.');
    throw new Error('Password recovery is unavailable right now. Please try again or contact a church administrator.');
  }
  return RESET_CONFIRMATION;
}

export function authErrorMessage(error){
 const code=error?.code||'';
 if(['auth/invalid-credential','auth/invalid-login-credentials','auth/wrong-password','auth/user-not-found','auth/invalid-email'].includes(code))return 'Incorrect email or password. Please try again or use Forgot your password?';
 if(code==='auth/user-disabled')return 'This account is disabled. Contact a church administrator.';
 const messages={'auth/email-already-in-use':'That email address already has an account. Try signing in or resetting your password.','auth/weak-password':'Choose a password with at least 6 characters.','auth/popup-closed-by-user':'The sign-in window was closed.','auth/too-many-requests':'Too many attempts. Wait a few minutes or reset your password.','auth/network-request-failed':'Check your internet connection and try again.','auth/operation-not-allowed':'This sign-in method is not enabled. Contact a church administrator.'};
 return messages[code]||'Unable to sign in or create your account. Please try again or contact a church administrator.';
}
