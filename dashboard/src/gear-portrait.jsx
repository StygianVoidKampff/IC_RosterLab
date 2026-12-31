import {ChampionRanks} from './champion-ranks.jsx';
import React,{useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {colors,pigments,rarities} from './gear-preview.mjs';

export function EventPickPortrait({identity,name,preview}){
  const [failed,setFailed]=useState(false);
  const {floor,mixed,golden,shiny,pigmentCounts}=preview??{};
  const stops=mixed?.map((color,i)=>color+' '+i*100/6+'% '+(i+1)*100/6+'%');
  return <span className="event-pick-portrait" style={{borderColor:floor??'transparent'}}>
    {identity?.portrait&&!failed?<img src={identity.portrait} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<span>{name?name.slice(0,2):'—'}</span>}
    {mixed&&<i className="gear-rarity" style={{background:'linear-gradient(to top,'+stops.join(',')+')'}}/>}
    {!!(golden||shiny)&&<i className="gear-foil">
      {!!golden&&<i className="gear-gold" style={{height:golden*100/6+'%'}}/>}
      {!!shiny&&<i className="gear-silver" style={{height:shiny*100/6+'%'}}/>}
    </i>}
    {pigmentCounts?.some(Boolean)&&<i className="gear-pigments">{pigmentCounts.map((count,i)=><i key={i} style={{background:'linear-gradient(to right,'+pigments[i][2]+' '+count*100/6+'%,transparent 0)'}}/>)}</i>}
  </span>;
}

function FeatStatus({status}){
  return <span className="feat-status" data-status={status} role="img" aria-label={status} title={status}>
    {status==='Locked'?'🔒':'✓'}
  </span>;
}

function progress(current,max){
  if(current==null)return '—';
  return max!=null?current+'/'+max:current;
}

export function LifetimeStacks({counters}){
  if(!counters?.length)return null;
  return <div className="gear-line lifetime-stacks"><em>Lifetime stacks</em>
    {counters.map(({label,value})=><span key={label}>{label} <strong>{value.toLocaleString()}</strong></span>)}
  </div>;
}

function Details({preview,name,levels,pinned}){
  const {average,below,legendary,levels:total,shiny,golden,pigmentCounts,feats,slots,caps}=preview;
  return <>
    <header>{name} <span>iLvl {average??'—'}</span>
      {levels&&<small>Event {levels.before??'—'} → {levels.after??'—'}{levels.final?' (final)':''}</small>}
    </header>
    <LifetimeStacks counters={preview.counters}/>
    <div className="gear-metrics">
      <div>Below Epic<strong>{progress(below?.length,6)}</strong></div>
      <div>Legendary<strong>{legendary}/6</strong></div>
      <div>Leg. levels<strong>{total}</strong></div>
      <div>Shiny<strong>{progress(shiny,6)}</strong></div>
      <div>Golden Epic<strong>{progress(golden,6)}</strong></div>
      <div>Capped<strong>{caps.length?caps.filter(g=>g.item_level>=g.item_level_cap).length+'/'+caps.length:'—'}</strong></div>
    </div>
    <div className="gear-line"><em>Pigments</em>{pigments.map(([label,bit,color],i)=><span key={bit}><b style={{background:color}}/>{label} {pigmentCounts?pigmentCounts[i]+'/6':'—'}</span>)}</div>
    <div className="gear-feats">
      <em title="Unlocked / known feats">Feats {progress(feats?.total,feats?.available)}</em>
      <span title="Unlocked feats listed as Gold Chest rewards">Gold Chest {progress(feats?.gold,feats?.goldMax)}</span>
      <span title="Unlocked feats listed as event bonuses">Event Bonus {progress(feats?.event,feats?.eventMax)}</span>
      <span title="Unlocked feats of Legendary rarity">Legendary {progress(feats?.legendary,feats?.legendaryMax)}</span>
    </div>
    {!!feats?.highlights.length&&<section className="gear-changes" aria-label="Ability score and alignment feats">
      <small>Ability scores &amp; alignment</small>
      {feats.highlights.map((f,i)=><div key={i}><FeatStatus status={f.status}/><span>{f.changes.join(' / ')}</span>{f.name}</div>)}
    </section>}
    <details className="gear-slots" open={!pinned}><summary>Equipment by slot</summary>
    <table><thead><tr>{['Slot','Rarity','iLvl','Finish','Pigments','Cap'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{slots.map(g=><tr key={g.slot}><td>S{g.slot}</td>
        <td><b style={{background:colors[g.rank]}}/>{rarities[g.rank]??'—'} {g.legendary&&'L'+g.legendary.legendary_level}</td>
        <td>{g.item_level??'—'}</td><td>{g.rank===0?'—':['Normal','Shiny','Golden Epic'][g.gild]??'—'}</td>
        <td>{g.pigment==null?'—':pigments.filter(([,bit])=>g.pigment&bit).map(([label])=>label[0]).join(' ')||'None'}</td>
        <td>{g.item_level_cap??'—'}{g.item_level>=g.item_level_cap?' ✓':''}</td></tr>)}</tbody>
    </table></details>
  </>;
}

export function useGearDetails(button,preview,name,actions,ranking,levels,hint='Right-click to edit picks'){
  const [mode,setMode]=useState(null),id=useId(),panel=useRef(null);
  const pinned=mode==='pinned';
  useLayoutEffect(()=>{
    if(!mode||!panel.current)return;
    const box=panel.current,anchor=button.current;
    function position(){
      const rect=anchor.getBoundingClientRect();
      box.style.left=Math.max(6,Math.min(rect.left,innerWidth-box.offsetWidth-6))+'px';
      box.style.top=Math.max(6,Math.min(rect.bottom+5,innerHeight-box.offsetHeight-6))+'px';
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(box);
    return ()=>observer.disconnect();
  },[mode]);
  useLayoutEffect(()=>{
    if(pinned)panel.current?.querySelector('.gear-actions select,.gear-actions button')?.focus({preventScroll:true});
  },[pinned]);
  useEffect(()=>{
    if(!mode)return;
    const close=()=>setMode(null);
    const outside=e=>{if(!panel.current?.contains(e.target)&&!button.current?.contains(e.target))close();};
    const escape=e=>{if(e.key==='Escape'){if(pinned)button.current?.focus({preventScroll:true});close();}};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    window.addEventListener('resize',close);
    window.addEventListener('scroll',close);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
      window.removeEventListener('resize',close);
      window.removeEventListener('scroll',close);
    };
  },[mode]);
  if(!actions)return {};
  const show=()=>{
    if(preview&&!document.querySelector('.gear-details[data-pinned=true]'))setMode(m=>m??'hover');
  },hide=()=>setMode(m=>m==='hover'?null:m);
  return {
    pin:()=>setMode('pinned'),
    props:{'aria-describedby':mode?id:undefined,title:undefined,onMouseEnter:show,onMouseLeave:hide,
      onFocus:e=>{if(e.target.matches(':focus-visible'))show();},onBlur:e=>{if(!panel.current?.contains(e.relatedTarget))setMode(null);},onContextMenuCapture:()=>setMode(null),
      onDoubleClick:()=>setMode('pinned'),
      onClickCapture:e=>{if(e.detail===0)setMode('pinned');}},
    content:mode&&createPortal(<aside className="gear-details" ref={panel} id={id} role={pinned?'dialog':'tooltip'} onBlur={e=>{if(pinned&&e.relatedTarget&&!panel.current?.contains(e.relatedTarget))setMode(null);}} aria-label={name+' equipment'} data-pinned={pinned}>
      {pinned&&<button aria-label="Close equipment" onClick={()=>setMode(null)}>×</button>}
      <ChampionRanks ranking={ranking} interactive={pinned}/>
      {preview?<Details pinned={pinned} preview={preview} name={name} levels={levels}/>:<header>{name}</header>}
      {pinned&&actions(()=>setMode(null))}
      {!pinned&&<small>Double-click for details and event picks · {hint}</small>}
    </aside>,document.body)
  };
}
