import React,{useState} from 'react';
import {portraitUrl} from './domain.mjs';

const number=n=>n==null?'\u2014':n.toLocaleString();

function Portrait({id,champion,position,children}){
  const [failed,setFailed]=useState(false);
  const image=champion&&!failed?portraitUrl(champion):null;
  const label=id==null?'Empty':champion?.name||'Unknown #'+id;
  return <li title={'Position '+position+' \u00b7 '+label}>
    <span className="sync-portrait">
      {image?<img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:id==null?'\u2014':label.slice(0,2)}
      <span>{position}</span>
    </span>
    <small>{label}</small>{children}
  </li>;
}

function SnapshotLineup({party,data,fav,onLoad}){
  const [selection,setSelection]=useState('');
  const saves=party.saves??[];
  const chosen=selection===''?null:saves[Number(selection)];
  const formation=chosen?.formation??party.formation??[];
  const champions=new Map(data.champions.map(c=>[Number(c.id),c]));
  const canLoad=formation.some(id=>id!=null)&&formation.length<=10;
  return <>
    <div className="sync-lineup">
      <select aria-label="Synced formation" value={selection} onChange={e=>setSelection(e.target.value)}>
        <option value="">Lineup at sync</option>
        {saves.map((save,i)=><option key={i} value={i}>{save.favorite>0?'\u2605 ':''}{save.name||'Saved formation '+(i+1)}</option>)}
      </select>
      <button type="button" disabled={!canLoad} onClick={()=>onLoad([...formation])}>Load into local {fav}</button>
    </div>
    {formation.length>0?<ol className="sync-positions" aria-label="Champions in formation order">
      {formation.map((id,i)=><Portrait key={i+'-'+id} id={id} champion={champions.get(id)} position={i+1}/>)}
    </ol>:<small>No lineup recorded at sync.</small>}
    {formation.length>10&&<small>This formation exceeds the local draft limit of ten positions.</small>}
  </>;
}

export function PartySnapshot({party,data,fav,onLoad}){
  if(!party)return null;
  const running=party.status==='adventure';
  const title=running?(party.adventure||('Adventure #'+party.adventureId)):party.status==='map'?'On the map':'Adventure unavailable';
  const metrics=[
    ['Area',party.area],['Goal',party.goal],['Highest area',party.highest],
    ['Elapsed (s)',party.elapsed],['Gems this reset',party.gems]
  ];
  return <section className="party-snapshot" aria-label="Party at last sync">
    <div className="sync-adventure">
      <div className="sync-route">
        <small>At last sync{party.patronId>0?' \u00b7 Patron '+party.patronId:''}</small>
        <strong>{title}</strong>
        {running&&party.variant&&party.variant!==title&&<span>{party.variant}</span>}
      </div>
      {running&&<dl>{metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>)}</dl>}
    </div>
    {(running||party.saves?.length>0)&&<SnapshotLineup key={JSON.stringify([party.id,party.adventureId,party.saves])} party={party} data={data} fav={fav} onLoad={onLoad}/>}
  </section>;
}

export function ObservedLineup({data,observations,slots,fav,onLoad}){
  const latest=observations.findLast(r=>r.team!=='Unknown');
  if(!latest)return null;
  const ids=latest.team.split('/').map(x=>x==='-'?null:Number(x));
  const champions=new Map(data.champions.map(c=>[Number(c.id),c]));
  return <section className="party-snapshot" aria-label="Observed versus planned">
    <div className="pool-actions">
      <strong>Last sampled lineup</strong><small>{latest.time} &middot; Run {latest.run} &middot; Most sampled positions vs local {fav}</small>
      <button disabled={ids.length>10} onClick={()=>onLoad(ids)}>Load into local {fav}</button>
    </div>
    <ol className="sync-positions">{Array.from({length:Math.max(slots.length,ids.length)},(_,i)=>{
      const id=ids[i],planned=slots[i]?.name||'Empty';
      const observed=id==null?'Empty':champions.get(id)?.name??'Unknown #'+id;
      return <Portrait key={i+'-'+id} id={id} champion={champions.get(id)} position={i+1}>
        <small style={{color:observed===planned?'var(--muted)':'var(--accent)'}} title={'Draft '+fav+' slot '+(i+1)}>{fav}: {planned}</small>
      </Portrait>;
    })}</ol>
  </section>;
}
