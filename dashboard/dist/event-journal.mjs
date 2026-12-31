import {latestSnapshot} from './domain.mjs';
import {eventChampionKey,eventEdition} from './event-plan.mjs';

export function journalProgress(journal){
  return {
    has_baseline:!!journal?.baseline,
    has_ended:!!journal?.after?.length,
    baseline_synced_at:journal?.baseline?.roster_synced_at??null,
    end_synced_at:journal?.after?.at(-1)?.roster_synced_at??null
  };
}
export function eventJournalRows(journal,after,{eventOnly=true,changedOnly=false}={}){
  const baseline=journal?.baseline;
  if(!baseline)return [];
  const beforeByKey=new Map(baseline.champions.map(c=>[c.key,c]));
  const afterByKey=new Map((after?.champions??[]).map(c=>[c.key,c]));
  const beforePicks=new Map(baseline.picks.map(p=>[p.key,p]));
  const afterPicks=new Map((after?.picks??[]).map(p=>[p.key,p]));
  return [...new Set([...beforeByKey.keys(),...afterByKey.keys()])].map(key=>{
    const before=beforeByKey.get(key),latest=afterByKey.get(key),identity=latest??before;
    const a=before?.average_item_level??null,b=latest?.average_item_level??null;
    const delta=a!==null&&b!==null?Math.ceil(b)-Math.ceil(a):null;
    const beforePick=beforePicks.get(key)?.marking??'Unplanned',afterPick=afterPicks.get(key)?.marking??null;
    const newlyOwned=before?.owned===false&&latest?.owned===true;
    const changed=!!after&&(a!==b||before?.owned!==latest?.owned||beforePick!==afterPick);
    return {key,name:identity.name,before,after:latest,delta,beforePick,afterPick,newlyOwned,changed,isEvent:beforePicks.has(key)||afterPicks.has(key)};
  }).filter(row=>(eventOnly?row.isEvent:row.isEvent||row.before?.owned||row.after?.owned)&&(!changedOnly||row.changed))
    .sort((a,b)=>Number(b.newlyOwned)-Number(a.newlyOwned)||(b.delta??-Infinity)-(a.delta??-Infinity)||a.name.localeCompare(b.name));
}

// Account/event-scoped values for the compact selector; never infer a baseline.
export function eventPickLevels(data,accountId,event,journal){
  const scoped=journal?.account_id===accountId&&journal?.edition===eventEdition(event)?journal:null;
  const before=new Map((scoped?.baseline?.champions??[]).map(c=>[c.key,c]));
  const final=scoped?.after?.at(-1);
  const identities=new Map(data.champions.map(c=>[c.id,c]));
  const current=final?.champions??(latestSnapshot(data,accountId)?.champions??[]).map(state=>{
    const identity=identities.get(state.id),gear=state.owned?(state.gear??[]).filter(g=>Number.isFinite(g.item_level)&&g.item_level>=0):[];
    return {key:identity?eventChampionKey(identity):null,average_item_level:gear.length?gear.reduce((sum,g)=>sum+g.item_level,0)/gear.length:null};
  });
  const after=new Map(current.map(c=>[c.key,c]));
  const rounded=value=>Number.isFinite(value)?Math.ceil(value):null;
  return new Map(event.champions.map(c=>{
    const key=eventChampionKey(c);
    return [key,{before:rounded(before.get(key)?.average_item_level),after:rounded(after.get(key)?.average_item_level),final:!!final}];
  }));
}
