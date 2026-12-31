import test from 'node:test';
import assert from 'node:assert/strict';
import {gearPreview,colors,promotionOrder} from './src/gear-preview.mjs';

function champion(){
  return {owned:true,gear:Array.from({length:6},(_,i)=>({slot:i+1,item_level:10+(i===0?1:0),gild:0,rarity:4,pigment:0}))};
}

test('Uniform equipment uses only the outline. Mixed rarity starts at the floor',()=>{
  const c=champion();
  assert.equal(gearPreview(c).mixed,null);
  assert.equal(gearPreview(c).floor,colors[4]);
  Object.assign(c.gear[0],{legendary:{legendary_level:7},gild:2,pigment:13});
  Object.assign(c.gear[4],{rarity:3,gild:1,pigment:2});
  const p=gearPreview(c);
  assert.equal(p.average,11);
  assert.deepEqual(p.mixed,[3,4,4,4,4,5].map(i=>colors[i]));
  assert.equal(p.floor,colors[3]);
  assert.deepEqual(p.below,['S5']);
  assert.equal(p.shiny,1);
  assert.equal(p.golden,1);
  assert.deepEqual(p.pigmentCounts,[1,1,1,1]);
  assert.equal(p.levels,7);
  c.gear.forEach(g=>g.legendary={legendary_level:1});
  assert.equal(gearPreview(c).floor,colors[5]);
  assert.equal(gearPreview(c).mixed,null);
});

test('Sort upgrades before completed and unknown. Explicit empty slots count as upgrades',()=>{
  const c=champion();
  const done=gearPreview(c);
  c.gear.pop();c.empty_slots=[6];
  const one=gearPreview(c);
  c.gear[0].rarity=2;
  const two=gearPreview(c);
  delete c.gear[1].rarity;
  const unknown=gearPreview(c);
  assert.equal(unknown.floor,null);
  assert.deepEqual([done,unknown,two,one,null].sort((a,b)=>promotionOrder(a)-promotionOrder(b)),[one,two,done,unknown,null]);
  assert.equal(gearPreview({owned:false}),null);
});

test('Feat summary counts only unlocked feats and keeps missing source data unknown',()=>{
  const c=champion();
  c.feats={owned:[{id:1,name:'One'},{id:2,name:'Two'},{id:3,name:'Three'}],legendary_ids:[3]};
  assert.equal(gearPreview(c).feats.gold,null);
  const p=gearPreview(c,{feats:[{name:'one',source:'Gold Chest'},{name:'Two',source:'Event Bonus'},{name:'Four',source:'Gold Chest'}]});
  assert.deepEqual(p.feats,{total:3,available:4,gold:1,event:1,legendary:1,highlights:[],goldMax:2,eventMax:1,legendaryMax:null});
});

test('Catalog IDs match renamed feats and separate active, owned and locked changes',()=>{
  const c=champion();
  c.feats={owned:[{id:1,name:'Strong',stat_bonuses:[1,0,0,0,0,0]},{id:2,name:'Turn',alignment:'Lawful Evil'}],equipped_ids:[1]};
  const {feats}=gearPreview(c,{feats:[{id:1,name:'Strength'},{id:2,name:'Turn'},{id:3,name:'Agile',changes:['DEX +2']}]});
  assert.equal(feats.available,3);
  assert.deepEqual(feats.highlights.map(f=>[f.status,...f.changes]),[['Equipped','STR +1'],['Unlocked','Lawful Evil'],['Locked','DEX +2']]);
});

test('Feat maxima use each champion catalog and count Legendary rarity separately from source',()=>{
  const c=champion();
  c.feats={owned:[{id:1,name:'First'},{id:2,name:'Second'}],legendary_ids:[2]};
  const {feats}=gearPreview(c,{feats:[
    {id:1,name:'First',source:'Gold Chest',rarity:3},
    {id:2,name:'Second',source:'Mastery Shop',rarity:5},
    {id:3,name:'Third',source:'Gold Chest',rarity:4},
    {id:4,name:'Fourth',source:'Event Bonus',rarity:4}
  ]});
  assert.deepEqual([feats.gold,feats.goldMax,feats.event,feats.eventMax,feats.legendary,feats.legendaryMax],[1,2,0,1,1,1]);
});
