import test from 'node:test';
import assert from 'node:assert/strict';
import {canChangeAccountType,requestReset,RESET_CONFIRMATION} from '../src/account.js';
import {canReadPrayer,canChangeCareRole,prayerCategory,prayerPayload,prayerAccess} from '../src/prayer.js';
const role=(role,careRole='none',status='approved')=>({role,careRole,status});
test('all approved administrators can change other approved member and administrator account types',()=>{
 for(const actor of [role('admin'),role('owner')]){
  for(const target of [{id:'b',...role('member')},{id:'b',...role('admin')}])assert.equal(canChangeAccountType(actor,'a',target),true);
  assert.equal(canChangeAccountType(actor,'a',{id:'a',...role('admin')}),false);
  assert.equal(canChangeAccountType(actor,'a',{id:'b',...role('owner')}),false);
  assert.equal(canChangeAccountType(actor,'a',{id:'b',...role('member','none','pending')}),false);
 }
 assert.equal(canChangeAccountType(role('member'),'a',{id:'b',...role('member')}),false);
 assert.equal(canChangeAccountType(role('admin','none','pending'),'a',{id:'b',...role('member')}),false);
});
test('care designations are independent of account administration and cannot be self assigned',()=>{
 assert.equal(canChangeCareRole(role('admin'),'a',{id:'b',...role('member')}),true);
 assert.equal(canChangeCareRole(role('admin'),'a',{id:'b',...role('owner')}),true);
 assert.equal(canChangeCareRole(role('admin'),'a',{id:'a',...role('admin')}),false);
 assert.equal(canChangeCareRole(role('member','pastor'),'a',{id:'b',...role('member')}),false);
 assert.equal(canChangeCareRole(role('admin'),'a',{id:'b',...role('member','none','pending')}),false);
});
test('prayer permissions follow designated care role, never general admin privilege',()=>{
 assert.deepEqual(prayerAccess(null),[]);
 assert.deepEqual(prayerAccess(role('admin')),['regular']);
 assert.deepEqual(prayerAccess(role('owner')),['regular']);
 assert.deepEqual(prayerAccess(role('member')),['regular']);
 assert.deepEqual(prayerAccess(role('member','counselor')),['regular','counseling']);
 assert.deepEqual(prayerAccess(role('member','pastor')),['regular','counseling','pastor','legacy']);
 assert.deepEqual(prayerAccess(role('admin','pastor','pending')),[]);
 assert.equal(canReadPrayer(role('admin'),'pastor'),false);
});
test('legacy requests do not become public or regular; new payload has explicit audience',()=>{
 assert.equal(prayerCategory({private:false}),'legacy');
 assert.equal(prayerCategory({private:true}),'legacy');
 assert.equal(prayerCategory({category:'regular'}),'regular');
 assert.equal(prayerCategory({}),'unknown');
 assert.deepEqual(prayerPayload('pastor',' Please pray. '),{category:'pastor',request:'Please pray.'});
 assert.throws(()=>prayerPayload('private','test'));
 assert.throws(()=>prayerPayload('regular',''));
 assert.throws(()=>prayerPayload('counseling','x'.repeat(1201)));
});
test('recovery sends to trimmed email and does not distinguish missing accounts',async()=>{
 let address;
 assert.equal(await requestReset(async e=>address=e,' test@example.test '),RESET_CONFIRMATION);
 assert.equal(address,'test@example.test');
 for(const code of ['auth/user-not-found','auth/user-disabled'])assert.equal(await requestReset(async()=>{throw {code};},address),RESET_CONFIRMATION);
 await assert.rejects(()=>requestReset(async()=>{},'not an email'),/valid/);
 await assert.rejects(()=>requestReset(async()=>{throw {code:'auth/too-many-requests'};},address),/wait/);
});
