import {latestSnapshot, currentFormations} from './domain.mjs';

export const AIDS=[
  {id:'scales',label:'Scales of Tiamat',prompt:'Help me choose how to spend my Scales of Tiamat more effectively. Compare slot-level Legendary options, cross-team reuse and tested priorities. Ask for current costs or missing facts before recommending an exact spend.'},
  {id:'contracts',label:'Blacksmithing contracts',prompt:'What would make the most sense to upgrade with Blacksmithing contracts? Compare my established teams, shared supports, existing item levels and account-tested development priorities. Explain tradeoffs and what I should test first.'},
  {id:'shiny',label:'Shiny potion',prompt:'Where should I put this shiny potion? Check what is actually known about shiny and golden eligibility and equipment effects. If these are missing, ask me for the eligible item and slot information rather than guessing a target.'},
  {id:'event',label:'Plan an event',prompt:'Help me plan the next event: compare champion selections against my roster, record expected value and target tiers before we start, plan tier unlock attempts, then compare actual results with those expectations. Use my previous event reviews. Distinguish spoilers from confirmed facts and ask for the event name and constraints if missing.'}
];
export const EVENT_STAGES=['planning','active','reviewed'];
export const EVENT_FIELDS=['name','status','selections','expectations','tier_targets','results','lessons','contains_spoilers','candidate_ids','champion_ids','selection_limit'];
export function validateEvent(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid event record');
  if(Object.keys(input).some(k=>!EVENT_FIELDS.includes(k)))throw Error('Unexpected event field');
  const record={};
  for(const field of EVENT_FIELDS){
    if(['candidate_ids','champion_ids'].includes(field)){const ids=input[field]??[];if(!Array.isArray(ids)||ids.length>167||ids.some(id=>!Number.isInteger(id)||id<1)||new Set(ids).size!==ids.length)throw Error('Invalid champion selections');record[field]=ids;}
    else if(field==='selection_limit'){const limit=input[field]??null;if(limit!==null&&(!Number.isInteger(limit)||limit<1||limit>20))throw Error('Enter a selection limit from 1 to 20, or leave it blank');record[field]=limit;}
    else if(field==='contains_spoilers'){if(typeof input[field]!=='boolean')throw Error('Set spoiler status');record[field]=input[field];}
    else{if(typeof input[field]!=='string'||input[field].length>6000)throw Error('Event fields must be text under 6,000 characters');record[field]=input[field].trim();}
  }
  if(!record.name||record.name.length>120)throw Error('Enter an event name under 120 characters');
  if(!EVENT_STAGES.includes(record.status))throw Error('Invalid event stage');
  if(record.champion_ids.some(id=>!record.candidate_ids.includes(id)))throw Error('Selected champions must be in the candidate pool');
  if(record.selection_limit!==null&&record.champion_ids.length>record.selection_limit)throw Error('Too many selected champions for this plan');
  return record;
}

export function championComparison(data,accountId){
  const snapshot=latestSnapshot(data,accountId),states=new Map((snapshot?.champions??[]).map(c=>[c.id,c]));
  const formations=currentFormations(data,accountId);
  return data.champions.map(c=>{const state=states.get(c.id),gear=state?.gear??[];
    return {id:c.id,name:c.name,owned:state?.owned??null,average_item_level:gear.length?Math.round(gear.reduce((n,g)=>n+g.item_level,0)/gear.length*10)/10:null,legendary_slots:state?gear.filter(g=>g.legendary).length:null,
      default_teams:formations.filter(f=>f.recipe.choice_groups.some(g=>g.options[0]===c.name)).map(f=>f.name),candidate_teams:formations.filter(f=>f.recipe.choice_groups.some(g=>g.options.slice(1).includes(c.name))).map(f=>f.name)};
  });
}
