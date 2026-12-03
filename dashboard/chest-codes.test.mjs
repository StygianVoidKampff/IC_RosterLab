import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {normalizeChestCode,extractChestCodes,parsePublicChestCodes} from './dist/chest-codes.mjs';
import {createRedemptionSession,redemptionResult} from './local/code-redemption.mjs';
import {createChestCodeService} from './local/chest-code-service.mjs';

const code='AAAABBBBCCCC',privateCode='DDDDEEEEFFFF',otherCode='GGGGHHHHIIII';
const html=`<table><tr><td>11-27</td><td><input class='code-box' value='AAAA-BBBB-CCCC' readonly></td><td></td><td>1x Electrum Chest</td></tr></table>`;
const protect=async value=>'protected:'+Buffer.from(value).toString('base64'),unprotect=async value=>Buffer.from(value.slice(10),'base64').toString();
const options={accountExists:id=>['steam','epic'].includes(id),protect,unprotect,delay:0,wait:async()=>{},fetchPublic:async()=>new Response(html),sessionFor:async()=>({redeem:async()=>({status:'redeemed',rewards:[{kind:'chest',id:282,count:1}]})})};
async function fixture(run){const directory=fs.mkdtempSync(path.join(os.tmpdir(),'chest-codes-'));try{await run(directory);}finally{fs.rmSync(directory,{recursive:true,force:true});}}

test('Combined account batches retain independent queues and support more than 100 ready codes',async()=>fixture(async directory=>{
  const calls={steam:[],epic:[]},privateCodes=Array.from({length:100},(_,i)=>'BULK'+String(i).padStart(8,'0'));
  const service=createChestCodeService(directory,{...options,sessionFor:async accountId=>({redeem:async code=>{calls[accountId].push(code);return {status:'redeemed',rewards:[]};}})});
  await service.discover();await service.importCodes({account_id:'steam',codes:privateCodes,batch_month:'2026-11'});
  await service.importCodes({account_id:'epic',codes:[otherCode],batch_month:'2026-11'});
  const batches=await Promise.all([service.start({account_id:'steam',codes:[code,...privateCodes],retry:false}),service.start({account_id:'epic',codes:[code,otherCode],retry:false})]);
  assert.equal(batches.reduce((n,b)=>n+b.total,0),103);
  await Promise.all(['steam','epic'].map(id=>service.waitForIdle(id)));
  assert.equal(calls.steam.length,101);assert.deepEqual(calls.epic,[code,otherCode]);
  assert.ok((await service.view('steam')).codes.every(c=>c.status==='redeemed'));
  assert.equal((await service.view('epic')).codes.some(c=>privateCodes.includes(c.code)),false);
  await assert.rejects(service.start({account_id:'steam',codes:Array(1001).fill(code),retry:false}),/1000/);
}));

test('Code parsing preserves symbols, excludes emails/links and never slices longer tokens',()=>{
  assert.equal(normalizeChestCode('aaaa-bbbb-cccc'),code);assert.equal(normalizeChestCode('AAAABBBBCCCCD'),null);
  assert.deepEqual(extractChestCodes('Codes: AAAA-BBBB-CCCC, DDDD-EEEE-FFFF. AAAA-BBBB-CCCC\nhttps://example.test/GGGG-HHHH-IIII\nAAAABBBBCCCC@example.test\nXXXXXXXXXXXXXXXXXXXX'),[code,privateCode]);
  assert.equal(normalizeChestCode('ABCD-EFGH-*!@#'),'ABCDEFGH*!@#');
  assert.deepEqual(parsePublicChestCodes(html),[{code,reported_date:'11-27',advertised_reward:'1x Electrum Chest',source:'incendar'}]);
  assert.deepEqual(parsePublicChestCodes('<input value="AAAA-BBBB-CCCC">'),[]);
});

test('Discovery shares public codes but private imports, results and duplicate tracking stay account-scoped',async()=>fixture(async directory=>{
  const service=createChestCodeService(directory,options);await service.discover();
  assert.equal((await service.importCodes({account_id:'steam',codes:[code],batch_month:'2026-11'})).added,0);
  await service.importCodes({account_id:'steam',codes:[privateCode,privateCode],batch_month:'2026-11'});
  assert.equal((await service.view('steam')).codes.length,2);assert.equal((await service.view('epic')).codes.length,1);
  await service.start({account_id:'steam',codes:[code,privateCode],retry:false});await service.waitForIdle('steam');
  assert.ok((await service.view('steam')).codes.every(c=>c.status==='redeemed'));
  assert.equal((await service.view('epic')).codes[0].status,'pending');
  await assert.rejects(service.start({account_id:'steam',codes:[code],retry:true}),/Choose ready/);
  const encrypted=fs.readFileSync(path.join(directory,'accounts',fs.readdirSync(path.join(directory,'accounts'))[0]),'utf8');assert.ok(!encrypted.includes(privateCode));
  await assert.rejects(service.importCodes({account_id:'steam',codes:[otherCode],batch_month:'2026-11',email_body:'do not retain'}));
}));

