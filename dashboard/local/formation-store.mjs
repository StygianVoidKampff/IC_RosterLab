import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {benchmarkLabels,manualBenchmark} from '../dist/domain.mjs';

const reject=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export function makeFormationVersion(project,input){
  if(!input||Object.keys(input).some(k=>!['account_id','base_instance_id','expected_latest_version','champions','dps','change_note'].includes(k)))reject('Unexpected formation field.');
  if(!project.accounts.some(a=>a.id===input.account_id))reject('Account unavailable.',404);
  const base=project.formation_instances.find(f=>f.id===input.base_instance_id&&f.account_id===input.account_id);if(!base)reject('Formation unavailable for this account.',404);
  const family=project.formation_instances.filter(f=>f.account_id===input.account_id&&f.name===base.name);
  const latest=Math.max(...family.map(f=>f.version??1));
  if(!Number.isInteger(input.expected_latest_version)||input.expected_latest_version!==latest)reject('Another formation version was saved. Reload before saving your changes.',409);
  const names=input.champions;
  if(!Array.isArray(names)||names.length!==base.recipe.choice_groups.length||names.some(n=>typeof n!=='string'||!project.champions.some(c=>c.name===n)))reject('Choose a catalog champion for every choice group.');
  if(new Set(names).size!==names.length)reject('A champion cannot occupy two choice groups.');
  if(input.dps!==null&&(typeof input.dps!=='string'||!names.includes(input.dps)))reject('The primary DPS must be in the saved lineup.');
  if(typeof input.change_note!=='string'||input.change_note.length>1000)reject('Keep the version note under 1,000 characters.');
  const recipe=structuredClone(base.recipe);
  recipe.choice_groups=names.map((name,i)=>({options:name===base.recipe.choice_groups[i].options[0]?[...base.recipe.choice_groups[i].options]:[name],optional:base.recipe.choice_groups[i].optional}));
  recipe.dps=input.dps;recipe.role_overrides=recipe.role_overrides.filter(r=>names.includes(r.champion));
  return {id:crypto.randomUUID(),account_id:base.account_id,template_id:base.template_id,name:base.name,recipe,status:'untested',version:latest+1,parent_instance_id:base.id,created_at:new Date().toISOString(),change_note:input.change_note.trim()};
}
export function saveFormationVersion(file,input){
  // Synchronous read/check/append/write keeps local requests serialized, with an atomic replacement.
  const project=JSON.parse(fs.readFileSync(file,'utf8'));
  const saved=makeFormationVersion(project,input);project.formation_instances.push(saved);
  writeProject(file,project);
  return {saved,project};
}

export function saveFormationBenchmark(file,input){
  const fields=['account_id','formation_instance_id','expected_saved_at',...Object.keys(benchmarkLabels)];
  if(!input||Object.keys(input).some(key=>!fields.includes(key)))reject('Unexpected benchmark field.');

  const project=JSON.parse(fs.readFileSync(file,'utf8'));
  const formation=project.formation_instances.find(row=>row.id===input.formation_instance_id&&row.account_id===input.account_id);
  if(!formation)reject('Formation unavailable for this account.',404);

  const tests=project.test_runs.filter(row=>row.formation_instance_id===formation.id&&row.account_id===formation.account_id);
  const previous=manualBenchmark(tests);
  if(input.expected_saved_at!==(previous?.occurred_at??null))reject('This benchmark changed in another tab. Reload before saving.',409);

  const measurements=[];
  const notation=/^~?\s*(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:e[+-]?\d+)?|e[+-]?\d+)$/i;
  for(const [metric,label] of Object.entries(benchmarkLabels)){
    const value=typeof input[metric]==='string'?input[metric].trim():null;
    if(value===null||value.length>40||(value&&!notation.test(value)))reject(`Enter ${label} as a number, e560, or 1.25e560.`);
    if(value)measurements.push({metric,value});
  }
  if(!measurements.length)reject('Enter Avg DPS or BUD Spike.');

  const saved={
    id:previous?.id??crypto.randomUUID(),
    account_id:formation.account_id,
    formation_instance_id:formation.id,
    snapshot_id:null,
    label:`${formation.name} v${formation.version??1} benchmark`,
    kind:'manual_benchmark',
    occurred_at:new Date(Math.max(Date.now(),previous?Date.parse(previous.occurred_at)+1:0)).toISOString(),
    potions:null,
    adventure:null,
    measurements,
    source_note:'Entered by the player. Timestamp records the save time.'
  };
  if(previous)project.test_runs[project.test_runs.indexOf(previous)]=saved;
  else project.test_runs.push(saved);
  writeProject(file,project);
  return {saved,project};
}

function writeProject(file,project){
  const temporary=path.join(path.dirname(file),'.formation-'+crypto.randomUUID()+'.tmp');
  try{fs.writeFileSync(temporary,JSON.stringify(project,null,2)+'\n',{flag:'wx'});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
