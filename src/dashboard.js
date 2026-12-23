import {hasPermission,positionsFor,CHILD_CLASS_KEYS,isApproved,isFullAdmin} from './permissions.js';
import {occurrences,addDays} from './calendar.js';
import {occurrenceEnded,timestampMs} from './lifecycle.js';
export function dashboardEvents(events,hours,today,now){return occurrences(events,today,addDays(today,365),hours).filter(e=>!occurrenceEnded(e,now));}
export function eventCommitments(events,responses,bookmarks){
 const saved=new Set(bookmarks.map(b=>b.eventId+'_'+b.date));
 return events.filter(e=>saved.has(e.key)||['going','maybe'].includes(responses[e.key]?.status)).map(e=>({...e,rsvp:responses[e.key]||null,bookmarked:saved.has(e.key)}));
}
export function responsibilityLinks(p){
 if(!isApproved(p))return [];
 const has=k=>hasPermission(p,k),links=[];
 if(isFullAdmin(p)){
  links.push(['Members & approvals','admin','members','users'],['Announcements','admin','announcements','megaphone'],['Calendar management','admin','calendar','calendar'],['Fellowship meals','fellowship','manage','snacks'],['Church Life management','life','manage','settings'],['Volunteer management','admin','volunteers','hand'],['Children’s ministry','children','classes','children'],['Church pantry','children','pantry','pantry'],['Refreshments','children','refreshments','snacks'],['Feature management','admin','features','settings'],['Special events & hours','admin','specialHours','calendar'],['Church administration','admin','','settings']);
 }else{
  if(['memberView','memberEdit','memberApprove'].some(has))links.push(['Members & approvals','admin','members','users']);
  if(has('engagement'))links.push(['Church Life management','life','manage','settings']);
  if(has('fellowship'))links.push(['Fellowship meals','fellowship','manage','snacks']);
  if(has('calendar'))links.push(['Calendar management','admin','calendar','calendar']);
  if(has('announcements'))links.push(['Announcements','admin','announcements','megaphone']);
  if(has('volunteer'))links.push(['Volunteer management','admin','volunteers','hand']);
  if(has('childManage')||CHILD_CLASS_KEYS.some(has))links.push(['My classes','children','classes','children'],['Children & attendance','children','roster','users']);
  if(has('childManage')||has('childEnroll'))links.push(['Enrollment requests','children','enrollment','users']);
  if(has('refreshmentManage'))links.push(['Refreshments','children','refreshments','snacks']);
  if(['pantryView','pantryManage','pantryReserve','pantryReports'].some(has))links.push(['Church pantry','children','pantry','pantry']);
  for(const [key,label,icon] of [['specialHours','Special events & hours','calendar'],['churchInfo','Church information & hours','settings'],['scripture','Daily scripture','settings'],['content','Website wording','settings'],['giving','Giving links','settings'],['notifications','Push notifications','megaphone'],['helpModerate','Helping Hands review','hand']])if(has(key))links.push([label,'admin',key,icon]);
  if(has('communityModerate'))links.push(['Community moderation','community','','users']);
  if(has('prayerModerate'))links.push(['Regular prayer requests','prayer','regular','lock']);
 }
 if(positionsFor(p).some(v=>['pastor','counselor'].includes(v)))links.push(['Confidential prayer & care','prayer','care','lock']);
 return links;
}
const storageKey=(kind,uid,id)=>'littlezbc-'+kind+'-seen-v1:'+uid+':'+id;
export function seenStamp(kind,uid,id){try{return Number(localStorage.getItem(storageKey(kind,uid,id)))||0;}catch{return 0;}}
export function markSeen(kind,uid,id,stamp){try{localStorage.setItem(storageKey(kind,uid,id),String(Math.max(stamp,seenStamp(kind,uid,id))));}catch{}}
export function microStamp(t){return t&&Number.isFinite(t.seconds)?t.seconds*1e6+Math.floor((t.nanoseconds||0)/1000):0;}
export function recentIncoming(m,uid,seen){return m?.toUid===uid&&microStamp(m.createdAt)>seen;}
export function dueLabel(when,now){const delta=timestampMs(when)-now;return delta<=0?'Due now':delta<=86400000?'Due in the next day':delta<=3*86400000?'Due in the next 3 days':delta<=7*86400000?'Due this week':'';}
