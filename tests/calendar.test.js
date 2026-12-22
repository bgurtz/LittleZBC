import test from 'node:test';
import assert from 'node:assert/strict';
import {addDays,shiftMonth,monthCells,occurrences,upcomingEvents,normalizeEvent,eventTime,calendarFile,centralInstant,validateEvent,legacyTime,reminderValues,googleCalendarUrl} from '../src/calendar.js';
const event={id:'church-service',title:'Sunday worship',date:'2027-03-07',startTime:'09:30',endTime:'12:00',category:'Worship',repeat:'weekly',repeatUntil:'2027-04-04',reminders:[1440,120,30],rsvpEnabled:true,description:'Everyone is welcome.',location:'Zephyr Baptist Church'};
test('month and calendar math includes leap dates, year boundaries and full weeks',()=>{
 assert.equal(addDays('2028-02-28',1),'2028-02-29');
 assert.equal(shiftMonth('2026-12-01',1),'2027-01-01');
 assert.equal(shiftMonth('2027-01-01',-1),'2026-12-01');
 const cells=monthCells('2027-03-01');assert.equal(cells[0],'2027-02-28');assert.equal(cells.at(-1),'2027-04-03');assert.equal(cells.length%7,0);
});
test('weekly recurrence starts on first scheduled weekday, ends on repeatUntil, and preserves canceled dates',()=>{
 const entries=occurrences([{...event,cancelledDates:['2027-03-21']}],'2027-03-10','2027-04-15');
 assert.deepEqual(entries.map(e=>e.date),['2027-03-14','2027-03-21','2027-03-28','2027-04-04']);
 assert.equal(entries[1].cancelled,true);assert.equal(entries[2].cancelled,false);
 assert.deepEqual(upcomingEvents([{...event,cancelledDates:['2027-03-21']}],[],'2027-03-10').map(e=>e.date),['2027-03-14','2027-03-28','2027-04-04']);
 assert.equal(upcomingEvents([{...event,cancelled:true}],[],'2027-03-10').length,0);
});
test('legacy free-text times are compatible, and unclear times are left unchanged',()=>{
 assert.deepEqual(legacyTime('9:30 AM – 12:00 PM'),{startTime:'09:30',endTime:'12:00'});
 assert.deepEqual(legacyTime('6:00 PM'),{startTime:'18:00',endTime:''});
 assert.deepEqual(legacyTime('after lunch'),{});
 const e=normalizeEvent({id:'old',title:'Old event',date:'2027-01-01',time:'after lunch'});
 assert.equal(eventTime(e),'after lunch');assert.equal(e.startTime,'');
});
test('special hours automatically appear as standalone calendar dates',()=>{
 const entries=occurrences([],'2027-03-01','2027-03-31',[{id:'easter',date:'2027-03-28',label:'Easter service',start:'09:30',end:'12:00'}]);
 assert.equal(entries[0].key,'special-easter_2027-03-28');assert.equal(entries[0].specialHours,true);assert.equal(entries[0].rsvpEnabled,false);
});
test('Central time exports honor winter and summer UTC offsets and reject nonexistent spring-forward times',()=>{
 assert.equal(centralInstant('2027-03-07','09:30').toISOString(),'2027-03-07T15:30:00.000Z');
 assert.equal(centralInstant('2027-03-14','09:30').toISOString(),'2027-03-14T14:30:00.000Z');
 assert.throws(()=>centralInstant('2027-03-14','02:30'),/daylight saving/);
 assert.equal(centralInstant('2027-11-07','01:30').toISOString(),'2027-11-07T06:30:00.000Z');
});
test('iCalendar exports selected date only, unique UID and administrator alerts',()=>{
 const e=occurrences([event],'2027-03-28','2027-03-28')[0];
 const file=calendarFile(e,new Date('2026-12-21T12:00:00Z'));
 assert.match(file,/DTSTART:20270328T143000Z\r\n/);
 assert.match(file,/DTEND:20270328T170000Z\r\n/);
 assert.match(file,/UID:church-service-2027-03-28@littlezbc.church/);
 assert.equal((file.match(/BEGIN:VALARM/g)||[]).length,3);
 assert.match(file,/TRIGGER:-PT1440M/);assert.match(file,/TRIGGER:-PT120M/);assert.match(file,/TRIGGER:-PT30M/);
 assert.ok(!file.includes('RRULE'));assert.ok(file.endsWith('END:VCALENDAR\r\n'));
});
test('calendar export escapes event content, folds UTF-8 lines, and uses exclusive end for all-day',()=>{
 const file=calendarFile({...event,allDay:true,title:'a, b; c\nBEGIN:VALARM',description:'🙏'.repeat(100),repeat:'none'});
 assert.match(file,/SUMMARY:a\\, b\\; c\\nBEGIN:VALARM/);
 assert.match(file,/DTSTART;VALUE=DATE:20270307/);
 assert.match(file,/DTEND;VALUE=DATE:20270308/);
 assert.ok(!file.includes('\r\nBEGIN:VALARM'));
 for(const line of file.split('\r\n'))assert.ok(new TextEncoder().encode(line).length<=75);
 assert.throws(()=>calendarFile({...event,cancelled:true}),/not available/);
});
test('event validation prevents invalid times, repeats, and unsupported alerts',()=>{
 assert.equal(validateEvent(event),'');assert.match(validateEvent({...event,endTime:'08:30'}),/ending|end time/);
 assert.match(validateEvent({...event,repeatUntil:'2030-01-01'}),/two years/);
 assert.match(validateEvent({...event,startTime:'02:30',endTime:'03:30'}),/daylight saving/);
 assert.deepEqual(reminderValues([30,30,1440,9999,0]),[1440,30,0]);
});

test('Google Calendar fallback uses the same UTC times for the selected occurrence',()=>{
 const e=occurrences([event],'2027-03-28','2027-03-28')[0];
 const url=new URL(googleCalendarUrl(e));
 assert.equal(url.hostname,'calendar.google.com');
 assert.equal(url.searchParams.get('dates'),'20270328T143000Z/20270328T170000Z');
 assert.equal(url.searchParams.get('text'),event.title);
 assert.equal(googleCalendarUrl({...event,cancelled:true}),'');
});
