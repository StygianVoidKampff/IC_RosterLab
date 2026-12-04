import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {archiveGameSync,readArchivedGameSync,createPortableProtection} from './local/sync-archive.mjs';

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

test('Full sync archives round-trip unknown fields privately and remain isolated by account',{skip:process.platform!=='win32'},async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ic-archive-'));
  try{
    const response={details:{newsletter_email:'synthetic@example.test',hash:'synthetic-private-hash',future_feature:{items:[1,2,3]}},definitions:{large:'x'.repeat(180000)},raw_response:{success:true,extra:'retain me'}};
    const saved=await archiveGameSync(directory,'steam',response);
    const filename=path.join(directory,'steam',saved.sync_id+'.dpapi');
    const encrypted=fs.readFileSync(filename,'utf8');
    assert.ok(!encrypted.includes('synthetic@example.test')&&!encrypted.includes('synthetic-private-hash'));
    const restored=await readArchivedGameSync(directory,'steam',saved.sync_id);
    assert.deepEqual(restored.response,response);
    await assert.rejects(readArchivedGameSync(directory,'epic',saved.sync_id));
    await assert.rejects(archiveGameSync(directory,'../escape',response),/Invalid sync archive identity/);
    const before=fs.readdirSync(path.join(directory,'steam'));
    await assert.rejects(archiveGameSync(directory,'steam',response,{encrypt:async()=>{throw Error('encryption unavailable');}}));
    assert.deepEqual(fs.readdirSync(path.join(directory,'steam')),before);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
