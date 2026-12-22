// Only canonical HTTPS video links; never trust arbitrary HTML or iframe URLs.
export const MAX_VIDEO_BYTES=20*1024*1024;
export const MAX_VIDEO_SECONDS=120;
const ytId=/^[A-Za-z0-9_-]{11}$/;
export function videoLink(raw){
 try{
  const u=new URL(String(raw).trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase(),p=u.pathname.split('/').filter(Boolean);
  if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host)){
   const id=host==='youtu.be'?p[0]:p[0]==='watch'?u.searchParams.get('v'):['shorts','live','embed'].includes(p[0])?p[1]:null;
   if(!ytId.test(id||''))return null;
   return {provider:'YouTube',href:'https://www.youtube.com/watch?v='+id,embed:'https://www.youtube-nocookie.com/embed/'+id};
  }
  if(['facebook.com','www.facebook.com','m.facebook.com','fb.watch'].includes(host)){
   if(!p.length||!(/\/videos\/|\/reel\/|\/watch\/?$|\/share\/v\//.test(u.pathname)||host==='fb.watch'))return null;
   return {provider:'Facebook',href:u.href.slice(0,700)};
  }
 }catch{}
 return null;
}
export function textVideoLinks(text){return [...new Map((String(text||'').match(/https:\/\/[^\s<>"']+/g)||[]).map(s=>videoLink(s.replace(/[.,;!?)]+$/,''))).filter(Boolean).map(v=>[v.href,v])).values()].slice(0,3);}
export function validateVideoLink(value){if(!String(value||'').trim())return '';const v=videoLink(value);if(!v)throw Error('Use a valid HTTPS YouTube or Facebook video link.');return v.href;}
export function videoKeyValid(key){return /^(announcement|special)\/[A-Za-z0-9_-]{1,128}\/[a-f0-9-]{36}\.(mp4|webm)$/.test(key||'');}
export function videoDimensions(w,h){if(!Number.isFinite(w)||!Number.isFinite(h)||w<2||h<2)throw Error('Invalid video dimensions.');const scale=Math.min(1,1280/Math.max(w,h),720/Math.min(w,h));return [Math.max(2,Math.floor(w*scale/2)*2),Math.max(2,Math.floor(h*scale/2)*2)];}
