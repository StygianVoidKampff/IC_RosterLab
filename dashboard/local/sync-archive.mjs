// Raw responses stay local; credentials use the separate vault protection below.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {packSyncArchive,unpackSyncArchive} from './sync-archive-format.mjs';
import {DEFAULT_ARCHIVE_SETTINGS,loadArchiveSettings,validateArchiveSettings} from './archive-settings.mjs';
import {operationLogEntry,readOperationLog,writeOperationLog} from './code-operation-log.mjs';

function component(value){
  if(typeof value!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(value))throw Error('Invalid sync archive identity.');
  return value;
}
function windowsProtection(value,decrypt=false){
  if(process.platform!=='win32')return Promise.reject(Error('Sync archives require Windows protection.'));
  const operation=decrypt?'Unprotect':'Protect';
  const script=`Add-Type -AssemblyName System.Security; $v=[Console]::In.ReadToEnd(); $b=[Convert]::FromBase64String($v); $r=[Security.Cryptography.ProtectedData]::${operation}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Convert]::ToBase64String($r)`;
  return new Promise((resolve,reject)=>{
    const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    let output='';child.stdout.on('data',chunk=>output+=chunk);child.stderr.resume();
    child.on('error',()=>reject(Error('Could not access the protected sync archive.')));
    child.on('close',code=>{if(code===0&&output.trim())resolve(output.trim());else reject(Error('Could not access the protected sync archive.'));output='';});
    child.stdin.on('error',()=>{});child.stdin.end(value);
  });
}
export function createPortableProtection(directory){
  const keyFile=path.join(directory,'vault.key');
  function key(){
    fs.mkdirSync(directory,{recursive:true});
    try{fs.writeFileSync(keyFile,crypto.randomBytes(32),{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
    const value=fs.readFileSync(keyFile);if(value.length!==32)throw Error('Invalid vault key.');return value;
  }
  return {
    async protect(text){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(),iv);const body=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return 'aesgcm:v1:'+Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');},
    async unprotect(text){
      if(!text.startsWith('aesgcm:v1:'))throw Error('Windows-protected data must be migrated on its original Windows host.');
      const body=Buffer.from(text.slice(10),'base64');if(body.length<28)throw Error('Invalid vault data.');
      const decipher=crypto.createDecipheriv('aes-256-gcm',key(),body.subarray(0,12));decipher.setAuthTag(body.subarray(12,28));return Buffer.concat([decipher.update(body.subarray(28)),decipher.final()]).toString('utf8');
    }
  };
}
const portable=createPortableProtection(fileURLToPath(new URL('../../private/local-store',import.meta.url)));
export const protectLocalText=async text=>process.platform==='win32'?windowsProtection(Buffer.from(text,'utf8').toString('base64')):portable.protect(text);
export const unprotectLocalText=async text=>text.startsWith('aesgcm:v1:')?portable.unprotect(text):Buffer.from(await windowsProtection(text,true),'base64').toString('utf8');


const kinds=['roster','code-operations'];
const archiveName=/^\d{17}-[a-z0-9_-]{1,100}\.tar\.gz(?:\.enc)?$/i;
const secretKeys=new Set(['userid','userhash','hash','instancekey','apikey','accesstoken','refreshtoken','authtoken','sessiontoken','token','password','secret','clientsecret','authorization','cookie','cookies']);
export function sanitizeArchiveResponse(value){
  return JSON.parse(JSON.stringify(value,(key,item)=>secretKeys.has(key.replace(/[_-]/g,'').toLowerCase())?undefined:item));
}
const kindOf=envelope=>envelope.response?.kind==='chest_code_operation'?'code-operations':'roster';
function checkEnvelope(value,account,id){
  if(!value||![1,2].includes(value.archive_version)||value.account_id!==account||value.sync_id!==id||!Number.isFinite(Date.parse(value.imported_at)))throw Error('Sync archive identity mismatch.');
  return value;
}
function archivePath(directory,envelope,encrypted){
  const time=new Date(envelope.imported_at).toISOString().replace(/\D/g,'');
  return path.join(directory,component(envelope.account_id),kindOf(envelope),time+'-'+component(envelope.sync_id)+'.tar.gz'+(encrypted?'.enc':''));
}
async function readFile(file,{decrypt=unprotectLocalText,format=file}={}){
  if(format.endsWith('.dpapi'))return JSON.parse(await decrypt(fs.readFileSync(file,'utf8')));
  const bytes=format.endsWith('.enc')?Buffer.from(await decrypt(fs.readFileSync(file,'utf8')),'base64'):fs.readFileSync(file);
  return unpackSyncArchive(bytes);
}
async function writeEnvelope(directory,envelope,{settings,encrypt=protectLocalText,decrypt=unprotectLocalText}){
  const target=archivePath(directory,envelope,settings.encrypt),expected=JSON.stringify(envelope);
  if(fs.existsSync(target)){
    if(JSON.stringify(await readFile(target,{decrypt}))!==expected)throw Error('An existing sync archive differs; originals retained.');
    return target;
  }
  fs.mkdirSync(path.dirname(target),{recursive:true});
  const temporary=target+'.'+crypto.randomUUID()+'.tmp',compressed=packSyncArchive(envelope);
  const body=settings.encrypt?await encrypt(compressed.toString('base64')):compressed;
  if(settings.encrypt&&(typeof body!=='string'||!body))throw Error('Could not protect the sync archive.');
  try{
    fs.writeFileSync(temporary,body,{flag:'wx',mode:0o600});
    if(JSON.stringify(await readFile(temporary,{decrypt,format:target}))!==expected)throw Error('Sync archive verification failed.');
    fs.renameSync(temporary,target);
  }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return target;
}
function prune(directory,account,kind,settings){
  if(kind!=='roster')return 0;
  const folder=path.join(directory,component(account),kind);
  if(!fs.existsSync(folder))return 0;
  const files=fs.readdirSync(folder,{withFileTypes:true}).filter(entry=>entry.isFile()&&archiveName.test(entry.name)).map(entry=>entry.name).sort().reverse();
  const keep=settings.keep_syncs_per_account;
  for(const file of files.slice(keep))fs.unlinkSync(path.join(folder,file));
  return Math.max(0,files.length-keep);
}
export async function archiveGameSync(directory,accountId,response,{settings:input=DEFAULT_ARCHIVE_SETTINGS,encrypt=protectLocalText,decrypt=unprotectLocalText,now=Date.now}={}){
  const settings=validateArchiveSettings(input),account=component(accountId);
  const envelope={archive_version:2,sync_id:crypto.randomUUID(),account_id:account,imported_at:new Date(now()).toISOString(),source_id:'idle_champions_server',response:sanitizeArchiveResponse(response)};
  if(kindOf(envelope)==='code-operations')writeOperationLog(path.join(directory,account),[operationLogEntry(envelope)],settings.code_operations_log_max_bytes);
  else{
    await writeEnvelope(directory,envelope,{settings,encrypt,decrypt});
    prune(directory,account,'roster',settings);
  }
  return {sync_id:envelope.sync_id,account_id:account,imported_at:envelope.imported_at};
}

// No raw-response browser or Oracle endpoint is exposed. Old archive IDs still work.
export async function readArchivedGameSync(directory,accountId,syncId,{decrypt=unprotectLocalText}={}){
  const account=component(accountId),id=component(syncId),accountDir=path.join(directory,account);
  for(const kind of kinds){
    const folder=path.join(accountDir,kind);if(!fs.existsSync(folder))continue;
    for(const name of fs.readdirSync(folder))if(archiveName.test(name)&&(name.endsWith('-'+id+'.tar.gz')||name.endsWith('-'+id+'.tar.gz.enc')))return checkEnvelope(await readFile(path.join(folder,name),{decrypt}),account,id);
  }
  const entry=readOperationLog(accountDir).find(item=>item.sync_id===id);
  if(entry)return {archive_version:2,sync_id:id,account_id:account,imported_at:entry.imported_at,source_id:'idle_champions_server',response:{kind:'chest_code_operation',...entry}};
  return checkEnvelope(await readFile(path.join(accountDir,id+'.dpapi'),{decrypt}),account,id);
}
export async function maintainSyncArchives(directory,{settings:input=DEFAULT_ARCHIVE_SETTINGS,encrypt=protectLocalText,decrypt=unprotectLocalText}={}){
  const settings=validateArchiveSettings(input),report={converted:0,pruned:0,failed:0};
  if(!fs.existsSync(directory))return report;
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    if(!entry.isDirectory())continue;
    const account=component(entry.name),accountDir=path.join(directory,account),files=[];
    for(const file of fs.readdirSync(accountDir,{withFileTypes:true}))if(file.isFile()&&/^[a-z0-9_-]{1,100}\.dpapi$/i.test(file.name))files.push(path.join(accountDir,file.name));
    for(const kind of kinds){const folder=path.join(accountDir,kind);if(fs.existsSync(folder))for(const file of fs.readdirSync(folder,{withFileTypes:true}))if(file.isFile()&&archiveName.test(file.name))files.push(path.join(folder,file.name));}
    let failed=false;
    for(const file of files){
      try{
        const value=await readFile(file,{decrypt});checkEnvelope(value,account,component(value.sync_id));
        const expectedName=file.endsWith('.dpapi')?value.sync_id+'.dpapi':path.basename(archivePath(directory,value,file.endsWith('.enc')));
        if(path.basename(file)!==expectedName)throw Error('Sync archive filename mismatch.');
        const envelope={...value,archive_version:2,response:sanitizeArchiveResponse(value.response)};
        if(kindOf(envelope)==='code-operations'){
          writeOperationLog(accountDir,[operationLogEntry(envelope)],settings.code_operations_log_max_bytes);
          fs.unlinkSync(file);report.converted++;
        }else{
          const target=await writeEnvelope(directory,envelope,{settings,encrypt,decrypt});
          if(target!==file){fs.unlinkSync(file);report.converted++;}
        }
      }catch{report.failed++;failed=true;}
    }
    try{writeOperationLog(accountDir,[],settings.code_operations_log_max_bytes);}catch{report.failed++;failed=true;}
    const oldOperations=path.join(accountDir,'code-operations');
    if(fs.existsSync(oldOperations)&&!fs.readdirSync(oldOperations).length)fs.rmdirSync(oldOperations);
    // Never prune an account whose migration/verification was incomplete.
    if(!failed)for(const kind of kinds)report.pruned+=prune(directory,account,kind,settings);
  }
  return report;
}
export function createSyncArchiveStore(directory,{settingsFile=path.join(directory,'settings.json'),encrypt=protectLocalText,decrypt=unprotectLocalText,now=Date.now}={}){
  const pending=new Map();
  return {
    maintain:()=>maintainSyncArchives(directory,{settings:loadArchiveSettings(settingsFile),encrypt,decrypt}),
    archive(accountId,response){
      const previous=pending.get(accountId)??Promise.resolve();
      const next=previous.catch(()=>{}).then(()=>archiveGameSync(directory,accountId,response,{settings:loadArchiveSettings(settingsFile),encrypt,decrypt,now}));
      pending.set(accountId,next);
      void next.finally(()=>{if(pending.get(accountId)===next)pending.delete(accountId);}).catch(()=>{});
      return next;
    }
  };
}
