import React,{useState,useEffect,useRef} from 'react';
import {readSnapshot} from './scrying.mjs';

const endpoint='/api/local/farm-export';
export function useFarm(account,party){
  const [state,set]=useState({}),[tick,reload]=useState(0),[saving,busy]=useState(false);
  const last=useRef(null);
  useEffect(()=>{
    const refresh=()=>reload(n=>n+1);
    window.addEventListener('lab-telemetry',refresh);
    return ()=>window.removeEventListener('lab-telemetry',refresh);
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    let timer;
    async function poll(){
      const previous=last.current;
      try{
        const query=new URLSearchParams({account:account.id,party,stamp:previous?.stamp??''});
        const response=await fetch(endpoint+'?'+query,{signal:controller.signal,cache:'no-store'});
        if(!response.ok)throw Error();
        const info=await response.json();
        if(controller.signal.aborted)return;
        const {source,...status}=info;
        if(!info.assigned||previous?.revision!==info.revision)last.current=null;
        if(source){
          try{
            const feed={...readSnapshot(source),source};
            last.current={feed,revision:info.revision,stamp:info.stamp};
          }catch{status.status='invalid';}
        }
        set({...status,feed:last.current?.feed});
      }catch{
        if(!controller.signal.aborted)set(old=>({...old,status:'offline'}));
      }finally{
        if(!controller.signal.aborted)timer=setTimeout(poll,60000);
      }
    }
    poll();
    return ()=>{clearTimeout(timer);controller.abort();};
  },[account.id,party,tick]);
  async function change(){
    const target=state.assigned?null:{account:account.id,party};
    if(!confirm(target?('Assign the entire farm export to '+account.label+' / Party '+party+'?'+(state.bound?' This replaces the existing assignment.':'')+' The logger cannot verify this choice.'):'Disconnect the farm export? Files and manual imports will be kept.'))return;
    busy(true);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target,revision:state.revision})});
      if(!response.ok)throw Error();
      last.current=null;set({});reload(n=>n+1);
    }catch{alert('Could not save. Check the current assignment and retry.');reload(n=>n+1);}
    finally{busy(false);}
  }
  const {status,assigned,bound,feed}=state;
  const message={missing:'Waiting for telemetry.json',invalid:'Cannot read this export',offline:'Connection unavailable'}[status];
  const date=new Date(feed?.source.generatedUtc??feed?.generated);
  const controls=status&&status!=='disabled'&&<div className="pool-actions">
    <strong>Farm export</strong>
    <span role="status">{message||(assigned?'Connected':bound?'Assigned elsewhere':'Available')}
      {feed&&<> &middot; {message?'Last good export':'Updated'} {Number.isFinite(+date)?date.toLocaleString():feed.generated}
      {' '}&middot; {feed.runs.length} runs{Date.now()-date>900000?' (over 15 min old)':''}</>}</span>
    {status!=='offline'&&<button disabled={saving||(!assigned&&status!=='ready')} onClick={change}>{assigned?'Disconnect':(bound?'Reassign':'Connect')+' to Party '+party}</button>}
    <button disabled={saving} onClick={()=>reload(n=>n+1)}>Check now</button>
  </div>;
  return {controls,feed,off:status==='off'};
}
