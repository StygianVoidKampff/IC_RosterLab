import {variantRestrictions} from './variant-restrictions.mjs';
const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const stats=['STR','DEX','CON','INT','WIS','CHA'];
const fullStats={strength:'STR',dexterity:'DEX',constitution:'CON',intelligence:'INT',wisdom:'WIS',charisma:'CHA'};
const roleKey=value=>{const key=fold(value);return key==='goldfind'?'gold':key==='tanking'?'tank':key;};
const aliases={tanthalashalfelven:'tanis',talinuran:'talin'};
export function findEventChampion(champions,name){const key=aliases[fold(name)]??fold(name);return champions.find(c=>[c.name,c.fullName,c.shortName].some(n=>fold(n)===key));}
const stat=(name,min,max)=>({type:'stat',name,min,max});
const any=(...rules)=>({type:'any',rules});
const all=(...rules)=>({type:'all',rules});
const align=(...values)=>({type:'alignment',values});
const reviewed={
  ironstomach:stat('CON',14),
  armyofbahamut:align('Lawful','Good'),
  dpssdayoff:{type:'noRole',role:'DPS'},
  extruesouloftheabsolute:align('Evil','Neutral'),
  moonriseescape:{type:'noRole',role:'Tank',exceptMain:true},
  wiseandotherwise:any(stat('DEX',15),stat('WIS',13)),
  igotthis:{...stat('INT',undefined,14),exceptMain:true},
  aninseparablebond:{...stat('WIS',12),specialException:'Kent'},
  halfpintfriends:align('Good'),
  makingfriends:any(stat('CHA',17),stat('DEX',17)),
  conquestofthebluewing:align('Evil'),
  trustonlythoseyoucontrol:{type:'affiliation',values:['Heroes of the Lance'],unaffiliated:true},
  takingsolace:any({type:'species',values:['Human','Elf','Half-Elf']},{type:'affiliation',values:['Heroes of the Lance']}),
  roleforinitiative:{type:'notOnlyRole',role:'Support',exceptMain:true},
};
function parseStatClause(clause){
  clause=clause.replace(/\b(strength|dexterity|constitution|intelligence|wisdom|charisma)\b/gi,name=>fullStats[name.toLowerCase()]).replace(/\b(STR|DEX|CON|INT|WIS|CHA)\s+and\s+(STR|DEX|CON|INT|WIS|CHA)\s+(?:of\s+)?(\d+)\s+or\s+(higher|lower|more|less)/gi,'$1 $3 or $4 and $2 $3 or $4').replace(/\b(\d+)\+/g,'$1 or higher');
  const pattern=/\b(STR|DEX|CON|INT|WIS|CHA)(?:\s+(?:score|stat))?(?:\s+of)?\s*(?:(>=|>|<=|<)\s*)?(\d+)(?:\s+or\s+(higher|lower|more|less))?/gi;
  const matches=[...clause.matchAll(pattern)];if(!matches.length)return null;
  const remainder=clause.replace(pattern,'').replace(/\b(?:and|or|a|an|of|with)\b|[\s,]/gi,'');
  if(remainder)return null;
  if(/\band\b/i.test(clause)&&/\bor\b/i.test(clause.replace(/or\s+(?:higher|lower|more|less)/gi,'')))return null;
  const rules=matches.map(([,name,operator,number,direction])=>!operator&&!direction?stat(name.toUpperCase(),Number(number),Number(number)):operator==='<'?stat(name.toUpperCase(),undefined,Number(number)-1):operator==='<='||direction==='lower'||direction==='less'?stat(name.toUpperCase(),undefined,Number(number)):stat(name.toUpperCase(),Number(number)+(operator==='>'?1:0)));
  return /\bor\b/i.test(clause.replace(/or\s+(?:higher|lower|more|less)/gi,''))?any(...rules):all(...rules);
}

function parseTraitAlternatives(clause){
  const parts=clause.split(/\s*,\s*(?:or\s+)?|\s+or\s+/i).filter(Boolean);
  const rules=parts.map(part=>{
    const alignment=part.match(/^(Lawful|Chaotic|Good|Evil|Neutral) Champions$/i);
    if(alignment)return align(alignment[1][0].toUpperCase()+alignment[1].slice(1).toLowerCase());
    const role=part.match(/^Champions with (?:the )?(DPS|Support|Tank(?:ing)?|Gold(?: Find)?|Speed|Healing|Debuff|Control) role$/i);
    return role?{type:'role',role:role[1]}:null;
  });
  return rules.length&&rules.every(Boolean)?any(...rules):null;
}

