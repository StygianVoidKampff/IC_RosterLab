import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readGameAccount,normalizeGameAccount,saveGameAccount} from './local/game-server-sync.mjs';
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
