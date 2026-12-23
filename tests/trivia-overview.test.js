import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BANK_SIZE,BANK_START,DAY,HALF,DEFAULT_SEGMENT,triviaRound,nextRound,planCadence,questionFor,questionByKey,countAnswer,emptyTriviaCounts,totalAnswers,validQuestion} from '../src/trivia.js';
import {activeShifts,shiftTotals,filledRoster,upcomingMeals,mealNeeds,refreshmentNeeds,helpNeeds} from '../src/overview.js';
const bank=JSON.parse(readFileSync(new URL('../public/data/bible-trivia-v1.json',import.meta.url)));
test('all 750 bank questions have unique original prompts, four distinct choices and references',()=>{
 assert.equal(bank.length,BANK_SIZE);
 assert.equal(new Set(bank.map(q=>q.question.toLowerCase())).size,BANK_SIZE);
 assert.equal(new Set(bank.map(q=>q.id)).size,BANK_SIZE);
 const counts={};for(const q of bank){validQuestion(q);counts[q.category]=(counts[q.category]||0)+1;}
 assert.deepEqual(counts,{'Old Testament':150,'New Testament':150,'Jesus':100,'People and relationships':100,'Miracles and parables':75,'History and geography':75,'Family':50,'Challenge':50});
 const keys=[0,1,2,3].map(i=>bank.filter(q=>q.correct===i).length);assert.ok(keys.every(n=>n>130&&n<250));
});
test('daily rounds stay identical for every member and rotate once per 24 hours without repeats',()=>{
 const seq=Array.from({length:750},(_,i)=>triviaRound(null,BANK_START+i*DAY+1000).index);
 assert.equal(new Set(seq).size,750);
 assert.equal(triviaRound(null,BANK_START+DAY-1).index,0);
 assert.equal(triviaRound(null,BANK_START+DAY).index,1);
 assert.equal(triviaRound(null,BANK_START+750*DAY).index,seq[0]);
});
test('two daily rounds are unique for 375 days; switching cadence advances the sequence and preserves previous result',()=>{
 const now=BANK_START+15*DAY+HALF/2,config=planCadence(null,now,'twice'),effective=config.next.startMs;
 assert.equal(config.next.sequence,16);
 const prev=triviaRound(config,effective-1),next=triviaRound(config,effective);
 assert.equal(prev.sequence+1,next.sequence);assert.equal(next.endMs-next.startMs,HALF);
 assert.equal(new Set(Array.from({length:750},(_,i)=>triviaRound(config,effective+i*HALF).index)).size,750);
 const back=planCadence(config,effective+HALF+1000,'daily');
 const switched=back.next.startMs;assert.equal(triviaRound(back,switched-1).sequence+1,triviaRound(back,switched).sequence);assert.equal(triviaRound(back,switched).mode,'daily');
 assert.equal(triviaRound(back,effective-1).sequence,prev.sequence);
 assert.equal(planCadence(config,now,'daily').next,null);
});
test('custom question replaces only its exact window and old result keeps stable bank key',()=>{
 const r=triviaRound(null,BANK_START+DAY),q={question:'Custom?',options:['A','B','C','D'],correct:1,reference:'John 3:16',revision:'custom-revision',startMs:r.startMs,endMs:r.endMs};
 assert.equal(questionFor(r,bank,null).id,bank[r.index].id);
 assert.equal(questionFor(r,bank,q).questionKey,q.revision);
 assert.equal(questionFor(nextRound(null,r.startMs),bank,q).questionKey,'bank:2');
 assert.equal(questionByKey('bank:1',bank,null).question,bank[1].question);
 assert.equal(questionByKey(q.revision,bank,q).correct,1);
 assert.throws(()=>validQuestion({...q,options:['A','a','B','C']}));
});
test('aggregate counters only increment the selected valid option',()=>{
 let counts=countAnswer(emptyTriviaCounts(),'b');assert.deepEqual(counts,{a:0,b:1,c:0,d:0});
 counts=countAnswer(counts,'a');assert.equal(totalAnswers(counts),2);assert.equal(counts.d,0);
 assert.throws(()=>countAnswer(counts,'e'));
});
test('volunteer overview excludes cancelled and expired positions and counts filled/unfilled slots',()=>{
 const now=Date.UTC(2026,11,22),shift=(id,taken,startAt=now+DAY,endAt=now+2*DAY,cancelled=false)=>({id,capacity:4,taken,startAt,endAt,cancelled});
 const rows=activeShifts([shift('a',2),shift('b',4),shift('expired',1,now-DAY,now-1),shift('cancelled',0,now+DAY,now+2*DAY,true),shift('future',1,now+31*DAY,now+32*DAY)],now);
 assert.deepEqual(rows.map(r=>r.id),['a','b']);assert.deepEqual(shiftTotals(rows),{needed:8,filled:6,unfilled:2});
 assert.deepEqual(filledRoster([{name:'B',status:'signed_up'},{name:'A',status:'here'},{name:'C',status:'cannot_attend'}]).map(r=>r.name),['A','B']);
});
test('potluck and refreshment summaries exclude cancelled, inactive, covered and expired requests',()=>{
 const now=Date.UTC(2026,11,22,12),meals=upcomingMeals([{id:'a',fellowship:true,date:'2026-12-23',endTime:'12:00'},{id:'b',fellowship:true,cancelled:true,date:'2026-12-24'}],now,'2026-12-22','2027-01-21');
 const list=mealNeeds(meals,[{id:'food',mealId:'a',active:true,quantity:10,pledged:6},{id:'done',mealId:'a',active:true,quantity:4,pledged:4},{id:'inactive',mealId:'a',active:false,quantity:10,pledged:0},{id:'cancelled',mealId:'b',active:true,quantity:4,pledged:0}]);assert.deepEqual(list.map(i=>[i.id,i.remaining]),[['food',4],['done',0]]);
 const need={status:'open',mode:'volunteer',dueAt:now+DAY,quantity:5,reserved:2,pledged:1};
 assert.deepEqual(refreshmentNeeds([{...need,id:'n'},{...need,mode:'church',id:'c'},{...need,dueAt:now-1,id:'x'},{...need,pledged:3,id:'f'}],now).map(r=>[r.id,r.remaining]),[['n',2]]);
 assert.deepEqual(helpNeeds([{id:'one',kind:'request',status:'open',createdBy:'other',expiresAt:now+DAY},{id:'two',kind:'offer',status:'open',createdBy:'other',expiresAt:now+DAY},{id:'three',kind:'request',status:'open',createdBy:'self',expiresAt:now+DAY}], 'self',now).map(r=>r.id),['one']);
});
