import test from 'node:test';
import assert from 'node:assert/strict';
import {variantRuleSet,evaluateVariant,findEventChampion,squadEligibility,variantCrosswalk} from './dist/variant-eligibility.mjs';
import {variantRestrictions} from './dist/variant-restrictions.mjs';
const champion=(overrides={})=>({id:1,name:'Candidate',seat:1,stats:[14,14,14,12,13,12],potentialStats:[14,14,14,13,14,12],roles:'Support',species:'Human',affiliations:'',affiliationsKnown:true,alignment:'Lawful Good',...overrides});
const rules=text=>variantRuleSet('Talin Uran',{number:2,name:'Once Upon a Gazer',rules:text});

test('Requirement summaries and eligibility share stat rules and required-seat interpretation',()=>{
  const variant={number:3,name:'Deadwinter Dodge',rules:'Talin starts in the formation and can’t be moved or removed. Only Champions with DEX 14 or higher AND INT 12 or higher can be used.'};
  const parsed=variantRuleSet('Talin',variant),summary=variantRestrictions('Talin',variant);
  assert.deepEqual(summary,parsed.summary);assert.equal(summary.requirement,'fixed');assert.match(summary.other,/DEX 14\+ and INT 12\+/);
  assert.equal(evaluateVariant(champion(),parsed).status,'pass');assert.equal(evaluateVariant(champion({stats:[14,13,14,12,13,12],potentialStats:[14,13,14,12,13,12]}),parsed).status,'blocked');
  assert.equal(evaluateVariant(champion({seat:2}),parsed,{id:99,name:'Talin',seat:2}).status,'blocked');
});

test('Mixed alignment/role alternatives are displayed as OR and evaluated as OR',()=>{
  const variant={number:2,name:'Yield!',rules:"Warduke joins the formation. He can't be moved or removed. Only Evil Champions, Chaotic Champions, or Champions with the Gold Find role can be used."};
  const parsed=variantRuleSet('Warduke',variant);assert.match(parsed.summary.alignment,/Evil or Chaotic/);assert.match(parsed.summary.role,/Gold Find/);assert.match(parsed.summary.other,/Any one:/);
  assert.equal(evaluateVariant(champion({roles:'Gold Find'}),parsed).status,'pass');assert.equal(evaluateVariant(champion(),parsed).status,'blocked');
});

test('Explicit moral-axis alignment restrictions do not accept Neutral Evil',()=>{
  const parsed=variantRuleSet('Halsin',{number:1,name:'Escape from the Shattered Sanctum',rules:'Halsin starts in the formation. He can be moved, but not removed. You may only use Good and/or Neutral (on the Good/Evil axis) Champions.'});
  assert.equal(parsed.summary.requirement,'movable');assert.match(parsed.summary.alignment,/Good\/Evil axis/);
  assert.equal(evaluateVariant(champion({alignment:'Lawful Neutral'}),parsed).status,'pass');assert.equal(evaluateVariant(champion({alignment:'Neutral Evil'}),parsed).status,'blocked');
});

test('Lark alternatives preserve affiliation, species, alignment, multiclass and upper-bound stat choices',()=>{
  const parsed=variantRuleSet('Lark',{number:3,name:'All Together Now',rules:'Lark starts in the formation. He can be moved, but not removed. You may only use Champions who are Fallbacks, Tieflings, Evil, multi-classed, or have a Charisma of 13 or lower.'});
  assert.equal(parsed.unknown.length,0);assert.match(parsed.summary.other,/Any one:/);
  const base=champion({species:'Dwarf',classes:'Fighter',stats:[14,14,14,12,13,15]});assert.equal(evaluateVariant(base,parsed).status,'blocked');
  for(const override of [{affiliations:'The Fallbacks'},{species:'Tiefling'},{alignment:'Lawful Evil'},{classes:'Fighter, Wizard'},{stats:[14,14,14,12,13,13]}])assert.equal(evaluateVariant({...base,...override},parsed).status,'pass');
});

test('Unrecognized formation restrictions retain review and only missing source data is wholly unverified',()=>{
  const parsed=variantRuleSet('Shadowheart',{number:3,name:'Duplicity without Duplicates',rules:'Shadowheart joins the formation. She can be moved, but not removed. Each Champion in the formation must have a unique DEX score.'});
  assert.equal(parsed.summary.requirement,'movable');assert.match(parsed.summary.other,/Needs review:.*unique DEX/);assert.equal(evaluateVariant(champion(),parsed).status,'review');
  const absent=variantRestrictions('Missing',null);assert.equal(absent.requirement,'unknown');assert.equal(absent.alignment,'Unverified');
});

