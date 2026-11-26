import React,{useEffect,useState} from 'react';
import {latestSnapshot,currentFormations,teamView,TEAM_ORDER} from './domain.mjs';
import {defaultEventId} from '../dist/event-planner.mjs';
import {variantRuleSet,evaluateVariant,findEventChampion,squadEligibility} from '../dist/variant-eligibility.mjs';
const labels={pass:'Passes checked rules',review:'Needs review',blocked:'Blocked by checked rules'};
export function VariantEligibility({data,accountId,squad,initialSelection}){
  const [library,setLibrary]=useState(null),[reference,setReference]=useState(null),[error,setError]=useState(''),[eventId,setEventId]=useState(''),[eventChamp,setEventChamp]=useState(''),[variantNumber,setVariantNumber]=useState(1),[ownedOnly,setOwnedOnly]=useState(true),[filter,setFilter]=useState('available'),[query,setQuery]=useState('');
  const [selectedSquad,setSelectedSquad]=useState('');
  useEffect(()=>{if(initialSelection){setEventId(initialSelection.eventId);setEventChamp(initialSelection.championName);setVariantNumber(initialSelection.variantNumber);}},[initialSelection]);
  const account=data.accounts.find(a=>a.id===accountId);
  async function load(){setError('');try{
    const responses=await Promise.all([fetch('/api/local/event-library'),fetch('/api/local/champion-reference')]);
    if(responses.some(r=>!r.ok))throw Error('Could not load event or champion reference. Sync events in Formations, then retry.');
    const [events,champions]=await Promise.all(responses.map(r=>r.json()));setLibrary(events);setReference(champions);
    setEventId(previous=>events.events.some(e=>e.id===previous)?previous:defaultEventId(events.events)??'');
  }catch(e){setError(e.message);}}
  useEffect(()=>{
    void load();
    const updated=event=>{setLibrary(event.detail);setEventId(previous=>event.detail.events.some(e=>e.id===previous)?previous:defaultEventId(event.detail.events)??'');};
    document.addEventListener('roster:events-updated',updated);
    return ()=>document.removeEventListener('roster:events-updated',updated);
  },[]);
  const event=library?.events.find(e=>e.id===eventId),eventChampion=event?.champions.find(c=>c.name===eventChamp)??event?.champions[0];
  const variant=eventChampion?.variants.find(v=>v.number===variantNumber);
  const rules=variantRuleSet(eventChampion?.name??'',variant);
  const main=findEventChampion(reference?.champions??[],eventChampion?.name??'');
  const accountStates=new Map((latestSnapshot(data,accountId)?.champions??[]).map(c=>[c.id,c]));
  const owned=new Set([...accountStates.values()].filter(c=>c.owned).map(c=>c.id));
  const all=(reference?.champions??[]).map(champion=>({champion,...evaluateVariant({...champion,accountFeats:accountStates.get(champion.id)?.feats},rules,main)}));
  const resultMap=new Map(all.map(row=>[row.champion.id,row]));
  const squads=currentFormations(data,accountId).sort((a,b)=>{const rank=name=>TEAM_ORDER.includes(name)?TEAM_ORDER.indexOf(name):TEAM_ORDER.length;return rank(a.name)-rank(b.name)||a.name.localeCompare(b.name);}).map(instance=>{const cards=teamView(data,accountId,instance.name,{},instance.id).cards;return {instance,cards,...squadEligibility(cards,resultMap,owned)};});
  const activeSquad=squads.find(s=>s.instance.name===(selectedSquad||squad?.name))??squads[0];
  const squadIds=new Set((activeSquad?.cards??[]).map(c=>c.identity?.id));
  const scoped=all.filter(row=>!ownedOnly||owned.has(row.champion.id));
  const results=scoped.filter(row=>(filter==='all'||filter==='available'&&row.status!=='blocked'||filter===row.status)&&row.champion.name.toLowerCase().includes(query.toLowerCase()));
  return <section className="eligibility-workspace" aria-label="Event variant eligibility">
    <header className="reference-toolbar"><div><h1>Variant eligibility</h1><span>{account?.label} · hard entry restrictions</span></div></header>
    {error?<div className="reference-empty"><p role="status">{error}</p><button onClick={load}>Retry</button></div>:!library||!reference?<p className="reference-empty">Loading events and champion reference…</p>:!event?<div className="reference-empty">No saved events yet. Sync events in Formations to start.</div>:<>
      <div className="eligibility-controls"><label>Event<select value={eventId} onChange={e=>{setEventId(e.target.value);setEventChamp('');setVariantNumber(1);}}>{library.events.map(e=><option key={e.id} value={e.id}>{e.name}{e.isSpoiler?' · Preview':''}</option>)}</select></label><label>Event champion<select value={eventChampion?.name??''} onChange={e=>{setEventChamp(e.target.value);setVariantNumber(1);}}>{event.champions.map(c=><option key={c.name}>{c.name}</option>)}</select></label><label>Variant<select value={variantNumber} onChange={e=>setVariantNumber(Number(e.target.value))}>{[1,2,3].map(number=><option key={number} value={number}>V{number} · {eventChampion?.variants.find(v=>v.number===number)?.name??'Rules unavailable'}</option>)}</select></label></div>
      <div className="eligibility-rule-panel"><div className="eligibility-rule-title"><strong>{variant?.name??'Variant rules unavailable'}</strong>{rules.required&&<span>Requires {main?.name??eventChampion?.name}{main?.seat?` · Seat ${main.seat} reserved`:''}</span>}{event.isSpoiler&&<span className="eligibility-preview">Upcoming preview</span>}</div><details><summary>Variant text &amp; checked-rule limits</summary><p>{variant?.rules??'Sync has not found the variant text for this champion yet.'}</p><p>Checks cover base ability scores, alignment, roles, selected species/affiliation rules, and seats reserved by a required event champion. Owned stat and alignment feats are checked when present in the selected account snapshot; required feat changes are flagged. Patron overlays, conditional eligibility bypasses, formation placement and damage permissions are not evaluated.</p>{rules.notes.map((note,i)=><p key={i}>{note}</p>)}{rules.unknown.map((note,i)=><p key={i}>{note}</p>)}</details></div>
      {squads.length>0&&<div className="eligibility-squad-strip" aria-label="Saved squad eligibility">{squads.map(s=><button key={s.instance.id} type="button" className="eligibility-squad-preview" aria-pressed={activeSquad?.instance.id===s.instance.id} onClick={()=>setSelectedSquad(s.instance.name)} title={`${s.instance.name} v${s.instance.version??1}: ${s.pass} eligible, ${s.review} unsure, ${s.blocked} blocked of ${s.total}. Saved primary lineup; entry rules only.`}><span className="squad-preview-title"><span>{s.instance.name}</span><strong>{s.percent===null?'\u2014':`${s.percent}%`}</strong></span><span className="squad-preview-bar" aria-hidden="true">{['pass','review','blocked'].map(status=><span key={status} className={status} style={{width:`${s.total?100*s[status]/s.total:0}%`}}/>)}</span><span className="squad-preview-counts">{s.pass} &#10003; &#183; {s.review} ? &#183; {s.blocked} &#215;</span></button>)}</div>}
      <div className="eligibility-summary">{Object.entries(labels).map(([key,label])=><button key={key} aria-pressed={filter===key} className={'eligibility-count '+key} onClick={()=>setFilter(filter===key?'available':key)}><strong>{scoped.filter(row=>row.status===key).length}</strong><span>{label}</span></button>)}</div>
      <div className="eligibility-filter-row"><input aria-label="Find champion in eligibility results" type="search" placeholder="Find a champion…" value={query} onChange={e=>setQuery(e.target.value)}/><label><input type="checkbox" checked={ownedOnly} onChange={e=>setOwnedOnly(e.target.checked)}/>Owned only</label><select aria-label="Eligibility result filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="available">Pass + review</option><option value="pass">Passes checked rules</option><option value="review">Needs review</option><option value="blocked">Blocked by checked rules</option><option value="all">All champions</option></select><span>{results.length} champions</span></div>
      <div className="eligibility-seats">{Array.from({length:12},(_,i)=>i+1).map(seat=><section key={seat} className="eligibility-seat"><header>Seat <strong>{seat}</strong></header>{results.filter(row=>row.champion.seat===seat).map(row=><Candidate key={row.champion.id} row={row} inSquad={squadIds.has(row.champion.id)} main={rules.required&&main?.id===row.champion.id}/>)}{!results.some(row=>row.champion.seat===seat)&&<p>No matches</p>}</section>)}</div>
      {results.some(row=>!row.champion.seat)&&<div className="eligibility-unknown-seat"><h2>Seat not yet known</h2>{results.filter(row=>!row.champion.seat).map(row=><Candidate key={row.champion.id} row={row}/>)}</div>}
    </>}
  </section>;
}
function Candidate({row,inSquad,main}){return <article className={'eligibility-candidate '+row.status+(inSquad?' in-squad':'')} title={row.reason}><span className="eligibility-symbol" aria-label={labels[row.status]}>{row.status==='pass'?'✓':row.status==='blocked'?'×':'?'}</span><div><strong>{row.champion.name}</strong><span>{main?'Required event champion':row.champion.roles}</span>{(row.status!=='pass'||row.featRequired)&&<small className={row.featRequired?'eligibility-feat-note':undefined}>{row.reason}</small>}</div></article>;}
