import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

// Only a host-configured directory can supply telemetry. Never accept a path from a client.
export function farmExport(directory,store){
  const file=directory&&path.join(directory,'telemetry.json');
  const settings=path.join(store,'farm-assignment.json');
  function read(){
    return fs.existsSync(settings)?JSON.parse(fs.readFileSync(settings,'utf8')):{revision:'',target:null};
  }
  return function handle(accounts,query,input){
    const binding=read();
    const enabled=binding.enabled??!!binding.target;
    const config={enabled,mounted:!!directory,target:binding.target,revision:binding.revision};
    if(input===undefined&&query.has('settings'))return [200,config];
    if(input===undefined&&!enabled)return [200,{status:'off'}];
    if(input===undefined&&!directory)return [200,{status:'disabled'}];
    if(input!==undefined){
      if(!input||input.revision!==binding.revision)return [409,{error:'Assignment changed. Refresh before continuing.'}];
      const toggle=typeof input.enabled==='boolean';
      if(!toggle&&(!enabled||!directory))return [409,{error:'Farm connection disabled.'}];
      const target=toggle?binding.target:input.target;
      if(target!==null&&(!accounts.some(a=>a.id===target?.account)||!Number.isInteger(target.party)||target.party<1||target.party>4))
        return [400,{error:'Select an existing account and party.'}];
      const next={revision:randomUUID(),enabled:toggle?input.enabled:enabled,target:target&&{account:target.account,party:target.party}};
      fs.writeFileSync(settings+'.tmp',JSON.stringify(next),{mode:0o600});
      fs.renameSync(settings+'.tmp',settings);
      return [200,{saved:true}];
    }
    const {target,revision}=binding;
    const assigned=!!target&&target.account===query.get('account')&&String(target.party)===query.get('party')&&accounts.some(a=>a.id===target.account);
    const info={revision,assigned,bound:!!target};
    try{
      const stat=fs.lstatSync(file);
      if(!stat.isFile()||!stat.size||stat.size>64*1024*1024)return [200,{...info,status:'invalid'}];
      const stamp=[revision,stat.ino,stat.mtimeMs,stat.size].join(':');
      if(!assigned||query.get('stamp')===stamp)return [200,{...info,status:'ready'}];
      const source=JSON.parse(fs.readFileSync(file,'utf8'));
      if(source?.version!==1||!Array.isArray(source.runs)||!source.runs.length)throw Error();
      return [200,{...info,status:'ready',stamp,source}];
    }catch(error){
      return [200,{...info,status:error.code==='ENOENT'?'missing':'invalid'}];
    }
  };
}
