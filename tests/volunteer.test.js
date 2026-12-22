import test from 'node:test';
import assert from 'node:assert/strict';
import {validateShift,nextReminder,allowedVolunteerStatus,activeSignup,signupId,REMINDERS} from '../src/volunteer.js';
import {reminderDecision} from '../scheduler/worker.js';
const date='2099-06-01',now=Date.parse('2099-05-28T12:00:00Z');
const shift=validateShift({title:'Greeters',date,start:'09:00',end:'10:00',capacity:2},now);
const start=+shift.startAt;
test('volunteer shift validates Central date, time and capacity',()=>{
 assert.equal(shift.startAt.toISOString(),'2099-06-01T14:00:00.000Z');
 assert.equal(shift.capacity,2);
 assert.throws(()=>validateShift({title:'X',date,start:'09:00',end:'08:00',capacity:2},now));
 assert.throws(()=>validateShift({title:'X',date,start:'09:00',end:'10:00',capacity:41},now));
});
test('reminders use 48h, 24h, 10h, 5h and 2h before start, skipping past times',()=>{
 assert.deepEqual(REMINDERS,[2880,1440,600,300,120]);
 assert.equal(nextReminder(shift.startAt,now),start-48*3600000);
 assert.equal(nextReminder(shift.startAt,start-47*3600000),start-24*3600000);
 assert.equal(nextReminder(shift.startAt,start-3600000),null);
 const first=start-48*3600000;
 assert.deepEqual(reminderDecision(start,first,first+60000),{send:true,next:start-24*3600000});
 assert.equal(reminderDecision(start,first,first+31*60000).send,false);
 assert.equal(reminderDecision(start,first,start).send,false);
});
test('volunteer confirmation and check-in status restrictions',()=>{
 const signed={status:'signed_up'},confirmed={status:'confirmed'};
 assert.equal(signupId('shift','user'),'shift_user');
 assert.equal(activeSignup(signed),true);
 assert.equal(activeSignup({status:'cannot_attend'}),false);
 assert.equal(allowedVolunteerStatus(null,'signed_up',shift.startAt,now),true);
 assert.equal(allowedVolunteerStatus(signed,'confirmed',shift.startAt,now),true);
 assert.equal(allowedVolunteerStatus(confirmed,'on_my_way',shift.startAt,start-3*3600000),false);
 assert.equal(allowedVolunteerStatus(confirmed,'on_my_way',shift.startAt,start-2*3600000),true);
 assert.equal(allowedVolunteerStatus(confirmed,'here',shift.startAt,start),true);
 assert.equal(allowedVolunteerStatus({status:'here'},'cannot_attend',shift.startAt,start),false);
});
test('running late keeps capacity and is available only in the check-in window',()=>{
 const confirmed={status:'confirmed'},late={status:'running_late'};
 assert.equal(activeSignup(late),true);
 assert.equal(allowedVolunteerStatus(confirmed,'running_late',shift.startAt,start-7200001),false);
 assert.equal(allowedVolunteerStatus(confirmed,'running_late',shift.startAt,start-7200000),true);
 assert.equal(allowedVolunteerStatus(late,'on_my_way',shift.startAt,start-1000),true);
 assert.equal(allowedVolunteerStatus(late,'cannot_attend',shift.startAt,start-1000),true);
});
