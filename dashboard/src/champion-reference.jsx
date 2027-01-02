import {ChampionGoals} from './champion-goals.jsx';
import {RosterPortrait} from './roster-portrait.jsx';
import {ChampionRanks} from './champion-ranks.jsx';
import {LifetimeStacks} from './gear-portrait.jsx';
import {ByteGlowButton} from './byteglow-button.jsx';
import {useSpoilers} from './use-spoilers.jsx';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {latestSnapshot} from './domain.mjs';
const fold=value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const sections=['Overview','Abilities','Specializations','Equipment','Feats','Goals'];
export function ChampionReference({data,accountId,championRequest}){
  const [library,setLibrary]=useState(null),[error,setError]=useState(''),[query,setQuery]=useState(''),[selected,setSelected]=useState(null),[section,setSection]=useState('Overview'),[ownedOnly,setOwnedOnly]=useState(false);
  const spoilers=useSpoilers();
  const search=useRef(null),account=data.accounts.find(a=>a.id===accountId);
  const owned=new Map((latestSnapshot(data,accountId)?.champions??[]).filter(c=>c.owned).map(c=>[c.id,c]));
  async function load(){setError('');try{const response=await fetch('/api/local/champion-reference');const result=await response.json();if(!response.ok)throw Error(result.error??'Could not load champion reference.');setLibrary(result);}catch(e){setError(e.message);}}
  useEffect(()=>{void load();search.current?.focus();const refreshed=()=>void load();document.addEventListener('roster:daily-refreshed',refreshed);return ()=>document.removeEventListener('roster:daily-refreshed',refreshed);},[]);
  useEffect(()=>{
    if(!championRequest||!library)return;
    const champion=library.champions.find(c=>[c.name,c.fullName,c.shortName].some(name=>fold(name)===fold(championRequest.name)));
    setQuery(champion?.name??championRequest.name);setSelected(champion?.id??null);
    setOwnedOnly(false);setSection('Overview');
  },[championRequest?.revision,library]);
  const results=useMemo(()=>{
    const needle=fold(query);
    return (library?.champions??[]).filter(c=>(spoilers||!c.spoiler)&&(!ownedOnly||owned.has(c.id))&&(!needle||[c.name,c.fullName,c.shortName].some(name=>fold(name).includes(needle))));
  },[library,query,ownedOnly,spoilers,accountId,data.snapshots]);
  const champion=results.find(c=>c.id===selected)??results[0];
  useEffect(()=>{window.dispatchEvent(new CustomEvent('calculator-champion',{detail:champion?.id}));},[champion?.id]);
  useEffect(()=>{if(champion)document.dispatchEvent(new CustomEvent('roster:champion-selected',{detail:{name:champion.name}}));},[champion?.id]);
  const gear=champion?owned.get(champion.id)?.gear??[]:[];
  function choose(id){setSelected(id);setSection('Overview');}
  function searchKey(event){
    if(!results.length)return;
    const index=results.findIndex(c=>c.id===champion?.id);
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();choose(results[(index+(event.key==='ArrowDown'?1:-1)+results.length)%results.length].id);}
    if(event.key==='Escape'&&query){event.preventDefault();setQuery('');}
  }
  return <section className="champion-reference" aria-label="Champion reference">
    <header className="reference-toolbar"><div><h1>Champion reference</h1></div></header>
    <div className="reference-layout"><aside className="reference-sidebar"><div className="reference-search"><label htmlFor="champion-search">Find a champion</label><input ref={search} id="champion-search" type="search" placeholder="Name…" value={query} onChange={e=>{setQuery(e.target.value);setSection('Overview');}} onKeyDown={searchKey} autoComplete="off"/><div className="reference-filters"><label><input type="checkbox" checked={ownedOnly} onChange={e=>setOwnedOnly(e.target.checked)}/>Owned only</label></div><span className="reference-count">{library?`${results.length} champions`:'Loading reference…'}</span></div>
      <div className="reference-list" aria-label="Champion search results">{results.map(c=><button key={c.id} aria-pressed={c.id===champion?.id} onClick={()=>choose(c.id)}><span>{c.name}<small>{c.roles||'Role unavailable'}</small></span><span className="reference-seat">{c.seat??'?'}</span>{owned.has(c.id)&&<span className="reference-owned-dot" title={`Owned on ${account?.label}`} aria-label="Owned"/>}</button>)}</div>
    </aside><div className="reference-detail">{error?<div className="reference-empty"><p role="status">{error}</p><button onClick={load}>Retry</button></div>:!library?<p className="reference-empty">Loading champion reference…</p>:!champion?<p className="reference-empty">No champions match your search.</p>:<>
      <header className="reference-hero"><RosterPortrait key={champion.id} accountId={accountId} identity={champion} state={owned.get(champion.id)}/><div><div className="reference-eyebrow">Seat {champion.seat??'?'} · {champion.roles}{champion.spoiler?' · Preview':''}</div><h2>{champion.fullName}</h2><LifetimeStacks counters={owned.get(champion.id)?.lifetime_counters}/><p>{[champion.species,champion.classes,champion.alignment].filter(Boolean).join(' · ')}</p></div><div className="reference-actions"><ChampionRanks ranking={champion.ranking}/><span className={'reference-account-badge'+(owned.has(champion.id)?' owned':'')}>{owned.has(champion.id)?'Owned':'Not owned'} on {account?.label}{gear.length>0&&<small>Avg item level {Math.ceil(gear.reduce((n,g)=>n+g.item_level,0)/gear.length)}</small>}</span><ByteGlowButton id={champion.id}/></div></header>
      <nav className="reference-sections" aria-label="Champion information sections">{sections.map(name=><button key={name} aria-pressed={section===name} onClick={()=>setSection(name)}>{name}</button>)}</nav>
      <div className="reference-content">{section==='Goals'?<ChampionGoals key={accountId+':'+champion.id} data={data} champion={champion} accountId={accountId} state={owned.get(champion.id)}/>:section==='Overview'?<><div className="reference-stat-grid">{['STR','DEX','CON','INT','WIS','CHA'].map((name,i)=><div key={name}><span>{name}</span><strong>{champion.stats[i]??'—'}</strong></div>)}</div><dl className="reference-facts"><div><dt>Affiliations</dt><dd>{champion.affiliations||'None listed'}</dd></div><div><dt>Patrons</dt><dd>{champion.patrons.join(' · ')||'None listed'}</dd></div></dl><p className="reference-backstory">{champion.backstory||'No biography supplied.'}</p><h3>Attacks</h3><Entries rows={champion.attacks}/></>:section==='Abilities'?<Entries rows={champion.abilities}/>:section==='Specializations'?<Entries rows={champion.specializations}/>:section==='Equipment'?<><p className="reference-note">Reference item effects are from the wiki. Your current item levels come from the selected account.</p><Entries rows={champion.equipment.map(item=>({...item,name:`S${item.slot} · ${item.name||'Equipment'}`,detail:gear.find(g=>g.slot===item.slot)?`Your item level: ${gear.find(g=>g.slot===item.slot).item_level}`:null}))}/></>:<Entries rows={champion.feats.map(f=>({...f,detail:f.source}))}/>}</div>
    </>}</div></div>
  </section>;
}
function Entries({rows}){return rows.length?<div className="reference-entries">{rows.map((row,i)=><article key={i}><h3>{row.name}{row.level!=null&&<small>Level {row.level}</small>}</h3><p>{row.description||'Description unavailable.'}</p>{row.detail&&<span className="reference-entry-detail">{row.detail}</span>}</article>)}</div>:<p className="reference-note">No information supplied by the wiki for this section.</p>;}
