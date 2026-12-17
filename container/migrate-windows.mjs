import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createPortableProtection,unprotectLocalText} from '../dashboard/local/sync-archive.mjs';
if(process.platform!=='win32')throw Error('Run migration on the original Windows host.');
const source=path.resolve('private'),target=path.resolve(process.argv[2]??'runtime-data');
if(target===source||target.startsWith(source+path.sep)||fs.existsSync(target))throw Error('Choose a new destination outside private; existing data is never overwritten.');
fs.mkdirSync(target,{recursive:true});
for(const name of ['project.json','settings.json','local-store','event-plans','event-journals','chest-codes','sync-archive'])if(fs.existsSync(path.join(source,name)))fs.cpSync(path.join(source,name),path.join(target,name),{recursive:true});
const portable=createPortableProtection(path.join(target,'local-store'));
if(fs.existsSync('.env.local'))fs.copyFileSync('.env.local',path.join(target,'local-store/oracle.env'));
async function convert(dir){
 if(!fs.existsSync(dir))return;
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())await convert(file);
  else if(entry.name.endsWith('.dpapi')||entry.name.endsWith('.tar.gz.enc'))fs.writeFileSync(file,await portable.protect(await unprotectLocalText(fs.readFileSync(file,'utf8'))),{mode:0o600});
 }
}
await convert(path.join(target,'chest-codes'));await convert(path.join(target,'sync-archive'));await convert(path.join(target,'local-store'));
const vaultFile=path.join(target,'local-store/game-connections.json');
if(fs.existsSync(vaultFile)){
 const vault=JSON.parse(fs.readFileSync(vaultFile,'utf8'));
 for(const id of Object.keys(vault)){
  const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$s=ConvertTo-SecureString ([Console]::In.ReadToEnd()); $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s);try{[Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}"],{input:vault[id],encoding:'utf8',windowsHide:true});
  if(result.status!==0)throw Error('Connection migration failed; original data is unchanged.');
  JSON.parse(result.stdout);vault[id]=await portable.protect(result.stdout.trim());
 }
 fs.writeFileSync(vaultFile,JSON.stringify(vault),{mode:0o600});
}
for(const name of ['lan-address','lan-password'])fs.rmSync(path.join(target,'local-store',name),{force:true});
console.log('Migrated to '+target+'. Original private directory unchanged. Back up the entire destination, including vault.key.');
