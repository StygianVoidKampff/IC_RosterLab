import {variantRuleSet,findEventChampion} from './variant-rules.mjs';
export {variantRuleSet,findEventChampion};
const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const stats=['STR','DEX','CON','INT','WIS','CHA'];
const roleKey=value=>{const key=fold(value);return key==='goldfind'?'gold':key==='tanking'?'tank':key;};
function evaluateRule(rule,champion,isMain){
  if(rule.exceptMain&&isMain)return {status:'pass',reason:'The required event champion is explicitly exempt.'};
  if(rule.type==='any'||rule.type==='all'){
    const results=rule.rules.map(r=>evaluateRule(r,champion,isMain));
    const status=rule.type==='any'?(results.some(r=>r.status==='pass')?'pass':results.some(r=>r.status==='review')?'review':'blocked'):(results.some(r=>r.status==='blocked')?'blocked':results.some(r=>r.status==='review')?'review':'pass');
    return {status,reason:results.filter(r=>r.status===status).map(r=>r.reason).join(rule.type==='any'?' or ':'; ')};
  }
  if(rule.type==='stat'){
    const index=stats.indexOf(rule.name),base=champion.stats?.[index],potential=champion.potentialStats?.[index];
    const label=`${rule.name} ${rule.min!=null?'>= '+rule.min:'<= '+rule.max}`;
    if(base==null)return {status:'review',reason:`${rule.name} is unavailable.`};
    if((rule.min==null||base>=rule.min)&&(rule.max==null||base<=rule.max))return {status:'pass',reason:`${label} · base ${base}`};
    if(rule.min!=null&&potential!=null&&potential>=rule.min)return {status:'review',reason:`${label} needs a stat feat; ownership/equipping is not verified.`};
    if(rule.specialException&&fold(champion.name)===fold(rule.specialException))return {status:'review',reason:'Conditional champion-link eligibility requires verification.'};
    return {status:'blocked',reason:`Requires ${label}; base ${base}.`};
  }
  if(rule.type==='alignment'){
    if(!champion.alignment)return {status:'review',reason:'Alignment is unavailable.'};
    if(rule.axis==='moral'){
      const moral=/good/i.test(champion.alignment)?'Good':/evil/i.test(champion.alignment)?'Evil':'Neutral';
      return {status:rule.values.includes(moral)?'pass':'blocked',reason:`${champion.alignment} requires ${rule.values.join(' or ')} on the Good/Evil axis.`};
    }
    const pass=rule.values.some(v=>v==='Neutral'?/^(?:True Neutral|Neutral|Lawful Neutral|Chaotic Neutral)$/i.test(champion.alignment):champion.alignment.toLowerCase().includes(v.toLowerCase()));
    if(!pass&&rule.values.includes('Neutral')&&/neutral/i.test(champion.alignment))return {status:'review',reason:'The Neutral alignment clause needs interpretation for this champion.'};
    return {status:pass?'pass':'blocked',reason:`${champion.alignment} · requires ${rule.values.join(' or ')}`};
  }
  if(rule.type==='noRole'||rule.type==='notOnlyRole'){
    if(!champion.roles)return {status:'review',reason:'Roles are unavailable.'};
    const roles=champion.roles.split(/[,/]/).map(r=>roleKey(r.trim()));
    const blocked=rule.type==='noRole'?roles.includes(roleKey(rule.role)):roles.length===1&&roles[0]===roleKey(rule.role);
    return {status:blocked?'blocked':'pass',reason:rule.type==='noRole'?`${rule.role} role excluded · ${champion.roles}`:`Support-only champions excluded · ${champion.roles}`};
  }
  if(rule.type==='role'){
    if(!champion.roles)return {status:'review',reason:'Roles are unavailable.'};
    const pass=champion.roles.split(/[,/]/).some(role=>roleKey(role)===roleKey(rule.role));
    return {status:pass?'pass':'blocked',reason:`${rule.role} role ${pass?'present':'required'}.`};
  }
  if(rule.type==='classCount'){
    if(!champion.classes)return {status:'review',reason:'Class is unavailable.'};
    const count=champion.classes.split(/[,/]/).filter(value=>value.trim()).length;
    return {status:count>=rule.min?'pass':'blocked',reason:`Requires ${rule.min}+ classes; ${champion.classes}.`};
  }
  if(rule.type==='class'){
    if(!champion.classes)return {status:'review',reason:'Class is unavailable.'};
    const pass=champion.classes.split(/[,/]/).some(value=>fold(value.trim())===fold(rule.value));
    return {status:pass?'pass':'blocked',reason:`${rule.value} class ${pass?'present':'required'}.`};
  }
  if(rule.type==='gender'){
    if(!champion.gender)return {status:'review',reason:'Gender is unavailable.'};
    return {status:rule.values.some(value=>fold(value)===fold(champion.gender))?'pass':'blocked',reason:`Gender: ${champion.gender}`};
  }
  if(rule.type==='species'){
    if(!champion.species)return {status:'review',reason:'Species is unavailable.'};
    const species=fold(champion.species.replace(/\s*\([^)]*\)/g,''));
    return {status:rule.values.some(v=>fold(v)===species)?'pass':'blocked',reason:`Species: ${champion.species}`};
  }
  if(rule.type==='affiliation'){
    if(typeof champion.affiliations!=='string'||champion.affiliationsKnown===false)return {status:'review',reason:'Affiliation is unavailable.'};
    const none=!champion.affiliations.trim()||/^none|unaffiliated$/i.test(champion.affiliations.trim());
    const pass=rule.unaffiliated&&none||rule.values.some(v=>champion.affiliations.toLowerCase().includes(v.toLowerCase()));
    return {status:pass?'pass':'blocked',reason:pass?'Qualifying affiliation.':'No qualifying affiliation.'};
  }
  return {status:'review',reason:'Unsupported entry restriction.'};
}
function evaluateAccountFeats(rule,champion,isMain){
  const inventory=champion.accountFeats;
  if(!inventory)return evaluateRule(rule,champion,isMain);
  const usedStats=new Set();let usesAlignment=false;
  const collect=r=>{if(r.type==='stat')usedStats.add(stats.indexOf(r.name));if(r.type==='alignment')usesAlignment=true;for(const child of r.rules??[])collect(child);};collect(rule);
  if(!usedStats.size&&!usesAlignment)return evaluateRule(rule,champion,isMain);
  const relevant=inventory.owned.filter(f=>f.stat_bonuses.some((bonus,index)=>bonus&&usedStats.has(index))||usesAlignment&&f.alignment);
  const active=relevant.filter(f=>inventory.equipped_ids.includes(f.id));
  const check=feats=>{
    const effective=champion.stats?.map((value,index)=>value==null?null:value+feats.reduce((sum,f)=>sum+f.stat_bonuses[index],0));
    const alignment=feats.find(f=>f.alignment)?.alignment??champion.alignment;
    const result=evaluateRule(rule,{...champion,stats:effective,potentialStats:effective,alignment},isMain);
    return feats.length?{...result,reason:result.reason.replace(/\bbase /g,'with feats ')}:result;
  };
  const base=check([]),current=check(active);
  if(current.status==='pass')return base.status==='pass'?current:{...current,featRequired:true,reason:`Feat required: ${active.map(f=>f.name).join(' + ')} (equipped). ${current.reason}`};
  // Test complete loadouts so AND clauses cannot claim incompatible feats or exceed slots.
  let match=null;
  const search=(index,chosen,size)=>{
    if(match)return;
    if(chosen.length===size){if(check(chosen).status==='pass')match=[...chosen];return;}
    for(let i=index;i<relevant.length;i++){
      if(relevant[i].alignment&&chosen.some(f=>f.alignment))continue;
      search(i+1,[...chosen,relevant[i]],size);
    }
  };
  for(let size=0;size<=Math.min(inventory.slots,relevant.length)&&!match;size++)search(0,[],size);
  if(match){
    const equip=match.filter(f=>!inventory.equipped_ids.includes(f.id)),remove=active.filter(f=>!match.some(m=>m.id===f.id));
    const changes=[equip.length?`Equip ${equip.map(f=>f.name).join(' + ')}`:'',remove.length?`unequip ${remove.map(f=>f.name).join(' + ')}`:''].filter(Boolean).join('; ');
    return {status:'pass',featRequired:true,reason:`Feat change required: ${changes}. ${check(match).reason}`};
  }
  return current.status==='review'?current:{...current,reason:`${current.reason} No owned feat loadout meets the checked rules.`};
}
export function evaluateVariant(champion,ruleSet,mainChampion){
  const isMain=mainChampion?.id===champion.id;
  if(ruleSet.required&&mainChampion?.seat&&champion.seat===mainChampion.seat&&!isMain)return {status:'blocked',reason:`Seat ${champion.seat} is reserved for ${mainChampion.name}.`};
  const checked=ruleSet.rule?evaluateAccountFeats(ruleSet.rule,champion,isMain):{status:'pass',reason:'No hard entry restriction detected in the available text.'};
  if(checked.status!=='blocked'&&ruleSet.unknown.length)return {status:'review',reason:ruleSet.unknown.join(' ')};
  return checked;
}

export function squadEligibility(cards,results,owned){
  const counts={pass:0,review:0,blocked:0};
  for(const card of cards){
    const id=card.identity?.id;
    const status=id&&!owned.has(id)?'blocked':results.get(id)?.status??'review';
    counts[status]++;
  }
  return {...counts,total:cards.length,percent:cards.length?Math.round(100*counts.pass/cards.length):null};
}

export function variantCrosswalk(champions,states,eventChampion=null){
  const accountStates=new Map(states.map(state=>[state.id,state]));
  const main=eventChampion?findEventChampion(champions,eventChampion.name):null;
  const contexts=eventChampion?[1,2,3].map(number=>({number,variant:eventChampion.variants?.find(v=>v.number===number)})):[];
  return {contexts,rows:champions.map(champion=>({champion,owned:!!accountStates.get(champion.id)?.owned,results:contexts.map(context=>evaluateVariant({...champion,accountFeats:accountStates.get(champion.id)?.feats},variantRuleSet(eventChampion.name,context.variant),main))}))};
}
