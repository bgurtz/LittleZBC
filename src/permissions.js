// Position title and permissions are separate. Admin/owner retain all operational
// permissions; private pastoral access is controlled exclusively by careRole.
export const POSITIONS=[['pastor','Pastor'],['counselor','Counselor'],['teacher','Teacher'],['aide',"Teacher's aide"],['office','Office staff']];
export const PERMISSION_GROUPS=[
 ['Member directory',[['memberView','View member contact profiles'],['memberEdit','Edit ordinary member contact profiles'],['memberApprove','Approve new member accounts']]],
 ['Children’s ministry',[['childView','View assigned classes and children'],['childEdit','Edit assigned children’s profile details'],['childAttendance','Record assigned class attendance'],['childCheckin','Check assigned children in and out'],['childManage','Manage all classes, child records and guardian links'],['childEnroll','Enroll and transfer children within assigned classes']]],
 ['Pantry & refreshments',[['pantryView','View pantry inventory'],['pantryManage','Manage pantry stock and item details'],['pantryReserve','Reserve and use supplies for assigned classes'],['refreshmentManage','Manage assigned class refreshment lists'],['refreshmentVolunteer','Publish refreshment volunteer opportunities'],['pantryReports','View and print pantry reports']]],
 ['Church management',[['calendar','Manage calendar and RSVP reports'],['fellowship','Manage fellowship meals and food contribution reports'],['engagement','Manage Church Life, testimonies, polls and Bible trivia'],['specialHours','Manage special event hours'],['volunteer','Manage volunteer positions and attendance'],['announcements','Manage announcements'],['scripture','Manage daily scripture'],['churchInfo','Edit church contact information and regular hours'],['content','Edit website wording'],['giving','Manage giving links'],['notifications','Send church-wide push notifications']]],
 ['Community moderation',[['communityModerate','Moderate community posts and comments'],['helpModerate','Moderate Helping Hands and Give & Share'],['prayerModerate','Moderate regular prayer requests']]]
];
export const PERMISSION_KEYS=PERMISSION_GROUPS.flatMap(([,items])=>items.map(([key])=>key));
export const CHILD_CLASS_KEYS=['childView','childEdit','childAttendance','childCheckin','childEnroll'];
export const isApproved=p=>p?.status==='approved'&&['member','admin','owner'].includes(p.role);
export const isFullAdmin=p=>isApproved(p)&&['admin','owner'].includes(p.role);
export function hasPermission(p,key){return isApproved(p)&&PERMISSION_KEYS.includes(key)&&(isFullAdmin(p)||p.permissions?.[key]===true);}
export function memberDirectoryAccess(p){return ['memberView','memberEdit','memberApprove'].some(k=>hasPermission(p,k));}
export function staffAccess(p){return isApproved(p)&&(isFullAdmin(p)||['pastor','counselor'].includes(p.careRole)||PERMISSION_KEYS.some(k=>hasPermission(p,k)));}
export function childScope(p){return [...new Set(Array.isArray(p?.classIds)?p.classIds.filter(v=>typeof v==='string'&&v):[])].slice(0,12);}
export function hasClassAccess(p,classId){return Boolean(classId&&childScope(p).includes(classId)&&CHILD_CLASS_KEYS.some(k=>hasPermission(p,k)));}
export function canReadChild(p,uid,child){return isApproved(p)&&(hasPermission(p,'childManage')||child.guardianUids?.includes(uid)||hasClassAccess(p,child.classId));}
export function canChildAction(p,key,child){return hasPermission(p,'childManage')||(hasPermission(p,key)&&Boolean(child.classId)&&childScope(p).includes(child.classId));}
export function positionsFor(p){const chosen=Array.isArray(p?.positions)?p.positions.filter(v=>POSITIONS.some(([k])=>k===v)):[];if(['pastor','counselor'].includes(p?.careRole)&&!chosen.includes(p.careRole))chosen.push(p.careRole);return [...new Set(chosen)];}
export function careFor(positions){return positions.includes('pastor')?'pastor':positions.includes('counselor')?'counselor':'none';}
export function accessPayload({role,positions,permissions,classIds},target){
 if(!['member','admin','owner'].includes(role)||(target.role==='owner'?role!=='owner':role==='owner'))throw Error('Invalid account type.');
 const p=[...new Set(positions)].filter(v=>POSITIONS.some(([k])=>k===v));
 const classes=[...new Set(classIds)].filter(v=>typeof v==='string'&&v.length>0&&v.length<=128);
 if(classes.length>12)throw Error('Choose at most 12 assigned classes.');
 return {role,positions:p,careRole:careFor(p),permissions:Object.fromEntries(PERMISSION_KEYS.filter(k=>permissions[k]===true).map(k=>[k,true])),classIds:classes};
}
export function canManageAccount(actor,uid,target){return isFullAdmin(actor)&&uid!==target?.id&&['member','admin'].includes(target?.role)&&!['deleted','deleting'].includes(target.status);}
export function canEditMemberContact(actor,uid,target){return isFullAdmin(actor)||((hasPermission(actor,'memberEdit')&&target.role==='member'&&target.id!==uid&&!['deleted','deleting'].includes(target.status))||target.id===uid);}
