import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DAY=86400000,RETRY=3600000;

// Public adapters and account-scoped roster reads share one persisted schedule.
// Callbacks must preserve their existing saved data when a source fails.
export function createDailyRefresh(file,{tasks,now=Date.now}={}){
  let state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{include_spoilers:true,sources:{}};
  let pending=null;
  for(const source of Object.values(state.sources)){
    if(source.in_progress||(!source.error&&source.last_attempt_at&&(!source.last_success_at||source.last_attempt_at>source.last_success_at))){
      source.error='Refresh interrupted by server restart. Retry sync.';
      delete source.in_progress;
    }
  }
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
      const changed=[];
      async function refresh([id,task]){
        const source=state.sources[id]={last_success_at:state.sources[id]?.last_success_at,last_attempt_at:stamp,in_progress:true};
        persist();
        const [result]=await Promise.allSettled([Promise.resolve().then(task)]);
        delete source.in_progress;
        if(result.status==='fulfilled'){
          source.last_success_at=new Date(now()).toISOString();delete source.error;changed.push(id);
        }else{
          // Do not persist adapter exceptions, which can contain response internals.
          const reasons=new Map([
            ['The synchronized data failed project validation. Your saved roster is unchanged.','Project validation failed.'],
            ['Could not read the game server. Your saved roster is unchanged.','Game server unavailable.'],
            ['Save credentials for this account in Settings first.','Check your connection in Settings.'],
            ['Game data contained an invalid numeric field.','Invalid numeric field in game data.']
          ]);
          source.error=result.reason?.status===409?'Busy. Will retry automatically.':
            reasons.get(result.reason?.message)??'Refresh failed. Saved data retained.';
        }
        persist();
      }
      await Promise.all(due.filter(([id])=>!id.startsWith('roster:')).map(refresh));
      for(const entry of due)if(entry[0].startsWith('roster:'))await refresh(entry);
      return {changed,sources:Object.fromEntries(Object.keys(available).map(id=>[id,state.sources[id]??{}]))};
    })().finally(()=>{pending=null;});
    return pending;
  }
  return {run,status};
}