test('Other summoned champions do not make the event champion required; enemy modifiers stay out of the summary',()=>{
  const parsed=variantRuleSet('Example',{number:1,name:'Example',rules:'An NPC joins the formation. They cannot be moved or removed. Enemies deal 100% additional damage. Goblins spawn in every area.'});
  assert.equal(parsed.required,false);assert.equal(parsed.summary.requirement,'optional');assert.equal(parsed.summary.other,undefined);
  const unknownMovement=variantRuleSet('Krull',{number:2,name:'Master Plaguebringer',rules:'Krull starts in your formation and can not be removed.'});assert.equal(unknownMovement.required,true);assert.equal(unknownMovement.summary.requirement,'required');
});
test('Seat crosswalk evaluates all three variants independently using account-owned feats',()=>{
  const candidate=champion({id:1,seat:4,stats:[14,14,14,12,13,12],potentialStats:[14,14,14,13,14,12]});
  const context={name:'Example event champion',variants:[{number:1,name:'First',rules:'Only Champions with INT 13 or higher can be used.'},{number:2,name:'Second',rules:'Only Champions with DEX 15 or higher can be used.'},{number:3,name:'Third',rules:'No restrictions.'}]};
  const account=[{id:1,owned:true,feats:{slots:1,equipped_ids:[],owned:[{id:10,name:'Keen Mind',stat_bonuses:[0,0,0,1,0,0],alignment:null}]}}];
  const result=variantCrosswalk([candidate],account,context);
  assert.deepEqual(result.contexts.map(c=>c.number),[1,2,3]);assert.equal(result.rows[0].champion.seat,4);
  assert.deepEqual(result.rows[0].results.map(r=>r.status),['pass','blocked','pass']);assert.equal(result.rows[0].results[0].featRequired,true);
  assert.equal(variantCrosswalk([candidate],[],context).rows[0].results[0].status,'review');
  const general=variantCrosswalk([candidate],account);assert.deepEqual(general.contexts,[]);assert.deepEqual(general.rows[0].results,[]);assert.equal(general.rows[0].owned,true);
});
const feat=(id,name,index,bonus)=>({id,name,stat_bonuses:Array.from({length:6},(_,i)=>i===index?bonus:0),alignment:null});

test('Owned feats give definite answers and flag equipped versus required changes',()=>{
  const rule=rules('Only Champions with INT 13 or higher can be used.');
  const owned=[feat(101,'Keen Mind',3,1)];
  const c=champion({accountFeats:{owned,equipped_ids:[],slots:1}});
  const available=evaluateVariant(c,rule);
  assert.equal(available.status,'pass');assert.equal(available.featRequired,true);assert.match(available.reason,/Equip Keen Mind/);
  const equipped=evaluateVariant({...c,accountFeats:{...c.accountFeats,equipped_ids:[101]}},rule);
  assert.equal(equipped.status,'pass');assert.match(equipped.reason,/Keen Mind \(equipped\)/);
  assert.equal(evaluateVariant({...c,accountFeats:{owned:[],equipped_ids:[],slots:1}},rule).status,'blocked');
  const maximum=rules('Only Champions with INT 12 or lower can be used.');
  const remove=evaluateVariant({...c,accountFeats:{...c.accountFeats,equipped_ids:[101]}},maximum);
  assert.equal(remove.status,'pass');assert.match(remove.reason,/unequip Keen Mind/);
});

test('Feat feasibility checks a single loadout with slot limits and supports alignment feats',()=>{
  const owned=[feat(101,'Keen Mind',3,1),feat(102,'Dexterous',1,1)];
  const rule=rules('Only Champions with INT 13 or higher AND DEX 15 or higher can be used.');
  assert.equal(evaluateVariant(champion({accountFeats:{owned,equipped_ids:[],slots:1}}),rule).status,'blocked');
  assert.equal(evaluateVariant(champion({accountFeats:{owned,equipped_ids:[],slots:2}}),rule).status,'pass');
  const minimal=evaluateVariant(champion({accountFeats:{owned:[feat(1,'Small boost',3,1),feat(2,'Large boost',3,2)],equipped_ids:[],slots:2}}),rules('Only Champions with INT 14 or higher can be used.'));
  assert.match(minimal.reason,/Equip Large boost/);assert.doesNotMatch(minimal.reason,/Small boost/);
  const alignment={rule:{type:'alignment',values:['Good']},unknown:[],required:false};
  const result=evaluateVariant(champion({alignment:'Lawful Evil',accountFeats:{owned:[{...feat(103,'Redemption Arc',0,0),alignment:'Lawful Good'}],equipped_ids:[],slots:1}}),alignment);
  assert.equal(result.status,'pass');assert.match(result.reason,/Equip Redemption Arc/);
});

