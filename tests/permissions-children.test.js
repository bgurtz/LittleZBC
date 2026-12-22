import test from 'node:test';
import assert from 'node:assert/strict';
import {hasPermission,staffAccess,memberDirectoryAccess,canReadChild,canChildAction,accessPayload,canManageAccount,positionsFor} from '../src/permissions.js';
import {childPayload,attendanceTransition} from '../src/children.js';
import {authErrorMessage} from '../src/account.js';
import {validAccountAction,recentAuth,canTarget} from '../functions/api/accounts.js';
const member={role:'member',status:'approved'};
const admin={role:'admin',status:'approved'};
const child={classId:'nursery',guardianUids:['parent']};
test('wrong password and invalid credential show an inline-safe, non-enumerating error',()=>{
 for(const code of ['auth/invalid-credential','auth/wrong-password','auth/user-not-found'])assert.match(authErrorMessage({code}),/Incorrect email or password/);
});
test('titles do not confer operational permissions; administrators retain all operational access',()=>{
 assert.equal(hasPermission({...member,positions:['teacher']},'childEdit'),false);
 assert.equal(staffAccess({...member,positions:['office']}),false);
 assert.equal(hasPermission(admin,'childManage'),true);
 assert.equal(hasPermission({...admin,status:'suspended'},'childManage'),false);
 assert.equal(memberDirectoryAccess({...member,permissions:{memberApprove:true}}),true);
 assert.equal(hasPermission(member,'notifications'),false);
 assert.equal(hasPermission({...member,permissions:{notifications:true}},'notifications'),true);
});
test('class scope and permission type are independent of guardian read access',()=>{
 const teacher={...member,classIds:['nursery'],permissions:{childEdit:true}};
 assert.equal(canReadChild(teacher,'teacher',child),true);
 assert.equal(canChildAction(teacher,'childEdit',child),true);
 assert.equal(canChildAction(teacher,'childCheckin',child),false);
 assert.equal(canReadChild(teacher,'teacher',{...child,classId:'youth'}),false);
 assert.equal(canReadChild(member,'parent',child),true);
 assert.equal(canChildAction(member,'childEdit',child),false);
 assert.equal(canReadChild({...member,status:'suspended'},'parent',child),false);
});
test('admin can assign multiple titles and individual permissions, but owner elevation is blocked',()=>{
 const payload=accessPayload({role:'member',positions:['teacher','pastor','teacher','madeup'],permissions:{childEdit:true,childCheckin:false,owner:true},classIds:['nursery','nursery']},member);
 assert.deepEqual(payload,{role:'member',positions:['teacher','pastor'],careRole:'pastor',permissions:{childEdit:true},classIds:['nursery']});
 assert.deepEqual(positionsFor({careRole:'counselor'}),['counselor']);
 assert.throws(()=>accessPayload({role:'owner',positions:[],permissions:{},classIds:[]},member));
 assert.equal(canManageAccount(admin,'a',{...member,id:'a'}),false);
 assert.equal(canManageAccount(admin,'a',{...member,role:'owner',id:'b'}),false);
});
test('child profile validates required name and guardian count and strips unrelated fields',()=>{
 assert.throws(()=>childPayload({firstName:'',lastName:'Test'}));
 assert.throws(()=>childPayload({firstName:'Child',lastName:'Test',guardianUids:['1','2','3','4','5']}));
 const c=childPayload({firstName:' Child ',lastName:' Test ',guardianUids:['p','p'],classId:'nursery',privateNotes:'not included'});
 assert.equal(c.firstName,'Child');assert.deepEqual(c.guardianUids,['p']);assert.equal(c.privateNotes,undefined);
});
test('check-out requires an existing check-in and verified pickup name; no overwrite of checked out record',()=>{
 assert.throws(()=>attendanceTransition(null,'checked_out','Parent'));
 const checkin=attendanceTransition(null,'checked_in');assert.equal(checkin.checkedInAt,'server');
 assert.throws(()=>attendanceTransition(checkin,'checked_out','  '));
 const out=attendanceTransition({...checkin,checkedInAt:123},'checked_out',' Parent ');
 assert.deepEqual(out,{status:'checked_out',checkedInAt:123,checkedOutAt:'server',pickupName:'Parent'});
 assert.throws(()=>attendanceTransition(out,'present'));
});
test('server account action validates target, length and reauthentication window',()=>{
 const now=Date.now(),token=auth_time=>'x.'+Buffer.from(JSON.stringify({auth_time})).toString('base64url')+'.x';
 assert.equal(recentAuth(token(Math.floor(now/1000)-60),now),true);
 assert.equal(recentAuth(token(Math.floor(now/1000)-601),now),false);
 assert.equal(recentAuth('bad',now),false);
 assert.equal(validAccountAction({uid:'u',action:'password',password:'short'}),null);
 assert.ok(validAccountAction({uid:'u',action:'password',password:'long-password'}));
 assert.equal(validAccountAction({uid:'u',action:'delete',password:'no'}),null);
 assert.equal(canTarget('a',{uid:'b',role:'owner',status:'approved'},'password'),false);
 assert.equal(canTarget('a',{uid:'a',role:'admin',status:'approved'},'password'),false);
 assert.equal(canTarget('a',{uid:'b',role:'member',status:'approved'},'delete'),false);
 assert.equal(canTarget('a',{uid:'b',role:'member',status:'deleting'},'delete'),true);
});
