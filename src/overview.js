import {millis,activeSignup} from './volunteer.js';
import {occurrenceEnded,listingActive} from './lifecycle.js';
import {needActive,needRemaining,isVolunteerNeed} from './ministry.js';
export function activeShifts(rows,now,days=30){
 return rows.filter(s=>!s.cancelled&&millis(s.endAt)>now&&millis(s.startAt)<=now+days*86400000)
 .map(s=>({...s,filled:Math.min(s.capacity,Math.max(0,s.taken||0)),unfilled:Math.max(0,s.capacity-(s.taken||0))}))
 .sort((a,b)=>millis(a.startAt)-millis(b.startAt));
}
export function shiftTotals(rows){return rows.reduce((t,s)=>({needed:t.needed+s.capacity,filled:t.filled+s.filled,unfilled:t.unfilled+s.unfilled}),{needed:0,filled:0,unfilled:0});}
export function filledRoster(rows){return rows.filter(activeSignup).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));}
export function upcomingMeals(events,now,today,until){return events.filter(e=>e.fellowship&&!e.cancelled&&e.date>=today&&e.date<=until&&!occurrenceEnded(e,now)).sort((a,b)=>a.date.localeCompare(b.date));}
export function mealNeeds(meals,items){const ids=new Set(meals.map(m=>m.id));return items.filter(i=>i.active&&ids.has(i.mealId)).map(i=>({...i,remaining:Math.max(0,i.quantity-(i.pledged||0))}));}
export function refreshmentNeeds(needs,now){return needs.filter(n=>needActive(n,now)&&isVolunteerNeed(n)&&needRemaining(n)>0).map(n=>({...n,remaining:needRemaining(n)}));}
export function helpNeeds(rows,uid,now){return rows.filter(r=>r.kind==='request'&&r.createdBy!==uid&&listingActive(r,now));}
