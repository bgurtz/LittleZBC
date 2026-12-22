import React,{useEffect,useState,useRef} from 'react';
import {Play,Video,ExternalLink,Trash2} from 'lucide-react';
import {auth,db} from './firebase';
import {doc,setDoc} from 'firebase/firestore';
import {videoLink,textVideoLinks,validateVideoLink,videoKeyValid,videoDimensions,MAX_VIDEO_BYTES,MAX_VIDEO_SECONDS} from './video';
export function VideoLinks({text,link}){
 const links=[...new Map([videoLink(link),...textVideoLinks(text)].filter(Boolean).map(v=>[v.href,v])).values()].slice(0,3);
 return links.length?<div className="video-links">{links.map(v=><VideoLinkCard key={v.href} item={v}/>)}</div>:null;
}
function VideoLinkCard({item}){const [playing,setPlaying]=useState(false);return <div className="video-link-card">{playing&&item.embed?<iframe title="YouTube video" src={item.embed} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<button type="button" className="video-play" onClick={()=>item.embed?setPlaying(true):window.open(item.href,'_blank','noopener,noreferrer')}><Play size={23}/><span>Watch on {item.provider}</span></button>}<a href={item.href} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/> Open video link</a></div>;}
export function PublishedVideo({kind,id,videoKey,link,text}){return <><VideoLinks text={text} link={link}/>{videoKeyValid(videoKey)&&videoKey.startsWith(kind+'/'+id+'/')&&<video className="published-video" controls playsInline preload="none" src={'/api/video?key='+encodeURIComponent(videoKey)} aria-label="Church video">Your device cannot play this video.</video>}</>;}
export async function compressVideo(file,onProgress=()=>{},signal){
 if(!file?.type?.startsWith('video/')||file.size>300*1024*1024)throw Error('Choose a video under 300 MB before compression.');
 if(!globalThis.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!globalThis.AudioContext)throw Error('This browser cannot compress video. Share a video link instead.');
 const types=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];
 const mimeType=types.find(t=>MediaRecorder.isTypeSupported(t));if(!mimeType)throw Error('No compatible video compressor. Use a link instead.');
 const url=URL.createObjectURL(file),video=document.createElement('video');video.preload='auto';video.playsInline=true;
 let context,stream,recorder,raf,abort,timeout,onVisibility;
 try{
  context=new AudioContext();const resumed=context.resume();resumed.catch(()=>{});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Video metadata could not be read.')),15000);video.onloadedmetadata=()=>{clearTimeout(timer);resolve();};video.onerror=()=>{clearTimeout(timer);reject(Error('This video format could not be read.'));};video.src=url;});
  if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>MAX_VIDEO_SECONDS)throw Error('Select a video that is two minutes or shorter.');
  if(signal?.aborted)throw Error('Compression cancelled.');
  const [width,height]=videoDimensions(video.videoWidth,video.videoHeight),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Video compression is unavailable.');
  stream=canvas.captureStream(24);await Promise.race([resumed,new Promise((_,reject)=>setTimeout(()=>reject(Error('Audio processing not available; share a video link instead.')),8000))]);
  const source=context.createMediaElementSource(video),dest=context.createMediaStreamDestination();source.connect(dest);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  const rate=Math.min(1200000,Math.floor((MAX_VIDEO_BYTES*8*.86)/video.duration)-64000);
  recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:Math.max(240000,rate),audioBitsPerSecond:64000});
  const chunks=[];let bytes=0,failed='';
  return await new Promise((resolve,reject)=>{
   const stop=(error='')=>{if(error)failed=error;if(recorder.state!=='inactive')recorder.stop();else reject(Error(failed||'Compression failed.'));};
   onVisibility=()=>{if(document.hidden)stop('Compression stopped because the browser was hidden. Keep this page open and try again.');};document.addEventListener('visibilitychange',onVisibility);
   abort=()=>stop('Compression cancelled.');signal?.addEventListener('abort',abort,{once:true});
   recorder.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);bytes+=e.data.size;if(bytes>MAX_VIDEO_BYTES)stop('Compressed video exceeds 20 MB. Use a shorter clip or a link.');}};
   recorder.onerror=()=>stop('Video compression failed. Share a link instead.');
   recorder.onstop=()=>{const blob=new Blob(chunks,{type:mimeType.startsWith('video/mp4')?'video/mp4':'video/webm'});if(failed||!blob.size||blob.size>MAX_VIDEO_BYTES)reject(Error(failed||'Compressed video exceeds the limit.'));else{onProgress(100);resolve(blob);}};
   video.onended=()=>stop();video.onerror=()=>stop('The video could not be decoded.');
   timeout=setTimeout(()=>stop('Compression timed out. Try a shorter clip.'),(video.duration+30)*1000);
   const draw=()=>{if(recorder.state==='inactive')return;ctx.drawImage(video,0,0,width,height);onProgress(Math.min(99,Math.round(video.currentTime/video.duration*100)));raf=requestAnimationFrame(draw);};
   recorder.start(1000);video.play().then(draw).catch(()=>stop('Allow playback to compress the video, or use a link.'));
  });
 }finally{clearTimeout(timeout);document.removeEventListener('visibilitychange',onVisibility);signal?.removeEventListener('abort',abort);cancelAnimationFrame(raf);video.pause();stream?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
export function VideoEditor({value,onChange,kind,enabled,disabled,processing,onProcessing}){
 const [progress,setProgress]=useState(0),[error,setError]=useState(''),[preview,setPreview]=useState(''),[ready,setReady]=useState(false),[selected,setSelected]=useState(null);const controller=useRef(null);
 useEffect(()=>{let live=true;fetch('/api/video?status=1').then(r=>r.ok?r.json():null).then(d=>{if(live)setReady(d?.configured===true);}).catch(()=>{});return()=>{live=false;controller.current?.abort();};},[]);
 useEffect(()=>{if(!value.videoBlob){setPreview('');return;}const u=URL.createObjectURL(value.videoBlob);setPreview(u);return()=>URL.revokeObjectURL(u);},[value.videoBlob]);
 function choose(e){const f=e.target.files?.[0];e.target.value='';if(f){setSelected(f);setError('');onChange({videoPending:true});}}
 async function encode(){const f=selected;if(!f)return;setError('');onProcessing(true);setProgress(0);controller.current=new AbortController();try{const videoBlob=await compressVideo(f,setProgress,controller.current.signal);onChange({videoBlob,videoKey:'',videoLink:'',videoPending:false});setSelected(null);}catch(e){setError(e.message);}finally{onProcessing(false);controller.current=null;}}
 return <div className="video-editor"><label>Video link (YouTube or Facebook, optional)<input type="url" value={value.videoLink||''} maxLength={700} disabled={disabled||processing||!!(value.videoBlob||value.videoKey||selected)} onChange={e=>onChange({videoLink:e.target.value})} placeholder="https://www.youtube.com/watch?v=…"/></label>{enabled&&ready?<><p className="muted">Or upload one public clip (up to 2 minutes, 720p, 20 MB after compression). Keep this screen open and do not lock your phone while compressing.</p><label className="file-upload"><Video size={19}/> {processing?'Compressing…':'Choose video'}<input type="file" accept="video/*" disabled={disabled||processing||!!value.videoLink} onChange={choose}/></label></>:<p className="muted">Direct video uploads {enabled?'require the configured Cloudflare video service.':'are disabled by church administration.'} Video links still work.</p>}
 {selected&&!processing&&enabled&&ready&&!value.videoLink&&<div className="editor-actions"><small>{selected.name}</small><button type="button" className="btn btn-dark" disabled={disabled} onClick={encode}>Compress video</button><button type="button" className="btn secondary-btn" disabled={disabled} onClick={()=>{setSelected(null);onChange({videoPending:false});}}>Discard selection</button></div>}{processing&&<div><progress max="100" value={progress}/><span> {progress}% compressed</span><button type="button" className="text-link" onClick={()=>controller.current?.abort()}>Cancel compression</button></div>}{preview&&<><video src={preview} controls playsInline preload="metadata" className="published-video"/><small>{(value.videoBlob.size/1048576).toFixed(1)} MB compressed · not uploaded yet</small></>}{value.videoKey&&<small>Existing uploaded video attached.</small>}{(value.videoBlob||value.videoKey)&&<><label className="calendar-checkbox"><input type="checkbox" checked={value.preserveVideo===true} onChange={e=>onChange({preserveVideo:e.target.checked})}/> Keep file in archive after expiration</label><button type="button" className="btn secondary-btn" disabled={disabled||processing} onClick={()=>onChange({videoBlob:null,videoKey:'',preserveVideo:false})}><Trash2 size={16}/> Remove video</button></>}{error&&<p className="field-error" role="alert">{error}</p>}</div>;
}
export async function prepareVideo(value,kind,id,user){
 const link=validateVideoLink(value.videoLink),old=value.videoKey||'';
 if(value.videoBlob){if(link)throw Error('Choose a video link or an upload, not both.');const token=await user.getIdToken();const r=await fetch('/api/video?kind='+kind+'&id='+encodeURIComponent(id),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':value.videoBlob.type},body:value.videoBlob});let d;try{d=await r.json();}catch{throw Error('The hosted video service is not configured. Use a video link.');}if(!r.ok||!videoKeyValid(d.key))throw Error(d.error||'Upload failed.');return {videoLink:'',videoKey:d.key,preserveVideo:value.preserveVideo===true};}
 if(old&&link)throw Error('Remove the uploaded video before adding a video link.');
 if(old&&(!videoKeyValid(old)||!old.startsWith(kind+'/'+id+'/')))throw Error('Invalid video attachment.');
 return {videoLink:link,videoKey:old,preserveVideo:!!old&&value.preserveVideo===true};
}
export function VideoSettings({enabled}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[stats,setStats]=useState(null);
 async function toggle(){setBusy(true);setError('');try{await setDoc(doc(db,'siteSettings','public'),{videoUploadsEnabled:!enabled},{merge:true});}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function check(){setBusy(true);try{const token=await auth.currentUser.getIdToken();const r=await fetch('/api/video?usage=1',{headers:{Authorization:'Bearer '+token}});const j=await r.json();if(!r.ok)throw Error(j.error);setStats(j);}catch(e){setError('Video service not available: '+e.message);}finally{setBusy(false);}}
 return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Video size={20}/> Video uploads &amp; storage</span><span className="panel-summary">{enabled?'Enabled':'Off'}</span></summary><div className="panel-body"><p>Uploads are allowed only for public announcements and special events. Keep disabled until the private R2 bucket and cleanup worker are configured.</p><button className="btn secondary-btn" disabled={busy} onClick={toggle}>{enabled?'Disable uploads':'Enable uploads'}</button><button className="btn secondary-btn" disabled={busy} onClick={check}>Check storage usage</button>{stats&&<p>{(stats.bytes/1e9).toFixed(3)} GB stored · {stats.count} video files · {stats.truncated?'Limit reached':'8 GB upload guard'}</p>}{error&&<p className="field-error">{error}</p>}</div></details>;
}
