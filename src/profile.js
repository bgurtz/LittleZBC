export function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if(parts.length<2) return {firstName:parts[0]||'',lastName:''};
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(parts.at(-1)) && parts.length>2 ? parts.pop() : '';
  const lastName=[parts.pop(),suffix].filter(Boolean).join(' ');
  return {firstName:parts.join(' '),lastName};
}
export function profileFields(profile = {}) {
  const guessed=splitName(profile.name);
  return {
    firstName:typeof profile.firstName==='string'?profile.firstName:guessed.firstName,
    lastName:typeof profile.lastName==='string'?profile.lastName:guessed.lastName,
    contactEmail:profile.contactEmail || profile.email || '',
    phone:profile.phone || '',
    address:profile.address || '',
    address2:profile.address2 || '',
    city:profile.city || '',
    state:profile.state || '',
    zip:profile.zip || '',
    preferredContact:profile.preferredContact || 'email',
  };
}
export function profilePayload(draft) {
  const fields=Object.fromEntries(Object.entries(profileFields(draft)).map(([k,v])=>[k,String(v||'').trim()]));
  if(!fields.firstName||!fields.lastName)throw new Error('Enter a first and last name.');
  const limits={firstName:75,lastName:75,contactEmail:254,phone:40,address:160,address2:100,city:80,state:40,zip:20};
  for(const [key,max] of Object.entries(limits)) if(fields[key].length>max)throw new Error('One of your profile fields is too long.');
  if(fields.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.contactEmail))throw new Error('Enter a valid contact email.');
  if(!['email','phone','text','none'].includes(fields.preferredContact))throw new Error('Select a contact preference.');
  return {...fields,name:`${fields.firstName} ${fields.lastName}`};
}