test('Squad percentages include missing references and unowned champions without inflating eligibility',()=>{
  const cards=[1,2,3,4,5].map(id=>({identity:{id}}));
  const results=new Map([[1,{status:'pass'}],[2,{status:'review'}],[3,{status:'blocked'}],[5,{status:'pass'}]]);
  assert.deepEqual(squadEligibility(cards,results,new Set([1,2,3,4])),{pass:1,review:2,blocked:2,total:5,percent:20});
  assert.deepEqual(squadEligibility([],results,new Set()),{pass:0,review:0,blocked:0,total:0,percent:null});
});
test('Simple stat thresholds and AND/OR are evaluated independently, without partial parsing',()=>{
  const both=rules('Only Champions with DEX 14 or higher AND INT 12 or higher can be used.');
  assert.equal(evaluateVariant(champion(),both).status,'pass');
  assert.equal(evaluateVariant(champion({stats:[14,13,14,12,13,12],potentialStats:[14,13,14,12,13,12]}),both).status,'blocked');
  const either=rules('Only Champions with DEX 15 or higher OR WIS 13 or higher can be used.');
  assert.equal(evaluateVariant(champion(),either).status,'pass');
  const unsupported=rules('Only Champions with DEX 14 or higher and a special quest item can be used.');
  assert.equal(evaluateVariant(champion(),unsupported).status,'review');
});
test('Possible stat feats and missing stats are review cases, not assumed eligibility',()=>{
  const r=rules('Only Champions with INT 13 or higher can be used.');
  assert.equal(evaluateVariant(champion(),r).status,'review');
  assert.equal(evaluateVariant(champion({potentialStats:[]}),r).status,'blocked');
  assert.equal(evaluateVariant(champion({stats:[]}),r).status,'review');
});
test('Tanis species OR affiliation is preserved and Support-only differs from multi-role Support',()=>{
  const taking=variantRuleSet('Tanthalas Half-Elven',{name:'Taking Solace',number:1,rules:'Tanis starts in the formation. He can be moved, but not removed. You may only use Champions who are Humans, Elves, Half-Elves, or members of the Heroes of the Lance affiliation.'});
  assert.equal(evaluateVariant(champion({species:'Elf (High)'}),taking).status,'pass');
  assert.equal(evaluateVariant(champion({species:'Dwarf',affiliations:'Heroes of the Lance'}),taking).status,'pass');
  assert.equal(evaluateVariant(champion({species:'Dwarf'}),taking).status,'blocked');
  const role=variantRuleSet('Tanthalas Half-Elven',{name:'Role For Initiative',number:3,rules:'Tanis starts in the formation. He can be moved, but not removed. Other than Tanis, you may not use Champions who only have the Support Role.'});
  assert.equal(evaluateVariant(champion(),role).status,'blocked');
  assert.equal(evaluateVariant(champion({roles:'Tank, Support'}),role).status,'pass');
  assert.equal(evaluateVariant(champion(),role,champion()).status,'pass');
});
test('Required champion reserves its bench seat, while damage conditions do not ban supports',()=>{
  const r=rules('Talin starts in the formation and cannot be removed. Only Champions with WIS 13 or higher can be used.');
  const main=champion({id:2,name:'Talin',seat:1});
  assert.equal(evaluateVariant(champion(),r,main).status,'blocked');
  assert.equal(evaluateVariant(main,r,main).status,'pass');
  const damage=variantRuleSet('Tanis',{name:'Chosen Path',number:2,rules:'Tanis starts in the formation. He can be moved, but not removed. Only Tanis and Champions buffed by his Two Worlds specialization can deal damage.'});
  assert.equal(evaluateVariant(champion(),damage).status,'pass');
  assert.ok(damage.notes.length);
});
test('Unknown variant text is review; aliases resolve stable champion identities',()=>{
  assert.equal(evaluateVariant(champion(),variantRuleSet('Missing',null)).status,'review');
  assert.equal(findEventChampion([{id:182,name:'Tanis'}],'Tanthalas Half-Elven').id,182);
  assert.equal(findEventChampion([{id:99,name:'Talin'}],'Talin Uran').id,99);
});
test('Reviewed alignment and role exclusions do not inherit a different champion’s rule',()=>{
  const good=variantRuleSet('Penelope',{name:'Half-Pint Friends',number:3,rules:'Only Good Champions may be used.'});
  assert.equal(evaluateVariant(champion(),good).status,'pass');
  assert.equal(evaluateVariant(champion({alignment:'Lawful Evil'}),good).status,'blocked');
  const noDps=variantRuleSet('Turiel',{name:"DPS's Day Off",number:3,rules:'DPS champions cannot be used.'});
  assert.equal(evaluateVariant(champion({roles:'DPS, Support'}),noDps).status,'blocked');
  const unrelated=variantRuleSet('Unrelated',{name:'Taking Solace',number:1,rules:'You may only use Champions with special quest unlocks.'});
  assert.equal(evaluateVariant(champion(),unrelated).status,'review');
});

