// Privacy policy: regular requests are for approved church members; only
// designated care roles see confidential requests. General admin is not a care role.
export const REGULAR_PUBLIC=false;
export const CARE_ROLES=['none','counselor','pastor'];
export const PRAYER_CATEGORIES=['regular','counseling','pastor'];
export const CATEGORY_LABELS={regular:'Regular prayer request',counseling:'Confidential · Counseling',pastor:'Confidential · Pastor only',legacy:'Previous request · Pastor only'};
export function careRole(profile){return CARE_ROLES.includes(profile?.careRole)?profile.careRole:'none';}
export function canReadPrayer(profile,category){
  if(category==='regular')return REGULAR_PUBLIC||profile?.status==='approved'&&['member','admin','owner'].includes(profile.role);
  if(profile?.status!=='approved'||!['member','admin','owner'].includes(profile.role))return false;
  const role=careRole(profile);
  if(category==='counseling')return role==='counselor'||role==='pastor';
  if(category==='pastor'||category==='legacy')return role==='pastor';
  return false;
}
export function prayerCategory(request){
  return PRAYER_CATEGORIES.includes(request?.category)?request.category:typeof request?.private==='boolean'?'legacy':'unknown';
}
export function prayerAccess(profile){return [...PRAYER_CATEGORIES,'legacy'].filter(c=>canReadPrayer(profile,c));}
export function canChangeCareRole(actor,uid,target) {
  return Boolean(actor?.status==='approved'&&['admin','owner'].includes(actor.role)&&uid&&target?.id&&target.id!==uid&&target.status==='approved'&&['member','admin','owner'].includes(target.role));
}
export function prayerPayload(category,request){
  if(!PRAYER_CATEGORIES.includes(category))throw new Error('Select who may read the request.');
  const text=typeof request==='string'?request.trim():'';
  if(!text||text.length>1200)throw new Error('Enter a prayer request (up to 1,200 characters).');
  return {category,request:text};
}
export function timestampDate(value){
  try{const d=value?.toDate?value.toDate():value?.seconds?new Date(value.seconds*1000):value?new Date(value):null;return d&&!Number.isNaN(d.getTime())?d:null;}catch{return null;}
}
export function dateText(value){const d=timestampDate(value);return d?new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(d):'Date not available';}
