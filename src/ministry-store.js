import {collection,doc,runTransaction,serverTimestamp,writeBatch,updateDoc,setDoc,Timestamp} from 'firebase/firestore';
import {db} from './firebase';
import {pantryPayload,needPayload,planReservation,pledgeTotal,needActive,isVolunteerNeed,pantryAvailable,nextSupplyReminder} from './ministry';
const ref=(...parts)=>doc(db,...parts);
const fresh=()=>serverTimestamp();
export async function createPantry(d,user){
 const r=doc(collection(db,'pantryItems'));
 await setDoc(r,{...pantryPayload(d),stock:0,reserved:0,active:true,lastMovementId:'',createdAt:fresh(),updatedAt:fresh()});return r.id;
}
export async function editPantry(id,d){await updateDoc(ref('pantryItems',id),{...pantryPayload(d),active:d.active!==false,updatedAt:fresh()});}
function stockMovement(tx,r,p,{stock,reserved,kind,needId='',note=''},user){
 if(stock<0||reserved<0||stock<reserved)throw Error('Not enough unreserved pantry stock.');
 const m=doc(collection(r,'movements'));
 tx.set(m,{kind,needId,note:String(note).trim().slice(0,160),stockBefore:p.stock,reservedBefore:p.reserved,stockAfter:stock,reservedAfter:reserved,actorUid:user.uid,at:fresh()});
 tx.update(r,{stock,reserved,lastMovementId:m.id,updatedAt:fresh()});
}
export async function changeStock(item,delta,kind,note,user){
 if(!Number.isInteger(delta)||!delta||Math.abs(delta)>10000)throw Error('Enter a nonzero whole quantity.');
 const r=ref('pantryItems',item.id);
 await runTransaction(db,async tx=>{const s=await tx.get(r);if(!s.exists())throw Error('Item no longer exists.');const p=s.data();stockMovement(tx,r,p,{stock:p.stock+delta,reserved:p.reserved,kind,note},user);});
}
export async function saveNeed(d,cls,user,existing=null){
 const values=needPayload(d,cls),r=existing?ref('refreshmentNeeds',existing.id):doc(collection(db,'refreshmentNeeds'));
 await runTransaction(db,async tx=>{
  const s=await tx.get(r),old=s.exists()?s.data():null;
  if(existing&&!old)throw Error('The request was removed.');
  if(old&&(old.status!=='open'||old.classId!==values.classId))throw Error('This request cannot be edited.');
  if(old?.pledged&&!['volunteer','donation','optional'].includes(values.mode))throw Error('Existing pledges must be resolved before changing the contribution type.');
  if(old?.pledged&&(values.date!==old.date||values.time!==old.time||values.unit!==old.unit||values.title!==old.title))throw Error('Pledges exist. Keep the item, unit and date/time or cancel and create a new request.');
  if(old?.reserved&&values.pantryId!==old.pantryId)throw Error('Release the current reservation first by cancelling this request.');
  const pr=values.pantryId?ref('pantryItems',values.pantryId):null,ps=pr?await tx.get(pr):null,p=ps?.exists()?ps.data():null;
  if(pr&&(!p||(!p.active&&!old?.reserved)||p.unit!==values.unit||p.name!==values.title||p.expiry&&p.expiry<values.date))throw Error('Choose matching, unexpired pantry goods.');
  const reserved=planReservation(old,values,p),delta=reserved-(old?.reserved||0);
  if(delta)stockMovement(tx,pr,p,{stock:p.stock,reserved:p.reserved+delta,kind:'reserve',needId:r.id},user);
  const next=values.reminders?nextSupplyReminder(values.dueAt):null;
  tx.set(r,{...values,nextCheckAt:next?Timestamp.fromMillis(next):null,reserved,pledged:old?.pledged||0,status:'open',createdBy:old?.createdBy||user.uid,createdAt:old?.createdAt||fresh(),updatedAt:fresh()});
 });return r.id;
}
export async function closeNeed(need,status,user){
 if(!['received','cancelled'].includes(status))throw Error('Invalid action.');
 const r=ref('refreshmentNeeds',need.id);
 await runTransaction(db,async tx=>{
  const s=await tx.get(r);if(!s.exists()||s.data().status!=='open')throw Error('This request is already closed.');
  const n=s.data(),pr=n.reserved?ref('pantryItems',n.pantryId):null,ps=pr?await tx.get(pr):null;
  if(pr){const p=ps.data();stockMovement(tx,pr,p,{stock:p.stock-(status==='received'?n.reserved:0),reserved:p.reserved-n.reserved,kind:status==='received'?'use':'release',needId:r.id},user);}
  tx.update(r,{status,reserved:0,nextCheckAt:null,updatedAt:fresh()});
 });
}
export async function changePledge(need,user,profile,quantity,notifications=true){
 quantity=Number(quantity);
 const nref=ref('refreshmentNeeds',need.id),pref=ref('refreshmentPledges',need.id+'_'+user.uid);
 await runTransaction(db,async tx=>{
  const ns=await tx.get(nref),ps=await tx.get(pref);if(!ns.exists())throw Error('Request no longer exists.');
  const n=ns.data(),old=ps.exists()?ps.data().quantity:0;
  if(!isVolunteerNeed(n)||!needActive(n))throw Error('Signups for this request have closed.');
  const pledged=pledgeTotal(n,old,quantity);
  const next=notifications&&quantity>0&&n.reminders!==false?nextSupplyReminder(n.dueAt):null;
  tx.set(pref,{uid:user.uid,needId:need.id,classId:n.classId,quantity,name:profile.name||'Church member',nextReminderAt:next?Timestamp.fromMillis(next):null,updatedAt:fresh()});
  tx.update(nref,{pledged,updatedAt:fresh()});
 });
}
