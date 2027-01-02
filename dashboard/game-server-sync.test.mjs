import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {lifetimeCounters,readGameAccount,normalizeGameAccount,saveGameAccount} from './local/game-server-sync.mjs';
const project=JSON.parse(fs.readFileSync(new URL('../examples/project.json',import.meta.url),'utf8'));
const hero=project.champions[0];
const sample=()=>({details:{heroes:[{hero_id:hero.id,owned:'1'}],loot:Array.from({length:6},(_,i)=>({hero_id:hero.id,slot_id:i+1,enchant:i+10,rarity:4,gild:1})),stats:{multiplayer_points:'1200'},legendary_details:{legendary_items:{[hero.id]:{1:{level:4,effect_id:1}}}},newsletter_email:'private@example.test',hash:'never-export-me'},definitions:{hero_defines:[{id:hero.id,name:hero.name,seat_id:hero.seat}],legendary_effect_defines:[{id:1,effects:[{description:'All Champions +$amount%',effect_string:'global_dps_multiplier_mult,100'}]}]}});
test('Direct normalization scopes the snapshot, preserves evidence and exports only allowlisted fields',()=>{
  const original=structuredClone(project),result=normalizeGameAccount(project,'steam',sample());
  assert.deepEqual(project,original);
  assert.deepEqual(result.project.formation_instances,project.formation_instances);
  assert.deepEqual(result.project.test_runs,project.test_runs);
  assert.deepEqual(result.project.snapshots.filter(s=>s.account_id==='epic'),project.snapshots.filter(s=>s.account_id==='epic'));
  const c=result.snapshot.champions.find(c=>c.id===hero.id);
  assert.equal(c.gear[0].item_level,11);
  assert.equal(c.gear[0].legendary.legendary_level,4);
  assert.equal(c.gear[0].legendary.effect,'All Champions +800%');
  assert.equal(result.snapshot.resources.scales,1200);
  assert.equal(result.snapshot.resources.reforge_cost,null);
  assert.equal(result.snapshot.provenance.source_id,'idle_champions_server');
  assert.ok(!JSON.stringify(result.project).includes('private@example.test'));
  assert.ok(!JSON.stringify(result.project).includes('never-export-me'));
});
test('Incomplete and ambiguous game data is rejected before saving',()=>{
  assert.throws(()=>normalizeGameAccount(project,'missing',sample()),/Unknown account/);
  const bad=sample();bad.details.loot.pop();assert.throws(()=>normalizeGameAccount(project,'steam',bad),/incomplete gear/);
  const missingEffect=sample();missingEffect.definitions.legendary_effect_defines=[];assert.throws(()=>normalizeGameAccount(project,'steam',missingEffect),/effect definition/);
  const empty=sample();empty.details.heroes=[];assert.throws(()=>normalizeGameAccount(project,'steam',empty),/empty owned roster/);
});

test('Account-visible unowned champions are catalog choices without invented ownership or gear',()=>{
  const input=sample();input.details.heroes.push({hero_id:12345,owned:'0'});
  input.definitions.hero_defines.push({id:12345,name:'Future support',seat_id:6});
  const result=normalizeGameAccount(project,'steam',input);
  assert.equal(result.project.champions.find(c=>c.id===12345).seat,6);
  const state=result.snapshot.champions.find(c=>c.id===12345);assert.equal(state.owned,false);assert.deepEqual(state.gear,[]);
});

test('First real sync removes only marked demo data and preserves player-created squads and notes',()=>{
  const original=structuredClone(project),input=sample(),old=hero.id;
  input.details.heroes=[{hero_id:1,owned:'1'}];input.details.loot.forEach(g=>g.hero_id=1);
  input.details.legendary_details.legendary_items={1:input.details.legendary_details.legendary_items[old]};
  input.definitions.hero_defines=[{id:1,name:'Real champion',seat_id:1}];
  const custom={...structuredClone(original.formation_instances[0]),id:'custom',name:'My squad',user_notes:'Keep these notes'};original.formation_instances.push(custom);
  const result=normalizeGameAccount(original,'steam',input);
  assert.equal(result.project.demo_seed,undefined);
  assert.ok(result.project.champions.every(c=>!project.demo_seed.champion_ids.includes(c.id)));
  assert.ok(result.project.snapshots.every(s=>!project.demo_seed.snapshot_ids.includes(s.id)));
  assert.equal(result.project.formation_instances.find(f=>f.id==='custom').user_notes,'Keep these notes');
  assert.deepEqual(result.project.formation_instances.find(f=>f.id==='custom').recipe.choice_groups,[]);
  assert.equal(result.project.formation_instances.length,original.formation_instances.length);
  assert.equal(result.project.champions.find(c=>c.id===1).name,'Real champion');
  assert.ok(original.demo_seed);assert.equal(original.champions[0].name,'Demo striker');
  const bad=structuredClone(input);bad.definitions.hero_defines=[];assert.throws(()=>normalizeGameAccount(original,'steam',bad));assert.ok(original.demo_seed);
});

