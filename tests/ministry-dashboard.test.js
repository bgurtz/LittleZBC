import test from 'node:test';
import assert from 'node:assert/strict';
import {classPayload,pantryPayload,pantryAvailable,planReservation,pledgeTotal,needPayload,isVolunteerNeed,needRemaining,nextSupplyReminder,nextClassDate} from '../src/ministry.js';
import {responsibilityLinks,eventCommitments,dashboardEvents,recentIncoming,microStamp,dueLabel} from '../src/dashboard.js';
import {hasPermission,canReadChild,canChildAction} from '../src/permissions.js';
const admin={role:'admin',status:'approved'},member={role:'member',status:'approved'};
test('class schedules, capacity and repeating days are validated without changing old classes',()=>{
 assert.deepEqual(classPayload({name:' Nursery '}),{name:'Nursery',description:'',days:[],start:'',end:'',location:'',ages:'',capacity:0});
 assert.throws(()=>classPayload({name:'Youth',days:['Sunday'],start:'11:00',end:'09:00'}));
 assert.throws(()=>classPayload({name:'Youth',days:['Sunday'],start:'09:00',end:'10:00',capacity:101}));
 const c=classPayload({name:'Youth',days:['Wednesday','Sunday','Sunday'],start:'09:00',end:'10:00',capacity:'15'});
 assert.deepEqual(c.days,['Sunday','Wednesday']);assert.equal(c.capacity,15);assert.equal(nextClassDate(c,'2026-12-22'),'2026-12-23');
});
test('reserve available inventory only; adjust previous reservation without double-counting',()=>{
 const pantry={stock:9,reserved:4};
 assert.equal(pantryAvailable(pantry),5);
 assert.equal(planReservation(null,{quantity:8},pantry),5);
 assert.equal(planReservation({reserved:3,pledged:2},{quantity:12},pantry),8);
 assert.equal(planReservation({reserved:3,pledged:2},{quantity:4},pantry),2);
 assert.throws(()=>planReservation({reserved:3,pledged:2},{quantity:1},pantry));
});
test('partial pledges cannot overbook need and withdrawal reopens quantity',()=>{
 const n={quantity:15,reserved:6,pledged:5,status:'open',mode:'volunteer'};
 assert.equal(needRemaining(n),4);assert.equal(pledgeTotal(n,2,6),9);
 assert.throws(()=>pledgeTotal(n,0,5));
 assert.equal(pledgeTotal(n,3,0),2);
 assert.equal(isVolunteerNeed({...n,status:'cancelled'}),false);
 assert.equal(isVolunteerNeed({...n,mode:'church'}),false);
});
test('valid need uses Central delivery date and permits only known sources, quantity and active classes',()=>{
 const c={id:'nursery',name:'Nursery',active:true,start:'09:00'};
 const draft={title:'Juice',unit:'boxes',quantity:15,date:'2026-12-27',time:'09:00',mode:'volunteer'};
 const n=needPayload(draft,c,Date.parse('2026-12-22T12:00:00Z'));
 assert.equal(n.dueAt.toISOString(),'2026-12-27T15:00:00.000Z');assert.equal(n.reminders,true);
 assert.throws(()=>needPayload({...draft,quantity:0},c,0));assert.throws(()=>needPayload(draft,{...c,active:false},0));
 assert.throws(()=>pantryPayload({name:'x',unit:'boxes',minimum:-1}));
 assert.equal(nextSupplyReminder(n.dueAt,Date.parse('2026-12-18T00:00:00Z')),Date.parse('2026-12-20T15:00:00Z'));
});
test('dashboard combines existing RSVP and saved event without duplicates, hides declined unsaved and expired events',()=>{
 const events=[{id:'a',title:'A',date:'2026-12-27',startTime:'09:00',endTime:'10:00',rsvpEnabled:true},{id:'b',title:'B',date:'2026-12-28',allDay:true},{id:'c',title:'C',date:'2026-12-21',allDay:true},{id:'d',title:'D',date:'2026-12-29',allDay:true}];
 const active=dashboardEvents(events,[],'2026-12-22',Date.parse('2026-12-22T12:00:00Z'));
 const mine=eventCommitments(active,{a_2026_12_27:{},'a_2026-12-27':{status:'going'},'d_2026-12-29':{status:'declined'}},[{eventId:'a',date:'2026-12-27'},{eventId:'b',date:'2026-12-28'}]);
 assert.deepEqual(mine.map(e=>e.id),['a','b']);assert.equal(mine[0].bookmarked,true);
});
test('staff shortcuts are permission-driven, pastoral access distinct, ordinary members have none',()=>{
 assert.deepEqual(responsibilityLinks(member),[]);
 assert.deepEqual(responsibilityLinks({...member,positions:['teacher']}),[]);
 const teacher={...member,positions:['teacher','counselor'],careRole:'counselor',permissions:{childEnroll:true,refreshmentManage:true,pantryView:true},classIds:['nursery']};
 const links=responsibilityLinks(teacher).map(l=>l[0]);assert.ok(links.includes('My classes'));assert.ok(links.includes('Refreshments'));assert.ok(links.includes('Church pantry'));assert.ok(links.includes('Confidential prayer & care'));assert.ok(!links.includes('Members & approvals'));
 assert.ok(responsibilityLinks(admin).length>=7);assert.equal(responsibilityLinks({...admin,status:'suspended'}).length,0);
 assert.equal(canReadChild(teacher,'teacher',{classId:'other',guardianUids:[]}),false);assert.equal(canChildAction(teacher,'childEnroll',{classId:'nursery'}),true);
});
test('unread conversation uses incoming message timestamp and reminder windows',()=>{
 const m={toUid:'u',fromUid:'f',createdAt:{seconds:50,nanoseconds:123000}};
 assert.equal(microStamp(m.createdAt),50000123);
 assert.equal(recentIncoming(m,'u',50000000),true);assert.equal(recentIncoming(m,'u',50000123),false);assert.equal(recentIncoming(m,'f',0),false);
 assert.equal(dueLabel(86400000*2,0),'Due in the next 3 days');
});
