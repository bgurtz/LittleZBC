import test from 'node:test';
import assert from 'node:assert/strict';
import {firebaseWebConfig} from '../src/firebase-config.js';

const web = {
  VITE_FIREBASE_API_KEY:'fake-public-web-key',
  VITE_FIREBASE_AUTH_DOMAIN:'test-example.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID:'test-example',
  VITE_FIREBASE_MESSAGING_SENDER_ID:'123456',
  VITE_FIREBASE_APP_ID:'1:123456:web:abcdef',
  VITE_FIREBASE_STORAGE_BUCKET:'test-example.firebasestorage.app'
};
test('no Firebase project is silently selected when the configuration is missing',()=>{
  const {config,ready}=firebaseWebConfig({});
  assert.equal(ready,false);
  assert.equal(config.projectId,'');
  assert.equal(config.authDomain,'');
});
test('each explicit required Firebase web field is checked, not filled with test values',()=>{
  for(const key of Object.keys(web).filter(k=>!k.endsWith('STORAGE_BUCKET'))){
    assert.equal(firebaseWebConfig({...web,[key]:''}).ready,false,key);
    assert.equal(firebaseWebConfig({...web,[key]:'your_example_value'}).ready,false,key);
  }
});
test('complete explicit Firebase web settings work without Storage or VAPID keys',()=>{
  const {config,ready}=firebaseWebConfig({...web,VITE_FIREBASE_STORAGE_BUCKET:''});
  assert.equal(ready,true);
  assert.equal(config.projectId,'test-example');
  assert.equal(config.authDomain,'test-example.firebaseapp.com');
  assert.equal('storageBucket' in config,false);
});
