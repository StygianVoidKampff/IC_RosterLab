import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ChampionReference} from './champion-reference.jsx';
import {EventPlan} from './event-plan.jsx';
import {ChestCodes} from './chest-codes.jsx';
import {teamView,manualBenchmark,benchmark,portraitUrl,benchmarkLabels,benchSeats,accountRoster} from './domain.mjs';

const roots=new WeakMap();
export function renderChestCodes(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<ChestCodes {...props}/>);
}
const fmt=n=>n==null?'—':n.toLocaleString(undefined,{maximumFractionDigits:1});
const gearFmt=n=>n==null?'—':n.toLocaleString(undefined,{useGrouping:false,maximumFractionDigits:1});
export function clearFormationWorkspace(container){roots.get(container)?.unmount();roots.delete(container);container.replaceChildren();}
export function renderFormationWorkspace(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<Workspace key={props.view.instance.id} {...props}/>);
}
export function renderChampionReference(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<ChampionReference {...props}/>);
}
export function renderEventPlan(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<EventPlan {...props}/>);
}

export function renderAccountRoster(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<AccountRoster key={props.accountId} {...props}/>);
}
function AccountRoster({data,accountId}){
  const [query,setQuery]=useState(''),[seat,setSeat]=useState('');
  const cards=accountRoster(data,accountId),account=data.accounts.find(a=>a.id===accountId);
  const shown=cards.filter(c=>(!seat||c.identity.seat===Number(seat))&&c.name.toLowerCase().includes(query.toLowerCase()));
  return <div className="lab-workspace"><div className="account-roster-toolbar"><span>{account?.label} · {cards.length} champions synced · No saved squads yet</span><input aria-label="Find an owned champion" type="search" placeholder="Find a champion…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter roster by seat" value={seat} onChange={e=>setSeat(e.target.value)}><option value="">All seats</option>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>Seat {i+1}</option>)}</select></div><div className="lab-cards" aria-label="Owned champions">{shown.map(card=><ChampionCard key={card.identity.id} card={card} seat={card.identity.seat} roster/>)}</div>{!shown.length&&<p>No champions match these filters.</p>}</div>;
}

