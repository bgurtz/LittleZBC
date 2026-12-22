import test from 'node:test';
import assert from 'node:assert/strict';
import {rsvpPayload,partyBreakdown,summarizeRsvps,MAX_PARTY_SIZE} from '../src/rsvp.js';
import {unreadComments,latestCommentStamp,reactionCounts,activityNotification} from '../src/community.js';
test('RSVP stores the adult/child split and validates positive total, max and integers',()=>{
 assert.deepEqual(rsvpPayload('going',2,3),{status:'going',adults:2,children:3,partySize:5});
 assert.deepEqual(rsvpPayload('maybe',0,2),{status:'maybe',adults:0,children:2,partySize:2});
 assert.deepEqual(rsvpPayload('declined',4,5),{status:'declined',adults:0,children:0,partySize:0});
 for(const [a,c] of [[0,0],[-1,2],[1,2.5],[MAX_PARTY_SIZE,1]])assert.throws(()=>rsvpPayload('going',a,c));
});
test('legacy responses retain total and do not invent an adult or child split',()=>{
 assert.deepEqual(partyBreakdown({partySize:4}),{adults:0,children:0,unknown:4,total:4});
 assert.deepEqual(partyBreakdown({partySize:5,adults:1,children:1}),{adults:0,children:0,unknown:5,total:5});
 const totals=summarizeRsvps([{status:'going',...rsvpPayload('going',2,3)},{status:'going',partySize:4},{...rsvpPayload('maybe',1,1)},{...rsvpPayload('declined',1,1)}]);
 assert.deepEqual(totals.going,{responses:2,adults:2,children:3,unknown:4,total:9});
 assert.deepEqual(totals.maybe,{responses:1,adults:1,children:1,unknown:0,total:2});
 assert.equal(totals.declined.total,0);
});
test('reactions and comments maintain counts, exclude own comments from unread',()=>{
 assert.deepEqual(reactionCounts([{kind:'like'},{kind:'like'},{kind:'love'},{kind:'praying'}]),{like:2,love:1,praying:1});
 const comments=[{createdBy:'me',createdAt:{seconds:100,nanoseconds:0}},{createdBy:'other',createdAt:{seconds:99,nanoseconds:0}},{createdBy:'other',createdAt:{seconds:101,nanoseconds:0}},{createdBy:'other',createdAt:null}];
 assert.equal(unreadComments(comments,'me',100e6).length,1);
 assert.equal(latestCommentStamp(comments),101e6);
 assert.equal(unreadComments(comments,'me',101e6).length,0);
});
test('notifications target the post author, not the wall owner or acting member',()=>{
 const post={id:'post-1',createdBy:'author',wallUid:'wall-owner'},stamp={timestamp:true};
 assert.equal(activityNotification(post,'author','reaction','author',stamp),null);
 assert.equal(activityNotification(post,'friend','delete','id',stamp),null);
 assert.deepEqual(activityNotification(post,'friend','comment','comment',stamp),{uid:'author',actorUid:'friend',postId:'post-1',kind:'comment',activityId:'comment',dueAt:stamp});
});
