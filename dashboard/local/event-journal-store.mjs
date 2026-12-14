import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {latestSnapshot} from '../dist/domain.mjs';
import {eventChampionKey,eventEdition,eventPlanSlots} from '../dist/event-plan.mjs';
const reject=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const filename=(dir,account,event)=>path.join(dir,crypto.createHash('sha256').update(JSON.stringify([account,eventEdition(event)])).digest('hex')+'.json');
export function readEventJournal(dir,project,account,event){
  if(!project.accounts.some(a=>a.id===account))reject('Account unavailable.',404);
  const file=filename(dir,account,event);
  if(!fs.existsSync(file))return {schema_version:1,account_id:account,event_id:event.id,edition:eventEdition(event),revision:0,baseline:null,after:[]};
  const value=JSON.parse(fs.readFileSync(file,'utf8'));
  if(value.account_id!==account||value.edition!==eventEdition(event))reject('Journal identity mismatch.');
  return {...value,event_id:event.id};
}
export function journalSources(project,account){
  return project.snapshots.filter(s=>s.account_id===account).map(s=>({id:s.id,synced_at:s.provenance.imported_at})).sort((a,b)=>b.synced_at.localeCompare(a.synced_at));
}
function capture(project,account,event,plan,snapshot,now){
  const identities=new Map(project.champions.map(c=>[c.id,c]));
  const champions=snapshot.champions.map(state=>{
    const identity=identities.get(state.id);if(!identity)return null;
    const gear=state.owned?(state.gear??[]).filter(g=>Number.isFinite(g.item_level)&&g.item_level>=0).map(g=>({slot:g.slot,item_level:g.item_level})):[];
    return {key:eventChampionKey(identity),id:identity.id,name:identity.name,seat:identity.seat??null,owned:state.owned??null,gear,average_item_level:gear.length?gear.reduce((sum,g)=>sum+g.item_level,0)/gear.length:null};
  }).filter(Boolean);
  for(const champion of event.champions)if(!champions.some(c=>c.key===eventChampionKey(champion)))champions.push({key:eventChampionKey(champion),id:null,name:champion.name,seat:champion.seat??null,owned:null,gear:[],average_item_level:null});
  const decisions=plan.decisions??{},slots=eventPlanSlots(event,decisions),included=slots[0];
  const picks=event.champions.map(c=>{
    const key=eventChampionKey(c),slot=slots.find(s=>s.key===key);
    return {key,name:c.name,marking:included.key===key&&included.fixed?'New Champ':decisions[key]?.marking??'Unplanned',slot:slot?.number??null};
  });
  const provenance=Object.fromEntries(['source_id','import_method'].filter(k=>typeof snapshot.provenance[k]==='string').map(k=>[k,snapshot.provenance[k]]));
  return {id:crypto.randomUUID(),captured_at:new Date(now()).toISOString(),snapshot_id:snapshot.id,roster_synced_at:snapshot.provenance.imported_at,provenance,picks,champions};
}
export function captureEventJournal(dir,project,event,plan,input,{now=Date.now}={}){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['account_id','event_id','expected_revision','kind','snapshot_id'].includes(k))||input.event_id!==event.id||!['baseline','after'].includes(input.kind))reject('Invalid journal capture.');
  const journal=readEventJournal(dir,project,input.account_id,event);
  if(!Number.isInteger(input.expected_revision)||input.expected_revision!==journal.revision)reject('Journal changed in another tab. Reload before capturing.',409);
  if(plan.account_id!==input.account_id||plan.edition!==eventEdition(event))reject('Plan does not belong to this account and event.');
  if(input.kind==='baseline'&&journal.baseline)reject('The baseline is already captured and cannot be replaced.',409);
  if(input.kind==='after'&&!journal.baseline)reject('Capture a baseline first.');
  if(input.kind==='after'&&Object.hasOwn(input,'snapshot_id'))reject('After-captures use the latest saved roster sync.');
  if(input.kind==='after'&&journal.after.length)reject('This event journal has ended and cannot record another ending.',409);
  const snapshot=input.kind==='baseline'&&input.snapshot_id?project.snapshots.find(s=>s.id===input.snapshot_id&&s.account_id===input.account_id):latestSnapshot(project,input.account_id);
  if(!snapshot)reject('Sync this account before capturing its journal.');
  const previous=journal.after.at(-1)??journal.baseline;
  if(input.kind==='after'&&(snapshot.id===previous.snapshot_id||snapshot.provenance.imported_at<=previous.roster_synced_at))reject('Sync your roster again before capturing a newer after-snapshot.');
  const value=capture(project,input.account_id,event,plan,snapshot,now);
  const saved={...journal,revision:journal.revision+1,...(input.kind==='baseline'?{baseline:value}:{after:[...journal.after,value]})};
  fs.mkdirSync(dir,{recursive:true});const file=filename(dir,input.account_id,event),temporary=file+'.'+crypto.randomUUID()+'.tmp';
  try{fs.writeFileSync(temporary,JSON.stringify(saved),{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return saved;
}
