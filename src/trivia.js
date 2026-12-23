export const DAY=86400000,HALF=43200000,OFFSET=21600000,BANK_SIZE=750;
// Fixed UTC boundaries: 06:00 UTC (midnight CST / 1 AM CDT); twice daily also 18:00 UTC.
export const BANK_START=Date.UTC(2026,0,1,6);
export const DEFAULT_SEGMENT={startMs:BANK_START,mode:'daily',sequence:0};
export const KEYS=['a','b','c','d'];
export const roundPeriod=mode=>mode==='twice'?HALF:DAY;
export const dailyBoundary=now=>Math.floor((now-OFFSET)/DAY)*DAY+OFFSET;
export const emptyTriviaCounts=()=>({a:0,b:0,c:0,d:0});
function segments(config){
 return [config?.previous,config?.current||DEFAULT_SEGMENT,config?.next].filter(s=>s&&Number.isFinite(s.startMs)&&Number.isInteger(s.sequence)&&['daily','twice'].includes(s.mode)).sort((a,b)=>a.startMs-b.startMs);
}
export function segmentAt(config,now){return segments(config).filter(s=>s.startMs<=now).at(-1)||DEFAULT_SEGMENT;}
export function triviaRound(config,now){
 const s=segmentAt(config,now),period=roundPeriod(s.mode),elapsed=Math.floor((now-s.startMs)/period),startMs=s.startMs+elapsed*period,sequence=s.sequence+elapsed;
 const index=((sequence%BANK_SIZE)+BANK_SIZE)%BANK_SIZE;
 return {id:String(startMs),startMs,endMs:startMs+period,sequence,index,mode:s.mode,questionKey:'bank:'+index};
}
export function planCadence(config,now,mode){
 if(!['daily','twice'].includes(mode))throw Error('Choose a trivia frequency.');
 const history=segments(config),current=segmentAt(config,now),previous=history.filter(s=>s.startMs<current.startMs).at(-1)||null;
 if(current.mode===mode)return {previous,current,next:null};
 const startMs=dailyBoundary(now)+DAY;
 const sequence=current.sequence+Math.floor((startMs-current.startMs)/roundPeriod(current.mode));
 return {previous,current,next:{startMs,mode,sequence}};
}
export function nextRound(config,now){const current=triviaRound(config,now);return triviaRound(config,current.endMs);}
export function validQuestion(d){
 const question=String(d.question||'').trim(),options=(d.options||[]).map(o=>String(o).trim()),correct=Number(d.correct),reference=String(d.reference||'').trim();
 if(!question||question.length>180||options.length!==4||options.some(o=>!o||o.length>100)||new Set(options.map(o=>o.toLowerCase())).size!==4||!Number.isInteger(correct)||correct<0||correct>3||!reference||reference.length>120)throw Error('Enter a question, four distinct answers, a correct answer and Bible reference.');
 return {question,options,correct,reference};
}
export function questionFor(round,bank,override){
 if(override&&override.startMs===round.startMs&&override.endMs===round.endMs)return {...validQuestion(override),questionKey:override.revision,category:'Custom question'};
 const question=bank?.[round.index];return question?{...question,questionKey:round.questionKey}:null;
}
export function questionByKey(key,bank,override){
 if(key?.startsWith('bank:')){const q=bank?.[Number(key.slice(5))];return q?{...q,questionKey:key}:null;}
 return override?.revision===key?{...override,questionKey:key,category:'Custom question'}:null;
}
export function countAnswer(counts,choice){if(!KEYS.includes(choice))throw Error('Choose an answer.');const next={...emptyTriviaCounts(),...counts};next[choice]++;if(KEYS.some(k=>!Number.isInteger(next[k])||next[k]<0))throw Error('Invalid results.');return next;}
export const totalAnswers=counts=>KEYS.reduce((n,k)=>n+(counts?.[k]||0),0);