test('Newly unlocked champions may have no gear or partial gear without invented item levels',()=>{
  const fresh=structuredClone(project);
  for(const snapshot of fresh.snapshots.filter(s=>s.account_id==='steam')){
    const champion=snapshot.champions.find(c=>c.id===hero.id);if(champion){champion.owned=false;champion.gear=[];}
  }
  const input=sample();input.details.loot=[];input.details.legendary_details.legendary_items={};
  let result=normalizeGameAccount(fresh,'steam',input);
  let state=result.snapshot.champions.find(c=>c.id===hero.id);
  assert.equal(state.owned,true);assert.deepEqual(state.gear,[]);assert.deepEqual(state.empty_slots,[1,2,3,4,5,6]);
  input.details.loot=sample().details.loot.slice(0,2);
  result=normalizeGameAccount(fresh,'steam',input);state=result.snapshot.champions.find(c=>c.id===hero.id);
  assert.deepEqual(state.gear.map(g=>g.slot),[1,2]);assert.deepEqual(state.empty_slots,[3,4,5,6]);
  assert.equal(state.gear[0].item_level,11);
});

test('Sync retains only safe account-specific feat inventory and normalized effects',()=>{
  const input=sample();
  Object.assign(input.details.heroes[0],{feat_slots:2,unlocked_feats:[6,7],active_feats:[6],user_id:'private-account-id'});
  input.definitions.hero_feat_defines=[{id:6,hero_id:hero.id,name:'Actor',effects:[{effect_string:'increase_ability_score,cha,1'}]}, {id:7,hero_id:hero.id,name:'Redemption',effects:[{effect_string:'change_hero_alignment_tag,lawful,good'}]}];
  const result=normalizeGameAccount(project,'steam',input);
  const saved=result.snapshot.champions.find(c=>c.id===hero.id).feats;
  assert.deepEqual(saved,{slots:2,equipped_ids:[6],owned:[{id:6,name:'Actor',stat_bonuses:[0,0,0,0,0,1],alignment:null},{id:7,name:'Redemption',stat_bonuses:[0,0,0,0,0,0],alignment:'Lawful Good'}]});
  assert.ok(!JSON.stringify(result.project).includes('private-account-id'));
  input.details.heroes[0].active_feats=[8];
  assert.throws(()=>normalizeGameAccount(project,'steam',input),/missing from the owned inventory/);
});
test('Read adapter makes only three allowlisted calls, keeps credentials in POST bodies, and validates redirects',async()=>{
  const requests=[];
  const fetchPublic=async(url,options)=>{
    requests.push({url,options});const call=options.body.get('call');
    if(call==='getPlayServerForDefinitions')return Response.json({success:true,play_server:'https://pslt2.idlechampions.com/~idledragons/'});
    if(call==='getuserdetails')return Response.json({success:true,details:sample().details});
    if(call==='getdefinitions')return Response.json({success:true,...sample().definitions});
    throw Error('Unexpected call');
  };
  const result=await readGameAccount({user_id:'synthetic-id',hash:'synthetic-secret'},{fetchPublic});
  assert.equal(result.details.heroes.length,1);
  assert.deepEqual(requests.map(r=>r.options.body.get('call')),['getPlayServerForDefinitions','getuserdetails','getdefinitions']);
  assert.ok(requests.every(r=>r.options.method==='POST'&&!r.url.includes('synthetic')));
  assert.equal(requests[1].options.body.get('hash'),'synthetic-secret');
  assert.equal(requests[2].options.body.has('hash'),false);
  await assert.rejects(readGameAccount({user_id:'id',hash:'secret'},{fetchPublic:async()=>Response.json({success:true,play_server:'https://evil.example/~idledragons/'})}),/unrecognized/);
  await assert.rejects(readGameAccount({user_id:'id',hash:'secret'},{fetchPublic:async()=>{throw Error('private-secret');}}),error=>!error.message.includes('private-secret'));
});
test('A sync appends atomically and keeps a private backup; rejected sync leaves canonical data intact',()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'roster-sync-')),file=path.join(directory,'project.json');
  try{
    fs.writeFileSync(file,JSON.stringify(project));
    const saved=saveGameAccount(file,'steam',sample());
    assert.equal(JSON.parse(fs.readFileSync(file)).snapshots.length,project.snapshots.length+1);
    assert.deepEqual(JSON.parse(fs.readFileSync(file+'.before-sync.json')),project);
    const current=fs.readFileSync(file,'utf8'),bad=sample();bad.details.loot=[];
    assert.throws(()=>saveGameAccount(file,'steam',bad));
    assert.equal(fs.readFileSync(file,'utf8'),current);
    assert.equal(saved.snapshot.account_id,'steam');
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('Legendary feats do not consume regular slots and survive project validation',()=>{
  const input=sample();
  input.details.stats.multiplayer_points='1234.567890123';
  Object.assign(input.details.heroes[0],{feat_slots:4,unlocked_feats:[1,2,3,4],active_feats:[1,2,3,4,2699],legendary_feats:['2699']});
  input.definitions.hero_feat_defines=[1,2,3,4,2699].map(id=>({id,hero_id:hero.id,name:`Feat ${id}`,effects:[]}));
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'roster-feats-'));
  const file=path.join(directory,'project.json');
  try{
    fs.writeFileSync(file,JSON.stringify(project));
    const result=saveGameAccount(file,'steam',input);
    const feats=result.snapshot.champions.find(c=>c.id===hero.id).feats;
    assert.equal(result.snapshot.resources.scales,1234);
    assert.equal(feats.slots,4);
    assert.deepEqual(feats.equipped_ids,[1,2,3,4,2699]);
    assert.deepEqual(feats.legendary_ids,[2699]);
    assert.ok(feats.owned.some(f=>f.id===2699));
    const saved=fs.readFileSync(file,'utf8');
    input.details.heroes[0].legendary_feats=[];
    input.details.heroes[0].unlocked_feats.push(2699);
    assert.throws(()=>saveGameAccount(file,'steam',input),/exceeds available slots/);
    assert.equal(fs.readFileSync(file,'utf8'),saved);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('Scales accept fractional balances without weakening other numeric validation',()=>{
  for(const [value,expected] of [['1234.567890123',1234],[1234.567,1234],['0.99',0],['1200',1200],[null,null]]){
    const input=sample();input.details.stats.multiplayer_points=value;
    assert.equal(normalizeGameAccount(project,'steam',input).snapshot.resources.scales,expected);
  }
  for(const value of ['-1.2','NaN','Infinity','1234.extra','',-0.5,Infinity,'9007199254740992.5']){
    const input=sample();input.details.stats.multiplayer_points=value;
    assert.throws(()=>normalizeGameAccount(project,'steam',input),/invalid numeric/);
  }
  const input=sample();input.details.loot[0].enchant='12.5';
  assert.throws(()=>normalizeGameAccount(project,'steam',input),/invalid numeric/);
});

test('Gear retains only known finish, pigment mask, rarity and finish-specific iLvl cap',()=>{
  const input=sample();
  input.definitions.loot_defines=[{hero_id:hero.id,slot_id:1,rarity:4,max_level:[500,250,125]}];
  Object.assign(input.details.loot[0],{gild:'2',pigment:'9',other:'ignored'});
  const state=normalizeGameAccount(project,'steam',input).snapshot.champions.find(c=>c.id===hero.id);
  const {legendary,...fields}=state.gear[0];
  assert.deepEqual(fields,{slot:1,item_level:11,gild:2,pigment:9,rarity:4,item_level_cap:126});
  assert.equal(state.gear[1].item_level_cap,undefined);
  assert.equal(state.gear[1].pigment,undefined);
});

test('Lifetime progress requires a verified champion counter, never a run-only fallback',()=>{
  const stats={jangsao_star_collector_stacks:'230',jangsao_star_collector_stacks_this_run:4,this_reset_torogar_zealot_stacks:100,naharas_lost_memories:'0'};
  assert.deepEqual(lifetimeCounters(140,stats),[{label:'Stars',value:230}]);
  assert.deepEqual(lifetimeCounters(102,stats),[{label:'Lost Memories',value:0}]);
  assert.deepEqual(lifetimeCounters(69,stats),[]);
  assert.deepEqual(lifetimeCounters(140,{jangsao_star_collector_stacks_this_run:30}),[]);
});
test('sync trims only its account, preserves linked history and backs up once',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'retention-')),file=path.join(dir,'project.json');
  try{
    const seed=structuredClone(project),base=seed.snapshots[0];
    seed.snapshots=Array.from({length:8},(_,i)=>({...base,id:'s'+i,provenance:{...base.provenance,imported_at:new Date(1700000000000+i*1000).toISOString()}})).reverse();
    seed.snapshots.push({...base,id:'other',account_id:'epic'});
    seed.recommendations.push({id:'keep',account_id:'steam',snapshot_id:'s1',statement:'Historical',conclusion_ids:[]});
    const original=JSON.stringify(seed);
    fs.writeFileSync(file,original);
    const bad=sample();bad.details.loot=[];
    assert.throws(()=>saveGameAccount(file,'steam',bad));
    assert.equal(fs.readFileSync(file,'utf8'),original);
    assert.equal(fs.existsSync(file+'.before-retention.json'),false);
    const result=saveGameAccount(file,'steam',sample());
    assert.deepEqual(result.project.snapshots.map(s=>s.id),['s7','s6','s5','s4','s1','other',result.snapshot.id]);
    saveGameAccount(file,'steam',sample());
    assert.equal(fs.readFileSync(file+'.before-retention.json','utf8'),original);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
