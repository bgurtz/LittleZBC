// Shared by the browser, notification sender, and reminder worker.
// Keep DEFAULT_FEATURES and featureOn() in sync with firestore.rules.
export const FEATURE_GROUPS=[
 ['Public church website',[
  ['announcements','Announcements','Church news, photos and video links'],
  ['calendar','Calendar, special events & RSVPs','Calendar dates, phone calendar export and attendance'],
  ['giving','Giving','Church giving links'],
  ['scripture','Daily scripture','Automatic daily verse and custom verses']]],
 ['Member ministries',[
  ['prayer','Prayer ministry','Regular and confidential prayer requests'],
  ['children','Children’s ministry','Classes, child records and attendance'],
  ['volunteer','Volunteer management','Positions, signups, reminders and rosters'],
  ['fellowship','Fellowship meals & potlucks','Food contributions and meal crews'],
  ['refreshments','Snack & refreshment signups','Class supplies and voluntary contributions'],
  ['celebrations','Birthdays & anniversaries','Opt-in member celebrations'],
  ['notifications','Phone notifications','Opt-in church updates and scheduled reminders']]],
 ['Optional modules',[
  ['community','Community feed','Posts, photos, reactions and comments'],
  ['messaging','Friends & private messaging','Friend requests and member conversations'],
  ['help','Helping Hands & Give & Share','Requests, offers and free item sharing'],
  ['testimonies','Testimonies','Member stories and moderator review'],
  ['pantry','Pantry inventory','Stock, reservations and supply reports'],
  ['polls','Church polls','Member voting and results'],
  ['trivia','Automatic Bible trivia','Rotating question bank, results and custom questions']]]
];
export const DEFAULT_FEATURES=Object.freeze(Object.fromEntries(FEATURE_GROUPS.flatMap(([group,rows])=>rows.map(([key])=>[key,group!=='Optional modules']))));
export const DEPENDENCIES=Object.freeze({fellowship:['calendar','volunteer'],refreshments:['children','volunteer','calendar'],pantry:['children']});
export function normalizeFeatures(input){return Object.fromEntries(Object.entries(DEFAULT_FEATURES).map(([key,value])=>[key,typeof input?.[key]==='boolean'?input[key]:value]));}
export function effectiveFeatures(input){const flags=normalizeFeatures(input);for(const [key,deps] of Object.entries(DEPENDENCIES))flags[key]=flags[key]&&deps.every(k=>flags[k]);return flags;}
export function lifeFeatures(flags){return Object.fromEntries(['celebrations','testimonies','polls','trivia'].map(k=>[k,flags[k]===true]));}
export function pageEnabled(page,flags){const m={events:'calendar',giving:'giving',announcements:'announcements',prayer:'prayer',volunteers:'volunteer',fellowship:'fellowship',children:'children',help:'help'};return page==='community'?flags.community||flags.messaging:page==='life'?Object.values(lifeFeatures(flags)).some(Boolean):m[page]?flags[m[page]]:true;}
export function permissionModule(key){return {calendar:'calendar',specialHours:'calendar',announcements:'announcements',giving:'giving',scripture:'scripture',notifications:'notifications',volunteer:'volunteer',fellowship:'fellowship',helpModerate:'help',communityModerate:'community',prayerModerate:'prayer',refreshmentManage:'refreshments',refreshmentVolunteer:'refreshments',pantryView:'pantry',pantryManage:'pantry',pantryReserve:'pantry',pantryReports:'pantry',childManage:'children',childEnroll:'children',childView:'children',childEdit:'children',childAttendance:'children',childCheckin:'children'}[key];}
export function responsibilityEnabled([,page,section],flags){
 if(!pageEnabled(page,flags))return false;
 if(page==='community'&&section==='')return flags.community;
 if(page==='children'&&section==='pantry')return flags.pantry;
 if(page==='children'&&section==='refreshments')return flags.refreshments;
 if(page==='admin'){const k=permissionModule(section);return k?flags[k]:section==='volunteers'?flags.volunteer:true;}
 return true;
}
export function notificationEnabled(kind,flags){const key={announcement:'announcements',hours:'calendar',event:'calendar',volunteer:'volunteer',volunteerAdmin:'volunteer',message:'messaging',community:'community',help:'help'}[kind];return flags.notifications&&(!key||flags[key]);}
export function decodeFeatureDocument(doc){return normalizeFeatures(Object.fromEntries(Object.entries(doc?.fields||{}).map(([k,v])=>[k,v?.booleanValue])));}
