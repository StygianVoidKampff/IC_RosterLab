import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSquad,saveFormationVersion,saveSquadNotes} from './local/formation-store.mjs';
import {squadNames,teamView} from './dist/domain.mjs';
const demo=()=>JSON.parse(fs.readFileSync(new URL('../examples/project.json',import.meta.url),'utf8'));
function temporary(run){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'squad-test-')),file=path.join(dir,'project.json');try{fs.writeFileSync(file,JSON.stringify(demo()));run(file);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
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
  const input={account_id:'steam',base_instance_id:created.id,expected_latest_version:1,choice_groups:groups,dps:'Demo striker',change_note:'Added choices'};
  const next=saveFormationVersion(file,input);assert.equal(next.saved.version,2);assert.deepEqual(next.saved.recipe.choice_groups,groups);assert.deepEqual(next.project.formation_instances.find(f=>f.id===created.id).recipe.choice_groups,[]);
  const view=teamView(next.project,'steam','Editable',{0:'Demo support'},next.saved.id);assert.equal(view.cards[0].identity.seat,2);
  for(const change of [{choice_groups:[{options:['not in catalog'],optional:false}]},{choice_groups:[...groups,groups[0]]},{account_id:'epic'}])assert.throws(()=>saveFormationVersion(file,{...input,expected_latest_version:2,...change}));
  const smaller=saveFormationVersion(file,{...input,expected_latest_version:2,choice_groups:[groups[0]],dps:null});assert.equal(smaller.saved.recipe.choice_groups.length,1);
}));
test('Editable notes survive reload and new versions without duplicating records or erasing imported notes',()=>temporary(file=>{
  const p=demo(),base=p.formation_instances.find(f=>f.account_id==='steam'),count=p.formation_instances.length;
  const input={account_id:'steam',formation_instance_id:base.id,expected_saved_at:null,notes:'My development plan'};
  const saved=saveSquadNotes(file,input);assert.equal(saved.project.formation_instances.length,count);assert.deepEqual(saved.saved.recipe.notes,base.recipe.notes);assert.equal(saved.saved.user_notes,input.notes);
  assert.throws(()=>saveSquadNotes(file,input),e=>e.status===409);assert.throws(()=>saveSquadNotes(file,{...input,account_id:'epic'}),e=>e.status===404);
  const next=saveFormationVersion(file,{account_id:'steam',base_instance_id:base.id,expected_latest_version:1,choice_groups:base.recipe.choice_groups,dps:base.recipe.dps,change_note:'Version test'});assert.equal(next.saved.user_notes,input.notes);
}));
