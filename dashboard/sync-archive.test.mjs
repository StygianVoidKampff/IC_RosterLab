import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {archiveGameSync,readArchivedGameSync,createPortableProtection,maintainSyncArchives,createSyncArchiveStore} from './local/sync-archive.mjs';
import {readOperationLog} from './local/code-operation-log.mjs';

test('Portable vault survives reopen and rejects tampering and another key',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ic-portable-'));
  try{
    const first=createPortableProtection(path.join(directory,'first'));
    const encrypted=await first.protect('synthetic secret');
    assert.equal(await createPortableProtection(path.join(directory,'first')).unprotect(encrypted),'synthetic secret');
    const bytes=Buffer.from(encrypted.slice(10),'base64');bytes[15]^=1;
    await assert.rejects(first.unprotect('aesgcm:v1:'+bytes.toString('base64')));
    await assert.rejects(createPortableProtection(path.join(directory,'second')).unprotect(encrypted));
    await assert.rejects(first.unprotect('legacy Windows ciphertext'),/migrated/);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});


const temp=async run=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ic-archive-'));try{return await run(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}};
const settings={keep_syncs_per_account:15,encrypt:false,code_operations_log_max_bytes:5000000};
const files=(dir,account,kind='roster')=>fs.readdirSync(path.join(dir,account,kind)).filter(f=>f.endsWith('.tar.gz')||f.endsWith('.tar.gz.enc'));
const time=n=>()=>Date.parse('2026-12-01T00:00:00Z')+n*1000;

test('Plain tar.gz archives preserve unknown data, omit credentials and isolate accounts',()=>temp(async dir=>{
  const response={details:{newsletter_email:'synthetic@example.test',user_id:'private-user',hash:'private-hash',future_feature:{items:[1,2,3]}},definitions:{large:'x'.repeat(180000)},raw_response:{success:true,api_key:'private-api-key',extra:'retain me'}};
  const saved=await archiveGameSync(dir,'steam',response);
  const file=path.join(dir,'steam','roster',files(dir,'steam')[0]);assert(file.endsWith('.tar.gz'));assert(fs.statSync(file).size<2000);
  const restored=await readArchivedGameSync(dir,'steam',saved.sync_id);
  assert.deepEqual(restored.response,{details:{newsletter_email:'synthetic@example.test',future_feature:{items:[1,2,3]}},definitions:response.definitions,raw_response:{success:true,extra:'retain me'}});
  assert.equal(response.details.hash,'private-hash');
  await assert.rejects(readArchivedGameSync(dir,'epic',saved.sync_id));await assert.rejects(archiveGameSync(dir,'../escape',response),/Invalid sync archive identity/);
}));

test('Roster retention and operation logs remain independent per account',()=>temp(async dir=>{
  const saved=[];for(let i=0;i<17;i++)saved.push(await archiveGameSync(dir,'steam',{details:{level:i}},{now:time(i)}));
  const epic=await archiveGameSync(dir,'epic',{details:{level:900}},{now:time(0)});
  for(let i=0;i<17;i++)await archiveGameSync(dir,'steam',{kind:'chest_code_operation',operation:'redeemcoupon',response:{success:true}},{now:time(i)});
  assert.equal(files(dir,'steam').length,15);assert.equal(readOperationLog(path.join(dir,'steam')).length,17);assert.equal(fs.existsSync(path.join(dir,'steam','code-operations')),false);assert.equal(files(dir,'epic').length,1);
  await assert.rejects(readArchivedGameSync(dir,'steam',saved[0].sync_id));assert.equal((await readArchivedGameSync(dir,'steam',saved.at(-1).sync_id)).response.details.level,16);
  assert.equal((await readArchivedGameSync(dir,'epic',epic.sync_id)).response.details.level,900);
  // Imported timestamps, not filesystem write order, determine retention.
  const old=await archiveGameSync(dir,'steam',{details:{level:-1}},{now:time(-1)});await assert.rejects(readArchivedGameSync(dir,'steam',old.sync_id));assert.equal(files(dir,'steam').length,15);
}));

