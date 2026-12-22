import { churchToday, validDate, formatTime } from './schedule.js';

export const REMINDERS = [[10080,'1 week before'],[2880,'48 hours before'],[1440,'24 hours before'],[720,'12 hours before'],[300,'5 hours before'],[120,'2 hours before'],[60,'1 hour before'],[30,'30 minutes before'],[15,'15 minutes before'],[0,'At the start']];
export const CATEGORIES = ['Worship','Bible study','Special event','Fellowship','Children & youth','Volunteer','Other'];
const DAY = 86400000;
const timeOK = s => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
const dateMillis = date => Date.parse(date+'T00:00:00Z');
export const addDays = (date,n) => new Date(dateMillis(date)+n*DAY).toISOString().slice(0,10);
export const monthStart = date => date.slice(0,7)+'-01';
export function shiftMonth(date, amount) {
  const d=new Date(dateMillis(monthStart(date))); d.setUTCMonth(d.getUTCMonth()+amount); return d.toISOString().slice(0,10);
}
export function monthCells(date) {
  const first=monthStart(date), last=addDays(shiftMonth(first,1),-1);
  const start=addDays(first,-new Date(dateMillis(first)).getUTCDay());
  const count=Math.ceil((dateMillis(last)-dateMillis(start)+DAY)/DAY/7)*7;
  return Array.from({length:count},(_,i)=>addDays(start,i));
}
export function reminderValues(values) {
  return REMINDERS.map(([n])=>n).filter(n=>Array.isArray(values)&&values.includes(n));
}
// Old events had free-text times. Only interpret clearly formatted times, never guess.
export function legacyTime(value) {
  if(typeof value!=='string')return {};
  const parts=value.trim().split(/\s*(?:–|—|\bto\b|-)\s*/i);
  const parse=s=>{
    if(timeOK(s))return s;
    const m=s.match(/^(1[0-2]|[1-9])(?::([0-5]\d))?\s*(AM|PM)$/i);
    if(!m)return '';
    return String(Number(m[1])%12+(m[3].toUpperCase()==='PM'?12:0)).padStart(2,'0')+':'+(m[2]||'00');
  };
  const startTime=parse(parts[0]); const endTime=parts.length===2?parse(parts[1]):'';
  return startTime&&parts.length<=2&&(!endTime||endTime>startTime)&&(parts.length===1||endTime)?{startTime,endTime}:{};
}
export function normalizeEvent(event) {
  if(!event || !validDate(event.date))return null;
  const allDay=event.allDay===true;
  const legacy=event.startTime===undefined&&!allDay?legacyTime(event.time):{};
  const startTime=allDay?'':timeOK(event.startTime)?event.startTime:legacy.startTime||'';
  const endTime=allDay?'':timeOK(event.endTime)&&event.endTime>startTime?event.endTime:legacy.endTime||'';
  return {...event,allDay,startTime,endTime,category:CATEGORIES.includes(event.category)?event.category:'Other',repeat:event.repeat==='weekly'&&validDate(event.repeatUntil)&&event.repeatUntil>=event.date?'weekly':'none',reminders:allDay||!startTime?[]:reminderValues(event.reminders),cancelledDates:Array.isArray(event.cancelledDates)?event.cancelledDates.filter(validDate):[],rsvpEnabled:event.rsvpEnabled===true,cancelled:event.cancelled===true};
}
export function occurrences(events, from, to, specialHours=[]) {
  if(!validDate(from)||!validDate(to)||from>to)return [];
  const source=[...events,...specialHours.map(h=>({id:'special-'+h.id,date:h.date,title:h.label,category:'Special event',startTime:h.start,endTime:h.end,description:'Additional church opening hours.',specialHours:true,specialId:h.id,videoLink:h.videoLink||'',videoKey:h.videoKey||''}))];
  const result=[];
  for(const raw of source){
    const e=normalizeEvent(raw); if(!e||e.date>to)continue;
    if(e.repeat==='weekly'){
      const first=addDays(e.date,Math.max(0,Math.ceil((dateMillis(from)-dateMillis(e.date))/(7*DAY)))*7);
      for(let d=first;d<=to&&d<=e.repeatUntil;d=addDays(d,7))result.push({...e,seriesDate:e.date,date:d,key:e.id+'_'+d,cancelled:e.cancelled||e.cancelledDates.includes(d)});
    }else if(e.date>=from)result.push({...e,seriesDate:e.date,key:e.id+'_'+e.date,cancelled:e.cancelled||e.cancelledDates.includes(e.date)});
  }
  return result.sort((a,b)=>a.date.localeCompare(b.date)||(a.startTime||'00:00').localeCompare(b.startTime||'00:00')||String(a.title).localeCompare(String(b.title)));
}
export function upcomingEvents(events,specialHours=[],today=churchToday()) {
  return occurrences(events,today,addDays(today,365),specialHours).filter(e=>!e.cancelled);
}
export function eventTime(e) {
  return e.allDay?'All day':e.startTime?formatTime(e.startTime)+(e.endTime?' – '+formatTime(e.endTime):''):(e.time||'Time to be announced');
}
// Convert a church-local wall clock to UTC using actual Central offsets, including DST.
// If a fall-back clock occurs twice, choose the first occurrence. A spring-forward gap is rejected.
const centralFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function centralInstant(date,time) {
  if(!validDate(date)||!timeOK(time))throw new Error('Choose a valid date and time.');
  const nominal=Date.parse(`${date}T${time}:00Z`);
  for(const offset of [5,6]){
    const instant=new Date(nominal+offset*3600000);
    const p=Object.fromEntries(centralFormat.formatToParts(instant).map(({type,value})=>[type,value]));
    if(`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`===`${date} ${time}`)return instant;
  }
  throw new Error('That clock time does not exist in Central time because of daylight saving. Choose a different time.');
}
export function validateEvent(d) {
  if(!d.title?.trim()||d.title.trim().length>120)return 'Enter an event title (up to 120 characters).';
  if(!validDate(d.date))return 'Choose a valid event date.';
  if(!d.allDay&&(!timeOK(d.startTime)||!timeOK(d.endTime)||d.endTime<=d.startTime))return 'Choose a start and end time on the same day, with the end after the start.';
  if(d.repeat==='weekly'&&(!validDate(d.repeatUntil)||d.repeatUntil<=d.date||d.repeatUntil>addDays(d.date,730)))return 'Choose a weekly repeat end date after the start and within two years.';
  if(!d.allDay){
    try {for(let date=d.date;date<=(d.repeat==='weekly'?d.repeatUntil:d.date);date=addDays(date,7)){centralInstant(date,d.startTime);centralInstant(date,d.endTime);}}catch(e){return e.message;}
  }
  return '';
}
const escapeText=value=>String(value??'').replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
// Fold UTF-8 content lines to 75 octets without splitting a character (RFC 5545).
function foldLine(line){let result='',length=0;const enc=new TextEncoder();for(const char of line){const n=enc.encode(char).length;if(length+n>75){result+='\r\n ';length=1;}result+=char;length+=n;}return result;}
export function calendarFile(event,now=new Date()) {
  const e=normalizeEvent(event);
  if(!e||e.cancelled)throw new Error('This event is not available for calendar export.');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LittleZBC//Church Calendar//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${escapeText(e.id+'-'+e.date+'@littlezbc.church')}`,`DTSTAMP:${stamp(now)}`,`SUMMARY:${escapeText(e.title)}`,`LOCATION:${escapeText(e.location||'Zephyr Baptist Church')}`];
  if(e.allDay||!e.startTime){lines.push(`DTSTART;VALUE=DATE:${e.date.replace(/-/g,'')}`,`DTEND;VALUE=DATE:${addDays(e.date,1).replace(/-/g,'')}`);}
  else {lines.push(`DTSTART:${stamp(centralInstant(e.date,e.startTime))}`);if(e.endTime)lines.push(`DTEND:${stamp(centralInstant(e.date,e.endTime))}`);}
  lines.push(`DESCRIPTION:${escapeText([e.description,!e.allDay&&!e.startTime?'Time: '+(e.time||'to be announced'):''].filter(Boolean).join('\n'))}`);
  for(const minutes of e.reminders)lines.push('BEGIN:VALARM','ACTION:DISPLAY',`TRIGGER:${minutes===0?'PT0M':'-PT'+minutes+'M'}`,`DESCRIPTION:${escapeText(e.title)}`,'END:VALARM');
  lines.push('END:VEVENT','END:VCALENDAR');return lines.map(foldLine).join('\r\n')+'\r\n';
}
export function exportEvent(event){
  const blob=new Blob([calendarFile(event)],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`littlezbc-${event.date}.ics`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

// Optional Google Calendar compose link, particularly useful on phones that do not
// open .ics downloads directly. This route does NOT encode the selected alarms.
export function googleCalendarUrl(event){
  const e=normalizeEvent(event);
  if(!e||e.cancelled||(!e.allDay&&(!e.startTime||!e.endTime)))return '';
  const dates=e.allDay
    ? e.date.replace(/-/g,'')+'/'+addDays(e.date,1).replace(/-/g,'')
    : stamp(centralInstant(e.date,e.startTime))+'/'+stamp(centralInstant(e.date,e.endTime));
  const params=new URLSearchParams({action:'TEMPLATE',text:e.title,dates,details:e.description||'',location:e.location||'Zephyr Baptist Church',ctz:'America/Chicago'});
  return 'https://calendar.google.com/calendar/render?'+params.toString();
}
