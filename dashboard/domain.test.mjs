import test from 'node:test';
import assert from 'node:assert/strict';
import {teamView,portraitUrl,benchmark,benchSeats,accountRoster} from './dist/domain.mjs';
test('Bench has twelve ordered seats, preserves empty seats and retains choice indices',()=>{
  const cards=[{name:'Last',index:0,identity:{seat:12}},{name:'First',index:1,identity:{seat:1}}];
  const seats=benchSeats(cards);
  assert.deepEqual(seats.map(s=>s.seat),Array.from({length:12},(_,i)=>i+1));
  assert.equal(seats[0].cards[0].index,1);
  assert.equal(seats[11].cards[0].index,0);
  assert.equal(seats.filter(s=>!s.cards.length).length,10);
  assert.equal(benchSeats([]).length,12);
  assert.equal(benchSeats([...cards,{name:'Alternative',identity:{seat:1}}])[0].cards.length,2);
  assert.equal(cards[0].name,'Last');
});
const gear=Array.from({length:6},(_,i)=>({slot:i+1,item_level:10+i,legendary:i===3?{legendary_level:7}:null}));
const recipe={choice_groups:[{options:['A','B'],optional:false}],role_overrides:[],dps:'A'};
const data={champions:[{id:1,name:'A',seat:null,portrait_url:'https://ic-img.byteglow.com/img/champions/1.png'},{id:2,name:'B',seat:null}],snapshots:[{id:'s',account_id:'steam',provenance:{imported_at:'2026-10-30'},champions:[{id:1,owned:true,gear},{id:2,owned:true,gear:gear.map(g=>({...g,item_level:20,legendary:null}))}]}],formation_instances:[{id:'f',account_id:'steam',name:'Team',recipe}],test_runs:[{id:'t',account_id:'steam',formation_instance_id:'f',measurements:[{metric:'best_tested',value:'~e490-500'}]}]};
test('Epic never inherits Steam champions, gear, formations or benchmarks',()=>{
  const view=teamView(data,'epic','Team');
  assert.equal(view.snapshot,null);assert.equal(view.instance,undefined);assert.deepEqual(view.cards,[]);assert.deepEqual(view.tests,[]);assert.equal(view.summary.average,null);
});
test('Synced account roster renders independently of saved formations and uses only that account’s latest gear',()=>{
  const epic=structuredClone(data);
  epic.snapshots.push({account_id:'epic',provenance:{imported_at:'2026-11-26'},champions:[{id:1,owned:false,gear:[]},{id:2,owned:true,gear:gear.map(g=>({...g,item_level:3,legendary:null}))}]});
  assert.equal(epic.formation_instances.filter(f=>f.account_id==='epic').length,0);
  const roster=accountRoster(epic,'epic');
  assert.deepEqual(roster.map(c=>c.name),['B']);assert.equal(roster[0].level,3);
  assert.equal(accountRoster(epic,'steam')[1].level,20);
  assert.deepEqual(accountRoster(epic,'missing'),[]);
});
test('Swap updates exact gear and summaries without mutating the recipe or evidence',()=>{
  const initial=teamView(data,'steam','Team');assert.equal(initial.cards[0].name,'A');assert.equal(initial.summary.average,12.5);assert.equal(initial.summary.legendarySlots,1);assert.equal(initial.summary.legendaryLevels,7);assert.equal(initial.cards[0].gear[3].legendary.legendary_level,7);
  const swapped=teamView(data,'steam','Team',{0:'B'});assert.equal(swapped.summary.average,20);assert.equal(swapped.summary.legendarySlots,0);assert.deepEqual(swapped.cards[0].roles,['Flex']);assert.equal(data.formation_instances[0].recipe.choice_groups[0].options[0],'A');assert.equal(benchmark(swapped.tests),'~e490-500 · best tested');
});
test('Asset provider uses exact verified URL and supports replacement',()=>{
  assert.equal(portraitUrl(data.champions[0]),data.champions[0].portrait_url);
  assert.equal(portraitUrl(data.champions[0],{resolve:()=> 'https://licensed.example/asset.png'}),'https://licensed.example/asset.png');
  assert.equal(portraitUrl(data.champions[0],{resolve:()=> 'javascript:alert(1)'}),null);
});
