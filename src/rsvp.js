// Store the original partySize for compatibility and separate known counts.
export const RSVP_STATUSES=[['going','Going'],['maybe','Maybe'],['declined','Cannot attend']];
export const MAX_PARTY_SIZE=20;
export function rsvpPayload(status,adults,children){
 if(!RSVP_STATUSES.some(([id])=>id===status))throw new Error('Choose a response.');
 if(status==='declined')return {status,adults:0,children:0,partySize:0};
 if(!Number.isInteger(adults)||!Number.isInteger(children)||adults<0||children<0||adults+children<1||adults+children>MAX_PARTY_SIZE)throw new Error('Enter a total of 1–20 adults and children.');
 return {status,adults,children,partySize:adults+children};
}
export function partyBreakdown(row){
 const total=Number.isInteger(row?.partySize)&&row.partySize>=0?row.partySize:0;
 if(Number.isInteger(row?.adults)&&row.adults>=0&&Number.isInteger(row?.children)&&row.children>=0&&row.adults+row.children===total)return {adults:row.adults,children:row.children,unknown:0,total};
 return {adults:0,children:0,unknown:total,total};
}
export function summarizeRsvps(rows){
 return Object.fromEntries(RSVP_STATUSES.map(([status])=>{
  const selected=rows.filter(r=>r.status===status);
  return [status,selected.reduce((sum,row)=>{const p=partyBreakdown(row);return {responses:sum.responses+1,adults:sum.adults+p.adults,children:sum.children+p.children,unknown:sum.unknown+p.unknown,total:sum.total+p.total};},{responses:0,adults:0,children:0,unknown:0,total:0})];
 }));
}
export const rsvpLabel=status=>RSVP_STATUSES.find(([id])=>id===status)?.[1]||'Unknown';
