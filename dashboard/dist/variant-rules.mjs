// Shared interpretation for requirement summaries and account eligibility.
// Legacy annotations retain reviewed semantic exceptions; they are not a separate UI parser.
const legacyAnnotations = {
  Morte:[
    ['Skittering Skulls', 'movable', {other:'Only champions eligible for a Morte specialization.'}],
    ['Cacophony of Curses', 'movable'],
    ['Dodge This, Deaders!', 'movable', {role:'At most 5 non-Debuff champions',other:'Damage is zero above the role limit.'}]
  ],
  Turiel:[
    ['Iron Stomach', 'optional', {other:'CON 14+'}],
    ['Army of Bahamut', 'fixed', {alignment:'Lawful or Good only',other:'Turiel is fixed in slot 1.'}],
    ["DPS's Day Off", 'optional', {role:'No DPS champions'}]
  ],
  Widdle:[
    ['Dhampiric Nature', 'fixed'],
    ["Strahd's Test", 'optional'],
    ['A Widdle of This, A Widdle of That', 'fixed']
  ],
  Gromma:[
    ['Respectful Restraint', 'optional'],
    ['The Relentless Undead', 'optional'],
    ['A Grand Nandventure', 'required']
  ],
  Minthara:[
    ['Ex-True Soul of the Absolute', 'movable', {alignment:'Evil or Neutral only'}],
    ['Moonrise Escape', 'movable', {role:'Minthara is the only eligible Tank'}],
    ['Brand Value', 'movable']
  ],
  Sentry:[
    ["Strike While It's Hot", 'optional'],
    ['Ride-Along', 'fixed'],
    ['Tempered Foes', 'optional']
  ],
  Skylla:[
    ['Whispers of the Warlock', 'movable', {other:'Only Skylla and champions buffed by Whispers of Baba Yaga deal damage.'}],
    ['Nocturli', 'movable'],
    ['Twist of Fate', 'movable', {alignment:'Evil qualifies',role:'Debuff qualifies',other:'Any one qualifies. The third option is a qualifying gap in Skylla’s swapped ability scores.'}]
  ],
  'Jang Sao':[
    ['The Circle of Stars', 'fixed', {other:'Only slots with at most 2 adjacent slots deal damage.'}],
    ['Wise and Otherwise', 'movable', {other:'DEX 15+ or WIS 13+'}],
    ['Stars and Moons', 'movable']
  ],
  Vlahnya:[
    ['Inevitable Betrayal', 'optional'],
    ["Siren's Song", 'required', {other:'Only Vlahnya can land the first hit on her duplicate.'}],
    ['Undead Legends', 'optional']
  ],
  Lazaapz:[
    ["Lolth's Army", 'optional'],
    ['I Got This...', 'optional', {other:'INT 14 or lower, or Lazaapz.'}],
    ['Short Force Leader', 'fixed']
  ],
  Virgil:[
    ['Eye of the Storm', 'fixed', {other:'Only champions adjacent to Virgil deal damage.'}],
    ['An Inseparable Bond', 'required', {other:'WIS 12+. Kent can join via his link with Virgil.'}],
    ['Freak Weather Conditions', 'required']
  ],
  Penelope:[
    ['Half-Empty Crypts', 'optional'],
    ['Half-Full Outlook', 'required'],
    ['Half-Pint Friends', 'fixed', {alignment:'Good only'}]
  ],
  Kitiara:[
    ['Show No Mercy', 'movable', {other:'Only Kitiara and champions buffed by Merciless Resolve deal damage.'}],
    ['Trust Only Those You Control', 'movable', {other:'Unaffiliated or Heroes of the Lance only.'}],
    ['Conquest of the Blue Wing', 'movable', {alignment:'Evil only'}]
  ],
  Brig:[
    ['Dueling Bards', 'movable', {other:'Only Bards can damage the duergar bard.'}],
    ['Discordant Melodies', 'optional'],
    ['Musical Accompaniment', 'optional']
  ],
  Avren:[
    ['Costumed Fans', 'optional'],
    ['Next Time, Champions!', 'optional'],
    ['The Clone War', 'fixed']
  ],
  Dob:[
    ["Half-Orc's Charm", 'fixed', {other:'Slots adjacent to Dob deal no damage.'}],
    ['Making Friends', 'movable', {other:'CHA 17+ or DEX 17+'}],
    ['Skeletons! (on Strike)', 'movable']
  ]
};

