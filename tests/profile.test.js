import test from 'node:test';
import assert from 'node:assert/strict';
import {splitName,profileFields,profilePayload} from '../src/profile.js';
import {filterMembers} from '../src/schedule.js';
test('existing profiles without separate names are preserved and prefilled',()=>{
 assert.deepEqual(splitName('Brian Gurtz'),{firstName:'Brian',lastName:'Gurtz'});
 assert.deepEqual(splitName('Robert Baker Jr.'),{firstName:'Robert',lastName:'Baker Jr.'});
 const fields=profileFields({name:'Brian Gurtz',email:'owner@example.com',role:'owner',status:'approved',phone:'5551234'});
 assert.equal(fields.contactEmail,'owner@example.com');assert.equal(fields.firstName,'Brian');assert.equal(fields.lastName,'Gurtz');
 const payload=profilePayload({...fields,role:'admin',status:'approved',email:'other@example.com'});
 assert.equal(payload.name,'Brian Gurtz');assert.equal(payload.contactEmail,'owner@example.com');
 for(const key of ['role','status','email'])assert.equal(Object.hasOwn(payload,key),false);
});
test('profile requires names, allows optional address, bounds contact fields',()=>{
 assert.throws(()=>profilePayload({firstName:'Brian',lastName:' '}));
 assert.throws(()=>profilePayload({firstName:'Brian',lastName:'Gurtz',contactEmail:'not-an-email'}));
 assert.equal(profilePayload({firstName:' Brian ',lastName:' Gurtz ',city:'Zephyr'}).name,'Brian Gurtz');
});
test('explicit compound last names sort using actual surname',()=>{
 const members=[{name:'Maria de Vries',firstName:'Maria',lastName:'de Vries',status:'approved',role:'member'},{name:'John Smith',firstName:'John',lastName:'Smith',status:'approved',role:'member'}];
 assert.equal(filterMembers(members)[0].lastName,'de Vries');
});
