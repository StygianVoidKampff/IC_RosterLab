import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {redemptionResult} from './code-redemption.mjs';

export const codeOperationLogPath=accountDir=>path.join(accountDir,'code-operations.jsonl');
export function operationLogEntry(envelope){
  const operation=envelope.response,raw=operation.response??{},isRedemption=operation.operation==='redeemcoupon';
  const result=isRedemption?redemptionResult(raw):{status:raw.switch_play_server?'redirected':raw.success===true?'success':'failed',rewards:[]};
  return {
    log_version:1,sync_id:envelope.sync_id,account_id:envelope.account_id,imported_at:envelope.imported_at,
    operation:String(operation.operation??'unknown').slice(0,64),
    ...(operation.code?{code:String(operation.code).slice(0,64)}:{}),
    status:result.status,...(result.rewards.length?{rewards:result.rewards}:{}),
    ...(raw.failure_reason?{error:String(raw.failure_reason).slice(0,256)}:{})
  };
}
export function readOperationLog(accountDir){
  const file=codeOperationLogPath(accountDir);
  if(!fs.existsSync(file))return [];
  const text=fs.readFileSync(file,'utf8');
  if(text&&!text.endsWith('\n'))throw Error('Incomplete code operation log; original retained.');
  return text.split('\n').filter(Boolean).map(line=>{
    const entry=JSON.parse(line);
    if(entry.log_version!==1||entry.account_id!==path.basename(accountDir)||typeof entry.sync_id!=='string'||!Number.isFinite(Date.parse(entry.imported_at)))throw Error('Invalid code operation log; original retained.');
    return entry;
  });
}
function encodeEntry(entry,maxBytes){
  const value={...entry,...(entry.rewards?{rewards:[...entry.rewards]}:{})};
  let omitted=value.rewards_omitted??0;
  while(Buffer.byteLength(JSON.stringify(value)+'\n')>maxBytes&&value.rewards?.length){value.rewards.pop();value.rewards_omitted=++omitted;}
  while(Buffer.byteLength(JSON.stringify(value)+'\n')>maxBytes&&value.error?.length){value.error=value.error.slice(0,Math.floor(value.error.length/2));value.error_truncated=true;}
  const line=JSON.stringify(value)+'\n';
  if(Buffer.byteLength(line)>maxBytes)throw Error('Code operation entry exceeds log size limit.');
  return line;
}
export function writeOperationLog(accountDir,newEntries,maxBytes){
  if(!Number.isInteger(maxBytes)||maxBytes<1024||maxBytes>50000000)throw Error('Invalid code operation log size limit.');
  const existing=readOperationLog(accountDir),byId=new Map(existing.map(entry=>[entry.sync_id,entry]));
  for(const entry of newEntries){
    if(entry.account_id!==path.basename(accountDir))throw Error('Code operation account mismatch.');
    byId.set(entry.sync_id,entry);
  }
  const entries=[...byId.values()].sort((a,b)=>a.imported_at.localeCompare(b.imported_at)||a.sync_id.localeCompare(b.sync_id));
  const lines=entries.map(entry=>encodeEntry(entry,maxBytes));
  let size=0,start=lines.length;
  for(let i=lines.length-1;i>=0;i--){const length=Buffer.byteLength(lines[i]);if(size+length>maxBytes)break;size+=length;start=i;}
  const text=lines.slice(start).join(''),file=codeOperationLogPath(accountDir);
  if(!newEntries.length&&!fs.existsSync(file))return;
  if(fs.existsSync(file)&&fs.readFileSync(file,'utf8')===text)return;
  fs.mkdirSync(accountDir,{recursive:true});const temporary=file+'.'+crypto.randomUUID()+'.tmp';
  try{
    fs.writeFileSync(temporary,text,{flag:'wx',mode:0o600});
    if(fs.readFileSync(temporary,'utf8')!==text)throw Error('Code operation log verification failed.');
    fs.renameSync(temporary,file);
  }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
