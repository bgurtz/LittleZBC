// Private R2 binding; no public bucket and no access keys in the browser.
import {authorizeContext,config} from './push.js';
import {MAX_VIDEO_BYTES,videoKeyValid} from '../../src/video.js';
import {announcementExpired,specialEnded} from '../../src/lifecycle.js';
import {validDate,validateHours} from '../../src/schedule.js';
const CAP=8_000_000_000;
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function videoProject(env){const p=env.FIREBASE_PROJECT_ID||config(env)?.project_id;return /^[-a-z0-9]{4,63}$/.test(p||'')?p:null;}
function decode(v){if(v?.stringValue!==undefined)return v.stringValue;if(v?.booleanValue!==undefined)return v.booleanValue;if(v?.integerValue!==undefined)return Number(v.integerValue);if(v?.mapValue)return fields(v.mapValue.fields);if(v?.arrayValue)return (v.arrayValue.values||[]).map(decode);return null;}
function fields(f){return Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,decode(v)]));}
export async function publicDoc(project,path,fetcher=fetch){const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/'+path);if(r.status===404)return null;if(!r.ok)throw Error('Public content verification unavailable.');return fields((await r.json()).fields);}
export async function referenceState(project,key,now=Date.now(),fetcher=fetch){
 if(!videoKeyValid(key))return {referenced:false,active:false,preserve:false};
 const [kind,id]=key.split('/');let parent;
 if(kind==='announcement')parent=await publicDoc(project,'announcements/'+id,fetcher);
 else {const settings=await publicDoc(project,'siteSettings/public',fetcher);parent=settings?.specialHours?.find?.(e=>e.id===id);}
 if(!parent||parent.videoKey!==key)return {referenced:false,active:false,preserve:false};
 let expired=true;try{expired=kind==='announcement'?(!validDate(parent.expirationDate)||announcementExpired(parent,now)):!!validateHours(parent)||specialEnded(parent,now);}catch{}
 return {referenced:true,active:!expired,preserve:parent.preserveVideo===true};
}
export function videoHeaderValid(bytes,type){return type==='video/mp4'?bytes.length>=12&&String.fromCharCode(...bytes.slice(4,8))==='ftyp':type==='video/webm'&&bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;}
async function readBounded(request){const len=Number(request.headers.get('Content-Length')||0);if(len>MAX_VIDEO_BYTES)throw Error('Video exceeds 20 MB.');if(!request.body)throw Error('No video received.');const reader=request.body.getReader(),parts=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_VIDEO_BYTES){await reader.cancel();throw Error('Video exceeds 20 MB.');}parts.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return bytes;}
async function usage(bucket){let cursor,bytes=0,count=0;for(let i=0;i<3;i++){const page=await bucket.list({limit:500,...(cursor?{cursor}:{})});for(const o of page.objects){bytes+=o.size;count++;}if(!page.truncated)return {bytes,count,truncated:false};cursor=page.cursor;}return {bytes,count,truncated:true};}
export function rangeFor(header,size){if(!header)return null;const m=header.match(/^bytes=(\d*)-(\d*)$/);if(!m||(!m[1]&&!m[2]))throw Error('Invalid range');let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)throw Error('Invalid range');return {offset:start,length:end-start+1};}
// The modular edition intentionally does not accept or stream direct video uploads.
// Older media metadata is retained; use external video links instead.
export async function onRequest({request}){
 const url=new URL(request.url);
 if(request.method==='GET'&&url.searchParams.has('status'))return reply({configured:false});
 return reply({error:'Hosted video is disabled in LittleZBC v3.0. Use a YouTube or Facebook link.'},403);
}