test('Batches lock an account and stop after unknown outcomes without replaying successful codes',async()=>fixture(async directory=>{
  let unblock;const gate=new Promise(resolve=>unblock=resolve),calls=[];
  const service=createChestCodeService(directory,{...options,sessionFor:async()=>({redeem:async c=>{calls.push(c);await gate;return {status:'unknown',rewards:[]};}})});
  await service.importCodes({account_id:'steam',codes:[code,privateCode],batch_month:'2026-11'});
  await service.start({account_id:'steam',codes:[code,privateCode],retry:false});
  await assert.rejects(service.start({account_id:'steam',codes:[code],retry:false}),e=>e.status===409);
  unblock();await service.waitForIdle('steam');assert.deepEqual(calls,[code]);
  const rows=(await service.view('steam')).codes;assert.equal(rows.find(c=>c.code===code).status,'unknown');assert.equal(rows.find(c=>c.code===privateCode).status,'pending');
  const restored=createChestCodeService(directory,options);await assert.rejects(restored.start({account_id:'steam',codes:[code],retry:false}));
  await restored.start({account_id:'steam',codes:[code],retry:true});await restored.waitForIdle('steam');assert.equal((await restored.view('steam')).codes.find(c=>c.code===code).status,'redeemed');
}));

test('Source failures preserve cached candidates and cancellation leaves unattempted codes ready',async()=>fixture(async directory=>{
  let fail=false,release;const service=createChestCodeService(directory,{...options,fetchPublic:async()=>{if(fail)throw Error('network');return new Response(html);},wait:()=>new Promise(resolve=>release=resolve)});
  await service.discover();const before=(await service.view('steam')).checked_at;fail=true;await assert.rejects(service.discover());assert.equal((await service.view('steam')).checked_at,before);
  await service.start({account_id:'steam',codes:[code],retry:false});
  // Wait until the serialized in-flight record has been persisted.
  while(!release)await new Promise(resolve=>setTimeout(resolve,1));
  service.cancel('steam');release();await service.waitForIdle('steam');assert.equal((await service.view('steam')).codes[0].status,'pending');
}));

test('An interrupted persisted attempt becomes unknown after restart, never silently ready',async()=>fixture(async directory=>{
  const service=createChestCodeService(directory,options);await service.importCodes({account_id:'steam',codes:[code],batch_month:'2026-11'});
  const file=path.join(directory,'accounts',fs.readdirSync(path.join(directory,'accounts'))[0]);
  const state=JSON.parse(await unprotect(fs.readFileSync(file,'utf8')));state.results[code]={status:'in_flight',attempt_id:'interrupted'};fs.writeFileSync(file,await protect(JSON.stringify(state)));
  const restarted=createChestCodeService(directory,options),view=await restarted.view('steam');assert.equal(view.codes[0].status,'unknown');
  await assert.rejects(restarted.start({account_id:'steam',codes:[code],retry:false}));
}));

test('Failure to encrypt an imported batch leaves private storage unchanged',async()=>fixture(async directory=>{
  const good=createChestCodeService(directory,options);await good.importCodes({account_id:'steam',codes:[code],batch_month:'2026-11'});
  const broken=createChestCodeService(directory,{...options,protect:async()=>{throw Error('Unavailable');}});
  await assert.rejects(broken.importCodes({account_id:'steam',codes:[privateCode],batch_month:'2026-11'}));
  assert.deepEqual((await good.view('steam')).codes.map(c=>c.code),[code]);
}));

test('Redemption adapter uses POST, refreshes stale instances and exposes only confirmed reward fields',async()=>{
  const calls=[],archives=[];let reads=0,redemptions=0;
  const session=await createRedemptionSession({user_id:'synthetic-account',hash:'synthetic-secret'},{archive:async value=>archives.push(value),fetchPublic:async(url,options)=>{
    const call=options.body.get('call');calls.push({url,options,call});
    if(call==='getPlayServerForDefinitions')return Response.json({success:true,play_server:'https://ps1.idlechampions.com/~idledragons/'});
    if(call==='getuserdetails')return Response.json({success:true,details:{instance_id:++reads}});
    assert.equal(call,'redeemcoupon');if(++redemptions===1)return Response.json({success:false,failure_reason:'Outdated instance id'});
    assert.equal(options.body.get('instance_id'),'2');return Response.json({success:true,okay:true,hash:'private',loot_details:[{loot_item:'generic_chest',chest_type_id:282,count:2,user_id:'private'}]});
  }});
  assert.deepEqual(await session.redeem(code),{status:'redeemed',rewards:[{kind:'chest',id:282,count:2}]});
  assert.ok(calls.every(c=>c.options.method==='POST'&&c.options.redirect==='error'&&!c.url.includes('synthetic')));assert.equal(archives.length,5);
  assert.equal(redemptionResult({success:false,failure_reason:'you_already_redeemed_combination'}).status,'already_redeemed');
  assert.equal(redemptionResult({success:false,failure_reason:'someone_already_redeemed_combination'}).status,'unavailable');
  assert.equal(redemptionResult({success:true}).status,'unknown');
  await assert.rejects(createRedemptionSession({user_id:'id',hash:'secret'},{fetchPublic:async()=>Response.json({success:true,play_server:'https://invalid.example/~idledragons/'})}),/Invalid game server/);
});
