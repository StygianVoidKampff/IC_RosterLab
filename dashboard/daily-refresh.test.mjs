import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createDailyRefresh} from './local/daily-refresh.mjs';

const DAY=86400000,HOUR=3600000;
async function temporary(run){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'roster-refresh-'));try{await run(path.join(dir,'daily.json'));}finally{fs.rmSync(dir,{recursive:true,force:true});}}

test('Daily refresh serializes roster reads after parallel public sources, coalesces callers and persists freshness across restarts',()=>temporary(async file=>{
  let now=Date.now(),release;const started=[],gate=new Promise(resolve=>{release=resolve;});
  const tasks=()=>Object.fromEntries(['events','champions','codes','roster:steam','roster:epic'].map(id=>[id,async()=>{started.push(id);await gate;}]));
  const refresh=createDailyRefresh(file,{tasks,now:()=>now});
  const first=refresh.run();assert.equal(refresh.run(),first);
  await Promise.resolve();assert.equal(started.length,3);release();
  assert.equal((await first).changed.length,5);
  const restarted=createDailyRefresh(file,{tasks,now:()=>now});assert.deepEqual((await restarted.run()).changed,[]);
  now+=DAY;assert.equal((await restarted.run()).changed.length,5);assert.equal(started.length,10);
}));

test('Failures retain successful sources, use persisted retry backoff and never persist adapter internals',()=>temporary(async file=>{
  let now=Date.now(),fail=true,goodCalls=0,badCalls=0;
  const tasks=()=>({good:()=>{goodCalls++;},bad:()=>{badCalls++;if(fail)throw Error('private response internals');}});
  const refresh=createDailyRefresh(file,{tasks,now:()=>now});let result=await refresh.run();
  assert.deepEqual(result.changed,['good']);assert.ok(result.sources.bad.error);
  assert.equal(fs.readFileSync(file,'utf8').includes('private response'),false);
  const restarted=createDailyRefresh(file,{tasks,now:()=>now});await restarted.run();assert.equal(badCalls,1);
  now+=HOUR;fail=false;result=await restarted.run();assert.deepEqual(result.changed,['bad']);assert.equal(goodCalls,1);assert.equal(result.sources.bad.error,undefined);
}));

test('Manual refresh bypasses freshness, includes dynamic connected accounts and saves spoiler preference',()=>temporary(async file=>{
  const options=[],calls=[];let connected=['steam'];
  const tasks=option=>{options.push(option);return Object.fromEntries(['events',...connected.map(id=>'roster:'+id)].map(id=>[id,()=>calls.push(id)]));};
  const refresh=createDailyRefresh(file,{tasks});await refresh.run({includeSpoilers:false});
  connected.push('epic');assert.deepEqual((await refresh.run()).changed,['roster:epic']);
  assert.equal((await refresh.run({force:true})).changed.length,3);
  const restarted=createDailyRefresh(file,{tasks});await restarted.run();assert.equal(options.at(-1).includeSpoilers,false);
  assert.equal(calls.filter(id=>id==='events').length,2);
}));

test('A restart identifies the interrupted account and preserves completed accounts',()=>temporary(async file=>{
  let release,started;
  const gate=new Promise(resolve=>{release=resolve;});
  const second=new Promise(resolve=>{started=resolve;});
  const tasks=()=>({'roster:a':async()=>{},'roster:b':async()=>{started();await gate;}});
  const running=createDailyRefresh(file,{tasks}).run();
  await second;
  const {sources}=createDailyRefresh(file,{tasks}).status();
  assert.ok(sources['roster:a'].last_success_at);
  assert.match(sources['roster:b'].error,/interrupted/);
  release();await running;
  assert.equal(createDailyRefresh(file,{tasks}).status().sources['roster:b'].error,undefined);
}));
