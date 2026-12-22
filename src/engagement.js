import {addDays,centralInstant} from './calendar.js';
export const DEFAULT_LIFE={celebrations:true,testimonies:true,polls:true,trivia:true};
export const CHOICES=['a','b','c','d','e'];
export const emptyCounts=()=>Object.fromEntries(CHOICES.map(k=>[k,0]));
export function validMonthDay(value){
 if(!/^\d{2}-\d{2}$/.test(value))return false;
 const [m,d]=value.split('-').map(Number);
 const date=new Date(Date.UTC(2000,m-1,d));return date.getUTCMonth()===m-1&&date.getUTCDate()===d;
}
export function celebrationDays(today,n=7){return Array.from({length:n},(_,i)=>addDays(today,i).slice(5));}
export function upcomingCelebrations(rows,today,n=7){
 const dates=Array.from({length:n},(_,i)=>addDays(today,i));
 return dates.flatMap(date=>rows.flatMap(r=>['birthday','anniversary'].filter(k=>r[k]===date.slice(5)).map(kind=>({id:r.id,name:r.name,kind,date})))).sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
export function pollOpen(p,now=Date.now()){return p.status==='open'&&(p.closesAt?.toMillis?.()||0)>now;}
export function voteCounts(counts,oldChoice,nextChoice,n){
 const allowed=CHOICES.slice(0,n);
 if((oldChoice&&!allowed.includes(oldChoice))||(nextChoice&&!allowed.includes(nextChoice)))throw Error('Invalid poll option.');
 const next={...emptyCounts(),...counts};
 if(oldChoice)next[oldChoice]--;
 if(nextChoice)next[nextChoice]++;
 if(CHOICES.some(k=>!Number.isInteger(next[k])||next[k]<0))throw Error('The poll totals could not be verified.');
 return next;
}
export function pollDeadline(date){return centralInstant(addDays(date,1),'00:00').getTime();}
const qs=[
 ['Who built an ark before the flood?','Noah','Moses','David','Elijah','Genesis 6:13–22'],
 ['What did God give Moses on Mount Sinai?','The tablets of the covenant','A crown','A fishing net','A harp','Exodus 31:18'],
 ['Who was Ruth’s mother-in-law?','Naomi','Deborah','Hannah','Esther','Ruth 1:3–5'],
 ['Which shepherd became king of Israel?','David','Samuel','Aaron','Joshua','1 Samuel 16:11–13'],
 ['Who was swallowed by a great fish?','Jonah','Daniel','Paul','Peter','Jonah 1:17'],
 ['In which town was Jesus born?','Bethlehem','Nazareth','Jericho','Capernaum','Luke 2:4–7'],
 ['What was Peter’s occupation before following Jesus?','Fisherman','Carpenter','Tax collector','Shepherd','Matthew 4:18–20'],
 ['Who climbed a sycamore tree to see Jesus?','Zacchaeus','Nicodemus','Thomas','Philip','Luke 19:1–6'],
 ['Who helped the injured traveler in Jesus’ parable?','A Samaritan','A king','A merchant','A soldier','Luke 10:30–37'],
 ['Which disciple had been a tax collector?','Matthew','Andrew','James','John','Matthew 9:9'],
 ['Who was the brother of Moses?','Aaron','Caleb','Joseph','Isaac','Exodus 4:14'],
 ['What instrument did David play for Saul?','Lyre','Trumpet','Flute','Tambourine','1 Samuel 16:23'],
 ['Who was thrown into a den of lions?','Daniel','Jeremiah','Ezekiel','Isaiah','Daniel 6:16–23'],
 ['Which queen helped save her people?','Esther','Jezebel','Michal','Bathsheba','Esther 7–8'],
 ['What was the name of Abraham’s son with Sarah?','Isaac','Ishmael','Jacob','Esau','Genesis 21:1–3'],
 ['Which book records the spread of the early church?','Acts','Proverbs','Genesis','Revelation','Acts 1:8'],
 ['Who is known for interpreting Pharaoh’s dreams?','Joseph','Solomon','Elisha','Nehemiah','Genesis 41'],
 ['Who asked God for wisdom as a young king?','Solomon','Saul','Ahab','Hezekiah','1 Kings 3:5–12'],
 ['How many disciples did Jesus appoint as apostles?','Twelve','Seven','Ten','Three','Luke 6:12–16'],
 ['What did Jesus multiply to feed five thousand?','Loaves and fish','Grapes and olives','Rice and beans','Dates and figs','John 6:9–13']
];
export const BUILTIN_QUESTIONS=qs.map(([question,answer,...rest],i)=>{const reference=rest.pop(),options=[...rest];options.splice(i%4,0,answer);return {id:'builtin-'+i,question,options,correct:i%4,reference,active:true};});
export function dailyQuestions(custom,date){
 const pool=[...BUILTIN_QUESTIONS,...custom.filter(q=>q.active&&q.options?.length===4)].sort((a,b)=>a.id.localeCompare(b.id));
 const index=Math.floor(Date.parse(date+'T00:00:00Z')/86400000)*5;
 return Array.from({length:5},(_,i)=>pool[((index+i)%pool.length+pool.length)%pool.length]);
}
