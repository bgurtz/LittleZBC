import {referenceState,videoProject} from '../functions/api/video.js';
import {videoKeyValid} from '../src/video.js';
const CURSOR='_cleanup_cursor';
export async function cleanup(env,now=Date.now()){
 const bucket=env.VIDEO_BUCKET,project=videoProject(env);if(!bucket||!project)throw Error('Configure video bucket and Firebase project.');
 const old=await bucket.get(CURSOR);let cursor=old?await old.text():null,listed;
 try{listed=await bucket.list({limit:20,...(cursor?{cursor}:{})});}catch{listed=await bucket.list({limit:20});}
 let deleted=0;
 for(const o of listed.objects){
  if(!videoKeyValid(o.key)||now-+o.uploaded<86400000)continue;
  try{const state=await referenceState(project,o.key,now);if(!state.referenced||(!state.active&&!state.preserve)){await bucket.delete(o.key);deleted++;}}catch{/* Fail closed: keep files if Firebase cannot confirm their status. */}
 }
 if(listed.truncated&&listed.cursor)await bucket.put(CURSOR,listed.cursor);else await bucket.delete(CURSOR);
 return {checked:listed.objects.length,deleted};
}
export default {scheduled(_event,env,ctx){ctx.waitUntil(cleanup(env));}};