test('Warduke Yield accepts Evil OR Chaotic OR Gold Find and reserves Warduke’s seat',()=>{
  const rule=variantRuleSet('Warduke',{number:2,name:'Yield!',rules:"Warduke joins the formation. He can't be moved or removed. Only Evil Champions, Chaotic Champions, or Champions with the Gold Find role can be used."});
  const main=champion({id:100,name:'Warduke',seat:8,alignment:'Chaotic Evil'});
  assert.deepEqual(rule.unknown,[]);assert.equal(rule.required,true);
  for(const overrides of [{alignment:'Lawful Evil'},{alignment:'Chaotic Good'},{roles:'Support / Gold'},{roles:'Gold Find'}])assert.equal(evaluateVariant(champion(overrides),rule,main).status,'pass');
  assert.equal(evaluateVariant(champion(),rule,main).status,'blocked');
  assert.equal(evaluateVariant(champion({alignment:'Lawful Evil',seat:8}),rule,main).status,'blocked');
  assert.equal(evaluateVariant(main,rule,main).status,'pass');
  const unsupported=variantRuleSet('Other',{number:2,name:'Other',rules:'Only Evil Champions or Champions with a special quest unlock can be used.'});
  assert.equal(evaluateVariant(champion({alignment:'Lawful Evil'}),unsupported).status,'review');
});

test('Stat phrasing supports full names, of, shared thresholds and preserves compound uncertainty',()=>{
  for(const text of ['Only Champions with a Strength stat of 13 or higher can be used.','Only Champions with Strength of 12 or higher can be used.','Only Champions with CON of 14 or higher can be used.','Only Champions with INT and WIS of 11 or higher can be used.'])assert.equal(evaluateVariant(champion(),rules(text)).status,'pass');
  const shared=rules('Only Champions with INT and WIS of 13 or higher can be used.');
  assert.equal(evaluateVariant(champion({potentialStats:[]}),shared).status,'blocked');
  const unsupported=rules('Only Champions with Strength of 12 or higher and special quest access can be used.');
  assert.equal(evaluateVariant(champion(),unsupported).status,'review');
});

test('Reviewed mixed traits preserve alternatives and do not match unrelated variants',()=>{
  const paultin=variantRuleSet('Paultin',{number:2,name:'Grand Revel Rock Band',rules:'Only Bards or Champions with a CHA score of 15 or higher can be used.'});
  assert.equal(evaluateVariant(champion({classes:'Bard / Rogue'}),paultin).status,'pass');
  assert.equal(evaluateVariant(champion({classes:'Rogue',potentialStats:[]}),paultin).status,'blocked');
  const karlach=variantRuleSet('Karlach',{number:3,name:"Zariel's Champion",rules:'Other than Karlach, you may only use Champions with a STR of 10+ and a CHA of 13+.'});
  assert.equal(evaluateVariant(champion({stats:[10,10,10,10,10,13]}),karlach).status,'pass');
  assert.equal(evaluateVariant(champion({stats:[9,10,10,10,10,13],potentialStats:[]}),karlach).status,'blocked');
});

test('Damage-only role and position conditions are summarized without becoming entry bans',()=>{
  const parsed=variantRuleSet('Example',{number:1,name:'Damage test',rules:'Only Champions with the DPS role can deal damage. Champions in the first slot cannot attack.'});
  assert.equal(parsed.unknown.length,0);assert.equal(parsed.rule,null);assert.match(parsed.summary.other,/DPS role can deal damage/);assert.match(parsed.summary.other,/cannot attack/);
  assert.equal(evaluateVariant(champion({roles:'Support'}),parsed).status,'pass');
});