const extraReviewed=[
  ['Dhadius',3,'A Wise Endeavour',/Only champions with a wisdom score of 13 or more, plus Dhadius \(of course\), may be used\./i,{...stat('WIS',13),exceptMain:true}],
  ['Karlach',3,"Zariel's Champion",/Other than Karlach, you may only use Champions with a STR of 10\+ and a CHA of 13\+\./i,{...all(stat('STR',10),stat('CHA',13)),exceptMain:true}],
  ['Paultin',2,'Grand Revel Rock Band',/Only Bards or Champions with a CHA score of 15 or higher can be used\./i,any({type:'class',value:'Bard'},stat('CHA',15))],
  ['Imoen',3,'Gotta Go Fast To Cast Fast',/You may only use Champions with an INT of 12 or higher, and\/or Champions from the Heroes of Baldur's Gate affiliation\./i,any(stat('INT',12),{type:'affiliation',values:["Heroes of Baldur's Gate"]})],
  ['Thellora',2,'Allies of the Sky Cents',/You may only use Champions with a STR of 12 or less, Female\/Non-Binary Champions, or Speed champions\./i,any(stat('STR',undefined,12),{type:'gender',values:['Female','Non-Binary']},{type:'role',role:'Speed'})],
  ['Kent',2,'Quick and Quick-Witted',/You may only use Champions with a Dexterity and Charisma of 13 or higher\. Champions affiliated with the Rivals of Waterdeep are also allowed\./i,any(all(stat('DEX',13),stat('CHA',13)),{type:'affiliation',values:['Rivals of Waterdeep']})],
];
export function variantRuleSet(eventChampion,variant){
  if(!variant?.rules)return {rule:null,unknown:['Variant rules have not been loaded.'],notes:[],required:false};
  const text=variant.rules,summary=variantRestrictions(eventChampion,variant);
  const notes=[];
  if(/(?:only|no|cannot|can.t|zero).{0,150}(?:deal damage|damage is|damage to|attack disabled)|(?:only|no).{0,100}(?:adjacent|slots)/i.test(text))notes.push('Damage and position rules require a formation check.');
  const required=['fixed','movable','required'].includes(summary?.requirement)||/(?:starts?|joins?|begins?) in (?:your |the )?formation|joins? the formation/i.test(text)&&/(?:not|cannot|can.t).{0,20}removed/i.test(text);
  const known=reviewed[fold(variant.name)];
  // Reviewed names must match the original number/name set, except the explicit upcoming Tanis rules.
  if(known&&(summary||(aliases[fold(eventChampion)]??fold(eventChampion))==='tanis'&&/^(takingsolace|roleforinitiative)$/.test(fold(variant.name))))return {rule:known,unknown:[],notes,required};
  const extra=extraReviewed.find(([champion,number,name,pattern])=>fold(champion)===fold(eventChampion)&&number===variant.number&&fold(name)===fold(variant.name)&&pattern.test(text));
  if(extra)return {rule:extra[4],unknown:[],notes,required};
  const traits=text.match(/\bOnly ((?:Evil|Chaotic|Lawful|Good|Neutral) Champions.*?) (?:can|may) be used[.!]/i);
  if(traits){const rule=parseTraitAlternatives(traits[1]);return {rule,unknown:rule?[]:['This combination of entry restrictions needs review.'],notes,required};}
  const clause=text.match(/(?:Only Champions with|You may only use Champions with)\s+(.+?)(?:\s+can be used|\s+may be used|[.!])/i);
  if(clause){const rule=parseStatClause(clause[1]);return {rule,unknown:rule?[]:['This entry restriction is not supported yet.'],notes,required};}
  const entryRestriction=/may not use|only use champions|only champions (?:with|who|that)|champions .{0,80}(?:can be used|may be used|not allowed)|eligible for|must have/i.test(text);
  return {rule:null,unknown:entryRestriction?['The variant has an entry restriction that needs review.']:[],notes,required};
}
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
