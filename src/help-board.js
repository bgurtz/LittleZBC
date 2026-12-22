import {listingActive} from './lifecycle.js';
// Community board data and permission helpers. Firestore rules independently
// enforce ownership, participant access and state transitions.
export const HELP_CATEGORIES=['Yard work','Home repairs','Transportation','Meals','Moving assistance','Technology','Shopping & errands','Tutoring','Babysitting','Other'];
export const SHARE_CATEGORIES=['Clothing','Furniture','Tools','Appliances','School supplies','Garden produce','Toys & games','Bicycles','Other'];
export const BOARD_TYPES={request:'Help needed',offer:'Help offered',give:'Giving away',wanted:'Item needed'};
export const BOARD_STATUS={open:'Open',fulfilled:'Fulfilled',closed:'Cancelled',hidden:'Hidden by admin',expired:'Expired'};
export const RESPONSE_STATUS={pending:'Awaiting response',accepted:'Accepted',declined:'Declined',withdrawn:'Withdrawn'};
export const isShare=kind=>['give','wanted'].includes(kind);
export const categoriesFor=kind=>isShare(kind)?SHARE_CATEGORIES:HELP_CATEGORIES;
export const responseId=(listingId,uid)=>listingId+'_'+uid;
export function listingPayload(d){
 if(!Object.hasOwn(BOARD_TYPES,d.kind))throw new Error('Choose a listing type.');
 const title=String(d.title||'').trim(),description=String(d.description||'').trim(),availability=String(d.availability||'').trim();
 if(!title||title.length>120||!description||description.length>1200||availability.length>120)throw new Error('Enter a title (up to 120 characters) and details (up to 1,200).');
 if(!categoriesFor(d.kind).includes(d.category))throw new Error('Choose a category.');
 if(d.category==='Babysitting'&&d.adultConfirmed!==true)throw new Error('Confirm that you are an adult and that childcare requires independent screening and agreement.');
 return {kind:d.kind,title,description,availability,category:d.category,adultConfirmed:d.category==='Babysitting',notifyRequested:d.notifyRequested===true,photos:isShare(d.kind)&&d.kind==='give'?d.photos||[]:[]};
}
export function canRespond(listing,uid){return Boolean(uid&&listing?.createdBy&&listing.createdBy!==uid&&listingActive(listing));}
export function canTransitionResponse(response,actor,status,listingStatus='open'){
 if(!response||listingStatus!=='open')return false;
 if(actor===response.ownerUid)return (response.status==='pending'&&['accepted','declined'].includes(status))||(response.status==='accepted'&&status==='declined');
 if(actor===response.respondentUid)return ['pending','accepted'].includes(response.status)&&status==='withdrawn';
 return false;
}
export function helpNotification(response,id,actorUid,kind,activityId,dueAt){
 if(!response||!['response','decision','message'].includes(kind))return null;
 const uid=actorUid===response.ownerUid?response.respondentUid:actorUid===response.respondentUid?response.ownerUid:null;
 if(!uid||uid===actorUid)return null;
 return {uid,actorUid,responseId:id,listingId:response.listingId,kind,activityId,dueAt};
}
