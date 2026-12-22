import React from 'react';
import {Pencil,ChevronDown} from 'lucide-react';
export const DEFAULT_CONTENT={
  heroEyebrow:'A PLACE TO BELONG',heroHeading:'Faith grows',heroAccent:'together.',heroText:"There's a place for you at Zephyr Baptist Church. Come worship, connect, and grow with us.",
  welcomeHeading:'A church family for every season.',welcomeText:"Whether you're exploring faith, returning to church, or looking for a community to call home, we're glad you're here. We believe church is more than a Sunday gathering—it's people walking through life together.",
  card1Title:'Worship with us',card1Text:'Join us in person as we worship, learn from Scripture, and encourage one another.',card1Button:'Service information',
  card2Title:'Life together',card2Text:'Find upcoming gatherings, church activities, and opportunities to serve.',card2Button:'Explore events',
  card3Title:'Give with purpose',card3Text:'Your generosity helps support the ministry and care of our church family.',card3Button:'Ways to give',
  aboutHeading:'A community centered on Christ',aboutText:"We're grateful you're taking a moment to learn about Zephyr Baptist Church.",
  quote:'“Let all that you do be done in love.”',quoteReference:'1 Corinthians 16:14',
  inviteHeading:"You're invited.",inviteText:'Zephyr Baptist Church is a local church family in Zephyr, Texas. Our desire is to worship God, grow in the truth of Scripture, care for one another, and serve our neighbors with compassion.',inviteText2:"Whether you're visiting for the first time or looking for a church home, we'd love to welcome you.",
  eventHeading:'Coming up at church',eventText:"There's always a reason to gather.",joinHeading:'Come as you are.',joinAccent:'Grow with us.',
  givingHeading:'Giving is an act of worship',givingText:'Thank you for supporting the ministry and mission of Zephyr Baptist Church.',givingIntro:'Every gift helps our church serve people, care for families, and share the hope of Christ. Thank you for giving as you feel led.'
};
const GROUPS=[
  ['Home – hero',[['heroEyebrow','Small heading'],['heroHeading','Main heading'],['heroAccent','Emphasized line'],['heroText','Introduction',true]]],
  ['Home – welcome',[['welcomeHeading','Heading'],['welcomeText','Welcome message',true]]],
  ...[1,2,3].map(i=>['Home – card '+i,[[`card${i}Title`,'Title'],[`card${i}Text`,'Description',true],[`card${i}Button`,'Button text']]]),
  ['About – church introduction',[['aboutHeading','Heading'],['aboutText','Introduction',true],['quote','Scripture quotation',true],['quoteReference','Scripture reference'],['inviteHeading','Invitation heading'],['inviteText','Invitation paragraph',true],['inviteText2','Second paragraph',true]]],
  ['Home – events & invitation',[['eventHeading','Events heading'],['eventText','Events description'],['joinHeading','Invitation heading'],['joinAccent','Emphasized line']]],
  ['Giving page',[['givingHeading','Heading'],['givingText','Introduction',true],['givingIntro','Giving message',true]]]
];
export function ContentEditor({content,onSave}){
 return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Pencil size={19}/> Website wording &amp; cards</span><span className="panel-summary">Home, About, Giving <ChevronDown size={18} className="collapse-icon"/></span></summary><div className="panel-body"><p className="muted">Change the words that visitors see. The existing layout, church photo, and card destinations stay the same.</p>{GROUPS.map(([label,fields])=><details key={label} className="content-section"><summary>{label}</summary><ContentGroup fields={fields} content={content} onSave={onSave}/></details>)}</div></details>;
}
function ContentGroup({fields,content,onSave}){
 const [draft,setDraft]=React.useState(()=>Object.fromEntries(fields.map(([key])=>[key,content[key]])));
 const [busy,setBusy]=React.useState(false),[error,setError]=React.useState('');
 React.useEffect(()=>{setDraft(Object.fromEntries(fields.map(([key])=>[key,content[key]])));},[content,fields]);
 async function save(e){e.preventDefault();setBusy(true);setError('');try{await onSave(Object.fromEntries(Object.entries(draft).map(([k,v])=>[k,v.trim()])));}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <form className="stack-form" onSubmit={save}>{fields.map(([key,label,long])=><label key={key}>{label}{long?<textarea required maxLength={1500} value={draft[key]} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}/>:<input required maxLength={150} value={draft[key]} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}/>}</label>)}{error&&<p className="field-error">{error}</p>}<div className="editor-actions"><button className="btn btn-dark" disabled={busy}>Save wording</button><button type="button" className="btn secondary-btn" onClick={()=>setDraft(Object.fromEntries(fields.map(([key])=>[key,DEFAULT_CONTENT[key]])))}>Restore default text</button></div></form>;
}
