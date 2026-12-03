import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DAY=86400000,RETRY=3600000;

// Public adapters and account-scoped roster reads share one persisted schedule.
// Callbacks must preserve their existing saved data when a source fails.
export function createDailyRefresh(file,{tasks,now=Date.now}={}){
  let state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{include_spoilers:true,sources:{}};
  let pending=null;
  function persist(){
    fs.mkdirSync(path.dirname(file),{recursive:true});
    const temporary=file+'.'+crypto.randomUUID()+'.tmp';
    try{fs.writeFileSync(temporary,JSON.stringify(state),{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}
    finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  }
  const status=()=>structuredClone({...state,running:!!pending});
  function run({force=false,includeSpoilers}={}){
    if(typeof includeSpoilers==='boolean'&&state.include_spoilers!==includeSpoilers){state.include_spoilers=includeSpoilers;persist();}
    if(pending)return pending;
    pending=(async()=>{
      const options={force,includeSpoilers:state.include_spoilers},available=tasks(options),stamp=new Date(now()).toISOString();
      const due=Object.entries(available).filter(([id])=>{
        const source=state.sources[id]??{};
        return force||(!(now()-Date.parse(source.last_success_at)<DAY)&&!(now()-Date.parse(source.last_attempt_at)<RETRY));
      });
      for(const [id]of due)state.sources[id]={...state.sources[id],last_attempt_at:stamp};
      if(due.length)persist();
      const outcomes=await Promise.allSettled(due.map(([,task])=>Promise.resolve().then(task)));
      const changed=[];
      outcomes.forEach((result,index)=>{
        const id=due[index][0],source=state.sources[id];
        if(result.status==='fulfilled'){
          source.last_success_at=new Date(now()).toISOString();delete source.error;changed.push(id);
        }else{
          // Do not persist adapter exceptions, which can contain response internals.
          source.error=result.reason?.status===409?'Busy. Will retry automatically.':'Refresh failed. Saved data retained.';
        }
      });
      if(due.length)persist();
      return {changed,sources:Object.fromEntries(Object.keys(available).map(id=>[id,state.sources[id]??{}]))};
    })().finally(()=>{pending=null;});
    return pending;
  }
  return {run,status};
}
