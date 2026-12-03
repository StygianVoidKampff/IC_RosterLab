import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {EVENT_MARKINGS,eventChampionKey,eventEdition,emptyEventPlan,isUniqueEventPick} from '../dist/event-plan.mjs';
const reject=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
const filename=(directory,accountId,event)=>path.join(directory,crypto.createHash('sha256').update(JSON.stringify([accountId,eventEdition(event)])).digest('hex')+'.json');
export function readEventPlan(directory,project,accountId,event){
  if(!project.accounts.some(a=>a.id===accountId))reject('Account unavailable.',404);
  const file=filename(directory,accountId,event);
  if(!fs.existsSync(file))return emptyEventPlan(accountId,event);
  const plan=JSON.parse(fs.readFileSync(file,'utf8'));
  if(plan.account_id!==accountId||plan.edition!==eventEdition(event))reject('Plan identity mismatch.');
  return {...plan,event_id:event.id};
}
export function saveEventPlan(directory,project,event,input){
  if(!exact(input,['account_id','event_id','expected_revision','decisions'])||input.event_id!==event.id)reject('Invalid event plan.');
  const previous=readEventPlan(directory,project,input.account_id,event);
  if(!Number.isInteger(input.expected_revision)||input.expected_revision!==previous.revision)reject('This plan changed in another tab. Reload the saved plan before trying again.',409);
  if(!exact(input.decisions,[...event.champions.map(eventChampionKey),...Object.keys(previous.decisions)])||Object.keys(input.decisions).length>100)reject('Choose champions from this event.');
  const decisions={},slots=new Set();
  for(const [key,value] of Object.entries(input.decisions)){
    if(!exact(value,['marking','note','variants'])||!EVENT_MARKINGS.includes(value.marking)||typeof value.note!=='string'||value.note.length>1000||!exact(value.variants,['1','2','3']))reject('Invalid champion decision.');
    if(isUniqueEventPick(value.marking)){
      if(slots.has(value.marking)){
        const holders=Object.keys(input.decisions).filter(k=>input.decisions[k].marking===value.marking).sort();
        const previousHolders=Object.keys(previous.decisions).filter(k=>previous.decisions[k].marking===value.marking).sort();
        // Retain unchanged legacy multi-label decisions until a player selects a single pick.
        if(/^Slot [1-4]$/.test(value.marking)||JSON.stringify(holders)!==JSON.stringify(previousHolders))reject('Each event pick slot can have only one champion.');
      }
      slots.add(value.marking);
    }
    const variants={};
    for(const [number,pin] of Object.entries(value.variants)){
      if(!exact(pin,['formation_instance_id','snapshot_id'])||!project.formation_instances.some(f=>f.id===pin.formation_instance_id&&f.account_id===input.account_id)||pin.snapshot_id!==null&&!project.snapshots.some(s=>s.id===pin.snapshot_id&&s.account_id===input.account_id))reject('Squad or snapshot unavailable for this account.');
      variants[number]={formation_instance_id:pin.formation_instance_id,snapshot_id:pin.snapshot_id};
    }
    decisions[key]={marking:value.marking,note:value.note,variants};
  }
  const saved={...previous,revision:previous.revision+1,updated_at:new Date().toISOString(),decisions};
  fs.mkdirSync(directory,{recursive:true});
  const target=filename(directory,input.account_id,event),temporary=target+'.'+crypto.randomUUID()+'.tmp';
  try{fs.writeFileSync(temporary,JSON.stringify(saved,null,2)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,target);}
  finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return saved;
}
