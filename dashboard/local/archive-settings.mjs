import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

export const DEFAULT_ARCHIVE_SETTINGS=Object.freeze({keep_syncs_per_account:15,encrypt:false,code_operations_log_max_bytes:5000000});
export function validateArchiveSettings(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!Object.hasOwn(DEFAULT_ARCHIVE_SETTINGS,key)))throw Error('Invalid sync_archive settings.');
  const settings={...DEFAULT_ARCHIVE_SETTINGS,...value};
  if(!Number.isInteger(settings.keep_syncs_per_account)||settings.keep_syncs_per_account<1||settings.keep_syncs_per_account>1000)throw Error('keep_syncs_per_account must be an integer from 1 to 1000.');
  if(typeof settings.encrypt!=='boolean')throw Error('sync_archive.encrypt must be true or false.');
  if(!Number.isInteger(settings.code_operations_log_max_bytes)||settings.code_operations_log_max_bytes<1024||settings.code_operations_log_max_bytes>50000000)throw Error('code_operations_log_max_bytes must be an integer from 1024 to 50000000.');
  return settings;
}
export function loadArchiveSettings(file){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  try{fs.writeFileSync(file,JSON.stringify({sync_archive:DEFAULT_ARCHIVE_SETTINGS},null,2)+'\n',{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
  const config=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!config||typeof config!=='object'||Array.isArray(config))throw Error('Settings must be a JSON object.');
  const settings=validateArchiveSettings(config.sync_archive??{});
  if(Object.keys(settings).some(key=>!Object.hasOwn(config.sync_archive??{},key))){
    const temporary=file+'.'+randomUUID()+'.tmp';
    try{fs.writeFileSync(temporary,JSON.stringify({...config,sync_archive:settings},null,2)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}
    finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  }
  return settings;
}