const normalizedVariantName=name=>String(name??'').toLowerCase().replace(/[^a-z0-9]/g,'');

function legacyVariantSummary(champion,variant){
  if(!variant)return null;
  const row=legacyAnnotations[champion]?.[variant.number-1];
  if(!row||normalizedVariantName(row[0])!==normalizedVariantName(variant.name))return null;
  return {requirement:row[1],...row[2]};
}

const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const stats=['STR','DEX','CON','INT','WIS','CHA'];
const fullStats={strength:'STR',dexterity:'DEX',constitution:'CON',intelligence:'INT',wisdom:'WIS',charisma:'CHA'};
const roleKey=value=>{const key=fold(value);return key==='goldfind'?'gold':key==='tanking'?'tank':key;};
const aliases={tanthalashalfelven:'tanis',talinuran:'talin'};
export function findEventChampion(champions,name){const key=aliases[fold(name)]??fold(name);return champions.find(c=>[c.name,c.fullName,c.shortName].some(n=>(aliases[fold(n)]??fold(n))===key));}
const stat=(name,min,max)=>({type:'stat',name,min,max});
const any=(...rules)=>({type:'any',rules});
const all=(...rules)=>({type:'all',rules});
const align=(...values)=>({type:'alignment',values});
const reviewedRules={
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
  ['Lark',3,'All Together Now',/You may only use Champions who are Fallbacks, Tieflings, Evil, multi-classed, or have a Charisma of 13 or lower\./i,any({type:'affiliation',values:['Fallbacks']},{type:'species',values:['Tiefling']},align('Evil'),{type:'classCount',min:2},stat('CHA',undefined,13))],
  ['Dhadius',3,'A Wise Endeavour',/Only champions with a wisdom score of 13 or more, plus Dhadius \(of course\), may be used\./i,{...stat('WIS',13),exceptMain:true}],
  ['Karlach',3,"Zariel's Champion",/Other than Karlach, you may only use Champions with a STR of 10\+ and a CHA of 13\+\./i,{...all(stat('STR',10),stat('CHA',13)),exceptMain:true}],
  ['Paultin',2,'Grand Revel Rock Band',/Only Bards or Champions with a CHA score of 15 or higher can be used\./i,any({type:'class',value:'Bard'},stat('CHA',15))],
  ['Imoen',3,'Gotta Go Fast To Cast Fast',/You may only use Champions with an INT of 12 or higher, and\/or Champions from the Heroes of Baldur's Gate affiliation\./i,any(stat('INT',12),{type:'affiliation',values:["Heroes of Baldur's Gate"]})],
  ['Thellora',2,'Allies of the Sky Cents',/You may only use Champions with a STR of 12 or less, Female\/Non-Binary Champions, or Speed champions\./i,any(stat('STR',undefined,12),{type:'gender',values:['Female','Non-Binary']},{type:'role',role:'Speed'})],
  ['Kent',2,'Quick and Quick-Witted',/You may only use Champions with a Dexterity and Charisma of 13 or higher\. Champions affiliated with the Rivals of Waterdeep are also allowed\./i,any(all(stat('DEX',13),stat('CHA',13)),{type:'affiliation',values:['Rivals of Waterdeep']})],
];
function parseVariantRules(eventChampion,variant){
  if(!variant?.rules)return {rule:null,unknown:['Variant rules have not been loaded.'],notes:[],required:false};
  const text=variant.rules.replace(/[\u2018\u2019]/g,"'"),summary=legacyVariantSummary(eventChampion,variant);
  const notes=[];
  if(/(?:only|no|cannot|can.t|zero).{0,150}(?:deal damage|damage is|damage to|attack disabled)|(?:only|no).{0,100}(?:adjacent|slots)/i.test(text))notes.push('Damage and position rules require a formation check.');
  const required=['fixed','movable','required'].includes(summary?.requirement)||/(?:starts?|joins?|begins?) in (?:your |the )?formation|joins? the formation/i.test(text)&&/(?:not|cannot|can.t).{0,20}removed/i.test(text);
  const known=reviewedRules[fold(variant.name)];
  // Reviewed names must match the original number/name set, except the explicit upcoming Tanis rules.
  if(known&&(summary||(aliases[fold(eventChampion)]??fold(eventChampion))==='tanis'&&/^(takingsolace|roleforinitiative)$/.test(fold(variant.name))))return {rule:known,unknown:[],notes,required};
  const extra=extraReviewed.find(([champion,number,name,pattern])=>fold(champion)===fold(eventChampion)&&number===variant.number&&fold(name)===fold(variant.name)&&pattern.test(text));
  if(extra)return {rule:extra[4],unknown:[],notes,required};
  const moral=text.match(/(?:only use|only) (Good|Evil) and\/or Neutral \(on the Good\/Evil axis\) Champions/i);
  if(moral)return {rule:{...align(moral[1][0].toUpperCase()+moral[1].slice(1).toLowerCase(),'Neutral'),axis:'moral'},unknown:[],notes,required};
  const traits=text.match(/\bOnly ((?:Evil|Chaotic|Lawful|Good|Neutral) Champions.*?) (?:can|may) be used[.!]/i);
  if(traits){const rule=parseTraitAlternatives(traits[1]);return {rule,unknown:rule?[]:['This combination of entry restrictions needs review.'],notes,required};}
  const clause=text.match(/Only Champions with\s+(.+?)\s+(?:can|may) be used[.!]/i)??text.match(/You may only use Champions with\s+(.+?)(?:[.!]|$)/i);
  if(clause){const rule=parseStatClause(clause[1]);return {rule,unknown:rule?[]:['This entry restriction is not supported yet.'],notes,required};}
  const entryText=text.replace(/Only Champions (?:with|who|that)[^.!?]*(?:can|may) deal damage[.!]?/gi,'');
  const entryRestriction=/may not use|only use champions|only champions (?:with|who|that)|champions .{0,80}(?:can be used|may be used|not allowed)|eligible for|must have/i.test(entryText);
  return {rule:null,unknown:entryRestriction?['The variant has an entry restriction that needs review.']:[],notes,required};
}

function mainRequirement(champion,variant,annotation){
  if(!variant?.rules)return 'unknown';
  if(annotation?.requirement)return annotation.requirement;
  const names=[champion,aliases[fold(champion)]].filter(Boolean).map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const text=variant.rules.replace(/[\u2018\u2019]/g,"'");
  const start=text.search(new RegExp('\\b(?:'+names.join('|')+')\\s+(?:starts?|joins?|begins?)\\s+(?:in\\s+)?(?:your |the )?formation','i'));
  if(start<0)return 'optional';
  const detail=text.slice(start,start+400).split(/Getting to Know/i)[0];
  if(/(?:cannot|can not|can't|not)\s+(?:be\s+)?moved/i.test(detail))return 'fixed';
  if(/(?:cannot|can not|can't|not)\s+(?:be\s+)?removed/i.test(detail))return /can\s+(?:be\s+)?moved/i.test(detail)?'movable':'required';
  if(/can\s+be\s+(?:(?:moved\s+(?:and|or))\s+)?removed/i.test(detail))return 'optional';
  return 'unknown';
}

function describeRule(rule,champion){
  if(!rule)return '';
  let value='';
  if(rule.type==='any'||rule.type==='all')value=rule.rules.map(child=>{
    const label=describeRule(child,champion);
    return child.rules&&child.type!==rule.type?'('+label+')':label;
  }).join(rule.type==='any'?' or ':' and ');
  else if(rule.type==='stat')value=rule.min===rule.max?`${rule.name} ${rule.min}`:rule.min!=null?`${rule.name} ${rule.min}+`:`${rule.name} ≤${rule.max}`;
  else if(rule.type==='alignment')value=rule.values.join(' or ')+(rule.axis==='moral'?' (Good/Evil axis)':'');
  else if(rule.type==='role')value=rule.role+' role';
  else if(rule.type==='noRole')value='No '+rule.role+' champions';
  else if(rule.type==='notOnlyRole')value='No '+rule.role+'-only champions';
  else if(rule.type==='species')value=rule.values.join(' or ');
  else if(rule.type==='gender')value=rule.values.join(' or ');
  else if(rule.type==='class')value=rule.value+' class';
  else if(rule.type==='classCount')value='Multi-classed';
  else if(rule.type==='affiliation')value=(rule.unaffiliated?'Unaffiliated or ':'')+rule.values.join(' or ');
  if(rule.exceptMain)value+=`; ${champion} exempt`;
  if(rule.specialException)value+=`; ${rule.specialException} link needs review`;
  return value;
}
const ruleCategory=rule=>rule.type==='alignment'?'alignment':['role','noRole','notOnlyRole'].includes(rule.type)?'role':'other';

function compactSummary(champion,variant,parsed,annotation,requirement){
  if(!variant?.rules)return {requirement,alignment:'Unverified',role:'Unverified',other:'Variant rules have not been loaded.'};
  const columns={alignment:[],role:[],other:[]};
  const visit=rule=>{
    if(!rule)return;
    if(rule.rules){for(const child of rule.rules)visit(child);}
    else columns[ruleCategory(rule)].push(describeRule(rule,champion));
  };visit(parsed.rule);
  const categories=Object.values(columns).filter(values=>values.length).length;
  const other=[];
  if(parsed.rule){
    if(categories>1&&parsed.rule.type==='any')other.push('Any one: '+describeRule(parsed.rule,champion));
    else if(columns.other.length)other.push(categories===1?describeRule(parsed.rule,champion):columns.other.join(' and '));
  }
  const text=variant.rules.replace(/[\u2018\u2019]/g,"'").split(/Getting to Know/i)[0];
  const sentences=text.split(/(?<=[.!?])\s+/);
  if(parsed.unknown.length){
    const clauses=sentences.filter(sentence=>/only champions|only use champions|may not use|must have|unique|eligible for/i.test(sentence));
    other.push('Needs review: '+(clauses.join(' ')||parsed.unknown.join(' ')));
  }
  // Formation conditions are descriptive output of the same interpretation, not entry bans.
  const formation=sentences.filter(sentence=>
    /\bonly\b.{0,180}(?:deal damage|damage is zero)|\bdeal(?:s)? no damage\b|\b(?:attack|attacks|DPS)\b.{0,40}disabled|\bdamage (?:is|becomes) zero\b|\b(?:cannot|can't|can not)\b.{0,30}attack/i.test(sentence)&&/champion|formation|slots?|attacks?/i.test(sentence)||
    /(?:slots? .{0,30}(?:taken up|occupied|filled)|take(?:s)? up (?:a |two |three )?slots?|takes over a slot)/i.test(sentence));
  if(annotation?.other)other.push(annotation.other);
  for(const sentence of formation)if(!/can be used|may be used/i.test(sentence))other.push(sentence);
  const unique=[...new Map(other.filter(Boolean).map(value=>[fold(value),value])).values()];
  return {
    requirement,
    alignment:columns.alignment.length?columns.alignment.join(parsed.rule?.type==='any'?' or ':' and '):annotation?.alignment,
    role:columns.role.length?columns.role.join(parsed.rule?.type==='any'?' or ':' and '):annotation?.role,
    other:unique.length?unique.join(' · '):undefined,
    unknown:parsed.unknown,
  };
}

export function variantRuleSet(champion,variant){
  const parsed=parseVariantRules(champion,variant),annotation=legacyVariantSummary(champion,variant);
  const requirement=mainRequirement(champion,variant,annotation);
  return {...parsed,required:['fixed','movable','required'].includes(requirement),summary:compactSummary(champion,variant,parsed,annotation,requirement)};
}
