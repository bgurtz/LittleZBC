// SSR structure smoke checks. Not a browser or real Firebase test.
import React from 'react';
import {renderToString} from 'react-dom/server';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const v=await createServer({server:{middlewareMode:true},appType:'custom'});
try{
 const {Home}=await v.ssrLoadModule('/src/main.jsx');
 const {DEFAULT_CONTENT}=await v.ssrLoadModule('/src/content-tools.jsx');
 const {AnnouncementFeed,EventPhotos,AnnouncementPhotos}=await v.ssrLoadModule('/src/announcement-tools.jsx');
 const {FeaturesContext,FeatureManager}=await v.ssrLoadModule('/src/feature-tools.jsx');
 const {effectiveFeatures,DEFAULT_FEATURES,lifeFeatures}=await v.ssrLoadModule('/src/features.js');
 const {Dashboard,MobileMemberNav}=await v.ssrLoadModule('/src/dashboard-tools.jsx');
 const flags=effectiveFeatures(),profile={name:'Test Admin',firstName:'Test',status:'approved',role:'admin'},user={uid:'test-account'},props={user,profile,events:[],specialHours:[],announcements:[],scripture:{enabled:true},now:Date.parse('2026-12-23T16:00:00Z'),classes:[],go:()=>{},lifeSettings:lifeFeatures(flags)};
 const render=(node,f)=>renderToString(React.createElement(FeaturesContext.Provider,{value:f},node));
 const homeProps={...props,content:DEFAULT_CONTENT,churchInfo:{address:'Test address',sundayMorning:'10 AM',sundayEvening:'6 PM',wednesday:'6 PM',phone:'555-0100'},openLogin:()=>{},openVolunteers:()=>{}};
 const home=render(React.createElement(Home,homeProps),flags);
 for(const text of ['Zephyr','Baptist Church','Service times','My Church','happening','Volunteer opportunities','Add to home screen','zephyr-church.webp'])assert.ok(home.includes(text),'Missing public element '+text);
 const paused=effectiveFeatures({...flags,calendar:false,volunteer:false,scripture:false,announcements:false,giving:false});
 const fixtures=[{src:'data:image/jpeg;base64,YWJj',alt:'Fellowship in the church hall'},{src:'data:image/jpeg;base64,ZGVm',alt:'A second photo <with text>'}];
 const announcement={id:'a',title:'Church news',body:'The announcement body',photos:fixtures};
 const captionHome=render(React.createElement(Home,{...homeProps,announcements:[announcement]}),flags);
 const captionFeed=render(React.createElement(AnnouncementFeed,{announcements:[announcement],full:true}),flags);
 for(const markup of [captionHome,captionFeed]){
  assert.equal((markup.match(/<figcaption class="announcement-photo-caption">/g)||[]).length,2);
  assert.ok(markup.includes('<figcaption class="announcement-photo-caption">Fellowship in the church hall</figcaption>'));
  assert.ok(markup.includes('A second photo &lt;with text&gt;'));
  assert.ok(markup.includes('View full photo')&&markup.includes('alt="Fellowship in the church hall"'));
 }
 const eventCaption=render(React.createElement(EventPhotos,{photos:fixtures.slice(0,1),title:'Event'}),flags);
 assert.ok(eventCaption.includes('<figcaption class="announcement-photo-caption">Fellowship in the church hall</figcaption>'));
 const blank=render(React.createElement(AnnouncementPhotos,{photos:[{...fixtures[0],alt:'  '}],title:'No caption',onView:()=>{}}),flags);
 assert.ok(!blank.includes('announcement-photo-caption'));
 const home2=render(React.createElement(Home,homeProps),paused);
 for(const text of ['happening','Volunteer opportunities','Ways to give','View calendar'])assert.ok(!home2.includes(text),'Paused public element '+text);
 const manager=render(React.createElement(FeatureManager,{settings:DEFAULT_FEATURES}),flags);
 assert.ok(manager.includes('Restore small church defaults')&&manager.includes('Feature management'));
 const dash=render(React.createElement(Dashboard,props),flags);
 for(const text of ['My responsibilities','Feature management','My volunteer commitments','My upcoming events','Church family celebrations'])assert.ok(dash.includes(text),'Missing '+text);
 for(const text of ['unread conversations','Church pantry','Helping Hands','Community moderation','Bible trivia'])assert.ok(!dash.includes(text),'Hidden module '+text);
 const dash2=render(React.createElement(Dashboard,{...props,lifeSettings:lifeFeatures(paused)}),paused);
 for(const text of ['My volunteer commitments','My upcoming events','My fellowship contributions','Refreshments','Calendar management'])assert.ok(!dash2.includes(text),'Paused module '+text);
 const nav=render(React.createElement(MobileMemberNav,{active:'dashboard',go:()=>{}}),flags);
 assert.ok(nav.includes('Prayer')&&!nav.includes('Community'));
 console.log('SSR structure checks passed for homepage, feature manager, default and dependency-paused dashboards, mobile nav, and photo caption rendering.');
}finally{await v.close()}
