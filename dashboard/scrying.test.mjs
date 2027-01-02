import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast,budget,readSnapshot,summary} from './src/scrying.mjs';
const row=(Run,other={})=>({Session:'a',Run,Timestamp:'2026-12-31',Result:'SUCCESS',RunTimeMs:50000,RecoveryBeforeMs:10000,GemsThisRun:100,events:[],...other});
const snapshot=runs=>({version:1,generated:'2026-12-31',runs});
test('pity and free reward golds',()=>{
  const f=forecast(6,4,22);
  assert.equal(f.expected.toFixed(2),'3.80');
  assert.equal(f.complete.toFixed(3),'0.083');
  assert.equal(forecast(1,1,1).complete,1);
  assert.equal(forecast(null,4,22),null);
  assert.equal(forecast(0,10,20).expected,0);
});
test('funding consumes owned and future chests once',()=>{
  const base={missing:2,pity:3,free:2,owned:1,tokens:0,bounty:0,gems:250000,yield25:4237,price:7500};
  const b=budget(base);
  assert.equal(b.needed,10);assert.equal(b.packs,11);assert.equal(b.extra,0);
  assert.equal(budget({...base,gems:0}).extra,221500);
});
test('weighted pace includes recovery and failures but excludes invalid balances',()=>{
  const {runs}=readSnapshot(snapshot([row(1),row(2,{RunTimeMs:110000,Result:'FAIL'}),row(3,{GemsThisRun:-10})]));
  assert.deepEqual(summary(runs),{gems:200,count:3,ms:180000,rate:4000,failures:1,excluded:1});
  assert.throws(()=>readSnapshot(snapshot([row(1),row(1)])));
});
test('shared corrections require both runs',()=>{
  const {runs}=readSnapshot(snapshot([row(1,{GemsThisRun:-90,externalSpend:200,throughRun:2}),row(2,{GemsThisRun:-80})]));
  assert.equal(summary(runs).gems,30);
  assert.equal(summary(runs.slice(1)).excluded,1);
});
test('use zone observations instead of reset formation IDs',()=>{
  const {runs}=readSnapshot(snapshot([row(1),row(2)]),[
    {name:'a.formations.csv',text:'1,-/-\n2,7/8'},
    {name:'a.log',text:'@2 a 1\n01:00 Z 1,1,1,0,0,1,0,0,1\n01:10 Z 2,2,1,0,0,1,0,0,2'}]);
  assert.equal(runs[0].team,'7/8');assert.equal(runs[1].team,'Unknown');
});

import {farmingGoals,progress} from './src/champion-goals.mjs';
test('champion milestones use synced caps, feat state and uncapped slots',()=>{
  const gear=Array.from({length:6},(_,i)=>({slot:i+1,item_level:676,gild:2,rarity:4}));
  gear[5].item_level_cap=676;
  const state={owned:true,gear};
  assert.equal(progress(state,farmingGoals('Briv',state)[0]).gold,40);
  assert.equal(farmingGoals('Ellywick',state)[0].requires,'The Celestial Suite');
  state.feats={owned:[{id:1,name:'The Celestial Suite'}],equipped_ids:[1]};
  assert.equal(farmingGoals('Ellywick',state)[0].requires,null);
  gear[2].item_level_cap=419;
  assert.equal(farmingGoals('Sentry',state)[0].target,419);
  assert.equal(progress(null,{slot:2,target:1}),null);
});

import {farmExport} from './local/farm-export.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

test('1.1 embedded positions and configuration override local event IDs',()=>{
  const metadata={championIds:[58,null,75],configurationFingerprint:'a'.repeat(64),configuration:{resetZone:650,levelUpEnabled:false}};
  const {runs}=readSnapshot(snapshot([row(1,{metadata}),row(2,{metadata:{championIds:[null]}})]));
  assert.equal(runs[0].team,'58/-/75');
  assert.equal(runs[0].fingerprint,metadata.configurationFingerprint);
  assert.match(runs[0].config,/^650 .*false/);
  assert.equal(runs[1].team,'Unknown');
});
test('farm export requires assignment, isolates parties and handles replacement',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lab-farm-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'telemetry.json');
  const accounts=[{id:'a'},{id:'b'}];
  const query=new URLSearchParams({account:'a',party:1});
  const call=(input,q=query)=>farmExport(dir,dir)(accounts,q,input);
  assert.equal(call()[1].status,'off');
  fs.writeFileSync(file,JSON.stringify(snapshot([row(1)])));
  assert.equal(call()[1].source,undefined);
  assert.equal(call()[1].status,'off');
  assert.equal(call({revision:'',enabled:true})[0],200);
  const assign={revision:call()[1].revision,target:{account:'a',party:1}};
  assert.equal(call({...assign,target:{account:'z',party:1}})[0],400);
  assert.equal(call(assign)[0],200);
  assert.equal(call(assign)[0],409);
  for(const q of ['account=a&party=2','account=b&party=1'])
    assert.equal(call(undefined,new URLSearchParams(q))[1].source,undefined);
  const {source,stamp,revision}=call()[1];
  assert.equal(source.runs.length,1);
  assert.equal(call({revision,enabled:false})[0],200);
  assert.deepEqual(call()[1],{status:'off'});
  const config=call(undefined,new URLSearchParams('settings'))[1];
  assert.equal(config.enabled,false);
  assert.equal(call({revision:config.revision,enabled:true})[0],200);
  assert.equal(call()[1].source.runs.length,1);
  query.set('stamp',call()[1].stamp);
  assert.equal(call()[1].source,undefined);
  fs.writeFileSync(file,'{');
  assert.equal(call()[1].status,'invalid');
  fs.writeFileSync(file,JSON.stringify(snapshot([row(1),row(2)])));
  assert.equal(call()[1].source.runs.length,2);
  assert.equal(call({target:null,revision:call()[1].revision})[0],200);
  assert.equal(call()[1].source,undefined);
});

import {convertGems} from './src/scrying.mjs';
test('Global gem calculator rounds purchases down and requested rewards up',()=>{
  const result=convertGems(250000,'Gems');
  assert.equal(result.tokens,84740);
  assert.equal(result.packs,11);
  assert.equal(result.levels,181.5);
  assert.equal(result.feats,20);
  assert.deepEqual(result,convertGems(500,'Gold chests'));
  assert.equal(convertGems(499,'Gems').chests,0);
  assert.equal(convertGems(1,'Packs').cost,22500);
  assert.deepEqual(convertGems(1,'Packs'),convertGems(7500,'Tokens'));
  assert.equal(convertGems(2,'Packs',5000,10000).chests,100);
  assert.equal(convertGems(1,'Tokens',0),null);
});
