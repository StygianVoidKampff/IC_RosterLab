import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {CHEST_CODE_SOURCE,normalizeChestCode,parsePublicChestCodes,RETRYABLE_CODES} from '../dist/chest-codes.mjs';
import {protectLocalText,unprotectLocalText} from './sync-archive.mjs';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
const write=(file,text)=>{fs.mkdirSync(path.dirname(file),{recursive:true});const temp=file+'.'+crypto.randomUUID()+'.tmp';try{fs.writeFileSync(temp,text,{flag:'wx',mode:0o600});fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}};

export function createChestCodeService(directory,{accountExists,sessionFor,fetchPublic=fetch,protect=protectLocalText,unprotect=unprotectLocalText,now=Date.now,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),delay=2000}={}){
  const jobs=new Map(),locks=new Map(),catalogFile=path.join(directory,'public-codes.json');let discovery=null;
  const stamp=()=>new Date(now()).toISOString();
  function checkAccount(accountId){if(typeof accountId!=='string'||!accountExists(accountId))fail('Account unavailable.',404);}
  const accountFile=id=>path.join(directory,'accounts',crypto.createHash('sha256').update(id).digest('hex')+'.dpapi');
  const catalog=()=>fs.existsSync(catalogFile)?JSON.parse(fs.readFileSync(catalogFile,'utf8')):{checked_at:null,codes:[]};
  async function readAccount(id){
    const file=accountFile(id);if(!fs.existsSync(file))return {schema_version:1,account_id:id,private_codes:[],results:{},attempts:[]};
    const value=JSON.parse(await unprotect(fs.readFileSync(file,'utf8')));if(value.account_id!==id)fail('Code history identity mismatch.');return value;
  }
  async function mutate(id,change){
    checkAccount(id);const previous=locks.get(id)??Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{const state=await readAccount(id),result=await change(state);write(accountFile(id),await protect(JSON.stringify(state)));return result;});
    locks.set(id,task);try{return await task;}finally{if(locks.get(id)===task)locks.delete(id);}
  }
  function merged(state,publicData){
    const rows=new Map(publicData.codes.map(c=>[c.code,{...c,visibility:'public'}]));
    for(const c of state.private_codes)if(!rows.has(c.code))rows.set(c.code,{...c,visibility:'private'});
    for(const [code,result] of Object.entries(state.results))if(!rows.has(code))rows.set(code,{code,source:'history',visibility:'private',...result});
    return [...rows.values()].map(row=>({...row,...state.results[row.code],status:state.results[row.code]?.status??'pending'}));
  }
  async function view(accountId){
    checkAccount(accountId);await locks.get(accountId)?.catch(()=>{});
    let state=await readAccount(accountId);
    if(!jobs.has(accountId)&&Object.values(state.results).some(r=>r.status==='in_flight')){
      await mutate(accountId,s=>{for(const r of Object.values(s.results))if(r.status==='in_flight'){r.status='unknown';r.message='The app restarted before a final result was saved. Review before retrying.';}});
      state=await readAccount(accountId);
    }
    const publicData=catalog(),job=jobs.get(accountId);
    return {account_id:accountId,checked_at:publicData.checked_at,codes:merged(state,publicData),job:job?{id:job.id,account_id:job.account_id,total:job.total,completed:job.completed,started_at:job.started_at,message:job.message,active:true}:null};
  }
  async function discover(){
    if(discovery)return discovery;
    discovery=(async()=>{
      let response,html;try{response=await fetchPublic(CHEST_CODE_SOURCE,{redirect:'error',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error();html=await response.text();if(html.length>1500000)throw Error();}catch{fail('Could not reach the public code list. Your saved queue is unchanged.',502);}
      const found=parsePublicChestCodes(html);if(!found.length)fail('No codes recognized in the source page. The saved queue is unchanged.',502);
      const old=catalog(),codes=new Map(old.codes.map(c=>[c.code,c])),checked_at=stamp();
      for(const c of found)codes.set(c.code,{...codes.get(c.code),...c,first_seen:codes.get(c.code)?.first_seen??checked_at,last_seen:checked_at});
      // Source order keeps recent entries ahead of older retained codes.
      const ordered=[...found.map(c=>codes.get(c.code)),...old.codes.filter(c=>!found.some(f=>f.code===c.code))];
      write(catalogFile,JSON.stringify({schema_version:1,checked_at,codes:ordered},null,2));return {found:found.length,checked_at};
    })();try{return await discovery;}finally{discovery=null;}
  }
  async function importCodes(input){
    if(!exact(input,['account_id','codes','batch_month'])||!Array.isArray(input.codes)||input.codes.length<1||input.codes.length>100||typeof input.batch_month!=='string'||!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(input.batch_month))fail('Choose up to 100 codes and a valid import month.');
    checkAccount(input.account_id);const codes=[...new Set(input.codes.map(normalizeChestCode))];if(codes.includes(null))fail('An imported code has an invalid format.');
    const publicCodes=new Set(catalog().codes.map(c=>c.code));
    const added=await mutate(input.account_id,state=>{
      let count=0;for(const code of codes)if(!publicCodes.has(code)&&!Object.hasOwn(state.results,code)&&!state.private_codes.some(c=>c.code===code)){
        state.private_codes.push({code,source:'email',batch_month:input.batch_month,first_seen:stamp()});count++;
      }return count;
    });return {added,...await view(input.account_id)};
  }
  async function finishAttempt(accountId,attemptId,code,result){
    await mutate(accountId,state=>{
      const record={...result,attempted_at:stamp(),attempt_id:attemptId};state.results[code]=record;
      state.attempts.push({code,...record});
    });
  }
  async function start(input){
    if(!exact(input,['account_id','codes','retry'])||!Array.isArray(input.codes)||!input.codes.length||input.codes.length>1000||typeof input.retry!=='boolean')fail('Select between 1 and 1000 codes to redeem.');
    checkAccount(input.account_id);if(jobs.has(input.account_id))fail('This account already has a redemption batch running.',409);
    // Reserve before awaiting storage to prevent concurrent duplicate batches.
    const job={id:crypto.randomUUID(),account_id:input.account_id,total:0,completed:0,started_at:stamp(),message:'Connecting…'};jobs.set(input.account_id,job);
    let session,codes;
    try{
      await locks.get(input.account_id)?.catch(()=>{});const state=await readAccount(input.account_id),available=new Map(merged(state,catalog()).map(c=>[c.code,c]));
      codes=[...new Set(input.codes.map(normalizeChestCode))];
      if(codes.some(code=>!code||!available.has(code)||!(available.get(code).status==='pending'||input.retry&&RETRYABLE_CODES.has(available.get(code).status))))fail('Choose ready codes, or explicitly select retryable results.');
      job.total=codes.length;
      session=await sessionFor(input.account_id);
    }catch(error){jobs.delete(input.account_id);throw error;}
    const run=(async()=>{
      for(const code of codes){
        if(job.cancel_requested)break;
        const attemptId=crypto.randomUUID();let outcome;
        try{
          await mutate(input.account_id,state=>{state.results[code]={status:'in_flight',attempted_at:stamp(),attempt_id:attemptId};});
          job.message='Redeeming…';await wait(delay);
          if(job.cancel_requested){await finishAttempt(input.account_id,attemptId,code,{status:'pending',rewards:[]});break;}
          outcome=await session.redeem(code);
          await finishAttempt(input.account_id,attemptId,code,outcome);job.completed++;
          if(outcome.status==='unknown'){job.message='Stopped: review the unknown outcome before retrying.';break;}
        }catch{
          try{await finishAttempt(input.account_id,attemptId,code,{status:'unknown',rewards:[],message:'A connection or storage error interrupted redemption. Review before retrying.'});}catch{/* An in-flight record is recovered as unknown after restart. */}
          job.message='Stopped after an interrupted result.';break;
        }
      }
    })();
    job.promise=run;
    void run.finally(()=>{jobs.delete(input.account_id);}).catch(()=>{});
    return {job_id:job.id,account_id:input.account_id,total:job.total};
  }
  function cancel(accountId){checkAccount(accountId);const job=jobs.get(accountId);if(job){job.cancel_requested=true;job.message='Stopping after the current request…';}return {stopping:!!job};}
  return {view,discover,importCodes,start,cancel,active:accountId=>jobs.has(accountId),waitForIdle:async accountId=>{const job=jobs.get(accountId);if(job?.promise)await job.promise;}};
}
