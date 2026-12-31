import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readEventJournal,captureEventJournal} from './local/event-journal-store.mjs';
import {eventJournalRows,journalProgress,eventPickLevels} from './dist/event-journal.mjs';
const event={id:'preview',name:'Simril',start:'2026-12-02',champions:[{name:'New hero',role:'new'},{name:'Support'}]};
const plan={account_id:'steam',edition:'simril-2026',decisions:{support:{marking:'Slot 1',note:'private note',variants:{}}}};
const snapshot=(id,account,time,level,owned=true)=>({id,account_id:account,provenance:{imported_at:time,source_id:'byteglow',raw_secret:'must not copy'},champions:[{id:1,owned,gear:owned?[{slot:1,item_level:level,extra_secret:'omit'}]:[]},{id:2,owned:false,gear:[]}]});
function project(){return {accounts:[{id:'steam'},{id:'epic'}],champions:[{id:1,name:'Support',seat:6},{id:2,name:'New hero',seat:10}],snapshots:[snapshot('s1','steam','2026-12-01T00:00:00Z',100),snapshot('e1','epic','2026-12-03T00:00:00Z',999)]};}
const input=(kind,revision=0)=>({account_id:'steam',event_id:event.id,expected_revision:revision,kind});
function temporary(run){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ic-journal-'));try{return run(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('Compact journal status distinguishes missing, started and ended without returning roster data',()=>{
  assert.deepEqual(journalProgress(null),{has_baseline:false,has_ended:false,baseline_synced_at:null,end_synced_at:null});
  const baseline={roster_synced_at:'2026-12-01T00:00:00Z',champions:[{name:'Private roster'}]};
  assert.deepEqual(journalProgress({baseline,after:[]}),{has_baseline:true,has_ended:false,baseline_synced_at:baseline.roster_synced_at,end_synced_at:null});
  const status=journalProgress({baseline,after:[{roster_synced_at:'2026-12-04T00:00:00Z'}]});
  assert.equal(status.has_ended,true);assert.equal(status.end_synced_at,'2026-12-04T00:00:00Z');assert.doesNotMatch(JSON.stringify(status),/Private roster/);
});
test('Baseline is immutable and captures all account gear, source and picks without secrets',()=>temporary(dir=>{
  const p=project(),saved=captureEventJournal(dir,p,event,plan,input('baseline'));
  assert.equal(saved.baseline.snapshot_id,'s1');assert.equal(saved.baseline.champions[0].average_item_level,100);
  assert.equal(saved.baseline.picks.find(c=>c.key==='newhero').slot,0);
  assert.equal(saved.baseline.picks.find(c=>c.key==='support').marking,'Slot 1');
  assert.doesNotMatch(JSON.stringify(saved),/999|raw_secret|extra_secret|private note/);
  assert.throws(()=>captureEventJournal(dir,p,event,plan,input('baseline',1)),/cannot be replaced/);
  assert.equal(readEventJournal(dir,p,'epic',event).baseline,null);
  assert.equal(readEventJournal(dir,p,'steam',{...event,id:'published'}).baseline.id,saved.baseline.id);
  assert.equal(readEventJournal(dir,p,'steam',{...event,start:'2027-12-02'}).baseline,null);
}));
test('Ending captures a newer saved sync once and preserves baseline picks and iLvls',()=>temporary(dir=>{
  const p=project();captureEventJournal(dir,p,event,plan,input('baseline'));
  assert.throws(()=>captureEventJournal(dir,p,event,plan,input('after',1)),/Sync your roster/);
  const newer=snapshot('s2','steam','2026-12-04T00:00:00Z',160);newer.champions[1]={id:2,owned:true,gear:[]};p.snapshots.push(newer);
  const changed={...plan,decisions:{support:{marking:'Platinum Buy'}}};
  const saved=captureEventJournal(dir,p,event,changed,input('after',1));
  assert.equal(saved.baseline.champions[0].average_item_level,100);assert.equal(saved.after[0].champions[0].average_item_level,160);
  assert.equal(saved.baseline.picks[1].marking,'Slot 1');assert.equal(saved.after[0].picks[1].marking,'Platinum Buy');
  const rows=eventJournalRows(saved,saved.after[0]);assert.equal(rows.find(r=>r.key==='support').delta,60);assert.equal(rows.find(r=>r.key==='newhero').newlyOwned,true);assert.equal(rows.find(r=>r.key==='newhero').after.average_item_level,null);
  assert.throws(()=>captureEventJournal(dir,p,event,plan,input('after',1)),e=>e.status===409);
  p.snapshots.push(snapshot('s3','steam','2026-12-05T00:00:00Z',180));
  assert.throws(()=>captureEventJournal(dir,p,event,changed,input('after',2)),e=>e.status===409&&/has ended/.test(e.message));
  assert.deepEqual(readEventJournal(dir,p,'steam',event),saved);
}));
test('Historical baseline stays account scoped and invalid or secret capture inputs leave storage unchanged',()=>temporary(dir=>{
  const p=project();p.snapshots.push(snapshot('s2','steam','2026-12-04T00:00:00Z',120));
  assert.throws(()=>captureEventJournal(dir,p,event,plan,{...input('baseline'),snapshot_id:'e1'}),/Sync this account/);
  assert.throws(()=>captureEventJournal(dir,p,event,plan,{...input('baseline'),hash:'secret'}),/Invalid journal/);
  assert.throws(()=>captureEventJournal(dir,p,event,{...plan,account_id:'epic'},input('baseline')),/Plan does not belong/);
  const saved=captureEventJournal(dir,p,event,plan,{...input('baseline'),snapshot_id:'s1'});assert.equal(saved.baseline.snapshot_id,'s1');
  assert.throws(()=>captureEventJournal(dir,p,event,plan,{...input('after',1),account_id:'missing'}),/Account unavailable/);
  assert.deepEqual(readEventJournal(dir,p,'steam',event),saved);
}));

test('Selector gains use the event baseline and latest roster for the selected account',()=>temporary(dir=>{
  const p=project(),journal=captureEventJournal(dir,p,event,plan,input('baseline'));
  p.snapshots.push(snapshot('s2','steam','2026-12-04T00:00:00Z',254.1));
  const values=eventPickLevels(p,'steam',event,journal);
  assert.deepEqual(values.get('support'),{before:100,after:255,final:false});
  assert.deepEqual(values.get('newhero'),{before:null,after:null,final:false});
  assert.deepEqual(eventPickLevels(p,'steam',event,null).get('support'),{before:null,after:255,final:false});
  assert.deepEqual(eventPickLevels(p,'epic',event,journal).get('support'),{before:null,after:999,final:false});
  assert.deepEqual(eventPickLevels(p,'steam',{...event,start:'2027-12-02'},journal).get('support'),{before:null,after:255,final:false});
}));

test('Ended selector gains stay on the final capture, and new unlocks have no invented baseline',()=>temporary(dir=>{
  const p=project();captureEventJournal(dir,p,event,plan,input('baseline'));
  const next=snapshot('s2','steam','2026-12-04T00:00:00Z',254);
  next.champions[1]={id:2,owned:true,gear:[{slot:1,item_level:12}]};p.snapshots.push(next);
  const journal=captureEventJournal(dir,p,event,plan,input('after',1));
  p.snapshots.push(snapshot('s3','steam','2026-12-05T00:00:00Z',900));
  assert.deepEqual(eventPickLevels(p,'steam',event,journal).get('support'),{before:100,after:254,final:true});
  assert.deepEqual(eventPickLevels(p,'steam',event,journal).get('newhero'),{before:null,after:12,final:true});
}));
