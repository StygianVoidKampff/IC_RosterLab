import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {operationLogEntry,writeOperationLog,readOperationLog,codeOperationLogPath} from './local/code-operation-log.mjs';
import {archiveGameSync,readArchivedGameSync,maintainSyncArchives,createPortableProtection} from './local/sync-archive.mjs';
import {packSyncArchive} from './local/sync-archive-format.mjs';
import {loadArchiveSettings} from './local/archive-settings.mjs';
const temporary=async run=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'code-log-'));try{await run(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}};
const envelope=i=>({archive_version:2,account_id:'steam',sync_id:'operation-'+i,imported_at:new Date(1700000000000+i*1000).toISOString(),response:{kind:'chest_code_operation',operation:'redeemcoupon',code:'TEST-TEST-TEST',response:{success:true,okay:true,details:{hash:'secret',newsletter_email:'private@example.test',huge:'x'.repeat(100000)},loot_details:[{loot_item:'generic_chest',chest_type_id:2,count:3}]}}});

test('Compact operations capture timestamps, codes, results and rewards without full responses',()=>temporary(async dir=>{
  const saved=await archiveGameSync(dir,'steam',envelope(0).response);
  const entries=readOperationLog(path.join(dir,'steam'));
  assert.equal(entries.length,1);assert.equal(entries[0].status,'redeemed');assert.equal(entries[0].code,'TEST-TEST-TEST');assert.deepEqual(entries[0].rewards,[{kind:'chest',id:2,count:3}]);
  assert.doesNotMatch(JSON.stringify(entries),/secret|private@example|details|huge/);assert.equal(fs.readdirSync(path.join(dir,'steam')).length,1);
  assert.equal((await readArchivedGameSync(dir,'steam',saved.sync_id)).response.status,'redeemed');
  await archiveGameSync(dir,'epic',{kind:'chest_code_operation',operation:'getuserdetails',response:{success:false,failure_reason:'bad_credentials',details:{hash:'private'}}});
  assert.equal(readOperationLog(path.join(dir,'epic'))[0].status,'failed');assert.equal(readOperationLog(path.join(dir,'steam')).length,1);
}));
test('Byte cap keeps newest complete UTF-8 JSON lines and handles oversized reward/error detail',()=>temporary(async dir=>{
  const accountDir=path.join(dir,'steam');
  for(let i=0;i<30;i++){const value=envelope(i);value.response.response.failure_reason='\u2728'.repeat(256);writeOperationLog(accountDir,[operationLogEntry(value)],1024);}
  const file=codeOperationLogPath(accountDir),rows=readOperationLog(accountDir);assert(fs.statSync(file).size<=1024);assert(rows.length>0&&rows.length<30);assert.equal(rows.at(-1).sync_id,'operation-29');assert(!rows.some(r=>r.sync_id==='operation-0'));
  const value=envelope(31);value.response.response.loot_details=Array.from({length:100},(_,i)=>({loot_item:'generic_chest',chest_type_id:i+1,count:999}));writeOperationLog(accountDir,[operationLogEntry(value)],1024);
  const last=readOperationLog(accountDir).at(-1);assert(last.rewards_omitted>0);assert(fs.statSync(file).size<=1024);
}));
test('Retries do not duplicate migrated records; old records cannot evict newer ones',()=>temporary(async dir=>{
  const folder=path.join(dir,'steam');const entries=Array.from({length:20},(_,i)=>operationLogEntry(envelope(i)));writeOperationLog(folder,entries,1024);
  const before=fs.readFileSync(codeOperationLogPath(folder),'utf8');writeOperationLog(folder,[entries[0]],1024);assert.equal(fs.readFileSync(codeOperationLogPath(folder),'utf8'),before);
  writeOperationLog(folder,[entries.at(-1)],1024);assert.equal(fs.readFileSync(codeOperationLogPath(folder),'utf8'),before);
  assert.throws(()=>writeOperationLog(path.join(dir,'epic'),[entries[0]],1024),/account mismatch/);
}));
test('Old tar and encrypted operation files migrate once; roster archive bytes stay unchanged',()=>temporary(async dir=>{
  const roster=await archiveGameSync(dir,'steam',{details:{level:100}});const rosterDir=path.join(dir,'steam','roster'),rosterFile=path.join(rosterDir,fs.readdirSync(rosterDir)[0]),rosterBytes=fs.readFileSync(rosterFile);
  const folder=path.join(dir,'steam','code-operations');fs.mkdirSync(folder);const value=envelope(0),tar=path.join(folder,value.imported_at.replace(/\D/g,'')+'-'+value.sync_id+'.tar.gz');fs.writeFileSync(tar,packSyncArchive(value));
  const vault=createPortableProtection(path.join(dir,'vault')),legacy={...envelope(1),archive_version:1};fs.writeFileSync(path.join(dir,'steam',legacy.sync_id+'.dpapi'),await vault.protect(JSON.stringify(legacy)));
  const options={decrypt:vault.unprotect};assert.deepEqual(await maintainSyncArchives(dir,options),{converted:2,pruned:0,failed:0});assert.equal(readOperationLog(path.join(dir,'steam')).length,2);assert.equal(fs.existsSync(folder),false);assert.deepEqual(fs.readFileSync(rosterFile),rosterBytes);assert.equal((await readArchivedGameSync(dir,'steam',roster.sync_id)).response.details.level,100);
  assert.deepEqual(await maintainSyncArchives(dir,options),{converted:0,pruned:0,failed:0});
}));
test('Failed log validation preserves operation source archives and the damaged log',()=>temporary(async dir=>{
  const folder=path.join(dir,'steam','code-operations');fs.mkdirSync(folder,{recursive:true});const value=envelope(0),file=path.join(folder,value.imported_at.replace(/\D/g,'')+'-'+value.sync_id+'.tar.gz');const bytes=packSyncArchive(value);fs.writeFileSync(file,bytes);
  const log=codeOperationLogPath(path.join(dir,'steam'));fs.writeFileSync(log,'incomplete JSON');const report=await maintainSyncArchives(dir);assert(report.failed>0);assert.deepEqual(fs.readFileSync(file),bytes);assert.equal(fs.readFileSync(log,'utf8'),'incomplete JSON');
}));
test('Settings upgrade adds the log cap while preserving roster options and unrelated settings',()=>temporary(async dir=>{
  const file=path.join(dir,'settings.json');fs.writeFileSync(file,JSON.stringify({sync_archive:{keep_syncs_per_account:7,encrypt:true},other:{preserve:true}}));
  const settings=loadArchiveSettings(file);assert.equal(settings.code_operations_log_max_bytes,5000000);const saved=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(saved.sync_archive.keep_syncs_per_account,7);assert.equal(saved.sync_archive.encrypt,true);assert.deepEqual(saved.other,{preserve:true});
}));
