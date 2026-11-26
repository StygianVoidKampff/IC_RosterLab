import {latestSnapshot,scoped,currentFormations} from './domain.mjs';
// Exact roster lookups cost no model tokens. Strategic/ambiguous questions go to the Oracle.
export function localOracleAnswer(data,input){
  const q=input.message.trim(),strategic=/should|recommend|best|effective|spend|upgrade|prioriti|target|improve|compare/i.test(q);
  if(strategic)return null;
  const teams=currentFormations(data,input.account_id,input.formation_instance_id);
  const namedTeam=teams.find(f=>q.toLowerCase().includes(f.name.toLowerCase()));
  const team=namedTeam??teams.find(f=>f.name===input.team);
  if(/\bwho is (?:the )?(?:primary )?dps\b/i.test(q)&&team&&(!/\bin\b/i.test(q)||namedTeam))return `${team.name}: ${team.recipe.dps??'no primary DPS recorded'}. This is the saved recipe, not a claim that every choice fits the formation. [Saved formation]`;
  const snap=latestSnapshot(data,input.account_id);if(!snap)return null;
  if(/\bhow many scales\b|\bwhat(?:'s| is) my (?:current )?scales\b/i.test(q))return snap.resources.scales==null?'No scales balance is recorded for this account.':`Historical reported balance: ${snap.resources.scales.toLocaleString()} Scales of Tiamat. Its observation date is unknown, so confirm your current balance before spending. [Player-reported resources]`;
  const named=data.champions.filter(c=>new RegExp('(?:^|[^a-z0-9])'+c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|[^a-z0-9])').test(q.toLowerCase()));
  if(named.length!==1)return null;
  const c=named[0],state=snap.champions.find(s=>s.id===c.id);if(!state)return null;
  if(/\bhow many (?:legendary|legendaries)\b/i.test(q))return state.owned?`${c.name} has ${state.gear.filter(g=>g.legendary).length}/6 Legendary slots in this account's imported snapshot. [Byteglow gear snapshot]`:`${c.name} is not owned in this account's imported snapshot. [Byteglow ownership snapshot]`;
  if(/\b(?:what|show|tell)\b.*(?:average item level|average ilvl|avg ilvl)/i.test(q)&&state.owned&&state.gear.length)return `${c.name}'s average item level is ${(state.gear.reduce((n,g)=>n+g.item_level,0)/state.gear.length).toFixed(1)} in the imported snapshot. [Byteglow gear snapshot]`;
  return null;
}
