import test from 'node:test';
import assert from 'node:assert/strict';
import {listingActive,listingExpiry,expiresAfter,listingStatus,eventArchived,specialEnded,shiftArchived,announcementExpired,archiveMatches,defaultAnnouncementExpiry,DAY_MS} from '../src/lifecycle.js';
import {scriptureAt,DEFAULT_SCRIPTURE} from '../src/scripture.js';
const now=Date.parse('2026-12-22T18:00:00Z');
test('advertisements use the selected duration and legacy records default to 30 days',()=>{
 for(const days of [3,7,10,30])assert.equal(expiresAfter(days,now),now+days*DAY_MS);
 assert.throws(()=>expiresAfter(60,now));
 assert.equal(listingExpiry({createdAt:new Date(now)}),now+30*DAY_MS);
 assert.equal(listingActive({status:'open',expiresAt:new Date(now)},now),false);
 assert.equal(listingStatus({status:'open',expiresAt:new Date(now)},now),'expired');
 assert.equal(listingActive({status:'closed',expiresAt:new Date(now+DAY_MS)},now),false);
});
test('finished same-day timed events and special hours archive at Central end time',()=>{
 const event={id:'x',title:'Morning',date:'2026-12-22',startTime:'09:00',endTime:'11:00'};
 assert.equal(eventArchived(event,now),true);
 assert.equal(eventArchived({...event,endTime:'13:00'},now),false);
 assert.equal(specialEnded({date:event.date,end:'11:00'},now),true);
 assert.equal(eventArchived({...event,allDay:true},now),false);
});
test('weekly series is archived only when its last uncancelled occurrence ends',()=>{
 const event={id:'x',title:'Morning',date:'2026-12-01',startTime:'09:00',endTime:'11:00',repeat:'weekly',repeatUntil:'2026-12-29'};
 assert.equal(eventArchived(event,now),false);
 assert.equal(eventArchived({...event,cancelledDates:['2026-12-29']},now),true);
 assert.equal(eventArchived({...event,cancelled:true},now),true);
});
test('volunteer archive includes cancelled and elapsed shifts',()=>{
 assert.equal(shiftArchived({endAt:new Date(now),cancelled:false},now),true);
 assert.equal(shiftArchived({endAt:new Date(now+1000),cancelled:false},now),false);
 assert.equal(shiftArchived({endAt:new Date(now+1000),cancelled:true},now),true);
});
test('announcement stays visible through the selected Central date, older records have no implicit expiry',()=>{
 assert.equal(announcementExpired({expirationDate:'2026-12-22'},now),false);
 assert.equal(announcementExpired({expirationDate:'2026-12-21'},now),true);
 assert.equal(announcementExpired({},now),false);
 assert.equal(defaultAnnouncementExpiry(now),'2027-01-21');
});
test('archive search combines case-insensitive title and date overlap',()=>{
 const e={title:'Sunday service',date:'2026-12-01',repeat:'weekly',repeatUntil:'2026-12-29'};
 assert.equal(archiveMatches(e,'SUNDAY','2026-12-22','2026-12-23'),true);
 assert.equal(archiveMatches(e,'SUNDAY','2027-01-01',''),false);
 assert.equal(archiveMatches(e,'Wednesday','',''),false);
});
test('scripture rotation is deterministic, switches in Central time, and honors custom and disabled modes',()=>{
 const morning=new Date('2026-12-22T16:00:00Z'),afterNoon=new Date('2026-12-22T18:00:00Z');
 assert.deepEqual(scriptureAt(DEFAULT_SCRIPTURE,morning),scriptureAt(DEFAULT_SCRIPTURE,afterNoon));
 assert.notDeepEqual(scriptureAt({frequency:'twice'},morning),scriptureAt({frequency:'twice'},afterNoon));
 assert.equal(scriptureAt({enabled:false},morning),null);
 assert.deepEqual(scriptureAt({mode:'custom',text:'Test verse',reference:'Reference'},morning),{text:'Test verse',reference:'Reference',custom:true});
});
