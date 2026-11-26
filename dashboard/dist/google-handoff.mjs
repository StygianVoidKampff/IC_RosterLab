import {currentFormations} from './domain.mjs';
import {championComparison} from './oracle-context.mjs';
export function googleHandoffPrompt(data,selection,question,event=null,spoilers=false){
  const id=selection.account,account=data.accounts.find(a=>a.id===id);
  if(!account)throw Error('Unknown account');
  const snapshot=data.snapshots.filter(s=>s.account_id===id).sort((a,b)=>a.provenance.imported_at.localeCompare(b.provenance.imported_at)).at(-1);
  const champions=championComparison(data,id),states=new Map((snapshot?.champions??[]).map(c=>[c.id,c]));
  const lines=[`Idle Champions — account development advice`,question.trim(),'',`Account: ${account.label} (${account.platform}). Only this account's facts follow.`,
    'Account data powered by Byteglow (https://ic.byteglow.com/). Saved teams and observations are player reports.',
    snapshot?`Snapshot imported: ${snapshot.provenance.imported_at}. Historical data, not live sync.`:'No roster snapshot imported for this account. Catalog entries below do not establish ownership.',
    'Research champion mechanics and current alternatives; give concrete development recommendations and explain the strongest exclusions. Low item level alone is not a reason to invest. Distinguish established mechanics, player observations and predicted gains. Do not treat old tentative rankings as instructions. Cite sources; never invent exact gains or current rewards.'];
  if(spoilers)lines.push('Spoilers allowed. For event questions, compare the full matching event roster, not just the saved shortlist. Read https://emmotes.github.io/ic_spoilers/ and https://emmotes.github.io/ic_spoilers/event_roster.html . Separate featured/new/rebalanced champions from selectable flex picks; historical rewards may change.');
  else lines.push('Spoilers are disabled: do not use unreleased event previews.');
  if(event?.account_id===id&&(!event.contains_spoilers||spoilers)){
    const names=ids=>(ids??[]).map(cid=>data.champions.find(c=>c.id===cid)?.name??`Unknown catalog entry ${cid}`).join(', ');
    lines.push('',`Event: ${event.name}; stage: ${event.status}; planned pick limit: ${event.selection_limit??'not recorded'}.`,
      `Saved shortlist (not complete event eligibility): ${names(event.candidate_ids)}`,`Saved picks: ${names(event.champion_ids)}`);
    for(const field of ['selections','expectations','tier_targets','results','lessons'])if(event[field])lines.push(`${field}: ${event[field]}`);
  }
  lines.push('','Saved formations (choice pools; positions are not verified):');
  const formations=currentFormations(data,id,selection.formation_instance_id);
  for(const f of formations)lines.push(`${f.name} v${f.version??1}; DPS ${f.recipe.dps??'unspecified'}; ${f.recipe.choice_groups.map(g=>g.options.join(' / ')).join(' | ')}`);
  lines.push('','Account observations (not transferable to other accounts):');
  for(const c of (data.conclusions??[]).filter(c=>c.account_id===id))lines.push(c.statement);
  for(const t of (data.test_runs??[]).filter(t=>t.account_id===id&&(!t.formation_instance_id||formations.some(f=>f.id===t.formation_instance_id)))){
    const team=data.formation_instances.find(f=>f.account_id===id&&f.id===t.formation_instance_id)?.name??'Test';
    lines.push(`${team} benchmark: ${JSON.stringify(t.measurements??{})}; potions: ${JSON.stringify(t.potions??'not recorded')}`);
  }
  lines.push('',`Complete catalog/account summary (${champions.length} champions; ${champions.filter(c=>c.owned===true).length} owned):`,
    'Columns: champion | owned | average item level | Legendary slots / total levels | saved team use. Unknown ownership is not an unlock recommendation.');
  for(const c of champions){
    const levels=states.get(c.id)?.gear?.reduce((n,g)=>n+(g.legendary?.legendary_level??0),0);
    lines.push(`${c.name} | ${c.owned===true?'yes':c.owned===false?'no':'unknown'} | ${c.average_item_level??'?'} | ${c.legendary_slots??'?'}/6 / ${levels??'?'} | ${[...c.default_teams,...c.candidate_teams.map(n=>n+' (alt)')].join(', ')||'none saved'}`);
  }
  return lines.join('\n');
}
export const googleQuestionUrl=question=>'https://www.google.com/search?'+new URLSearchParams({q:'Idle Champions '+question.trim()}).toString();
