import test from 'node:test';

import assert from 'node:assert/strict';

import fs from 'node:fs';

import {fileURLToPath} from 'node:url';

import path from 'node:path';

import {makeFormationVersion,saveFormationVersion,saveFormationBenchmark} from './local/formation-store.mjs';

import {teamView,currentFormations,benchmark} from './dist/domain.mjs';


fs.mkdirSync(fileURLToPath(new URL('../private/',import.meta.url)),{recursive:true});

const recipe={choice_groups:[{options:['Artemis'],optional:false},{options:['Walnut'],optional:false},{options:['Vlithryn'],optional:false}],dps:'Artemis',role_overrides:[],notes:[],positions:null,specializations:null,passive_counter_flex:[]};

const project={accounts:[{id:'steam',label:'Steam'},{id:'epic',label:'Epic'}],champions:['Artemis','Walnut','Vlithryn','Jang Sao','Krond'].map((name,id)=>({name,id})),snapshots:[],formation_instances:[{id:'v1',account_id:'steam',template_id:'template',name:'The Art',recipe,status:'historical_pool'}],test_runs:[{id:'test',account_id:'steam',formation_instance_id:'v1',measurements:[{metric:'historical_ceiling',value:'e560'}]}],conclusions:[],plans:[]};

const request={account_id:'steam',base_instance_id:'v1',expected_latest_version:1,champions:['Artemis','Jang Sao','Krond'],dps:'Artemis',change_note:'Two swaps'};

test('Saving v2 preserves v1 and its benchmark, and resolves the selected version',()=>{

  const p=structuredClone(project),saved=makeFormationVersion(p,request);p.formation_instances.push(saved);

  assert.equal(saved.version,2);assert.equal(saved.parent_instance_id,'v1');assert.equal(saved.status,'untested');assert.deepEqual(p.formation_instances[0].recipe,recipe);

  const latest=teamView(p,'steam','The Art');assert.deepEqual(latest.cards.map(c=>c.name),request.champions);assert.deepEqual(latest.tests,[]);

  assert.equal(currentFormations(p,'steam').length,1);
  assert.equal(teamView(p,'steam','The Art',{},'v1').tests.length,1);assert.equal(teamView(p,'epic','The Art',{},saved.id).instance,undefined);



});

test('Version saves reject conflicts, cross-account parents, duplicate champions, secrets and missing DPS',()=>{

  assert.throws(()=>makeFormationVersion(project,{...request,account_id:'epic'}),/unavailable/);

  assert.throws(()=>makeFormationVersion(project,{...request,expected_latest_version:0}),/Reload/);

  assert.throws(()=>makeFormationVersion(project,{...request,champions:['Artemis','Krond','Krond']}),/two choice/);

  assert.throws(()=>makeFormationVersion(project,{...request,dps:'Walnut'}),/primary DPS/);

  assert.throws(()=>makeFormationVersion(project,{...request,hash:'secret'}),/Unexpected/);

});

test('Saved versions survive a reload; a stale write cannot overwrite them',()=>{

  const dir=fs.mkdtempSync(fileURLToPath(new URL('../private/formation-test-',import.meta.url))),file=path.join(dir,'project.json');

  try{

    fs.writeFileSync(file,JSON.stringify(project));const saved=saveFormationVersion(file,request).saved;

    assert.equal(JSON.parse(fs.readFileSync(file)).formation_instances.at(-1).id,saved.id);

    assert.throws(()=>saveFormationVersion(file,request),/Reload/);

    const third=saveFormationVersion(file,{...request,expected_latest_version:2}).saved;assert.equal(third.version,3);assert.equal(third.parent_instance_id,'v1');

  }finally{fs.rmSync(file);fs.rmdirSync(dir);}

});



test('Manual benchmarks are editable per saved version and preserve historical records',()=>{

  const dir=fs.mkdtempSync(fileURLToPath(new URL('../private/benchmark-test-',import.meta.url)));

  const file=path.join(dir,'project.json');

  try{

    fs.writeFileSync(file,JSON.stringify(project));

    const version=saveFormationVersion(file,request).saved;

    const input={account_id:'steam',formation_instance_id:version.id,expected_saved_at:null,average_dps:'1.25e559',bud_spike:'e560'};

    assert.throws(()=>saveFormationBenchmark(file,{...input,account_id:'epic'}),/unavailable/);

    assert.throws(()=>saveFormationBenchmark(file,{...input,bud_spike:'unknown'}),/Enter BUD Spike/);

    assert.throws(()=>saveFormationBenchmark(file,{...input,average_dps:'',bud_spike:''}),/Enter Avg DPS, BUD Spike or Gems/);

    for(const bad of ['-1','1e40','12,34'])assert.throws(()=>saveFormationBenchmark(file,{...input,gems_per_hour:bad}),/Enter Gems/);
    const saved=saveFormationBenchmark(file,input).saved;

    assert.throws(()=>saveFormationBenchmark(file,input),/Reload/);

    const edited=saveFormationBenchmark(file,{...input,expected_saved_at:saved.occurred_at,bud_spike:'e561'}).saved;

    assert.equal(edited.id,saved.id);

    const reloaded=JSON.parse(fs.readFileSync(file,'utf8'));

    assert.equal(benchmark(teamView(reloaded,'steam','The Art',{},version.id).tests),'Avg DPS 1.25e559 · BUD Spike e561');

    assert.deepEqual(teamView(reloaded,'steam','The Art',{},'v1').tests,project.test_runs);

    assert.equal(reloaded.test_runs.length,2);
    const farm=saveFormationBenchmark(file,{...input,expected_saved_at:edited.occurred_at,average_dps:'',bud_spike:'',gems_per_hour:'12,345.5'}).saved;
    assert.equal(benchmark([farm]),'Gems/Hour 12345.5');
    const legacy=saveFormationBenchmark(file,{...input,expected_saved_at:farm.occurred_at}).saved;
    assert.equal(legacy.measurements.at(-1).value,'12345.5');

  }finally{

    fs.rmSync(file);

    fs.rmdirSync(dir);

  }

});
