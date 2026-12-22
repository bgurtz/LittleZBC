import test from 'node:test';
import assert from 'node:assert/strict';
import {HELP_CATEGORIES,SHARE_CATEGORIES,listingPayload,canRespond,canTransitionResponse,helpNotification} from '../src/help-board.js';
const listing={kind:'request',title:' Need help ',description:'Mow the lawn',category:'Yard work',createdBy:'a',status:'open'};
test('help board normalizes listings and restricts categories',()=>{
 assert.equal(listingPayload(listing).title,'Need help');
 assert.ok(HELP_CATEGORIES.includes('Babysitting'));
 assert.ok(SHARE_CATEGORIES.includes('Tools'));
 assert.throws(()=>listingPayload({...listing,category:'Tools'}));
 assert.throws(()=>listingPayload({...listing,title:'x'.repeat(121)}));
 assert.deepEqual(listingPayload({...listing,photos:[{src:'fake'}]}).photos,[]);
});
test('childcare requires explicit adult confirmation',()=>{
 assert.throws(()=>listingPayload({...listing,category:'Babysitting'}));
 assert.equal(listingPayload({...listing,category:'Babysitting',adultConfirmed:true}).adultConfirmed,true);
});
test('only another member can respond to an open listing',()=>{
 assert.equal(canRespond(listing,'a'),false);
 assert.equal(canRespond(listing,'b'),true);
 assert.equal(canRespond({...listing,status:'fulfilled'},'b'),false);
});
test('owner accepts and declines; respondent can withdraw; no third party',()=>{
 const r={ownerUid:'a',respondentUid:'b',status:'pending'};
 assert.equal(canTransitionResponse(r,'a','accepted'),true);
 assert.equal(canTransitionResponse(r,'b','accepted'),false);
 assert.equal(canTransitionResponse(r,'b','withdrawn'),true);
 assert.equal(canTransitionResponse(r,'c','accepted'),false);
 assert.equal(canTransitionResponse(r,'a','accepted','closed'),false);
});
test('queued alert contains only participant ids and activity type, not private content',()=>{
 const r={ownerUid:'a',respondentUid:'b',listingId:'l',note:'private'};
 assert.deepEqual(helpNotification(r,'r','a','decision','r',123),{uid:'b',actorUid:'a',responseId:'r',listingId:'l',kind:'decision',activityId:'r',dueAt:123});
 assert.equal(helpNotification(r,'r','c','message','m',123),null);
});
