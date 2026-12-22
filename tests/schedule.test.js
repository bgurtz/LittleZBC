import test from 'node:test';
import assert from 'node:assert/strict';
import {applyHoursChange,churchToday,filterMembers,formatDate,formatTime,upcomingHours,validateHours} from '../src/schedule.js';
const base = {id:'a',date:'2027-03-30',start:'17:30',end:'20:00',label:'Easter week – Tuesday'};
test('validates calendar date and same-day ranges',()=>{
  assert.equal(validateHours(base),'');
  assert.ok(validateHours({...base,date:'2027-02-30'}));
  assert.ok(validateHours({...base,end:'12:00'}));
  assert.ok(validateHours({...base,label:''}));
  assert.equal(formatTime('17:30'),'5:30 PM');
  assert.match(formatDate(base.date),/Tuesday/);
});
test('special hours add, edit and remove without changing other entries',()=>{
  const other={...base,id:'b',date:'2027-04-02'};
  const added=applyHoursChange([other],{kind:'add',entry:base});
  assert.deepEqual(added,[base,other]);
  const edited={...base,label:'Updated label'};
  assert.deepEqual(applyHoursChange(added,{kind:'edit',entry:edited}),[edited,other]);
  assert.deepEqual(applyHoursChange(added,{kind:'remove',entry:base}),[other]);
  assert.throws(()=>applyHoursChange([],{kind:'edit',entry:base}));
});
test('public schedule uses Central date and hides past entries',()=>{
  assert.equal(churchToday(new Date('2027-03-30T03:00:00Z')),'2027-03-29');
  const past={...base,id:'p',date:'2027-03-28'};
  assert.deepEqual(upcomingHours([past,base],'2027-03-30'),[base]);
});
const members=[
 {name:'Andrew Young',role:'member',status:'approved',email:'ay@example.com'},
 {name:'Zoe Adams',role:'member',status:'pending'},
 {name:'Brian Gurtz',role:'owner',status:'approved'},
 {name:'Alice Zimmer',role:'admin',status:'approved'},
 {name:'Robert Baker Jr.',role:'member',status:'approved'},
 {name:'Cody Brown',role:'admin',status:'approved'},
];
test('admins first, surname order in each group, pending remains searchable',()=>{
  assert.deepEqual(filterMembers(members).map(m=>m.name),['Cody Brown','Brian Gurtz','Alice Zimmer','Zoe Adams','Robert Baker Jr.','Andrew Young']);
  assert.deepEqual(filterMembers(members,'YOUNG').map(m=>m.name),['Andrew Young']);
  assert.deepEqual(filterMembers(members,'ay@example').map(m=>m.name),['Andrew Young']);
  assert.deepEqual(filterMembers(members,'','pending').map(m=>m.name),['Zoe Adams']);
  assert.deepEqual(filterMembers(members,'admin').map(m=>m.name),['Cody Brown','Brian Gurtz','Alice Zimmer']);
});
