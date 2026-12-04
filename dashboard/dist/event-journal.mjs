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
