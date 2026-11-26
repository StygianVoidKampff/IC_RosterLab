import test from 'node:test';
import assert from 'node:assert/strict';
import {teamView,portraitUrl,benchmark} from './dist/domain.mjs';
const gear=Array.from({length:6},(_,i)=>({slot:i+1,item_level:10+i,legendary:i===3?{legendary_level:7}:null}));
const recipe={choice_groups:[{options:['A','B'],optional:false}],role_overrides:[],dps:'A'};
const data={champions:[{id:1,name:'A',seat:null,portrait_url:'https://ic-img.byteglow.com/img/champions/1.png'},{id:2,name:'B',seat:null}],snapshots:[{id:'s',account_id:'steam',provenance:{imported_at:'2026-10-30'},champions:[{id:1,owned:true,gear},{id:2,owned:true,gear:gear.map(g=>({...g,item_level:20,legendary:null}))}]}],formation_instances:[{id:'f',account_id:'steam',name:'Team',recipe}],test_runs:[{id:'t',account_id:'steam',formation_instance_id:'f',measurements:[{metric:'best_tested',value:'~e490-500'}]}]};
test('Epic never inherits Steam champions, gear, formations or benchmarks',()=>{
  const view=teamView(data,'epic','Team');
  assert.equal(view.snapshot,null);assert.equal(view.instance,undefined);assert.deepEqual(view.cards,[]);assert.deepEqual(view.tests,[]);assert.equal(view.summary.average,null);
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
