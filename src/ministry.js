import {validDate} from './schedule.js';
import {centralInstant,addDays} from './calendar.js';
export const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const SUPPLY_OFFSETS=[10080,4320,1440];
export function nextSupplyReminder(dueAt,now=Date.now()){const time=dueAt?.toMillis?.()??+new Date(dueAt);return SUPPLY_OFFSETS.map(m=>time-m*60000).find(t=>t>now)||null;}
export const SUPPLY_MODES={volunteer:'Volunteer needed',church:'Church provided',covered:'Already covered',donation:'Donation requested',optional:'Optional item'};
export const int=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
const clean=(v,n)=>String(v??'').trim().slice(0,n);
export function classPayload(d){
 const name=clean(d.name,100),days=[...new Set(d.days||[])].filter(day=>DAYS.includes(day)).sort((a,b)=>DAYS.indexOf(a)-DAYS.indexOf(b));
 if(!name)throw Error('Enter a class name.');
 const start=String(d.start||''),end=String(d.end||'');
 if((start||end||days.length)&&(!days.length||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end))throw Error('Choose meeting days and same-day start/end times.');
 if(!int(d.capacity??0,0,100))throw Error('Enter a capacity from 0 to 100 (0 means not set).');
 return {name,description:clean(d.description,300),days,start,end,location:clean(d.location,120),ages:clean(d.ages,60),capacity:Number(d.capacity||0)};
}
export function nextClassDate(c,today){for(let i=0;i<7;i++){const date=addDays(today,i);if(c?.days?.includes(DAYS[new Date(date+'T12:00:00Z').getUTCDay()]))return date;}return today;}
export const pantryAvailable=p=>Math.max(0,Number(p?.stock||0)-Number(p?.reserved||0));
export function pantryPayload(d){
 const name=clean(d.name,100),unit=clean(d.unit,40),expiry=String(d.expiry||'');
 if(!name||!unit||!int(d.minimum,0,10000)||expiry&&!validDate(expiry))throw Error('Enter item, unit, minimum quantity and a valid expiration date if applicable.');
 return {name,unit,minimum:Number(d.minimum),expiry};
}
export function needPayload(d,c,now=Date.now()){
 const title=clean(d.title,100),unit=clean(d.unit,40),quantity=Number(d.quantity),mode=d.mode;
 if(!title||!unit||!int(quantity,1,1000)||!Object.hasOwn(SUPPLY_MODES,mode)||!validDate(d.date)||!c?.active)throw Error('Choose a class, item, unit, quantity and date.');
 const dueAt=centralInstant(d.date,d.time||c.start||'09:00');
 if(+dueAt<=now)throw Error('Choose a future refreshment delivery date and time.');
 return {classId:c.id,className:clean(c.name,100),title,unit,quantity,mode,date:d.date,time:d.time||c.start||'09:00',dueAt,reminders:d.reminders!==false,notes:clean(d.notes,240),pantryId:clean(d.pantryId,128)};
}
export const needRemaining=n=>Math.max(0,n.quantity-(n.reserved||0)-(n.pledged||0));
export const isVolunteerNeed=n=>n.status==='open'&&['volunteer','donation','optional'].includes(n.mode);
export const needActive=(n,now=Date.now())=>n.status==='open'&&(n.dueAt?.toMillis?.()??+new Date(n.dueAt))>now;
export function planReservation(old,desired,pantry){
 const previous=old?.reserved||0,pledged=old?.pledged||0;
 if(desired.quantity<pledged)throw Error('Quantity cannot be below existing volunteer pledges.');
 const available=pantry?pantryAvailable(pantry)+previous:0;
 return Math.min(Math.max(0,desired.quantity-pledged),available);
}
export function pledgeTotal(need,oldQty,newQty){
 if(!int(newQty,0,1000))throw Error('Enter a whole contribution quantity.');
 const pledged=need.pledged-(oldQty||0)+Number(newQty);
 if(pledged<0||pledged+need.reserved>need.quantity)throw Error('The requested quantity is already covered. Choose a smaller contribution.');
 return pledged;
}
