import React,{useState,useEffect,useRef,useMemo} from 'react';
import template from './telemetry.html';
import {accountRoster,scoped,teamView} from './domain.mjs';

export function useLocalPlan(key,initial){
  const [value,set]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))??initial;}catch{return initial;}});
  function update(next){
    try{localStorage.setItem(key,JSON.stringify(next));}catch{alert('Browser storage unavailable. Changes last only until you leave this view.');}
    set(next);
  }
  return [value,update];
}

const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c');
export function Telemetry({source,storage,onStats}){
  const ref=useRef(null);
  const html=useMemo(()=>{
    let state={};
    try{state=JSON.parse(localStorage.getItem(storage))??{};}catch{}
    state['ic-theme']=document.documentElement.dataset.theme==='light'?'light':'dark';
    const store='({values:'+encode(state)+',getItem(k){return this.values[k]},setItem(k,v){this.values[k]=v;parent.postMessage({type:"save",key:k,value:v},"*")}})';
    return template.replace('/*STORE*/',()=>store).replace('/*DATA*/',()=>encode(source));
  },[source,storage]);
  useEffect(()=>{
    function receive(e){
      if(!ref.current||e.source!==ref.current.contentWindow)return;
      const msg=e.data;
      if(msg?.type==='pace')onStats(msg.stats);
      if(msg?.type==='save'&&msg.key==='ic-telemetry-1'&&typeof msg.value==='string'){
        try{localStorage.setItem(storage,JSON.stringify({[msg.key]:msg.value}));}
        catch{alert('Could not save telemetry edits to this browser.');}
      }
    }
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[storage,onStats]);
  return <iframe ref={ref} title="Party telemetry" sandbox="allow-scripts allow-modals allow-forms" srcDoc={html}/>;
}

import {PartySnapshot,ObservedLineup} from "./party-snapshot.jsx";

export function Formation({synced,data,accountId,reference,party,update,observations}){
  const [fav,setFav]=useState('Q');
  const roster=accountRoster(data,accountId);
  const squads=scoped(data,'formation_instances',accountId)
    .filter(s=>!s.archived)
    .sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'})||(b.version??1)-(a.version??1));
  const setup=party[fav]??{};
  const slots=setup.slots??[];
  const [focus,setFocus]=useState(0);
  useEffect(()=>setFocus(0),[party.layout]);
  const slot=slots[focus]??{};
  const find=name=>roster.find(c=>c.name===name);
  const champ=find(slot.name);
  const info=reference.find(c=>c.id===champ?.identity.id);
  function save(fields){update({[fav]:{...setup,...fields}});}
  function change(fields){
    const next=slots.slice();next[focus]={...slot,...fields};save({slots:next});
  }
  function loadSquad(id){
    const squad=squads.find(s=>s.id===id);
    if(!squad)return;
    const cards=teamView(data,accountId,squad.name,{},id).cards;
    if(cards.length>10&&!confirm('This squad has more than ten members. Use the first ten as a starting point?'))return;
    if(slots.some(c=>c?.name)&&!confirm('Replace this favorite with the squad defaults?'))return;
    save({ordered:false,squad:id,slots:cards.slice(0,10).map(c=>({name:c.name}))});setFocus(0);
  }
  const lineups=[...new Set(observations.map(r=>r.team).filter(team=>team!=='Unknown'))];
  const names=team=>team.split('/').map(id=>id==='-'?'':roster.find(c=>String(c.identity.id)===id)?.name??'Unknown #'+id);
  function loadObserved(team){
    if(!team||team.split('/').length>10)return;
    if(slots.some(c=>c?.name)&&!confirm('Replace this favorite with the observed positions?'))return;
    const next=names(team).map(name=>slots.find(s=>name&&s?.name===name)??{name});
    save({ordered:false,squad:null,slots:next});setFocus(0);
  }
  function loadSnapshot(ids){
    if((setup.squad||slots.some(s=>s&&Object.values(s).some(Boolean)))&&
       !confirm('Replace local '+fav+' including specialization and familiar notes? The game will not change.'))return;
    const lookup=new Map(data.champions.map(c=>[Number(c.id),c.name]));
    const next=ids.map(id=>({name:id==null?'':lookup.get(id)??'Unknown #'+id}));
    update({[fav]:{squad:null,slots:next,ordered:true}});
    setFocus(0);
  }
  const columns=setup.ordered?slots.map(()=>1):(party.layout??'2-3-3-2').split('-').map(Number);
  const positions=columns.flatMap((count,col)=>Array.from({length:count},(_,i)=>({gridColumn:col+1,gridRow:setup.ordered?1:(6-count+i*2)+' / span 2'})));
  const conflicts=roster.filter(c=>slots.some((s,i)=>i!==focus&&s?.name&&find(s.name)?.identity.seat===c.identity.seat));
  const squad=squads.find(s=>s.id===setup.squad);
  return <article>
    <div className="pool-actions"><h3>Formation notebook</h3>
      {['Q','W','E'].map(f=><button key={f} aria-pressed={fav===f} onClick={()=>{setFav(f);setFocus(0);}}>{f}</button>)}
      <select aria-label="Start from squad" value="" onChange={e=>loadSquad(e.target.value)}><option value="">Start from squad…</option>{squads.map(s=><option key={s.id} value={s.id}>{s.name} · v{s.version??1}</option>)}</select>
      {['Q','W','E'].filter(f=>party[f]&&f!==fav).map(f=><button key={f} onClick={()=>{if(!slots.some(c=>c?.name)||confirm('Replace '+fav+' with a copy of '+f+'?'))update({[fav]:party[f]});}}>Copy from {f}</button>)}
    </div>
    <PartySnapshot party={synced} data={data} fav={fav} onLoad={loadSnapshot}/>
    <ObservedLineup data={data} observations={observations} slots={slots} fav={fav} onLoad={loadSnapshot}/>
    <p>{squad?squad.name+' · v'+(squad.version??1)+' · ':''}Local draft · Choose a position to edit. This does not change the game.</p>
    <div className="pool-actions">
      <label>Layout <select value={setup.ordered?'order':party.layout??'2-3-3-2'} onChange={e=>{update({layout:e.target.value,[fav]:{...setup,ordered:false}});setFocus(0);}}>
        {setup.ordered&&<option value="order">Synced slot order</option>}
        {['2-3-3-2','1-2-3-2-1','1-2-3-4','4-3-2-1','2-2-2-2-2','3-2-3-2','2-3-2-3'].map(x=><option key={x}>{x}</option>)}
      </select></label>
      {lineups.length>0&&<select aria-label="Use observed lineup" value="" onChange={e=>loadObserved(e.target.value)}><option value="">Use observed lineup...</option>{lineups.map(team=><option key={team} value={team}>{names(team).join(' / ')}</option>)}</select>}
    </div>
    {slots.slice(positions.length).some(s=>s?.name)&&<p role="alert">This layout hides assigned slots. Switch back to a larger layout to edit them.</p>}
    <div className="position-scroll"><div className="positions" style={{gridTemplateColumns:'repeat('+columns.length+',minmax(110px,1fr))'}}>{positions.map((style,i)=>{
      const s=slots[i],c=find(s?.name);
      return <button key={i} style={style} aria-pressed={focus===i} onClick={()=>setFocus(i)}><small>Slot {i+1}{c?' · Seat '+c.identity.seat:''}</small><strong>{s?.name||'Empty'}</strong><small>{s?.spec||'—'}</small></button>;
    })}</div></div>
    <div className="pool-fields">
      <label>Slot {focus+1}<select value={slot.name??''} onChange={e=>change({name:e.target.value,spec:''})}><option value="">Empty</option>{slot.name&&!champ&&<option value={slot.name}>{slot.name} · unavailable</option>}{roster.map(c=><option key={c.name} value={c.name} disabled={conflicts.includes(c)}>{c.identity.seat} · {c.name}</option>)}</select></label>
      <label>Specializations<input value={slot.spec??''} onChange={e=>change({spec:e.target.value})} placeholder="Choices in order"/></label>
      <label>Familiar assignment<input value={slot.familiar??''} onChange={e=>change({familiar:e.target.value})}/></label>
      <label>Swap with<select value="" onChange={e=>{const i=Number(e.target.value),next=slots.slice();next[focus]=slots[i];next[i]=slot;save({slots:next});setFocus(i);}}><option disabled value="">Position…</option>{positions.map((_,i)=><option key={i} value={i}>Slot {i+1}</option>)}</select></label>
    </div>
    {champ&&<p>{champ.name} · {info?.roles||champ.roles.join(' / ')} · Avg. iLvl {champ.level?.toFixed(1)??'unknown'} · {champ.gear.filter(g=>g.rarity>=4||g.legendary).length}/6 Epic or better</p>}
    <div className="pool-actions">{info?.specializations?.map((spec,i)=><button key={i} title={spec.description} onClick={()=>change({spec:[slot.spec,spec.name].filter(Boolean).join(' → ')})}>+ {spec.name}</button>)}</div>
    <details><summary>Setup checklist · {fav}</summary>{slots.map((s,i)=>s?.name&&<p key={i}>{i+1}. <b>{s.name}</b> · {s.spec||'No specialization recorded'} · {s.familiar||'No familiar recorded'}</p>)}</details>
  </article>;
}
