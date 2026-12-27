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

function Details({preview,name,levels}){
  const {average,below,legendary,levels:total,shiny,golden,pigmentCounts,feats,slots,caps}=preview;
  return <>
    <header>{name} · Avg iLvl {average??'—'} {levels&&<small> · Event {levels.before??'—'} → {levels.after??'—'}{levels.final?' (final)':''}</small>}</header>
    <div>{!below?'Rarity unavailable · Refresh roster':below.length?below.length+' below Epic · '+below.join(', '):'All six Epic or better'} · Legendary {legendary}/6 · {total} levels</div>
    <div>Shiny {shiny??'—'} · Golden Epic {golden??'—'} · Capped {caps.length?caps.filter(g=>g.item_level>=g.item_level_cap).length+'/'+caps.length:'—'}</div>
    <div>Pigments {pigmentCounts?pigmentCounts.reduce((a,b)=>a+b):'—'} {pigments.map(([label,bit,color],i)=><span key={bit}><b style={{background:color}}/>{label} {pigmentCounts?pigmentCounts[i]+'/6':'—'} </span>)}</div>
    <div>Feats unlocked {feats?.total??'—'} · Gold Chest {feats?.gold??'—'} · Event {feats?.event??'—'} · Legendary {feats?.legendary??'—'}</div>
    <table><thead><tr>{['Slot','Rarity','iLvl','Finish','Pigments','Cap'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{slots.map(g=><tr key={g.slot}><td>S{g.slot}</td>
        <td><b style={{background:colors[g.rank]}}/>{rarities[g.rank]??'—'} {g.legendary&&'L'+g.legendary.legendary_level}</td>
        <td>{g.item_level??'—'}</td><td>{g.rank===0?'—':['Normal','Shiny','Golden Epic'][g.gild]??'—'}</td>
        <td>{g.pigment==null?'—':pigments.filter(([,bit])=>g.pigment&bit).map(([label])=>label[0]).join(' ')||'None'}</td>
        <td>{g.item_level_cap??'—'}{g.item_level>=g.item_level_cap?' ✓':''}</td></tr>)}</tbody>
    </table>
  </>;
}

export function useGearDetails(button,preview,name,actions,levels,hint='Right-click to edit picks'){
  const [mode,setMode]=useState(null),id=useId(),panel=useRef(null);
  const pinned=mode==='pinned';
  useLayoutEffect(()=>{
    if(!mode||!panel.current)return;
    const rect=button.current.getBoundingClientRect(),box=panel.current;
    box.style.left=Math.max(6,Math.min(rect.left,innerWidth-box.offsetWidth-6))+'px';
    box.style.top=Math.max(6,Math.min(rect.bottom+5,innerHeight-box.offsetHeight-6))+'px';
  },[mode,preview,levels]);
  useLayoutEffect(()=>{
    if(pinned)panel.current?.querySelector('.gear-actions button')?.focus({preventScroll:true});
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
    props:{'aria-describedby':mode?id:undefined,title:undefined,onMouseEnter:show,onMouseLeave:hide,
      onFocus:e=>{if(e.target.matches(':focus-visible'))show();},onBlur:e=>{if(!panel.current?.contains(e.relatedTarget))setMode(null);},onContextMenuCapture:()=>setMode(null),
      onDoubleClick:()=>setMode('pinned'),
      onClickCapture:e=>{if(e.detail===0)setMode('pinned');}},
    content:mode&&createPortal(<aside className="gear-details" ref={panel} id={id} role={pinned?'dialog':'tooltip'} onBlur={e=>{if(pinned&&e.relatedTarget&&!panel.current?.contains(e.relatedTarget))setMode(null);}} aria-label={name+' equipment'} data-pinned={pinned}>
      {pinned&&<button aria-label="Close equipment" onClick={()=>setMode(null)}>×</button>}
      {preview?<Details preview={preview} name={name} levels={levels}/>:<header>{name}</header>}
      {pinned&&actions(()=>setMode(null))}
      {!pinned&&<small>Double-click for details and event picks · {hint}</small>}
    </aside>,document.body)
  };
}
