import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setSquadArchive,createSquad,saveFormationVersion,saveSquadNotes} from './local/formation-store.mjs';
import {currentFormations,squadNames,teamView} from './dist/domain.mjs';
const demo=()=>JSON.parse(fs.readFileSync(new URL('../examples/project.json',import.meta.url),'utf8'));
function temporary(run){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'squad-test-')),file=path.join(dir,'project.json');try{fs.writeFileSync(file,JSON.stringify(demo()));run(file);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('Squad tabs exclude workflows but allow actual squads with the same name',()=>{
  const p=demo();
  const workflow={account_id:'steam',name:'The Free',steps:['Speed','Push']};
  p.workflows.push(workflow);
  assert.ok(!squadNames(p,'steam').includes(workflow.name));
  assert.deepEqual(workflow.steps,['Speed','Push']);
  p.formation_instances.push({...p.formation_instances.find(f=>f.account_id==='steam'),id:'custom',name:workflow.name});
  assert.ok(squadNames(p,'steam').includes(workflow.name));
});
test('Need for Speed is visible from its original import through later versions',()=>{
  const p=demo();
  const pool={...p.formation_instances.find(f=>f.account_id==='steam'),name:'Need for Speed',id:'pool',status:'historical_pool',version:undefined};
  p.formation_instances.push(pool);
  assert.ok(squadNames(p,'steam').includes(pool.name));
  assert.ok(!squadNames(p,'epic').includes(pool.name));
  assert.ok(currentFormations(p,'steam').includes(pool));
  assert.equal(teamView(p,'steam',pool.name).instance.id,pool.id);
  p.formation_instances.push({...pool,id:'custom',status:'untested',version:2});
  assert.ok(squadNames(p,'steam').includes(pool.name));
  assert.equal(currentFormations(p,'steam').find(f=>f.name===pool.name).id,'custom');
  assert.equal(teamView(p,'steam',pool.name,{},pool.id).instance.id,pool.id);
});
test('Generic demo squads and account-specific names never invent personal defaults',()=>{
  const p=demo();assert.deepEqual(squadNames(p,'steam'),['Squad 1','Squad 2']);assert.deepEqual(squadNames(p,'epic'),['Squad 1','Squad 2']);assert.doesNotMatch(JSON.stringify(p),/The Art|The King|Bloodline/);
  assert.deepEqual(squadNames(p,'missing'),[]);
});
test('Creating a squad adds its own template and rejects duplicate names and unknown accounts',()=>temporary(file=>{
  const before=demo(),created=createSquad(file,{account_id:'steam',name:'New squad'});assert.equal(created.saved.version,1);assert.deepEqual(created.saved.recipe.choice_groups,[]);assert.equal(created.project.formation_templates.length,before.formation_templates.length+1);
  assert.deepEqual(squadNames(created.project,'epic'),['Squad 1','Squad 2']);
  assert.throws(()=>createSquad(file,{account_id:'steam',name:' new SQUAD '}),e=>e.status===409);
  assert.throws(()=>createSquad(file,{account_id:'missing',name:'No'}),e=>e.status===404);
  assert.throws(()=>createSquad(file,{account_id:'steam',name:'No',hash:'secret'}),/Unexpected/);
}));
test('Squad versions can add/remove bench choices and persist cross-seat alternates without changing history',()=>temporary(file=>{
  const created=createSquad(file,{account_id:'steam',name:'Editable'}).saved;
  const groups=[{options:['Demo striker','Demo support'],optional:false},{options:['Demo defender'],optional:false}];
  const input={account_id:'steam',base_instance_id:created.id,initialize:true,expected_latest_version:1,choice_groups:groups,dps:'Demo striker',change_note:'Added choices'};
  assert.throws(()=>saveFormationVersion(file,{...input,choice_groups:[],dps:null}),/at least one/);
  const next=saveFormationVersion(file,input);
  assert.equal(next.saved.version,1);
  assert.equal(next.saved.id,created.id);
  assert.deepEqual(next.saved.recipe.choice_groups,groups);
  assert.throws(()=>saveFormationVersion(file,input),/Reload/);
  const view=teamView(next.project,'steam','Editable',{0:'Demo support'},next.saved.id);assert.equal(view.cards[0].identity.seat,2);
  for(const change of [{choice_groups:[{options:['not in catalog'],optional:false}]},{choice_groups:[...groups,groups[0]]},{account_id:'epic'}])assert.throws(()=>saveFormationVersion(file,{...input,initialize:false,expected_latest_version:1,...change}));
  const smaller=saveFormationVersion(file,{...input,initialize:false,expected_latest_version:1,choice_groups:[groups[0]],dps:null});assert.equal(smaller.saved.recipe.choice_groups.length,1);
  assert.equal(smaller.saved.version,2);
  assert.equal(smaller.saved.parent_instance_id,created.id);
  assert.deepEqual(smaller.project.formation_instances.find(f=>f.id===created.id).recipe.choice_groups,groups);
}));
test('Editable notes survive reload and new versions without duplicating records or erasing imported notes',()=>temporary(file=>{
  const p=demo(),base=p.formation_instances.find(f=>f.account_id==='steam'),count=p.formation_instances.length;
  const input={account_id:'steam',formation_instance_id:base.id,expected_saved_at:null,notes:'My development plan'};
  const saved=saveSquadNotes(file,input);assert.equal(saved.project.formation_instances.length,count);assert.deepEqual(saved.saved.recipe.notes,base.recipe.notes);assert.equal(saved.saved.user_notes,input.notes);
  assert.throws(()=>saveSquadNotes(file,input),e=>e.status===409);assert.throws(()=>saveSquadNotes(file,{...input,account_id:'epic'}),e=>e.status===404);
  const next=saveFormationVersion(file,{account_id:'steam',base_instance_id:base.id,expected_latest_version:1,choice_groups:base.recipe.choice_groups,dps:base.recipe.dps,change_note:'Version test'});assert.equal(next.saved.user_notes,input.notes);
}));

test('A-Z squad list, archive and restore protect history and isolate accounts',()=>temporary(file=>{
  const created=createSquad(file,{account_id:'steam',name:'Alpha'});
  assert.deepEqual(squadNames(created.project,'steam'),['Alpha','Squad 1','Squad 2']);
  const base=created.project.formation_instances.find(f=>f.account_id==='steam'&&f.name==='Squad 1');
  const {saved,project}=saveFormationVersion(file,{account_id:'steam',base_instance_id:base.id,expected_latest_version:1,choice_groups:base.recipe.choice_groups,dps:base.recipe.dps,change_note:'v2'});
  const request={account_id:'steam',formation_instance_id:saved.id,archived:true};
  assert.throws(()=>setSquadArchive(file,{...request,account_id:'epic'}),/unavailable/);
  assert.throws(()=>setSquadArchive(file,{...request,formation_instance_id:base.id}),/newer/);
  const hidden=setSquadArchive(file,request);
  assert.equal(hidden.ids.length,2);
  assert.equal(currentFormations(hidden.project,'steam').some(f=>f.name===base.name),false);
  assert.equal(currentFormations(hidden.project,'epic').some(f=>f.name===base.name),true);
  assert.deepEqual(setSquadArchive(file,{...request,archived:false}).project,project);
}));

test('Rename keeps version IDs, history and other accounts intact and rejects stale edits',()=>temporary(file=>{
  const p=demo(),base=p.formation_instances.find(f=>f.account_id==='steam'&&f.name==='Squad 1');
  const request={account_id:'steam',base_instance_id:base.id,expected_latest_version:1,expected_name:base.name};
  for(const name of ['  ','sQuAd 2','x'.repeat(81)])assert.throws(()=>saveFormationVersion(file,{...request,name}),/name/);
  const second=saveFormationVersion(file,{...request,name:'Push',choice_groups:base.recipe.choice_groups,dps:base.recipe.dps,change_note:'changed'});
  assert.equal(second.saved.version,2);
  const rename={...request,expected_latest_version:2,expected_name:'Push',name:' Speed '};
  const {saved,project}=saveFormationVersion(file,rename);
  assert.equal(saved.id,base.id);
  assert.equal(project.formation_instances.length,p.formation_instances.length+1);
  assert.deepEqual(project.formation_instances.filter(f=>f.name==='Speed').map(f=>f.id),[base.id,second.saved.id]);
  assert.deepEqual(project.test_runs,p.test_runs);
  assert.deepEqual(project.formation_templates,p.formation_templates);
  assert.deepEqual(squadNames(project,'epic'),['Squad 1','Squad 2']);
  assert.throws(()=>saveFormationVersion(file,rename),/renamed/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),project);
}));
test('Rename an empty draft without creating a second version',()=>temporary(file=>{
  const {saved}=createSquad(file,{account_id:'steam',name:'Draft'});
  const renamed=saveFormationVersion(file,{account_id:'steam',base_instance_id:saved.id,expected_latest_version:1,expected_name:'Draft',name:'Draft renamed'});
  assert.deepEqual(renamed.saved,{...saved,name:'Draft renamed'});
}));
