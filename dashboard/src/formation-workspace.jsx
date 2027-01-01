import {RosterPortrait} from './roster-portrait.jsx';
import React,{useState} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {ChampionReference} from './champion-reference.jsx';
import {EventPlan} from './event-plan.jsx';
import {ChestCodes} from './chest-codes.jsx';
import {initialSquad,teamView,manualBenchmark,benchmark,benchmarkLabels,benchSeats,accountRoster} from './domain.mjs';

const roots=new WeakMap();
export function renderChestCodes(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<ChestCodes {...props}/>);
}
const fmt=n=>n==null?'—':n.toLocaleString(undefined,{maximumFractionDigits:1});
export function clearFormationWorkspace(container){roots.get(container)?.unmount();roots.delete(container);container.replaceChildren();}
export function renderFormationWorkspace(container,props){
  if(!roots.has(container)){container.replaceChildren();roots.set(container,createRoot(container));}
  roots.get(container).render(<SquadBoard key={props.accountId} {...props}/>);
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
  return <div className="lab-workspace"><div className="account-roster-toolbar"><span>{account?.label} · {cards.length} champions synced · No saved squads yet</span><input aria-label="Find an owned champion" type="search" placeholder="Find a champion…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter roster by seat" value={seat} onChange={e=>setSeat(e.target.value)}><option value="">All seats</option>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>Seat {i+1}</option>)}</select></div><div className="lab-cards compact-bench" aria-label="Owned champions">{shown.map(card=><ChampionCard accountId={accountId} key={card.identity.id} card={card} seat={card.identity.seat} roster/>)}</div>{!shown.length&&<p>No champions match these filters.</p>}</div>;
}

