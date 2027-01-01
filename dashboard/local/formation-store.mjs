import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {initialSquad,benchmarkLabels,manualBenchmark} from '../dist/domain.mjs';

const reject=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export function makeFormationVersion(project,input){
  if(!input||Object.keys(input).some(k=>!['account_id','base_instance_id','expected_latest_version','initialize','champions','choice_groups','dps','change_note'].includes(k)))reject('Unexpected formation field.');
  if(!project.accounts.some(a=>a.id===input.account_id))reject('Account unavailable.',404);
  const base=project.formation_instances.find(f=>f.id===input.base_instance_id&&f.account_id===input.account_id);if(!base)reject('Formation unavailable for this account.',404);
  if(base.archived)reject('Restore this squad before editing.',409);
  const family=project.formation_instances.filter(f=>f.account_id===input.account_id&&f.name===base.name);
  const latest=Math.max(...family.map(f=>f.version??1));
  if(!Number.isInteger(input.expected_latest_version)||input.expected_latest_version!==latest)reject('Another formation version was saved. Reload before saving your changes.',409);
  const initial=initialSquad(base,latest,project.test_runs.filter(t=>t.formation_instance_id===base.id));
  if(input.initialize!==undefined && input.initialize!==initial)reject('This squad changed. Reload before saving.',409);
  let groups;
  if(input.choice_groups!==undefined){
    if(input.champions!==undefined)reject('Choose one squad editor format.');
    groups=validateGroups(project,input.choice_groups);
  }else{
    const names=input.champions;
    if(!Array.isArray(names)||names.length!==base.recipe.choice_groups.length||names.some(n=>typeof n!=='string'||!project.champions.some(c=>c.name===n)))reject('Choose a catalog champion for every choice group.');
    groups=names.map((name,i)=>({options:name===base.recipe.choice_groups[i].options[0]?[...base.recipe.choice_groups[i].options]:[name],optional:base.recipe.choice_groups[i].optional}));
  }
  const names=groups.map(g=>g.options[0]);
  if(new Set(names).size!==names.length)reject('A champion cannot occupy two choice groups.');
  if(input.dps!==null&&(typeof input.dps!=='string'||!names.includes(input.dps)))reject('The primary DPS must be in the saved lineup.');
  if(typeof input.change_note!=='string'||input.change_note.length>1000)reject('Keep the version note under 1,000 characters.');
  const recipe=structuredClone(base.recipe);
  recipe.choice_groups=groups;
  recipe.dps=input.dps;recipe.role_overrides=recipe.role_overrides.filter(r=>names.includes(r.champion));
  if(initial){
    if(!groups.length)reject('Choose at least one champion to save the first version.');
    return {...base,recipe,change_note:input.change_note.trim()};
  }
  return {id:crypto.randomUUID(),account_id:base.account_id,template_id:base.template_id,name:base.name,recipe,status:'untested',version:latest+1,parent_instance_id:base.id,created_at:new Date().toISOString(),change_note:input.change_note.trim(),...(base.user_notes!==undefined?{user_notes:base.user_notes}: {})};
}
function validateGroups(project,groups){
  if(!Array.isArray(groups)||groups.length>12)reject('Choose up to twelve squad champions.');
  const catalog=new Set(project.champions.map(c=>c.name));
  return groups.map(g=>{
    if(!g||typeof g!=='object'||Array.isArray(g)||Object.keys(g).some(k=>!['options','optional'].includes(k))||typeof g.optional!=='boolean'||!Array.isArray(g.options)||!g.options.length||g.options.length>30||g.options.some(n=>typeof n!=='string'||!catalog.has(n))||new Set(g.options).size!==g.options.length)reject('Choose catalog champions and distinct alternates.');
    return {options:[...g.options],optional:g.optional};
  });
}
function squadName(project,accountId,value,except){
  const name=typeof value==='string'?value.trim():'';
  if(!name||name.length>80)reject('Enter a squad name of 1 to 80 characters.');
  if(project.formation_instances.some(f=>f.account_id===accountId&&f.name!==except&&f.name.toLowerCase()===name.toLowerCase()))reject('This account already has a squad with that name.',409);
  return name;
}
export function createSquad(file,input){
  if(!input||Object.keys(input).some(k=>!['account_id','name'].includes(k)))reject('Unexpected squad field.');
  const project=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!project.accounts.some(a=>a.id===input.account_id))reject('Account unavailable.',404);
  const name=squadName(project,input.account_id,input.name);
  const recipe={choice_groups:[],dps:null,positions:null,specializations:null,role_overrides:[],notes:[],passive_counter_flex:[]};
  const template={id:crypto.randomUUID(),name,recipe:structuredClone(recipe)};
  const saved={id:crypto.randomUUID(),account_id:input.account_id,template_id:template.id,name,recipe,status:'untested',version:1,created_at:new Date().toISOString(),change_note:'Created squad',user_notes:''};
  project.formation_templates.push(template);project.formation_instances.push(saved);writeProject(file,project);
  return {saved,template,project};
}
export function setSquadArchive(file,input){
  if(!input||typeof input.archived!=='boolean'||Object.keys(input).some(k=>!['account_id','formation_instance_id','archived'].includes(k)))reject('Invalid archive request.');
  const project=JSON.parse(fs.readFileSync(file,'utf8'));
  const selected=project.formation_instances.find(f=>f.account_id===input.account_id&&f.id===input.formation_instance_id);
  if(!selected)reject('Squad unavailable for this account.',404);
  const versions=project.formation_instances.filter(f=>f.account_id===selected.account_id&&f.name===selected.name);
  if(versions.some(f=>(f.version??1)>(selected.version??1)))reject('A newer version exists. Reload before archiving.',409);
  for(const version of versions){
    if(input.archived)version.archived=true;
    else delete version.archived;
  }
  writeProject(file,project);
  return {project,ids:versions.map(f=>f.id)};
}
export function saveSquadNotes(file,input){
  if(!input||Object.keys(input).some(k=>!['account_id','formation_instance_id','expected_saved_at','notes'].includes(k)))reject('Unexpected notes field.');
  const project=JSON.parse(fs.readFileSync(file,'utf8')),saved=project.formation_instances.find(f=>f.id===input.formation_instance_id&&f.account_id===input.account_id);
  if(!saved)reject('Squad unavailable for this account.',404);
  if(input.expected_saved_at!==(saved.notes_saved_at??null))reject('Notes changed in another tab. Reload before saving.',409);
  if(typeof input.notes!=='string'||input.notes.length>6000)reject('Keep squad notes under 6,000 characters.');
  saved.user_notes=input.notes;saved.notes_saved_at=new Date(Math.max(Date.now(),saved.notes_saved_at?Date.parse(saved.notes_saved_at)+1:0)).toISOString();writeProject(file,project);return {saved,project};
}
export function saveFormationVersion(file,input){
  // Synchronous read/check/append/write keeps local requests serialized, with an atomic replacement.
  const project=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!input||typeof input!=='object')reject('Invalid squad request.');
  const {name,expected_name,...changes}=input;
  const base=project.formation_instances.find(f=>f.id===changes.base_instance_id&&f.account_id===changes.account_id);
  if(!base)reject('Formation unavailable for this account.',404);
  if((name!==undefined||expected_name!==undefined)&&expected_name!==base.name)reject('The squad was renamed. Reload before saving.',409);
  if(base.archived)reject('Restore this squad before editing.',409);
  const nextName=name===undefined?base.name:squadName(project,base.account_id,name,base.name);
  const renameOnly=nextName!==base.name&&Object.keys(changes).every(k=>['account_id','base_instance_id','expected_latest_version'].includes(k));
  const saved=renameOnly?base:makeFormationVersion(project,changes);
  if(nextName!==base.name){
    const family=project.formation_instances.filter(f=>f.account_id===base.account_id&&f.name===base.name);
    if(Math.max(...family.map(f=>f.version??1))!==changes.expected_latest_version)reject('A newer version exists. Reload before renaming.',409);
    // Templates can be shared across accounts. Rename only the account's instances.
    for(const f of family)f.name=nextName;
    saved.name=nextName;
  }
  if(saved.id===input.base_instance_id)project.formation_instances[project.formation_instances.findIndex(f=>f.id===saved.id)]=saved;
  else project.formation_instances.push(saved);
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
    if(metric==='gems_per_hour' && !Object.hasOwn(input,metric)){
      const existing=previous?.measurements.find(m=>m.metric===metric);
      if(existing)measurements.push(existing);
      continue;
    }
    const value=typeof input[metric]==='string'?input[metric].trim():null;
    if(metric==='gems_per_hour'){
      if(value===null||value.length>40||(value&&!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)))reject('Enter Gems/Hour as a non-negative number.');
      if(value)measurements.push({metric,value:value.replaceAll(',','')});
      continue;
    }
    if(value===null||value.length>40||(value&&!notation.test(value)))reject(`Enter ${label} as a number, e560, or 1.25e560.`);
    if(value)measurements.push({metric,value});
  }
  if(!measurements.length)reject('Enter Avg DPS, BUD Spike or Gems/Hour.');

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
  try{fs.writeFileSync(temporary,JSON.stringify(project,null,2)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
