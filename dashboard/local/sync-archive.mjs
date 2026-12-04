// Complete responses stay local and encrypted; normalized records remain the UI boundary.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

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


export async function archiveGameSync(directory,accountId,response,{encrypt=protectLocalText,now=Date.now}={}){
  const id=crypto.randomUUID(),account=component(accountId);
  const envelope={archive_version:1,sync_id:id,account_id:account,imported_at:new Date(now()).toISOString(),source_id:'idle_champions_server',response};
  const encrypted=await encrypt(JSON.stringify(envelope));
  if(typeof encrypted!=='string'||!encrypted)throw Error('Could not protect the complete sync response.');
  const accountDir=path.join(directory,account);fs.mkdirSync(accountDir,{recursive:true});
  const target=path.join(accountDir,id+'.dpapi'),temporary=target+'.tmp';
  try{fs.writeFileSync(temporary,encrypted,{flag:'wx',mode:0o600});fs.renameSync(temporary,target);}
  finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return {sync_id:id,account_id:account,imported_at:envelope.imported_at};
}

// Server-side use only. No raw-response browser or Oracle endpoint is exposed.
export async function readArchivedGameSync(directory,accountId,syncId,{decrypt=unprotectLocalText}={}){
  const account=component(accountId),id=component(syncId);
  const envelope=JSON.parse(await decrypt(fs.readFileSync(path.join(directory,account,id+'.dpapi'),'utf8')));
  if(envelope.account_id!==account||envelope.sync_id!==id||envelope.archive_version!==1)throw Error('Sync archive identity mismatch.');
  return envelope;
}
