import {centralInstant} from './calendar.js';
import {validateShift} from './volunteer.js';
export const FOOD_CATEGORIES=['Main dish','Side dish','Dessert','Drinks','Bread','Paper goods','Other'];
export function mealPlan(d,now=Date.now()){
 const title=String(d.title||'').trim(),location=String(d.location||'').trim().slice(0,160),description=String(d.description||'').trim().slice(0,1000);
 if(!title||title.length>120)throw Error('Enter a meal title up to 120 characters.');
 const start=centralInstant(d.date,d.start),end=centralInstant(d.date,d.end);
 if(+start<=now||+end<=+start)throw Error('Choose future start and end times on the same day.');
 const event={title,description,location,date:d.date,category:'Fellowship',allDay:false,startTime:d.start,endTime:d.end,time:'',repeat:'none',repeatUntil:'',reminders:[1440,120,30],rsvpEnabled:true,photos:[],occurrenceDates:[d.date],rsvpCloseAt:{[d.date]:end},cancelled:false,cancelledDates:[],fellowship:true,fellowshipEndAt:end};
 const shifts=[];
 for(const [key,label,a,b] of [['setup','Setup',d.setupStart,d.start],['cleanup','Cleanup',d.end,d.cleanupEnd]]){
  const capacity=Number(d[key]||0);if(!Number.isInteger(capacity)||capacity<0||capacity>40)throw Error('Volunteer count must be between 0 and 40.');
  if(capacity)shifts.push(validateShift({title:(label+' — '+title).slice(0,120),date:d.date,start:a,end:b,capacity,location,instructions:'Fellowship meal '+label.toLowerCase()+'.'},now));
 }
 return {event,shifts};
}
export function mealItemPayload(d){const title=String(d.title||'').trim(),unit=String(d.unit||'').trim(),quantity=Number(d.quantity);if(!title||title.length>100||!unit||unit.length>40||!FOOD_CATEGORIES.includes(d.category)||!Number.isInteger(quantity)||quantity<1||quantity>1000)throw Error('Choose a category, item, unit and quantity from 1 to 1000.');return {title,unit,category:d.category,quantity,notes:String(d.notes||'').trim().slice(0,240)};}
export function mealPledgeTotal(item,previous,next){if(!Number.isInteger(next)||next<0||next>1000)throw Error('Enter a whole quantity.');const total=item.pledged-previous+next;if(total<0||total>item.quantity)throw Error('This quantity is no longer available. Choose a smaller amount.');return total;}