function SquadBoard({rows,data,accountId,createSquad,reveal,alternates,onAlternates,selected,eventChampion}){
  const [archive,setArchive]=useState(false);
  const [focus,setFocus]=useState(false);
  const [closed,setClosed]=useState(new Set());
  const [menu,setMenu]=useState(null);
  const list=React.useRef(null);
  const archivedCount=rows.filter(r=>r.archived).length;
  const visible=rows.filter(r=>r.archived===(archive&&archivedCount>0));
  function expand(name,open){
    setClosed(prev=>{
      const next=focus&&open?new Set(rows.map(r=>r.name)):new Set(prev);
      if(open)next.delete(name);else next.add(name);
      return next;
    });
  }
  React.useEffect(()=>{
    if(!archivedCount&&archive){setArchive(false);setFocus(false);setClosed(new Set());}
  },[archivedCount,archive]);
  React.useEffect(()=>{
    if(!reveal)return;
    setArchive(false);
    expand(reveal.name,true);
    const frame=requestAnimationFrame(()=>{
      const title=[...list.current.querySelectorAll('.squad-title')].find(b=>b.dataset.team===reveal.name);
      title?.focus({preventScroll:true});
      title?.closest('article').scrollIntoView({block:'center'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[reveal]);
  React.useEffect(()=>{
    if(!menu)return;
    const close=e=>{if(e.key==='Escape'||(e.type==='pointerdown'&&!e.target.closest('.squad-menu')))setMenu(null);};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};
  },[menu]);
  function layout(mode){
    setFocus(mode==='focus');
    const first=visible.find(r=>!closed.has(r.name))??visible[0];
    setClosed(new Set(rows.filter(r=>mode==='none'||mode==='focus'&&r!==first).map(r=>r.name)));
  }
  return <div className="squad-board" ref={list}>
    <div className="board-toolbar">
      <h2>{archive?'Archived':'Squads'}</h2><small>{visible.length} · A–Z</small>
      <button className="squad-add" onClick={createSquad} aria-label="Create squad" title="Create squad">+</button>
      <div className="board-tools">
        <button onClick={()=>{setArchive(!archive);layout('all');}} disabled={!archivedCount&&!archive}>{archive?'Back to squads':'Archived ('+archivedCount+')'}</button>
        <button aria-pressed={alternates} onClick={()=>onAlternates(!alternates)}>Alternates</button>
        <div className="board-modes">
          <button aria-pressed={!focus&&visible.every(r=>!closed.has(r.name))} onClick={()=>layout('all')}>Expand all</button>
          <button aria-pressed={!focus&&visible.length>0&&visible.every(r=>closed.has(r.name))} onClick={()=>layout('none')}>Collapse all</button>
          <button aria-pressed={focus} onClick={()=>layout('focus')}>Focus</button>
        </div>
      </div>
    </div>
    {!rows.length?<AccountRoster data={data} accountId={accountId}/>:!visible.length&&<p>All squads are archived.</p>}
    {visible.map(row=><Workspace key={row.view.instance.id} {...row} data={data} alternates={alternates}
      selected={selected} eventChampion={eventChampion} open={!closed.has(row.name)}
      expand={value=>expand(row.name,value)} menu={menu===row.name} setMenu={value=>setMenu(value?row.name:null)}/>)}
  </div>;
}

function Metric({label,value}){
  return <span className="board-stat"><small>{label}</small><strong>{value}</strong></span>;
}


function Workspace({data,view,versions,alternates,open,expand,menu,setMenu,archived,onArchive,onActivate,selected,eventChampion,onVersion,onSwap,onSaved,onBenchmark,changed}){
  const [editing,setEditing]=useState(false),[panel,setPanel]=useState(null),[draft,setDraft]=useState(()=>structuredClone(view.instance.recipe.choice_groups));
  const [dps,setDps]=useState(view.instance.recipe.dps??''),[note,setNote]=useState(''),[notes,setNotes]=useState(view.instance.user_notes??''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [draftName,setDraftName]=useState(view.instance.name);
  const [originalLineup,setOriginalLineup]=useState('');
  const renameOnly=draftName.trim()!==view.instance.name&&!note.trim()&&originalLineup===JSON.stringify([draft,dps]);
  const recorded=manualBenchmark(view.tests),latest=versions[0].version??1;
  const initial=initialSquad(view.instance,latest,view.tests);
  const [scores,setScores]=useState(Object.fromEntries(Object.keys(benchmarkLabels).map(k=>[k,recorded?.measurements.find(m=>m.metric===k)?.value??''])));
  const draftData=editing?{...data,formation_instances:data.formation_instances.map(f=>f.id===view.instance.id?{...f,recipe:{...f.recipe,dps:dps||null,choice_groups:draft}}:f)}:data;
  const shown=editing?teamView(draftData,view.instance.account_id,view.instance.name,{},view.instance.id):view;
  const catalog=[...data.champions].sort((a,b)=>a.name.localeCompare(b.name));
  function startEdit(){
    const groups=view.instance.recipe.choice_groups.map((g,i)=>({...g,options:[view.cards[i].name,...g.options.filter(n=>n!==view.cards[i].name)]}));
    const primary=groups.some(g=>g.options[0]===view.instance.recipe.dps)?view.instance.recipe.dps:'';
    setDraftName(view.instance.name);
    setOriginalLineup(JSON.stringify([groups,primary]));
    setDraft(groups);setDps(primary);setNote('');setEditing(true);setPanel(null);setMessage('');
  }
  function pickSeat(event){
    if(busy)return;
    event.preventDefault();
    event.stopPropagation();
    const slot=event.currentTarget;
    const index=[...slot.querySelectorAll('article')].indexOf(event.target.closest('article'));
    if(!editing)flushSync(startEdit);
    const picker=slot.querySelectorAll('.bench-primary')[Math.max(index,0)];
    if(!picker||picker.disabled)return;
    picker.focus();
    try{picker.showPicker?.();}catch{ /* The focused selector remains usable. */ }
  }
  function chooseDraft(index,name){
    const next=structuredClone(draft);
    if(index===null){if(name)next.push({options:[name],optional:false});}
    else{const old=next[index].options[0];if(!name)next.splice(index,1);else next[index].options=[name,...next[index].options.slice(1).filter(n=>n!==name)];if(dps===old)setDps(name);}
    setDraft(next);
  }
  function editAlternate(index,name,remove=false){setDraft(draft.map((g,i)=>i===index?{...g,options:remove?g.options.filter(n=>n!==name):[...g.options,name]}:g));}
  async function send(url,input){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}),result=await r.json();if(!r.ok)throw Error(result.error??'Could not save.');return result;}
  async function saveVersion(){
    const names=draft.map(g=>g.options[0]);
    if(new Set(names).size!==names.length){setMessage('Choose a different primary champion for each squad choice.');return;}
    if(dps&&!names.includes(dps)){setMessage('Choose a primary DPS from this squad.');return;}
    setBusy(true);setMessage('');
    try{
      const result=await send('/api/local/formations',{
        account_id:view.instance.account_id,base_instance_id:view.instance.id,expected_latest_version:latest,
        name:draftName.trim(),expected_name:view.instance.name,
        ...(renameOnly?{}:{initialize:initial,choice_groups:draft,dps:dps||null,change_note:note})
      });
      setEditing(false);setNote('');onSaved(result.formation);
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function saveBenchmark(e){
    e.preventDefault();if(!Object.values(scores).some(v=>v.trim())){setMessage('Enter Avg DPS, BUD Spike or Gems/Hour.');return;}
    setBusy(true);setMessage('');try{const result=await send('/api/local/benchmarks',{account_id:view.instance.account_id,formation_instance_id:view.instance.id,expected_saved_at:recorded?.occurred_at??null,...Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,v.trim()]))});onBenchmark(result.benchmark);setPanel(null);setMessage('Benchmark saved.');}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function saveNotes(e){e.preventDefault();setBusy(true);setMessage('');try{const result=await send('/api/local/squad-notes',{account_id:view.instance.account_id,formation_instance_id:view.instance.id,expected_saved_at:view.instance.notes_saved_at??null,notes});onSaved(result.formation);setMessage('Notes saved.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  const preview=initial||editing||changed,togglePanel=name=>{setPanel(panel===name?null:name);setMessage('');};
  const name=view.instance.name;
  const match=selected&&shown.cards.some(c=>eventChampion?c.identity?.id===eventChampion.id:c.name===selected);
  const scoresShown=Object.entries(benchmarkLabels).filter(([metric])=>recorded?.measurements.some(m=>m.metric===metric));
  const historical=!recorded&&view.tests.length?benchmark(view.tests).split(' · '):null;
  function show(which){
    setMenu(false);
    if(!open)expand(true);
    if(which==='edit')startEdit();
    else if(open)togglePanel(which);
    else {setPanel(which);setMessage('');}
  }
  async function archiveSquad(){
    setMenu(false);
    if(!archived&&!window.confirm('Archive '+name+' and all its versions? You can restore it from Archived. Notes and benchmarks will be kept.'))return;
    setBusy(true);setMessage('');
    try{await onArchive(!archived);}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  const summary=shown.summary;
  return <article className="lab-workspace squad-sheet" data-open={open} onFocus={archived?undefined:onActivate} onClickCapture={archived?undefined:onActivate}>
    <div className="squad-banner" onClick={e=>{if(!e.target.closest('button,select,input,.squad-menu'))expand(!open);}}>
      <div className="squad-heading">
        {editing?<input className="squad-name-edit" aria-label="Squad name" title="Name for all versions of this squad"
          maxLength={80} required disabled={busy} value={draftName} onChange={e=>setDraftName(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}}
          form={'edit-'+view.instance.id}/>:<button className="squad-title" data-team={name} aria-expanded={open} onClick={()=>expand(!open)}>
          {name}{match&&<span className="squad-champion-check" role="img" aria-label={selected+' in lineup'} title={selected+' is in this lineup'}>✓</span>}
        </button>}
        {versions.length>1?<select className="board-version" aria-label={name+' version'} value={view.instance.id} disabled={editing||busy} onChange={e=>onVersion(e.target.value)}>
          {versions.map(v=><option key={v.id} value={v.id}>v{v.version??1}</option>)}
        </select>:<span className="board-version">{initial?'Draft':'v'+(view.instance.version??1)}</span>}
      </div>
      <button className="board-scores" title={archived?'View benchmark':'Record benchmark'} onClick={()=>show('benchmark')} disabled={editing||busy}>
        {preview?<small>{initial&&!editing?'Draft lineup':'Unsaved changes'}</small>:scoresShown.length?scoresShown.map(([metric,label])=>
          <Metric key={metric} label={label} value={recorded.measurements.find(m=>m.metric===metric).value}/>)
          :historical?<Metric label={historical[1]??'Previous result'} value={historical[0]}/>:<small>No benchmark yet</small>}
      </button>
      <Metric label="Average iLvl" value={fmt(summary.average)}/>
      <Metric label="Legendary slots" value={summary.legendarySlots+' / '+summary.knownSlots}/>
      <Metric label="Legendary levels" value={fmt(summary.legendaryLevels)}/>
      <div className="squad-menu">
        <button className="squad-more" disabled={busy||editing} aria-label={name+' options'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>•••</button>
        {menu&&<div className="squad-options">
          {!archived&&<button onClick={()=>show('edit')}>Edit squad</button>}
          <button onClick={()=>show('notes')}>Notes</button>
          <button onClick={()=>show('benchmark')}>{archived?'View benchmark':'Record benchmark'}</button>
          <button onClick={archiveSquad}>{archived?'Restore squad':'Archive squad'}</button>
        </div>}
      </div>
    </div>
    {message&&<p className="lab-feedback" role="status">{message}</p>}
    {open&&<div className="squad-body">
      {editing&&<form className="lab-actions" id={'edit-'+view.instance.id} onSubmit={e=>{e.preventDefault();if(!busy&&draftName.trim()&&(renameOnly||!initial||draft.length))saveVersion();}}>
        <input className="squad-version-note" aria-label="Squad version note" placeholder="Version note (optional)" value={note} maxLength={1000} onChange={e=>setNote(e.target.value)} disabled={busy}/>
        <button type="button" onClick={()=>{setEditing(false);setMessage('');}} disabled={busy}>Cancel</button>
        <button type="submit" className="lab-primary" disabled={busy||!draftName.trim()||(!renameOnly&&initial&&!draft.length)}>{busy?'Saving…':renameOnly?'Save name':'Save as v'+(initial?1:latest+1)}</button>
      </form>}

    {panel==='benchmark'&&<form className="lab-inline-panel lab-benchmark-form" onSubmit={saveBenchmark}><div><h2>Benchmark · v{view.instance.version??1}</h2><p>{preview?'Save this squad as a version before recording its results.':'Record one or more values for this saved squad.'}</p></div>{Object.entries(benchmarkLabels).map(([key,label])=><label key={key}>{label}<input value={scores[key]} maxLength={40} placeholder={key==='gems_per_hour'?'e.g. 12,500':'e.g. 1.25e560'} onChange={e=>setScores({...scores,[key]:e.target.value})} disabled={busy||preview||archived}/></label>)}<button type="submit" className="lab-primary" disabled={busy||preview||archived}>Save benchmark</button><button type="button" onClick={()=>setPanel(null)}>Close</button></form>}
    {panel==='notes'&&<form className="lab-inline-panel squad-notes" onSubmit={saveNotes}><label>Squad notes<textarea aria-label="Squad notes" rows={4} maxLength={6000} value={notes} onChange={e=>setNotes(e.target.value)} disabled={busy||archived}/></label><div><button type="submit" className="lab-primary" disabled={busy||archived}>Save notes</button><button type="button" onClick={()=>setPanel(null)}>Close</button></div>{(view.instance.recipe.notes.length>0||view.instance.change_note||view.tests.length>0)&&<details><summary>Previous notes and evidence</summary>{view.instance.change_note&&<p>{view.instance.change_note}</p>}{view.instance.recipe.notes.map((n,i)=><p key={i}>{n}</p>)}{view.tests.map(t=><p key={t.id}>{t.measurements.map(m=>`${benchmarkLabels[m.metric]??m.metric}: ${m.value??'Unrecorded'}`).join(' · ')}</p>)}</details>}</form>}
    <div className="lab-cards compact-bench" aria-label="Champion bench seats 1 through 12">{benchSeats(shown.cards).map(({seat,cards})=><section key={seat} onContextMenuCapture={archived?undefined:pickSeat} title={archived?undefined:'Right-click to choose a champion'} className={'lab-seat-slot'+(cards.length?' occupied':' unoccupied')} aria-label={`Seat ${seat}${cards.length?'':', unoccupied'}`}>
      {cards.length>1&&<span className="lab-seat-conflict" title="These choices share a bench seat and cannot be fielded together">Shared seat {seat}</span>}
      {cards.length?cards.map(card=><ChampionCard accountId={view.instance.account_id} key={card.name} seat={seat} card={card} editing={editing} catalog={catalog} disabled={busy} dps={dps} setDps={setDps} onChoose={name=>chooseDraft(card.index,name)} onAddAlternate={name=>editAlternate(card.index,name)} onRemoveAlternate={name=>editAlternate(card.index,name,true)} alternates={alternates&&!editing} onSwap={name=>onSwap(card.index,name)}/>):editing?<ChampionCard seat={seat} card={{name:'',identity:null,state:null,gear:[],level:null,roles:[],options:[]}} editing catalog={catalog} disabled={busy||draft.length>=12} dps={dps} setDps={setDps} onChoose={name=>chooseDraft(null,name)}/>:<div className="lab-empty-seat"><span className="lab-seat-corner">Seat <strong>{seat}</strong></span><span className="lab-empty-seat-mark" aria-hidden="true">—</span><span>Unoccupied</span></div>}
    </section>)}</div>
  </div>}
  </article>;
}
function ChampionCard({accountId,seat,card,editing,catalog,disabled,dps,setDps,onChoose,onAddAlternate,onRemoveAlternate,alternates,onSwap,roster=false}){
  const isDps=!!card.name&&!roster&&(editing?dps===card.name:card.roles.some(r=>r.toLowerCase()==='dps'));
  if(!editing){
    const otherChoices=roster?[]:card.options.filter(name=>name!==card.name);
    const count=otherChoices.length;
    const altLabel=count+' alternate'+(count===1?'':'s');
    const role=isDps?'DPS':card.roles.join(' / ')||(roster?'':'Core');
    return <article className={'bench-card'+(isDps?' is-dps':'')}>
      <RosterPortrait accountId={accountId} identity={card.identity} state={card.state} className="bench-pick">
        <span className="bench-label"><strong>{card.name}</strong>{role&&role!=='Core'&&!isDps&&<span>{role}</span>}</span>
        <span className="bench-number">Seat <strong>{seat}</strong>
          {count>0&&<span className="bench-alt-count" title={altLabel} aria-label={altLabel}>+{count}</span>}
        </span>
        <span className="bench-level">{isDps&&<span className="bench-dps">DPS · </span>}{card.state?.owned===false?'Not owned':card.level==null?'No gear':'iLvl '+fmt(Math.ceil(card.level))}</span>
      </RosterPortrait>
      {alternates&&count>0&&<div className="bench-alternates">{otherChoices.map(name=><button type="button" key={name} aria-label={`Swap ${card.name} for ${name}`} onClick={()=>onSwap(name)}>{name}</button>)}</div>}
    </article>;
  }
  const seatChampions=catalog.filter(c=>c.seat===seat);
  const availableAlternates=seatChampions.filter(c=>!card.options.includes(c.name));
  const alternatesInUse=card.options.slice(1);
  return <article className={'bench-card bench-editor'+(isDps?' is-dps':'')}>
    <span className="bench-number">Seat <strong>{seat}</strong></span>
    {card.identity?<RosterPortrait accountId={accountId} identity={card.identity} state={card.state}/>:<div className="bench-placeholder" aria-hidden="true">+</div>}
    <select className="bench-primary" aria-label={'Champion in seat '+seat} value={card.name} disabled={disabled} onChange={e=>onChoose(e.target.value)}>
      <option value="">Unoccupied</option>
      {seatChampions.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}
    </select>
    <button className="bench-role" type="button" aria-pressed={isDps} disabled={disabled||!card.name} onClick={()=>setDps(isDps?'':card.name)}>
      {isDps?'Primary DPS':'Core'}
    </button>
    <select aria-label={'Add alternate for '+(card.name||'seat '+seat)} value=""
      disabled={disabled||!card.name||(!availableAlternates.length&&!alternatesInUse.length)}
      onChange={e=>{
        const name=e.target.value;
        if(alternatesInUse.includes(name))onRemoveAlternate(name);
        else if(name)onAddAlternate(name);
      }}>
      <option value="">Add Alt{alternatesInUse.length?' ('+alternatesInUse.length+')':''}</option>
      {card.options.length<30&&availableAlternates.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}
      {alternatesInUse.length>0&&<optgroup label="Remove alternate">
        {alternatesInUse.map(name=><option key={name} value={name}>{name}</option>)}
      </optgroup>}
    </select>
  </article>;
}
