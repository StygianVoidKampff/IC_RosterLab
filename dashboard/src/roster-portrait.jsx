import React,{useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import {flushSync} from 'react-dom';
import {EventPickPortrait,useGearDetails} from './gear-portrait.jsx';
import {gearPreview} from './gear-preview.mjs';
import {ByteGlowButton} from './byteglow-button.jsx';
import {portraitUrl} from './domain.mjs';

// The event bar, squad and codex are mounted in separate React roots.
// Only the mounted planner owns drafts, slot assignments and save callbacks.
function channel(){
  let current=null;
  const listeners=new Set();
  const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
  function update(value){current=value;for(const fn of listeners)fn();}
  return {
    usePublish(value){
      useLayoutEffect(()=>{
        update(value);
        return ()=>{if(current===value)update(null);};
      },[value]);
    },
    useRead(accountId){
      const value=useSyncExternalStore(subscribe,()=>current);
      return value?.accountId===accountId?value:null;
    }
  };
}
export const portraitCatalog=channel(),portraitPlan=channel();

export function RosterPortrait({accountId,identity,state,children,className=''}){
  const button=useRef(null);
  const library=portraitCatalog.useRead(accountId);
  const plan=portraitPlan.useRead(accountId);
  const champion=library?.byId.get(identity.id)??identity;
  const entry=plan?.entries.get(identity.id);
  const preview=gearPreview(state,champion);
  const actions=entry?.actions??(close=><div className="gear-actions">
    <div className="gear-navigation">
      <button type="button" onClick={()=>{close();library?.inspect(champion,true);}}>View Champion</button>
      <button type="button" onClick={()=>{close();library?.eligibility(champion);}}>Eligibility</button>
      <ByteGlowButton id={identity.id}/>
    </div>
  </div>);
  const gear=useGearDetails(button,preview,identity.name,actions,champion.ranking,entry?.levels,
    entry?.editable?'Right-click to edit picks':'Champion details');
  function select(){
    if(entry)entry.select();
    else library?.inspect(champion,false,false);
  }
  function choose(e){
    e.preventDefault();
    flushSync(()=>gear.pin());
    const picker=document.activeElement;
    if(picker?.matches('.gear-actions select')){
      try{picker.showPicker?.();}catch{ /* The focused select stays usable. */ }
    }
  }
  return <>
    <button ref={button} type="button" className={'roster-portrait '+className}
      aria-label={identity.name} aria-pressed={entry?.selected} {...gear.props}
      onClick={e=>{if(e.detail<2)select();}}
      onContextMenu={entry?.editable?choose:undefined}>
      <EventPickPortrait key={identity.id} identity={{portrait:champion.portrait??portraitUrl(identity)}} name={identity.name} preview={preview}/>
      {children}
    </button>
    {gear.content}
  </>;
}
