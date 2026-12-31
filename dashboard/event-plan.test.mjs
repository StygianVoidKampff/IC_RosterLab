import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readEventPlan,saveEventPlan} from './local/event-plan-store.mjs';
import {EVENT_MARKINGS,eventEdition,eventChampionKey,markEventChampion,compareEventSquads,eventPlanSlots} from './dist/event-plan.mjs';
const event={id:'preview-simril-2026',name:'Simril',start:'2026-12-02T00:00:00Z',champions:[{name:'Warduke',variants:[{number:2,name:'Yield!',rules:"Warduke joins the formation. He can't be moved or removed. Only Evil Champions, Chaotic Champions, or Champions with the Gold Find role can be used."}]},{name:'Tanthalas Half-Elven'}]};
const project={accounts:[{id:'steam'},{id:'epic'}],formation_instances:[{id:'steam-v1',account_id:'steam'},{id:'epic-v1',account_id:'epic'}],snapshots:[{id:'steam-snapshot',account_id:'steam'},{id:'epic-snapshot',account_id:'epic'}]};
const decision=()=>({marking:'Slot 1',note:'Develop this champion',variants:{2:{formation_instance_id:'steam-v1',snapshot_id:'steam-snapshot'}}});
const input=()=>({account_id:'steam',event_id:event.id,expected_revision:0,decisions:{warduke:decision()}});
function store(run){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'event-plans-'));try{run(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('Published plan schema and UI use identical markings',()=>{
  const schema=JSON.parse(fs.readFileSync(new URL('../schema/event-plan.schema.json',import.meta.url),'utf8'));
  assert.deepEqual(schema.properties.decisions.additionalProperties.properties.marking.enum,EVENT_MARKINGS);
});

test('Multiple Candidate Picks persist without occupying assigned event slots',()=>store(dir=>{
  const next=input();
  next.decisions.warduke.marking='Candidate Pick';
  next.decisions.tanis={marking:'Candidate Pick',note:'Compare next',variants:{}};
  saveEventPlan(dir,project,event,next);
  const saved=readEventPlan(dir,project,'steam',event);
  assert.equal(saved.decisions.warduke.marking,'Candidate Pick');
  assert.equal(saved.decisions.tanis.marking,'Candidate Pick');
  assert.deepEqual(saved.decisions.warduke.variants,decision().variants);
  assert.ok(eventPlanSlots(event,saved.decisions).every(slot=>!slot.champion));
  assert.deepEqual(readEventPlan(dir,project,'epic',event).decisions,{});
}));

test('Event decisions persist by account and edition, including preview promotion and separate years',()=>store(dir=>{
  const original=structuredClone(project),saved=saveEventPlan(dir,project,event,input());
  assert.equal(saved.revision,1);assert.deepEqual(readEventPlan(dir,project,'steam',event),saved);
  assert.deepEqual(readEventPlan(dir,project,'epic',event).decisions,{});
  assert.deepEqual(readEventPlan(dir,project,'steam',{...event,id:'published-id'}).decisions,saved.decisions);
  assert.deepEqual(readEventPlan(dir,project,'steam',{...event,start:'2027-12-01'}).decisions,{});
  assert.equal(eventEdition(event),'simril-2026');assert.equal(eventChampionKey({name:'Tanis'}),eventChampionKey(event.champions[1]));
  assert.deepEqual(project,original);
}));
test('Stale writers, unsafe fields, duplicate picks and cross-account pins cannot overwrite plans',()=>store(dir=>{
  const saved=saveEventPlan(dir,project,event,input());
  assert.throws(()=>saveEventPlan(dir,project,event,input()),e=>e.status===409);
  for(const alter of [i=>i.hash='secret',i=>i.decisions.warduke.secret='secret',i=>i.decisions.warduke.marking='Invalid',i=>i.decisions.warduke.variants[2].formation_instance_id='epic-v1',i=>i.decisions.warduke.variants[2].snapshot_id='epic-snapshot',i=>i.decisions.tanis=decision(),i=>i.decisions.unknown=decision()]){
    const next=input();next.expected_revision=1;alter(next);assert.throws(()=>saveEventPlan(dir,project,event,next));
    assert.deepEqual(readEventPlan(dir,project,'steam',event),saved);
  }
}));
test('Fast markings swap numbered slots while retaining notes and pinned variants',()=>{
  const before={warduke:decision(),tanis:{marking:'Slot 2',note:'Keep note',variants:{}}};
  const swapped=markEventChampion(before,'warduke','Slot 2');
  assert.equal(swapped.tanis.marking,'Slot 1');assert.equal(swapped.tanis.note,'Keep note');assert.equal(swapped.warduke.variants[2].formation_instance_id,'steam-v1');
  const replaced=markEventChampion(swapped,'new','Slot 2');assert.equal(replaced.warduke.marking,'Unplanned');assert.equal(before.warduke.marking,'Slot 1');
});
test('Slot zero derives the included new champion without changing saved picks',()=>{
  const decisions={warduke:decision()};
  for(const role of ['new','Featured']){
    const release={...event,champions:[...event.champions,{name:'New Hero',role}]};
    const before=structuredClone(decisions),slots=eventPlanSlots(release,decisions);
    assert.equal(slots[0].number,0);assert.equal(slots[0].champion.name,'New Hero');assert.equal(slots[0].fixed,true);
    assert.equal(slots[1].champion.name,'Warduke');assert.deepEqual(decisions,before);
  }
  assert.equal(eventPlanSlots(event,{tanis:{marking:'New Champ'}})[0].champion.name,'Tanthalas Half-Elven');
  assert.equal(eventPlanSlots(event,{})[0].champion,null);
  const ambiguous={...event,champions:event.champions.map(c=>({...c,role:'Featured'}))};
  assert.equal(eventPlanSlots(ambiguous,{})[0].champion,null);
});

test('Free and Flex picks are unique while Platinum Buy markings are unlimited',()=>store(dir=>{
  assert.deepEqual(eventPlanSlots(event,{}).map(s=>[s.number,s.flag]),[[0,'New'],[1,'Free'],[2,'Free'],[3,'Free'],[4,'Free'],[5,'Flex']]);
  assert.equal(eventPlanSlots(event,{},true).length,7);
  const before={warduke:decision(),tanis:{marking:'Flex Slot',note:'XP target',variants:{}}};
  const swapped=markEventChampion(before,'warduke','Flex Slot');
  assert.equal(swapped.tanis.marking,'Slot 1');assert.equal(swapped.tanis.note,'XP target');assert.ok(swapped.warduke.variants[2]);
  const legacy=markEventChampion({warduke:{...decision(),marking:'Flex Slot'},tanis:{marking:'Flex Slot',note:'Keep',variants:{}}},'warduke','Flex Slot');
  assert.equal(legacy.tanis.marking,'Unplanned');assert.equal(legacy.tanis.note,'Keep');
  const platinum=markEventChampion(swapped,'warduke','Platinum Buy');
  assert.equal(eventPlanSlots(event,platinum).at(-1).number,6);
  assert.equal(eventPlanSlots(event,platinum).at(-1).champion.name,'Warduke');
  for(const marking of ['Flex Slot']){
    const invalid=input();invalid.decisions.warduke.marking=marking;invalid.decisions.tanis={marking,note:'',variants:{}};
    assert.throws(()=>saveEventPlan(dir,project,event,invalid),/only one champion/);
  }
  const purchases=markEventChampion(platinum,'tanis','Platinum Buy');
  assert.equal(purchases.warduke.marking,'Platinum Buy');assert.equal(purchases.tanis.marking,'Platinum Buy');
  assert.equal(purchases.tanis.note,'XP target');
  assert.deepEqual(eventPlanSlots(event,purchases).filter(s=>s.kind==='platinum').map(s=>s.key),['warduke','tanis']);
  const saved=saveEventPlan(dir,project,event,{...input(),decisions:purchases});
  assert.equal(saved.decisions.warduke.marking,'Platinum Buy');assert.equal(saved.decisions.tanis.marking,'Platinum Buy');
  assert.equal(eventPlanSlots(event,purchases,true).filter(s=>s.kind==='platinum').length,3);
}));
test('Squad comparison uses owned feats, flags a missing required main and retains pinned old versions',()=>{
  const recipe={choice_groups:[{options:['Evil support'],optional:false}],role_overrides:[],dps:null};
  const data={champions:[{id:1,name:'Evil support',seat:1}],formation_instances:[1,2].map(version=>({id:'v'+version,account_id:'steam',name:'Squad',version,recipe})),test_runs:[],snapshots:[{id:'s',account_id:'steam',provenance:{imported_at:'2026-11-26'},champions:[{id:1,owned:true,gear:[]}]}]};
  const reference=[{id:1,name:'Evil support',seat:1,alignment:'Lawful Evil',roles:'Support'},{id:2,name:'Warduke',seat:8,alignment:'Chaotic Evil',roles:'DPS / Tanking'}];
  const result=compareEventSquads(data,'steam',event.champions[0],reference,{variants:{2:{formation_instance_id:'v1',snapshot_id:'s'}}});
  assert.equal(result.formations.length,2);
  const row=result.variants[1].squads[0];assert.equal(row.percent,100);assert.equal(row.needsMain,true);assert.equal(row.mainOwned,false);
  assert.equal(compareEventSquads(data,'epic',event.champions[0],reference).formations.length,0);
});

test('Every event planner JSX component has a local binding, including both Eligibility views',async()=>{
  // Bundling alone permits missing components as globals until a user opens the tab.
  const {transform}=await import('esbuild');
  const source=fs.readFileSync(new URL('./src/event-plan.jsx',import.meta.url),'utf8');
  const tags=new Set(Array.from(source.matchAll(/<([A-Z]\w*)[\s/>]/g),match=>match[1]));
  const bindings=[...tags].map(name=>name+' as check'+name);
  await transform(source+'\nexport { '+bindings.join(', ')+' };',{loader:'jsx',format:'esm'});
});
