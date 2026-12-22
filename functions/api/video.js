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
export async function onRequest({request,env}){
 const url=new URL(request.url),p=videoProject(env),bucket=env.VIDEO_BUCKET,configured=Boolean(p&&bucket);
 if(request.method==='GET'&&url.searchParams.has('status'))return reply({configured});
 if(!configured)return reply({error:'Hosted video storage is not configured.'},503);
 try{
  if(request.method==='GET'&&url.searchParams.has('usage')){const actor=await authorizeContext(request,p);if(!actor?.admin)return reply({error:'Administrator required.'},403);return reply(await usage(bucket));}
  if(request.method==='GET'||request.method==='HEAD'){
   const key=url.searchParams.get('key');if(!videoKeyValid(key))return reply({error:'Video not found.'},404);
   const state=await referenceState(p,key);if(!state.active)return reply({error:'Video not available.'},404);
   const head=await bucket.head(key);if(!head)return reply({error:'Video not found.'},404);
   let range;try{range=rangeFor(request.headers.get('Range'),head.size);}catch{return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+head.size}});}
   const headers=new Headers({'Content-Type':key.endsWith('.mp4')?'video/mp4':'video/webm','Cache-Control':'no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Content-Length':String(range?.length||head.size)});
   if(range)headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+head.size);
   if(request.method==='HEAD')return new Response(null,{status:range?206:200,headers});
   const object=await bucket.get(key,range?{range}:undefined);if(!object)return reply({error:'Video not found.'},404);return new Response(object.body,{status:range?206:200,headers});
  }
  if(request.method!=='POST')return reply({error:'Method not allowed.'},405);
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply({error:'Origin not allowed.'},403);
  const kind=url.searchParams.get('kind'),id=url.searchParams.get('id');
  if(!['announcement','special'].includes(kind)||! /^[A-Za-z0-9_-]{1,128}$/.test(id||''))return reply({error:'Invalid attachment target.'},400);
  const actor=await authorizeContext(request,p);if(!(actor?.admin||(kind==='announcement'?actor?.announcements:actor?.specialHours)))return reply({error:'Staff permission required.'},403);
  if(!(await publicDoc(p,'siteSettings/public'))?.videoUploadsEnabled)return reply({error:'Video uploads are disabled.'},403);
  const type=request.headers.get('Content-Type');if(!['video/mp4','video/webm'].includes(type))return reply({error:'Only compressed MP4 or WebM video is accepted.'},415);
  let bytes;try{bytes=await readBounded(request);}catch(e){return reply({error:e.message},413);}
  if(!videoHeaderValid(bytes,type))return reply({error:'Invalid video container.'},415);
  const stats=await usage(bucket);if(stats.truncated||stats.count>=400||stats.bytes+bytes.length>CAP)return reply({error:'Video storage limit reached. Share a link instead.'},409);
  const key=kind+'/'+id+'/'+crypto.randomUUID()+'.'+(type==='video/mp4'?'mp4':'webm');
  await bucket.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{uploadedBy:actor.uid}});
  return reply({key},201);
 }catch{return reply({error:'Video service temporarily unavailable. Try a link instead.'},503);}
}
