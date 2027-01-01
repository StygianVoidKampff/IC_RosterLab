// Presentation selectors consume normalized records, not source-specific exports.
export const TEAM_ORDER=['The Art','The Acquisition','The King','The Bloodline','The Miners','Need for Speed','The Small Farm','The Bufferman'];
export const PURPOSE={ 'The Art':'Artemis DPS', 'The Acquisition':'Rosie DPS', 'The King':'King of Shadows DPS', 'The Bloodline':'Kas DPS · King of Shadows support / tank', 'The Miners':'Gold / favor', 'Need for Speed':'Speed', 'The Small Farm':'Passive counters / background', 'The Bufferman':'Rust-centered experiment' };
export const scoped=(data,kind,accountId)=>(data[kind]??[]).filter(r=>r.account_id===accountId);
export function squadNames(data,accountId){
  const names=[...new Set(scoped(data,'formation_instances',accountId).map(f=>f.name))];
  return names.sort((a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'}));
}
export const benchSeats=cards=>Array.from({length:12},(_,index)=>({seat:index+1,cards:cards.filter(card=>card.identity?.seat===index+1)}));
export const formationVersions=(data,accountId,name)=>scoped(data,'formation_instances',accountId).filter(f=>f.name===name).sort((a,b)=>(b.version??1)-(a.version??1));
export function currentFormations(data,accountId,selectedId=null){
  const latest=new Map();
  for(const f of scoped(data,'formation_instances',accountId))if(!latest.has(f.name)||(f.version??1)>(latest.get(f.name).version??1))latest.set(f.name,f);
  const selected=scoped(data,'formation_instances',accountId).find(f=>f.id===selectedId);if(selected)latest.set(selected.name,selected);
  return [...latest.values()].filter(f=>!f.archived);
}
export function latestSnapshot(data,accountId){
  return scoped(data,'snapshots',accountId).sort((a,b)=>a.provenance.imported_at.localeCompare(b.provenance.imported_at)).at(-1)??null;
}
export function accountRoster(data,accountId){
  const identities=new Map(data.champions.map(c=>[c.id,c]));
  return (latestSnapshot(data,accountId)?.champions??[]).filter(c=>c.owned).map(state=>{
    const identity=identities.get(state.id),gear=state.gear;
    return {identity,state,name:identity.name,gear,roles:identity.roles??[],options:[],level:gear.length?gear.reduce((sum,g)=>sum+g.item_level,0)/gear.length:null};
  }).sort((a,b)=>a.identity.seat-b.identity.seat||a.name.localeCompare(b.name));
}
export function teamView(data,accountId,name,choices={},instanceId=null){
  const versions=formationVersions(data,accountId,name);
  const instance=instanceId?versions.find(f=>f.id===instanceId):versions[0];
  const snapshot=latestSnapshot(data,accountId);
  const states=new Map((snapshot?.champions??[]).map(c=>[c.id,c]));
  const catalog=new Map(data.champions.map(c=>[c.name,c]));
  const cards=(instance?.recipe.choice_groups??[]).map((group,index)=>{
    const selected=group.options.includes(choices[index])?choices[index]:group.options[0];
    const identity=catalog.get(selected);
    const state=identity?states.get(identity.id):null;
    const gear=state?.owned?state.gear:[];
    const level=gear.length?gear.reduce((n,g)=>n+g.item_level,0)/gear.length:null;
    const roles=instance.recipe.role_overrides.find(r=>r.champion===selected)?.roles ?? (selected===instance.recipe.dps?['DPS']:[index in choices && selected!==group.options[0]?'Flex':'Core']);
    return {name:selected,identity,state,gear,level,roles,options:group.options,index,optional:group.optional};
  });
  const levels=cards.filter(c=>c.level!==null).map(c=>c.level);
  const legends=cards.flatMap(c=>c.gear).filter(g=>g.legendary);
  return {instance,snapshot,cards,tests:scoped(data,'test_runs',accountId).filter(t=>t.formation_instance_id===instance?.id),summary:{average:levels.length?levels.reduce((a,b)=>a+b,0)/levels.length:null,legendarySlots:legends.length,knownSlots:cards.flatMap(c=>c.gear).length,legendaryLevels:legends.reduce((n,g)=>n+g.legendary.legendary_level,0)}};
}
export const manualBenchmark=tests=>tests.find(test=>test.kind==='manual_benchmark');
export const initialSquad=(instance,latest,tests)=>latest===1 && instance.version===1 &&
  instance.status==='untested' && !instance.recipe.choice_groups.length && !tests.length;
export const benchmarkLabels=Object.freeze({average_dps:'Avg DPS',bud_spike:'BUD Spike',gems_per_hour:'Gems/Hour'});
export function benchmark(tests){
  if(!tests.length)return 'No benchmark recorded';
  const manual=manualBenchmark(tests);
  if(manual)return manual.measurements.map(({metric,value})=>`${benchmarkLabels[metric]} ${value}`).join(' · ');
  const values=Object.fromEntries(tests[0].measurements.map(m=>[m.metric,m.value]));
  if(values.best_tested)return `${values.best_tested} · best tested`;
  if(values.historical_ceiling)return `${values.historical_ceiling} · historical ceiling`;
  if(values.ceiling)return `${values.ceiling} · reported ceiling`;
  if(values.cleared_area)return `Area ${values.cleared_area} · historical report`;
  return 'Historical benchmark';
}
// Abstract asset resolution so a future licensed proxy/local asset provider can replace it.
export function portraitUrl(champion,provider={resolve:c=>c.portrait_url}){
  const url=provider.resolve(champion);
  if(!url)return null;
  try{return new URL(url).protocol==='https:'?url:null;}catch{return null;}
}
