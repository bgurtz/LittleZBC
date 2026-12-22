import {churchToday,validDate} from './schedule.js';
import {addDays,centralInstant,normalizeEvent,occurrences} from './calendar.js';
export const DAY_MS=86400000;
export const LISTING_DAYS=[3,7,10,30];
export function timestampMs(v){if(v==null)return NaN;if(typeof v?.toMillis==='function')return v.toMillis();if(typeof v==='number')return v;return +new Date(v);}
export function listingExpiry(l){const explicit=timestampMs(l.expiresAt??l.expiredAt);if(Number.isFinite(explicit))return explicit;const created=timestampMs(l.createdAt);return Number.isFinite(created)?created+30*DAY_MS:Infinity;}
export function listingActive(l,now=Date.now()){return l.status==='open'&&listingExpiry(l)>now;}
export function listingStatus(l,now=Date.now()){return l.status!=='hidden'&&listingExpiry(l)<=now?'expired':l.status;}
export function expiresAfter(days,now=Date.now()){if(!LISTING_DAYS.includes(Number(days)))throw new Error('Choose 3, 7, 10 or 30 days.');return now+Number(days)*DAY_MS;}
export function endOfDate(date){return +centralInstant(addDays(date,1),'00:00');}
export function occurrenceEnd(e){try{return e.endTime&&!e.allDay?+centralInstant(e.date,e.endTime):endOfDate(e.date);}catch{return Infinity;}}
export function occurrenceEnded(e,now=Date.now()){return occurrenceEnd(e)<=now;}
export function specialEnded(h,now=Date.now()){return occurrenceEnded({date:h.date,endTime:h.end},now);}
export function eventArchived(raw,now=Date.now()){
 const e=normalizeEvent(raw);if(!e)return false;
 if(e.cancelled)return true;
 if(e.repeat==='weekly'){
  const last=occurrences([e],e.date,e.repeatUntil).filter(x=>!x.cancelled).at(-1);
  return !last||occurrenceEnded(last,now);
 }
 return e.cancelledDates.includes(e.date)||occurrenceEnded(e,now);
}
export function shiftArchived(s,now=Date.now()){return s.cancelled===true||timestampMs(s.endAt)<=now;}
export function announcementExpired(a,now=Date.now()){return validDate(a.expirationDate)&&a.expirationDate<churchToday(new Date(now));}
export function defaultAnnouncementExpiry(now=Date.now()){return addDays(churchToday(new Date(now)),30);}
export function archiveMatches(row,search='',from='',to=''){
 const key=(row.title||row.label||'').toLowerCase();const date=row.date||row.expirationDate||'';
 const last=row.repeat==='weekly'?row.repeatUntil||date:date;
 return key.includes(search.trim().toLowerCase())&&(!from||last>=from)&&(!to||date<=to);
}