function Workspace({data,view,versions,alternates,onAlternates,onVersion,onSwap,onSaved,onBenchmark,changed}){
  const [editing,setEditing]=useState(false),[panel,setPanel]=useState(null),[draft,setDraft]=useState(()=>structuredClone(view.instance.recipe.choice_groups));
  const [dps,setDps]=useState(view.instance.recipe.dps??''),[note,setNote]=useState(''),[notes,setNotes]=useState(view.instance.user_notes??''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const recorded=manualBenchmark(view.tests),latest=versions[0].version??1;
  const [scores,setScores]=useState(Object.fromEntries(Object.keys(benchmarkLabels).map(k=>[k,recorded?.measurements.find(m=>m.metric===k)?.value??''])));
  const draftData=editing?{...data,formation_instances:data.formation_instances.map(f=>f.id===view.instance.id?{...f,recipe:{...f.recipe,dps:dps||null,choice_groups:draft}}:f)}:data;
  const shown=editing?teamView(draftData,view.instance.account_id,view.instance.name,{},view.instance.id):view;
  const catalog=[...data.champions].sort((a,b)=>a.name.localeCompare(b.name));
  function startEdit(){const groups=view.instance.recipe.choice_groups.map((g,i)=>({...g,options:[view.cards[i].name,...g.options.filter(n=>n!==view.cards[i].name)]}));setDraft(groups);setDps(groups.some(g=>g.options[0]===view.instance.recipe.dps)?view.instance.recipe.dps:'');setEditing(true);setPanel(null);setMessage('');}
  async function send(url,input){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}),result=await r.json();if(!r.ok)throw Error(result.error??'Could not save.');return result;}
  async function saveVersion(){
    const names=draft.map(g=>g.options[0]);
    if(new Set(names).size!==names.length){setMessage('Choose a different primary champion for each squad choice.');return;}
    if(dps&&!names.includes(dps)){setMessage('Choose a primary DPS from this squad.');return;}
    setBusy(true);setMessage('');try{const result=await send('/api/local/formations',{account_id:view.instance.account_id,base_instance_id:view.instance.id,expected_latest_version:latest,choice_groups:draft,dps:dps||null,change_note:note});onSaved(result.formation);}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function saveBenchmark(e){
    e.preventDefault();if(!Object.values(scores).some(v=>v.trim())){setMessage('Enter Avg DPS or BUD Spike.');return;}
    setBusy(true);setMessage('');try{const result=await send('/api/local/benchmarks',{account_id:view.instance.account_id,formation_instance_id:view.instance.id,expected_saved_at:recorded?.occurred_at??null,...Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,v.trim()]))});onBenchmark(result.benchmark);setPanel(null);setMessage('Benchmark saved.');}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function saveNotes(e){e.preventDefault();setBusy(true);setMessage('');try{const result=await send('/api/local/squad-notes',{account_id:view.instance.account_id,formation_instance_id:view.instance.id,expected_saved_at:view.instance.notes_saved_at??null,notes});onSaved(result.formation);setMessage('Notes saved.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  const preview=editing||changed,togglePanel=name=>{setPanel(panel===name?null:name);setMessage('');};
  return <div className="lab-workspace">
    <section className="squad-overview" aria-label="Squad overview">
      <div className="squad-overview-toolbar"><label className="lab-version">Version <select aria-label="Squad version" value={view.instance.id} disabled={editing||busy} onChange={e=>onVersion(e.target.value)}>{versions.map((v,i)=><option key={v.id} value={v.id}>v{v.version??1}{i===0?' · latest':''}</option>)}</select></label><div className="lab-actions">{editing?<><button type="button" onClick={()=>{setEditing(false);setMessage('');}} disabled={busy}>Cancel</button><button type="button" className="lab-primary" onClick={saveVersion} disabled={busy}>{busy?'Saving…':`Save as v${latest+1}`}</button></>:<><label className="lab-switch"><input type="checkbox" checked={alternates} onChange={e=>onAlternates(e.target.checked)}/><span>Alternates</span></label><button type="button" aria-expanded={panel==='notes'} onClick={()=>togglePanel('notes')}>Notes</button><button type="button" aria-expanded={panel==='benchmark'} onClick={()=>togglePanel('benchmark')}>Record benchmark</button><button type="button" className="lab-primary" onClick={startEdit}>Edit squad</button></>}</div></div>
      <div className="squad-overview-performance"><div className="lab-performance">{Object.entries(benchmarkLabels).map(([key,label])=><button key={key} className="lab-score" onClick={()=>togglePanel('benchmark')} title={`Record ${label} for this version`}><span>{label}</span><strong>{preview?'—':recorded?.measurements.find(m=>m.metric===key)?.value??'—'}</strong></button>)}</div><div className="lab-team-stats"><div><span>Average iLvl</span><strong>{fmt(shown.summary.average)}</strong></div><div><span>Legendary slots</span><strong>{shown.summary.legendarySlots}<small> / {shown.summary.knownSlots}</small></strong></div><div><span>Legendary levels</span><strong>{fmt(shown.summary.legendaryLevels)}</strong></div></div><span className={'lab-saved-state'+(preview?' preview':'')}>{preview?'Unsaved squad':recorded?'Benchmark recorded':'Not benchmarked'}</span></div>
    </section>
    {!recorded&&!preview&&view.tests.length>0&&<p className="lab-history" title="Historical account evidence for this saved version">Previous result · {benchmark(view.tests)}</p>}
    {editing&&<section className="squad-editor" aria-label="Squad editor"><div className="lab-edit-strip"><span>Choose any catalog champion. Cards follow the champion’s bench seat; shared seats are flagged.</span><input aria-label="Squad version note" placeholder="Version note — what changed?" value={note} maxLength={1000} onChange={e=>setNote(e.target.value)} disabled={busy}/></div><label className="squad-dps-picker">Primary DPS <select aria-label="Primary DPS" value={dps} onChange={e=>setDps(e.target.value)} disabled={busy}><option value="">None</option>{draft.map(g=><option key={g.options[0]} value={g.options[0]}>{g.options[0]}</option>)}</select></label><SquadEditor catalog={catalog} groups={draft} onChange={setDraft} dps={dps} setDps={setDps} disabled={busy}/></section>}
    {panel==='benchmark'&&<form className="lab-inline-panel lab-benchmark-form" onSubmit={saveBenchmark}><div><h2>Benchmark · v{view.instance.version??1}</h2><p>{preview?'Save this squad as a version before recording its results.':'Record either value for this saved squad.'}</p></div>{Object.entries(benchmarkLabels).map(([key,label])=><label key={key}>{label}<input value={scores[key]} maxLength={40} placeholder="e.g. 1.25e560" onChange={e=>setScores({...scores,[key]:e.target.value})} disabled={busy||preview}/></label>)}<button type="submit" className="lab-primary" disabled={busy||preview}>Save benchmark</button><button type="button" onClick={()=>setPanel(null)}>Close</button></form>}
    {panel==='notes'&&<form className="lab-inline-panel squad-notes" onSubmit={saveNotes}><label>Squad notes<textarea aria-label="Squad notes" rows={4} maxLength={6000} value={notes} onChange={e=>setNotes(e.target.value)} disabled={busy}/></label><div><button type="submit" className="lab-primary" disabled={busy}>Save notes</button><button type="button" onClick={()=>setPanel(null)}>Close</button></div>{(view.instance.recipe.notes.length>0||view.instance.change_note||view.tests.length>0)&&<details><summary>Previous notes and evidence</summary>{view.instance.change_note&&<p>{view.instance.change_note}</p>}{view.instance.recipe.notes.map((n,i)=><p key={i}>{n}</p>)}{view.tests.map(t=><p key={t.id}>{t.measurements.map(m=>`${benchmarkLabels[m.metric]??m.metric}: ${m.value??'Unrecorded'}`).join(' · ')}</p>)}</details>}</form>}
    {message&&<p className="lab-feedback" role="status">{message}</p>}
    <div className="lab-cards" aria-label="Champion bench seats 1 through 12">{benchSeats(shown.cards).map(({seat,cards})=><section key={seat} className={'lab-seat-slot'+(cards.length?' occupied':' unoccupied')} aria-label={`Seat ${seat}${cards.length?'':', unoccupied'}`}>
      {cards.length>1&&<span className="lab-seat-conflict" title="These choices share a bench seat and cannot be fielded together">Shared seat {seat}</span>}
      {cards.length?cards.map(card=><ChampionCard key={card.name} seat={seat} card={card} alternates={alternates&&!editing} onSwap={name=>onSwap(card.index,name)}/>):<div className="lab-empty-seat"><span className="lab-seat-corner">Seat <strong>{seat}</strong></span><span className="lab-empty-seat-mark" aria-hidden="true">—</span><span>Unoccupied</span></div>}
    </section>)}</div>
  </div>;
}
function SquadEditor({catalog,groups,onChange,dps,setDps,disabled}){
  const byName=new Map(catalog.map(c=>[c.name,c]));
  function choose(index,name){const next=structuredClone(groups);if(index===null){if(name)next.push({options:[name],optional:false});}else{const old=next[index].options[0];if(!name)next.splice(index,1);else next[index].options=[name,...next[index].options.slice(1).filter(n=>n!==name)];if(dps===old)setDps(name);}onChange(next);}
  return <div className="squad-editor-seats">{Array.from({length:12},(_,i)=>i+1).map(seat=>{
    const entries=groups.map((group,index)=>({group,index})).filter(({group})=>byName.get(group.options[0])?.seat===seat);
    return <section className="squad-editor-seat" key={seat}><h3>Seat {seat}</h3>{(entries.length?entries:[{group:null,index:null}]).map(({group,index},j)=><div key={j}><select aria-label={`Champion in seat ${seat}${j?' choice '+(j+1):''}`} value={group?.options[0]??''} disabled={disabled||index===null&&groups.length>=12} onChange={e=>choose(index,e.target.value)}><option value="">Unoccupied</option>{catalog.map(c=><option key={c.id} value={c.name}>{c.name} · Seat {c.seat??'?'}</option>)}</select>{group&&<><div className="squad-editor-alternates">{group.options.slice(1).map(name=><button type="button" key={name} disabled={disabled} onClick={()=>onChange(groups.map((g,i)=>i===index?{...g,options:g.options.filter(n=>n!==name)}:g))} title="Remove alternate">{name} ×</button>)}</div><select aria-label={`Add alternate for ${group.options[0]}`} value="" disabled={disabled||group.options.length>=30} onChange={e=>{if(e.target.value)onChange(groups.map((g,i)=>i===index?{...g,options:[...g.options,e.target.value]}:g));}}><option value="">+ Add alternate</option>{catalog.filter(c=>!group.options.includes(c.name)).map(c=><option key={c.id} value={c.name}>{c.name} · Seat {c.seat??'?'}</option>)}</select></>}</div>)}</section>;
  })}</div>;
}
function ChampionCard({seat,card,editing,catalog,disabled,dps,setDps,onChoose,alternates,onSwap,roster=false}){
  const [failed,setFailed]=useState(false),url=card.identity?portraitUrl(card.identity):null;
  const isDps=!roster&&(editing?dps===card.name:card.roles.some(r=>r.toLowerCase()==='dps'));
  const legends=card.gear.filter(g=>g.legendary);
  const averageLegendary=legends.length?legends.reduce((n,g)=>n+g.legendary.legendary_level,0)/legends.length:0;
  return <article className={'lab-champion'+(isDps?' is-dps':'')+(editing?' is-editing':'')}>
    <span className="lab-seat-corner">Seat <strong>{seat}</strong></span>
    <div className="lab-champion-top"><div className="lab-portrait-wrap">{url&&!failed?<img src={url} alt={card.name} className="lab-portrait" onError={()=>setFailed(true)} referrerPolicy="no-referrer"/>:<div className="lab-portrait-fallback">{card.name.slice(0,2)}</div>}</div><div className="lab-card-stats"><div className="lab-card-stat"><span>Avg Item Level</span><strong>{fmt(card.level==null?null:Math.ceil(card.level))}</strong></div><div className="lab-card-stat gilded" title="Average level across equipped Legendary items"><span>Avg Legendary Level</span><strong>{card.gear.length?fmt(averageLegendary):'—'}</strong></div></div><div className="lab-champion-identity">{editing?<select aria-label={`Champion in seat ${seat}`} value={card.name} disabled={disabled} onChange={e=>onChoose(e.target.value)}>{catalog.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select>:<h2>{card.name}</h2>}<span className={'lab-role'+(isDps?' dps':'')} title={roster?undefined:"Core means the default choice saved in this formation"}>{roster?(card.roles.join(' / ')||'Role unavailable'):isDps?'Primary DPS':card.roles.filter(r=>r!=='DPS').join(' / ')||'Core'}</span></div></div>
    <div className="lab-gear">{Array.from({length:6},(_,i)=>{const g=card.gear.find(g=>g.slot===i+1);return <div key={i} className={'lab-gear-cell'+(g?.legendary?' legendary':'')} title={g?.legendary?.effect??(card.state?.empty_slots?.includes(i+1)?`No equipment in slot ${i+1}`:`Slot ${i+1}`)}><span className="lab-slot-label">S{i+1}</span><span className="lab-slot-value">{g?gearFmt(g.item_level):'—'}</span><span className="lab-legend-strip">{g?.legendary?`L${g.legendary.legendary_level}`:''}</span></div>;})}</div>
    {editing&&<button className={'lab-dps-action'+(isDps?' selected':'')} disabled={disabled} onClick={()=>setDps(isDps?'':card.name)}>{isDps?'✓ Primary DPS':'Set as DPS'}</button>}
    {card.state?.owned&&card.state.empty_slots?.length===6&&<p className="lab-card-notice">No equipment yet</p>}
    {card.state&&!card.state.owned&&<p className="lab-card-notice">Not owned on this account</p>}
    {alternates&&!editing&&card.options.length>1&&<div className="lab-swaps"><span>Swap</span>{card.options.filter(n=>n!==card.name).map(name=><button key={name} onClick={()=>onSwap(name)}>{name}</button>)}</div>}
  </article>;
}
