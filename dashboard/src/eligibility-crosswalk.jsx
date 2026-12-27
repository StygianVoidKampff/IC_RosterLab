import React,{useState} from 'react';

import {latestSnapshot,currentFormations,teamView} from './domain.mjs';

import {variantCrosswalk} from '../dist/variant-eligibility.mjs';
const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const symbols={pass:'✓',review:'?',blocked:'×'};
const labels={pass:'Eligible',review:'Unsure',blocked:'Blocked'};

export function EligibilityCrosswalk({initialQuery='',data,accountId,champions,event,eventChampion,onChooseContext,onChooseChampion}){
  const [focus,setFocus]=useState(true),[ownedOnly,setOwnedOnly]=useState(!initialQuery),[query,setQuery]=useState(initialQuery),[filter,setFilter]=useState(initialQuery?'all':'available'),[squadId,setSquadId]=useState(''),[squadOnly,setSquadOnly]=useState(false);
  const formations=currentFormations(data,accountId),formation=formations.find(f=>f.id===squadId);
  const squadIds=new Set(formation?teamView(data,accountId,formation.name,{},formation.id).cards.map(c=>c.identity?.id):[]);
  const crosswalk=variantCrosswalk(champions,latestSnapshot(data,accountId)?.champions??[],focus?eventChampion:null);
  const rows=crosswalk.rows.filter(row=>(!ownedOnly||row.owned)&&(!squadOnly||squadIds.has(row.champion.id))&&fold([row.champion.name,row.champion.fullName,row.champion.roles,row.champion.alignment].join(' ')).includes(fold(query)));
  const seats=[...Array.from({length:12},(_,i)=>i+1),...(rows.some(row=>row.champion.seat==null)?[null]:[])];
  function inColumn(row,index){return index===null||filter==='all'||filter==='available'&&row.results[index].status!=='blocked'||row.results[index].status===filter;}
  const columns=crosswalk.contexts.length?crosswalk.contexts.map((context,index)=>({index,label:`V${context.number}`,name:context.variant?.name??'Rules unavailable',rules:context.variant?.rules})): [{index:null,label:'All champions',name:'No event restrictions applied'}];
  return <section className="eligibility-crosswalk" aria-label="General champion eligibility">
    <header className="crosswalk-heading"><label><input type="checkbox" checked={focus} onChange={e=>setFocus(e.target.checked)}/>Focus on event variants</label></header>
    <div className="crosswalk-filters"><input type="search" aria-label="Search eligibility crosswalk" placeholder="Champion, role or alignment…" value={query} onChange={e=>setQuery(e.target.value)}/><label><input type="checkbox" checked={ownedOnly} onChange={e=>setOwnedOnly(e.target.checked)}/>Owned only</label><select aria-label="Crosswalk result filter" value={filter} disabled={!crosswalk.contexts.length} onChange={e=>setFilter(e.target.value)}><option value="available">Eligible + unsure</option><option value="all">All results</option><option value="pass">Eligible</option><option value="review">Unsure</option><option value="blocked">Blocked</option></select><select aria-label="Highlight saved squad" value={formation?.id??''} onChange={e=>{setSquadId(e.target.value);if(!e.target.value)setSquadOnly(false);}}><option value="">All squads / no highlight</option>{formations.map(f=><option key={f.id} value={f.id}>{f.name} v{f.version??1}</option>)}</select><label><input type="checkbox" checked={squadOnly} disabled={!formation} onChange={e=>setSquadOnly(e.target.checked)}/>Squad only</label></div>

    {!!crosswalk.contexts.length&&<div className="event-plan-legend"><span>✓ Eligible</span><span>? Unsure</span><span>× Blocked</span><span>Required feats stay flagged</span></div>}
    <div className="crosswalk-table-wrap"><table className="crosswalk-table" aria-label="Seat by variant eligibility"><thead><tr><th scope="col">Seat</th>{columns.map(column=><th key={column.label} scope="col"><span>{column.label}</span><small>{column.name}</small>{column.rules&&<details><summary>Rules</summary><p>{column.rules}</p></details>}</th>)}</tr></thead><tbody>{seats.map(seat=><tr key={seat??'unknown'}><th scope="row" title={seat==null?'Seat not yet known':undefined}>{seat??'?'}</th>{columns.map(column=>{const matches=rows.filter(row=>row.champion.seat===seat&&inColumn(row,column.index));return <td key={column.label}><div className="crosswalk-champions">{matches.map(row=>{const result=column.index===null?null:row.results[column.index];return <span key={row.champion.id} className={'crosswalk-champion '+(result?.status??'roster')+(squadIds.has(row.champion.id)?' in-squad':'')} title={result?.reason??[row.champion.roles,row.champion.alignment].filter(Boolean).join(' · ')}>{result&&<span className="crosswalk-symbol" aria-label={labels[result.status]}>{symbols[result.status]}</span>}<span>{row.champion.name}</span>{result?.featRequired&&<small>{result.reason}</small>}{result?.status==='review'&&<small>{result.reason}</small>}</span>;})}{!matches.length&&<span className="crosswalk-empty">—</span>}</div></td>;})}</tr>)}</tbody></table></div>
    <p className="event-plan-limit">{crosswalk.contexts.length?'Entry checks use this account’s roster and owned feats. Placement, damage permissions and conditional bypasses may still need a lineup check.':'Full roster view: no variant eligibility is being assumed.'}</p>
  </section>;
}
