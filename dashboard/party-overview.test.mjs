import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeParties,partyReader} from './local/party-overview.mjs';

const party=(fields={})=>({
  game_instance_id:'2',custom_name:'Push',current_adventure_id:1141,current_patron_id:0,
  current_area:215,highest_area:280,seconds_since_reset:720,stats:{this_reset_gems_earned:123},
  defines:{adventure_defines:[
    {id:1141,name:'Free Play',objectives:[]},
    {id:1137,name:'The Roots of Loomlurch',objectives:[{area:600}]}
  ]},
  formation:[1,-1,3],formation_saves_v2:[{name:'Speed',formation:[3,-1,1],favorite:1}],
  ...fields
});

test('Party overview sorts by instance number and identifies the active party independently of array order',()=>{
  const rows=normalizeParties({active_game_instance_id:'2',game_instances:[party(),party({game_instance_id:1,current_adventure_id:-1})]});
  assert.deepEqual(rows.map(row=>[row.id,row.active,row.status]),[[1,false,'map'],[2,true,'adventure']]);
  const [idle,running]=rows;
  assert.equal(idle.area,null);
  assert.deepEqual(idle.formation,[]);
  assert.deepEqual(idle.saves,[]);
  assert.equal(running.name,'Push');
  assert.equal(running.area,215);
  assert.equal(running.highest,280);
  assert.equal(running.elapsed,720);
  assert.equal(running.gems,123);
});

test('Free Play shows the base adventure without borrowing its completion goal',()=>{
  const [row]=normalizeParties({game_instances:[party()]});
  assert.equal(row.adventureId,1141);
  assert.equal(row.adventure,'The Roots of Loomlurch');
  assert.equal(row.variant,'Free Play');
  assert.equal(row.goal,null);
});

test('A standalone adventure takes its area target from its own objective',()=>{
  const [row]=normalizeParties({game_instances:[party({
    current_adventure_id:77,
    defines:{adventure_defines:[{id:77,name:'A Test Adventure',objectives:[{area:425}]}]}
  })]});
  assert.equal(row.adventure,'A Test Adventure');
  assert.equal(row.goal,425);
});

test('Active and saved formations retain their own empty positions and exclude private fields',()=>{
  const instance=party({hash:'private-marker',stats:{this_reset_gems_earned:0,other:'private-marker'}});
  instance.formation_saves_v2[0].extra='private-marker';
  const details={user_id:'private-marker',game_instances:[instance]};
  const before=structuredClone(details);
  const [row]=normalizeParties(details);
  assert.deepEqual(details,before);
  assert.deepEqual(row.formation,[1,null,3]);
  assert.deepEqual(row.saves,[{name:'Speed',formation:[3,null,1],favorite:1}]);
  assert.equal(row.gems,0);
  assert.ok(!JSON.stringify(row).includes('private-marker'));
});

test('Missing party data never invents game instances',()=>{
  for(const details of [{},{game_instances:null},{game_instances:[]}]){
    assert.deepEqual(normalizeParties(details),[]);
  }
});

const snapshot=(account_id,raw_sync_id,day=1)=>({
  account_id,provenance:{raw_sync_id,imported_at:'2027-01-0'+day+'T00:00:00Z'}
});

test('A cached sync ID never crosses the account boundary',async()=>{
  const reads=[];
  const overview=partyReader('fixture',async(_,account_id,sync_id)=>{
    reads.push(account_id);
    return {account_id,sync_id,response:{details:{game_instances:[party({custom_name:account_id})]}}};
  });
  const project={snapshots:[snapshot('steam','same'),snapshot('epic','same')]};
  for(const account of ['steam','epic','steam']){
    assert.equal((await overview(project,account)).parties[0].name,account);
  }
  assert.deepEqual(reads,['steam','epic']);
});

test('Party reader invalidates cached progress when a newer sync arrives',async()=>{
  const reads=[];
  const overview=partyReader('fixture',async(_,account_id,sync_id)=>{
    reads.push(sync_id);
    const details={game_instances:[party({current_area:sync_id==='first'?50:123})]};
    return {account_id,sync_id,response:{raw_response:{details}}};
  });
  const project={snapshots:[snapshot('steam','first')]};
  assert.equal((await overview(project,'steam')).parties[0].area,50);
  const latest=snapshot('steam','second',2);
  project.snapshots.unshift(latest);
  const result=await overview(project,'steam');
  assert.equal(result.parties[0].area,123);
  assert.equal(result.observedAt,latest.provenance.imported_at);
  assert.deepEqual(reads,['first','second']);
});
