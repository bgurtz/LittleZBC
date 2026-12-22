import {centralInstant} from './calendar.js';
export const REMINDERS=[2880,1440,600,300,120];
export const STATUS_LABELS={signed_up:'Signed up',confirmed:'Attending',running_late:'Running late',on_my_way:'On my way',here:'Here',cannot_attend:'Not attending',no_show:'Did not attend'};
export const activeSignup=s=>Boolean(s)&&['signed_up','confirmed','running_late','on_my_way','here','no_show'].includes(s.status);
export function signupId(shift,uid){return shift+'_'+uid;}
export function millis(v){return v?.toMillis?v.toMillis():new Date(v).getTime();}
export function nextReminder(startAt,now=Date.now()){const start=millis(startAt);return REMINDERS.map(m=>start-m*60000).find(t=>t>now)||null;}
export function validateShift(d,now=Date.now()){
 const title=String(d.title||'').trim(),capacity=Number(d.capacity),startAt=centralInstant(d.date,d.start),endAt=centralInstant(d.date,d.end);
 if(!title||title.length>120||!Number.isInteger(capacity)||capacity<1||capacity>40||!startAt||!endAt||!Number.isFinite(+startAt)||!Number.isFinite(+endAt)||+startAt<=now||+endAt<=+startAt)throw new Error('Enter a position, future date, start/end times, and 1–40 volunteers.');
 return {title,capacity,date:d.date,start:d.start,end:d.end,startAt,endAt,location:String(d.location||'').trim().slice(0,160),instructions:String(d.instructions||'').trim().slice(0,1000)};
}
export function allowedVolunteerStatus(old,next,startAt,now=Date.now()){
 const start=millis(startAt);if(next==='signed_up')return !activeSignup(old)&&now<start;
 if(!activeSignup(old)||old.status==='no_show')return false;
 if(next==='cannot_attend')return old.status!=='here';
 if(next==='confirmed')return old.status==='signed_up'&&now<start;
 if(['running_late','on_my_way','here'].includes(next))return now>=start-7200000&&['signed_up','confirmed','running_late','on_my_way'].includes(old.status)&&old.status!==next;
 return false;
}
