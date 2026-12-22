export async function accountServerReady(fetcher=fetch){
 try{const response=await fetcher('/api/accounts',{cache:'no-store'});return response.ok&&(response.headers.get('content-type')||'').includes('application/json')&&(await response.json()).configured===true;}catch{return false;}
}
export async function performAccountAction(user,payload,fetcher=fetch){
 if(!user)throw Error('Sign in as an administrator.');
 const token=await user.getIdToken(true);
 const response=await fetcher('/api/accounts',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 if(!(response.headers.get('content-type')||'').includes('application/json'))throw Error('The account service is not configured on this local server.');
 const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error||'Account action failed.');
 return result;
}