test('Optional encryption compresses before protection and failures never evict saved history',()=>temp(async dir=>{
  const vault=createPortableProtection(path.join(dir,'vault')),options={settings:{...settings,encrypt:true},encrypt:vault.protect,decrypt:vault.unprotect};
  const saved=await archiveGameSync(dir,'steam',{details:{large:'x'.repeat(180000)}},options);
  const file=path.join(dir,'steam','roster',files(dir,'steam')[0]);assert(file.endsWith('.tar.gz.enc'));assert(fs.statSync(file).size<3000);
  assert.equal((await readArchivedGameSync(dir,'steam',saved.sync_id,{decrypt:vault.unprotect})).response.details.large.length,180000);
  const before=files(dir,'steam');await assert.rejects(archiveGameSync(dir,'steam',{}, {...options,encrypt:async()=>{throw Error('encryption unavailable');}}));assert.deepEqual(files(dir,'steam'),before);
}));

test('Legacy migration verifies before replacement, retains IDs and supports encryption toggles',()=>temp(async dir=>{
  const vault=createPortableProtection(path.join(dir,'vault')),options={settings:{...settings,keep_syncs_per_account:2},encrypt:vault.protect,decrypt:vault.unprotect};
  fs.mkdirSync(path.join(dir,'steam'));
  for(let i=0;i<4;i++){const value={archive_version:1,sync_id:'legacy-'+i,account_id:'steam',imported_at:new Date(time(i)()).toISOString(),response:{unknown:{level:i},hash:'private'}};fs.writeFileSync(path.join(dir,'steam',value.sync_id+'.dpapi'),await vault.protect(JSON.stringify(value)));}
  const report=await maintainSyncArchives(dir,options);assert.deepEqual(report,{converted:4,pruned:2,failed:0});assert.equal(files(dir,'steam').length,2);assert.equal(fs.readdirSync(path.join(dir,'steam')).filter(f=>f.endsWith('.dpapi')).length,0);
  const restored=await readArchivedGameSync(dir,'steam','legacy-3');assert.equal(restored.response.unknown.level,3);assert.equal(restored.response.hash,undefined);
  assert.deepEqual(await maintainSyncArchives(dir,options),{converted:0,pruned:0,failed:0});
  assert.equal((await maintainSyncArchives(dir,{...options,settings:{...options.settings,encrypt:true}})).converted,2);
  assert(files(dir,'steam').every(f=>f.endsWith('.enc')));assert.equal((await readArchivedGameSync(dir,'steam','legacy-3',{decrypt:vault.unprotect})).response.unknown.level,3);
  assert.equal((await maintainSyncArchives(dir,options)).converted,2);assert(files(dir,'steam').every(f=>f.endsWith('.tar.gz')));
}));

test('Unreadable legacy archives stay intact and block pruning of that account',()=>temp(async dir=>{
  fs.mkdirSync(path.join(dir,'steam'));const legacy=path.join(dir,'steam','broken.dpapi');fs.writeFileSync(legacy,'unreadable');
  for(let i=0;i<3;i++)await archiveGameSync(dir,'steam',{details:{i}},{now:time(i)});
  const before=files(dir,'steam');const report=await maintainSyncArchives(dir,{settings:{...settings,keep_syncs_per_account:1},decrypt:async()=>{throw Error('unavailable');}});
  assert.equal(report.failed,1);assert.equal(report.pruned,0);assert.deepEqual(files(dir,'steam'),before);assert.equal(fs.readFileSync(legacy,'utf8'),'unreadable');
}));

test('Settings file persists defaults, validates edits and serializes concurrent account archives',()=>temp(async dir=>{
  const settingsFile=path.join(dir,'settings.json'),store=createSyncArchiveStore(path.join(dir,'archives'),{settingsFile});
  await store.maintain();assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile,'utf8')),{sync_archive:settings});
  fs.writeFileSync(settingsFile,JSON.stringify({sync_archive:{...settings,keep_syncs_per_account:2}}));
  await Promise.all(Array.from({length:5},(_,i)=>store.archive('steam',{details:{i}})));assert.equal(files(path.join(dir,'archives'),'steam').length,2);
  fs.writeFileSync(settingsFile,JSON.stringify({sync_archive:{...settings,keep_syncs_per_account:0}}));await assert.rejects(store.archive('steam',{}),/1 to 1000/);assert.equal(files(path.join(dir,'archives'),'steam').length,2);
}));
