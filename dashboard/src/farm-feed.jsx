import React,{useState,useEffect,useRef} from 'react';
import {readSnapshot} from './scrying.mjs';

const endpoint='/api/local/farm-export';
export function useFarm(account,party){
  const [state,set]=useState({}),[tick,reload]=useState(0);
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
  const {status,assigned,feed}=state;
  const message={missing:'Waiting for telemetry.json',invalid:'Cannot read this export',offline:'Connection unavailable'}[status];
  return {feed,message:assigned?message:null,off:status==='off'};
}
