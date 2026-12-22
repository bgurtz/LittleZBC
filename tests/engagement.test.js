import test from 'node:test';
import assert from 'node:assert/strict';
import {validMonthDay,celebrationDays,upcomingCelebrations,voteCounts,emptyCounts,pollDeadline,pollOpen,dailyQuestions,BUILTIN_QUESTIONS} from '../src/engagement.js';
test('celebrations store only valid month/day dates; leap birthdays supported',()=>{
 for(const d of ['02-29','12-31','01-01','04-30'])assert.equal(validMonthDay(d),true);
 for(const d of ['2020-06-02','02-30','04-31','00-12','13-01','12-00','1-01',''])assert.equal(validMonthDay(d),false);
});
test('celebrations cross calendar-year boundaries and only show shared dates',()=>{
 assert.deepEqual(celebrationDays('2026-12-30',4),['12-30','12-31','01-01','01-02']);
 const rows=[{id:'a',name:'A',birthday:'01-01',anniversary:''},{id:'b',name:'B',birthday:'',anniversary:'12-31'},{id:'c',name:'C',birthday:'02-03',anniversary:''}];
 assert.deepEqual(upcomingCelebrations(rows,'2026-12-30',4).map(r=>[r.id,r.kind,r.date]),[['b','anniversary','2026-12-31'],['a','birthday','2027-01-01']]);
});
test('poll totals support one vote, changing votes, withdrawal and invalid choices',()=>{
 let counts=voteCounts(emptyCounts(),'','a',2);assert.equal(counts.a,1);
 counts=voteCounts(counts,'a','b',2);assert.deepEqual(counts,{a:0,b:1,c:0,d:0,e:0});
 counts=voteCounts(counts,'b','',2);assert.deepEqual(counts,emptyCounts());
 assert.throws(()=>voteCounts(counts,'','e',2));assert.throws(()=>voteCounts(counts,'a','',2));
});
test('poll expiry uses midnight Central time including daylight saving',()=>{
 assert.equal(new Date(pollDeadline('2026-12-22')).toISOString(),'2026-12-23T06:00:00.000Z');
 assert.equal(new Date(pollDeadline('2026-06-22')).toISOString(),'2026-06-23T05:00:00.000Z');
 const deadline=pollDeadline('2026-12-22'),p={status:'open',closesAt:{toMillis:()=>deadline}};
 assert.equal(pollOpen(p,deadline-1),true);assert.equal(pollOpen(p,deadline),false);assert.equal(pollOpen({...p,status:'archived'},deadline-1),false);
});
test('daily trivia has five unique questions, references, stable answers and next-day rotation',()=>{
 const list=dailyQuestions([],'2026-12-22'),next=dailyQuestions([],'2026-12-23');
 assert.equal(BUILTIN_QUESTIONS.length,20);assert.equal(new Set(list.map(q=>q.id)).size,5);
 assert.deepEqual(list,dailyQuestions([],'2026-12-22'));assert.notDeepEqual(list,next);
 for(const q of BUILTIN_QUESTIONS){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert.ok(q.reference);assert.ok(q.options[q.correct]);}
});
