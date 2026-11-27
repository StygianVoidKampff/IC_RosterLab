import React,{useState} from 'react';
import {latestSnapshot,teamView} from './domain.mjs';
import {variantRuleSet,evaluateVariant,findEventChampion} from '../dist/variant-eligibility.mjs';
const labels={pass:'Eligible',review:'Unsure',blocked:'Blocked'};
const fold=value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

// Receives an explicit rule context so the same view can later inspect adventures.
// Event picking and planning storage are owned by the shared workspace above it.
export function VariantCandidates({data,accountId,champions,eventChampion,variant,formationId}){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('available'),[ownedOnly,setOwnedOnly]=useState(true);
  const states=new Map((latestSnapshot(data,accountId)?.champions??[]).map(c=>[c.id,c]));
  const rules=variantRuleSet(eventChampion,variant),main=findEventChampion(champions,eventChampion);
  const formation=data.formation_instances.find(f=>f.id===formationId&&f.account_id===accountId);
  const ids=new Set(formation?teamView(data,accountId,formation.name,{},formation.id).cards.map(c=>c.identity?.id):[]);
  const scoped=champions.filter(c=>!ownedOnly||states.get(c.id)?.owned).map(champion=>({champion,...evaluateVariant({...champion,accountFeats:states.get(champion.id)?.feats},rules,main)}));
  const rows=scoped.filter(row=>(filter==='all'||filter==='available'&&row.status!=='blocked'||row.status===filter)&&fold(row.champion.name).includes(fold(query)));
  return <div className="variant-candidates">
    <div className="event-candidate-counts">{Object.entries(labels).map(([status,label])=><button key={status} type="button" aria-pressed={filter===status} onClick={()=>setFilter(filter===status?'available':status)}>{scoped.filter(r=>r.status===status).length} {label}</button>)}</div>
    <div className="eligibility-filter-row"><input type="search" aria-label="Find champion in variant" placeholder="Find any champion..." value={query} onChange={e=>setQuery(e.target.value)}/><label><input type="checkbox" checked={ownedOnly} onChange={e=>setOwnedOnly(e.target.checked)}/>Owned only</label><select aria-label="Champion eligibility filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="available">Eligible + unsure</option><option value="pass">Eligible</option><option value="review">Unsure</option><option value="blocked">Blocked</option><option value="all">All results</option></select></div>
    {rules.required&&<p className="event-plan-limit">Requires {main?.name??eventChampion}{main?.seat?` in seat ${main.seat}`:''}.</p>}
    {rules.unknown.map((note,i)=><p key={i} className="event-plan-limit">{note}</p>)}
    <div className="eligibility-seats" aria-label="Champion eligibility results">{Array.from({length:12},(_,i)=>i+1).map(seat=><section key={seat} className="eligibility-seat"><header>Seat <strong>{seat}</strong></header>{rows.filter(r=>r.champion.seat===seat).map(row=><Candidate key={row.champion.id} row={row} selected={ids.has(row.champion.id)}/>)}{!rows.some(r=>r.champion.seat===seat)&&<p>No matches</p>}</section>)}</div>
    <p className="event-plan-limit">Hard entry rules only. Placement, damage permissions and conditional ability bypasses still need a formation check.</p>
  </div>;
}
function Candidate({row,selected}){return <article className={'eligibility-candidate '+row.status+(selected?' in-squad':'')} title={row.reason}><span className="eligibility-symbol" aria-label={labels[row.status]}>{row.status==='pass'?'\u2713':row.status==='blocked'?'\u00d7':'?'}</span><div><strong>{row.champion.name}</strong><span>{row.champion.roles}</span>{(row.status!=='pass'||row.featRequired)&&<small className={row.featRequired?'eligibility-feat-note':undefined}>{row.reason}</small>}</div></article>;}
