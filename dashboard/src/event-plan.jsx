import {Calculator,ScryingPool} from './scrying.jsx';
import {latestSnapshot} from '../dist/domain.mjs';
import {portraitCatalog,portraitPlan} from './roster-portrait.jsx';
import {ByteGlowButton} from './byteglow-button.jsx';
import {gearPreview,promotionOrder} from './gear-preview.mjs';
import {EventPickPortrait,useGearDetails} from './gear-portrait.jsx';
import {SUPPORTER_FLEX_TOOLTIP} from '../dist/event-mechanics.mjs';
import {useSpoilers} from './use-spoilers.jsx';
import {EventJournal} from './event-journal.jsx';
import {journalProgress,eventPickLevels} from '../dist/event-journal.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

import {VariantCandidates} from './variant-eligibility.jsx';
import {EligibilityCrosswalk} from './eligibility-crosswalk.jsx';
import {defaultEventId} from '../dist/event-planner.mjs';
import {EVENT_MARKINGS,eventChampionKey,eventEdition,compareEventSquads,sortEventPicks,markEventChampion,eventPlanSlots,isEventPick,eventMarkingLabel} from '../dist/event-plan.mjs';

async function jsonRequest(url,options){
  const response=await fetch(url,options),body=await response.json();
  if(!response.ok)throw Object.assign(Error(body.error??'Could not load the event plan.'),{status:response.status});
  return body;
}
export function EventPlan({partyContainer,parties,data,accountId,workspaceContainer,active,onOpenEvents,onInspectChampion,generalRequest}){
  const [library,setLibrary]=useState(null),[reference,setReference]=useState(null),[edition,setEdition]=useState(''),[error,setError]=useState('');
  const spoilers=useSpoilers();
  const [journalStatus,setJournalStatus]=useState(null);
  const lifecycleControl=useRef(null);
  const visibleReference=(reference?.champions??[]).filter(c=>spoilers||!c.spoiler);
  const [lookup,setLookup]=useState('');
  portraitCatalog.usePublish({
    accountId,byId:new Map(visibleReference.map(c=>[c.id,c])),inspect:onInspectChampion,
    eligibility:c=>{setLookup(c.name);setWorkspaceView('eligibility');onOpenEvents();}
  });
  const [championsByEdition,setChampionsByEdition]=useState({});
  const [rates,setRates]=useState({});
  useEffect(()=>{
    const reset=()=>setRates({});
    window.addEventListener('lab-telemetry',reset);
    return ()=>window.removeEventListener('lab-telemetry',reset);
  },[]);
  const [observations,setObservations]=useState({});
  const [workspaceView,setWorkspaceView]=useState('eligibility');
  useEffect(()=>{setWorkspaceView('eligibility');setLookup('');},[generalRequest]);
  const [expanded,setExpanded]=useState(()=>{try{return localStorage.getItem('ic-roster-lab.event-plan.expanded')==='true';}catch{return false;}});
  function togglePanel(){setExpanded(value=>{try{localStorage.setItem('ic-roster-lab.event-plan.expanded',String(!value));}catch{}return !value;});}
  function expandPanel(){setExpanded(true);try{localStorage.setItem('ic-roster-lab.event-plan.expanded','true');}catch{}}
  useEffect(()=>{if(active)expandPanel();},[active]);
  useEffect(()=>{
    let active=true;
    Promise.allSettled([jsonRequest('/api/local/event-library'),jsonRequest('/api/local/champion-reference')]).then(([events,champions])=>{
      if(!active)return;
      setLibrary(events.status==='fulfilled'?events.value:{events:[]});
      if(champions.status==='fulfilled')setReference(champions.value);
      const failed=[events,champions].find(result=>result.status==='rejected');if(failed)setError(failed.reason.message);
    });
    const updated=e=>setLibrary(e.detail);document.addEventListener('roster:events-updated',updated);
    const refreshed=()=>jsonRequest('/api/local/champion-reference').then(value=>{if(active)setReference(value);}).catch(()=>{});
    document.addEventListener('roster:daily-refreshed',refreshed);
    return ()=>{active=false;document.removeEventListener('roster:events-updated',updated);document.removeEventListener('roster:daily-refreshed',refreshed);};
  },[]);
  useEffect(()=>{
    const inspect=e=>{
      const event=library?.events.find(event=>event.id===e.detail.eventId);
      const champion=event?.champions.find(champion=>champion.name===e.detail.championName);
      if(!champion)return;
      setEdition(eventEdition(event));
      setChampionsByEdition(previous=>({...previous,[eventEdition(event)]:eventChampionKey(champion)}));
    };
    document.addEventListener('roster:event-champion-request',inspect);
    return ()=>document.removeEventListener('roster:event-champion-request',inspect);
  },[library]);
  const events=(library?.events??[]).filter(e=>spoilers||!e.isSpoiler);
  const event=events.find(e=>eventEdition(e)===edition)??events.find(e=>e.id===defaultEventId(events))??events[0];
  const journalKey=event?`${accountId}/${eventEdition(event)}`:null;
  const baselineState=journalStatus?.key===journalKey?(journalStatus.has_ended?'ended':journalStatus.has_baseline?'saved':'missing'):'loading';
  const journalLabel={ended:'Event journal ended',saved:'Event baseline saved',missing:'Event baseline missing'}[baselineState];
  const journalTooltip=[journalLabel,journalStatus?.key===journalKey&&journalStatus.baseline_synced_at?`Baseline roster: ${new Date(journalStatus.baseline_synced_at).toLocaleString()}`:null,journalStatus?.key===journalKey&&journalStatus.end_synced_at?`Final roster: ${new Date(journalStatus.end_synced_at).toLocaleString()}`:null].filter(Boolean).join('\n');
  useEffect(()=>{
    if(!event)return;
    let active=true;
    const refresh=()=>jsonRequest('/api/local/event-journal?'+new URLSearchParams({account_id:accountId,event_id:event.id})).then(value=>{if(active)setJournalStatus({key:journalKey,...journalProgress(value.journal),journal:value.journal});}).catch(()=>{});
    const visible=()=>{if(!document.hidden)void refresh();};
    const stored=e=>{if(e.key==='ic-roster-lab.roster-updated')void refresh();};
    void refresh();
    document.addEventListener('roster:daily-refreshed',refresh);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('storage',stored);
    return ()=>{active=false;document.removeEventListener('roster:daily-refreshed',refresh);document.removeEventListener('visibilitychange',visible);window.removeEventListener('storage',stored);};
  },[accountId,event?.id]);
  const selectedEventChampion=event?.champions.find(c=>eventChampionKey(c)===championsByEdition[eventEdition(event)])??event?.champions[0];
  useEffect(()=>{if(event&&selectedEventChampion)document.dispatchEvent(new CustomEvent('roster:event-selected',{detail:{eventId:event.id,championName:selectedEventChampion.name,spoilers}}));},[event?.id,selectedEventChampion?.name,spoilers]);
  useEffect(()=>{
    if(!active||workspaceView!=='eligibility'||!event?.champions.length)return;
    const cycle=keyboard=>{
      if(keyboard.defaultPrevented||keyboard.altKey||keyboard.ctrlKey||keyboard.metaKey||keyboard.shiftKey)return;
      if(keyboard.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],dialog,[popover]:popover-open')||document.querySelector('dialog[open]'))return;
      if(keyboard.key!=='ArrowUp'&&keyboard.key!=='ArrowDown')return;
      keyboard.preventDefault();
      const index=event.champions.indexOf(selectedEventChampion),step=keyboard.key==='ArrowDown'?1:-1;
      const champion=event.champions[(index+step+event.champions.length)%event.champions.length];
      setChampionsByEdition(previous=>({...previous,[eventEdition(event)]:eventChampionKey(champion)}));
    };
    document.addEventListener('keydown',cycle);
    return ()=>document.removeEventListener('keydown',cycle);
  },[active,event,selectedEventChampion,workspaceView]);
  return <>
    <section className="shared-event-context event-plan-accordion" data-expanded={expanded} aria-label="Shared event planning">
    <div className="event-plan-control" id="event-plan-accordion-fields">
      <button type="button" className="event-plan-collapse" aria-label={expanded?'Collapse event plan':'Expand event plan'} aria-expanded={expanded} onClick={togglePanel} aria-controls="event-plan-event-choice event-plan-accordion-picks" title={expanded?'Collapse event planning. Click a champion to inspect; right-click to change their event status.':'Open event planning to choose an event and organize champion picks. Click a champion to inspect; right-click to change their event status.'}><span className="brand-icon brand-icon-event-selection" aria-hidden="true"/>{baselineState!=='loading'&&<span className={'event-baseline-status '+baselineState} role="img" aria-label={journalLabel} title={journalTooltip}>{baselineState==='missing'?'\u26A0':'\u2713'}</span>}</button>
      {!expanded&&<span className="event-plan-control-label">{event?.name??'Choose event'}</span>}
      {expanded&&<select autoFocus id="event-plan-event-choice" aria-label="Event to plan" value={event?eventEdition(event):''} onChange={e=>setEdition(e.target.value)}>{events.map(e=><option key={e.id} value={eventEdition(e)}>{e.name} · {e.start.slice(0,4)}{e.isSpoiler?' · Preview':''}</option>)}</select>}
      {expanded&&<div className="event-lifecycle-control" ref={lifecycleControl}/>}
    </div>
    {error&&<p className="event-plan-error" role="alert">{error}</p>}
    {document.getElementById('lab-calculator')&&createPortal(<Calculator key={accountId} data={data} accountId={accountId} snapshot={latestSnapshot(data,accountId)} rate={rates[accountId]} edition={event?eventEdition(event):null} selected={selectedEventChampion} events={event?.champions??[]}/>,document.getElementById('lab-calculator'))}
    {parties&&partyContainer&&createPortal(<ScryingPool onRate={value=>setRates(r=>({...r,[accountId]:value}))} key={accountId} data={data} feeds={observations[accountId]??{}}
        onFeed={(index,feed)=>setObservations(old=>({...old,[accountId]:{...old[accountId],[index]:feed}}))}
        account={data.accounts.find(a=>a.id===accountId)} snapshot={latestSnapshot(data,accountId)}
        edition={event?eventEdition(event):null} champions={event?.champions??[]} reference={visibleReference}
        selected={selectedEventChampion} identify={findIdentity} onChoose={c=>setChampionsByEdition(old=>({...old,[eventEdition(event)]:eventChampionKey(c)}))}/>
    ,partyContainer)}
    {active&&workspaceContainer&&reference&&workspaceView==='eligibility'&&createPortal(<section className="general-eligibility-workspace"><EligibilityViews value={workspaceView} onChange={setWorkspaceView}/><EligibilityCrosswalk key={accountId+lookup} initialQuery={lookup} data={data} accountId={accountId} champions={visibleReference} event={event} eventChampion={selectedEventChampion} onChooseContext={expandPanel} onChooseChampion={key=>setChampionsByEdition(previous=>({...previous,[eventEdition(event)]:key}))}/></section>,workspaceContainer)}
    {!library||!reference?<p>Loading event plans…</p>:!event?<p>No saved events. Use Settings to sync events.</p>:<PlanLoader lifecycleControl={lifecycleControl} key={`${accountId}/${eventEdition(event)}`} data={data} accountId={accountId} event={event} reference={visibleReference} includeSpoilers={spoilers} workspaceContainer={workspaceContainer} active={active} workspaceView={workspaceView} onWorkspaceView={setWorkspaceView} onOpenEvents={()=>{setLookup('');onOpenEvents();}} onInspectChampion={onInspectChampion} expanded={expanded} onExpand={expandPanel} journal={journalStatus?.key===journalKey?journalStatus.journal:null} onJournalStatus={(status,journal)=>setJournalStatus({key:journalKey,...status,journal})} selectedKey={championsByEdition[eventEdition(event)]??eventChampionKey(event.champions[0])} onSelectChampion={key=>setChampionsByEdition(previous=>({...previous,[eventEdition(event)]:key}))}/>}
  </section></>;
}
function EligibilityViews({value,onChange}){
  return <nav className="eligibility-view-switch" aria-label="Eligibility views">
    <button type="button" aria-pressed={value==='eligibility'} onClick={()=>onChange('eligibility')}>General eligibility</button>
    <button type="button" aria-pressed={value==='squads'} onClick={()=>onChange('squads')}>Event Picks</button>
  </nav>;
}

function PlanLoader(props){
  const [plan,setPlan]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{let active=true;setError('');jsonRequest('/api/local/event-plans?'+new URLSearchParams({account_id:props.accountId,event_id:props.event.id})).then(value=>{if(active)setPlan(value);}).catch(e=>{if(active)setError(e.message);});return ()=>{active=false;};},[attempt]);
  if(error)return <div role="alert">{error} <button onClick={()=>setAttempt(attempt+1)}>Retry</button></div>;
  return plan?<PlanEditor key={`${props.accountId}/${plan.edition}/${attempt}`} {...props} initialPlan={plan} onReload={()=>{setPlan(null);setAttempt(attempt+1);}}/>:<p>Loading saved decisions…</p>;
}
function PlanEditor({journal,data,accountId,event,reference,initialPlan,onReload,workspaceContainer,active,onOpenEvents,onInspectChampion,includeSpoilers,selectedKey,onSelectChampion,expanded,onExpand,workspaceView,onWorkspaceView,onJournalStatus,lifecycleControl}){
  const draftKey=`ic-roster-lab.event-plan/${accountId}/${initialPlan.edition}`;
  const selected=selectedKey,setSelected=onSelectChampion;
  const [promote,setPromote]=useState(false);
  const [inspection,setInspection]=useState(null);
  const [decisions,setDecisions]=useState(initialPlan.decisions),[saveState,setSaveState]=useState('Saved'),[saveError,setSaveError]=useState(''),[conflict,setConflict]=useState(false);
  const pending=useRef(null),revision=useRef(initialPlan.revision),saving=useRef(false),timer=useRef(null),halt=useRef(false),alive=useRef(true);
  function backup(value){try{localStorage.setItem(draftKey,JSON.stringify({revision:revision.current,decisions:value}));}catch{/* Server save remains available. */}}
  function edit(value){pending.current=value;setDecisions(value);backup(value);setSaveState('Unsaved');clearTimeout(timer.current);timer.current=setTimeout(()=>void flush(),400);}
  async function flush(){
    if(saving.current||halt.current||!pending.current)return;
    const sent=pending.current;saving.current=true;if(alive.current){setSaveState('Saving…');setSaveError('');}
    let success=false;
    try{
      const saved=await jsonRequest('/api/local/event-plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,event_id:event.id,expected_revision:revision.current,decisions:sent})});
      revision.current=saved.revision;success=true;
      if(pending.current===sent){pending.current=null;try{localStorage.removeItem(draftKey);}catch{}if(alive.current)setSaveState('Saved');}
      else backup(pending.current);
    }catch(e){halt.current=true;if(alive.current){setSaveError(e.message);setSaveState('Not saved');setConflict(e.status===409);}}
    finally{saving.current=false;if(success&&pending.current)void flush();}
  }
  useEffect(()=>{
    alive.current=true;
    try{
      const draft=JSON.parse(localStorage.getItem(draftKey));
      if(draft?.decisions&&typeof draft.decisions==='object'){
        pending.current=draft.decisions;setDecisions(draft.decisions);
        if(draft.revision===initialPlan.revision){setSaveState('Restoring draft…');void flush();}
        else{halt.current=true;setConflict(true);setSaveState('Not saved');setSaveError('A local draft differs from the saved plan. Your draft is retained; reload the saved plan to discard it.');}
      }
    }catch{}
    const leaving=e=>{if(pending.current){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',leaving);
    return ()=>{alive.current=false;clearTimeout(timer.current);window.removeEventListener('beforeunload',leaving);void flush();};
  },[]);
  const champion=event.champions.find(c=>eventChampionKey(c)===selected)??event.champions[0],key=eventChampionKey(champion);
  const orderedChampions=sortEventPicks(event.champions,decisions);
  useEffect(()=>{
    if(!active||workspaceView!=='squads'||!orderedChampions.length)return;
    const cycle=keyboard=>{
      if(keyboard.defaultPrevented||keyboard.altKey||keyboard.ctrlKey||keyboard.metaKey||keyboard.shiftKey)return;
      if(keyboard.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],dialog,[popover]:popover-open')||document.querySelector('dialog[open]'))return;
      if(keyboard.key!=='ArrowUp'&&keyboard.key!=='ArrowDown')return;
      keyboard.preventDefault();
      const index=orderedChampions.findIndex(c=>eventChampionKey(c)===selected),step=keyboard.key==='ArrowDown'?1:-1;
      setSelected(eventChampionKey(orderedChampions[(index+step+orderedChampions.length)%orderedChampions.length]));
    };
    document.addEventListener('keydown',cycle);
    return ()=>document.removeEventListener('keydown',cycle);
  },[active,workspaceView,orderedChampions,selected]);
  const decision=decisions[key]??{marking:'Unplanned',note:'',variants:{}};
  const inspect=number=>setInspection(previous=>previous?.number===number?null:{number});
  const comparison=compareEventSquads(data,accountId,champion,reference,decision);
  const account=data.accounts.find(a=>a.id===accountId);
  const pickLevels=eventPickLevels(data,accountId,event,journal);
  function mark(championKey,marking){
    edit(markEventChampion(decisions,championKey,marking));
  }
  function chooseSquad(number,id){const next={...decision,variants:{...decision.variants}};if(next.variants[number]?.formation_instance_id===id)delete next.variants[number];else next.variants[number]={formation_instance_id:id,snapshot_id:comparison.snapshot?.id??null};edit({...decisions,[key]:next});}
  const states=new Map(comparison.snapshot?.champions.map(c=>[c.id,c]));
  const slots=eventPlanSlots(event,decisions);
  function portraitActions(c,id,fixed){
    const championKey=eventChampionKey(c);
    return close=>{
      function jump(destination){
        close();
        setSelected(championKey);
        setInspection(null);
        if(destination==='eligibility'){
          onWorkspaceView('eligibility');
          onOpenEvents();
        }else onInspectChampion(c,true);
      }
      return <div className="gear-actions">
        {fixed?<span>New champion (fixed)</span>:<label>Event pick
          <select aria-label={`Event status for ${c.name}`} value={decisions[championKey]?.marking??'Unplanned'}
            onChange={e=>{mark(championKey,e.target.value);close();}}>
            {EVENT_MARKINGS.map(value=><option key={value} value={value} disabled={slots[0].fixed&&value==='New Champ'}>{eventMarkingLabel(value)}</option>)}
          </select>
        </label>}
        <div className="gear-navigation">
          <button type="button" onClick={()=>jump('champions')}>View Champion</button>
          <button type="button" onClick={()=>jump('eligibility')}>Eligibility</button>
          <ByteGlowButton id={id}/>
        </div>
      </div>;
    };
  }
  function selectChampion(c,reveal=true){
    if(reveal)document.dispatchEvent(new CustomEvent('roster:requirements-context',{detail:{mode:'event-plan'}}));
    setSelected(eventChampionKey(c));
    setInspection(null);
    onInspectChampion?.(c,false,reveal);
  }
  const entries=new Map(),byKey=new Map();
  for(const c of event.champions){
    const ck=eventChampionKey(c),fixed=slots[0].fixed&&slots[0].key===ck;
    const identity=findIdentity(reference,c);
    const id=identity?.id??data.champions.find(item=>eventChampionKey(item)===ck)?.id;
    const entry={identity,preview:gearPreview(states.get(id),identity),select:()=>selectChampion(c,false),
      selected:key===ck,editable:!fixed,actions:portraitActions(c,id,fixed),levels:pickLevels.get(ck)};
    byKey.set(ck,entry);
    if(id)entries.set(id,entry);
  }
  portraitPlan.usePublish({accountId,entries});
  const slottedKeys=new Set(slots.filter(slot=>slot.champion).map(slot=>slot.key));
  const availableChampions=orderedChampions.filter(c=>!slottedKeys.has(eventChampionKey(c)));
  return <>
    {saveError&&<div className="event-plan-error" role="alert">{saveError}{!conflict&&<button onClick={()=>{halt.current=false;void flush();}}>Retry save</button>}<button onClick={()=>{if(window.confirm('Discard the unsaved local draft and load the saved plan?')){pending.current=null;try{localStorage.removeItem(draftKey);}catch{}onReload();}}}>Reload saved plan</button></div>}
    {expanded&&<div className="event-plan-candidates" role="region" aria-label="Event champions">
      <label className="gear-order"><input type="checkbox" checked={promote} onChange={e=>setPromote(e.target.checked)}/> Closest to full Epic</label>
      {(promote?[{label:'By upgrades needed'}]:[
      {label:'Candidates',statuses:['Candidate Pick']},
      {label:'Future',statuses:['Future']},
      {label:'Unplanned / Meh',statuses:['Unplanned','Meh']},
      {label:'Parked',statuses:['Parked']},
      {label:'Other',statuses:['New Champ','Slot 1','Slot 2','Slot 3','Slot 4','Flex Slot','Platinum Buy']}
    ]).map(group=>{const members=promote?
      [...availableChampions].sort((a,b)=>promotionOrder(byKey.get(eventChampionKey(a)).preview)-promotionOrder(byKey.get(eventChampionKey(b)).preview)):
      availableChampions.filter(c=>group.statuses.includes(decisions[eventChampionKey(c)]?.marking??'Unplanned'));return members.length?<section key={group.label} className="event-candidate-group" aria-label={group.label}><h3>{group.label}</h3><div className="event-candidate-group-cards">{members.map(c=><EventCandidate actions={byKey.get(eventChampionKey(c)).actions} promote={promote} preview={byKey.get(eventChampionKey(c)).preview} key={eventChampionKey(c)} champion={c} identity={byKey.get(eventChampionKey(c)).identity} marking={decisions[eventChampionKey(c)]?.marking??'Unplanned'} selected={key===eventChampionKey(c)} onSelect={()=>selectChampion(c)} onMark={value=>mark(eventChampionKey(c),value)}/>)}</div></section>:null;})}</div>}
    <div id="event-plan-accordion-picks" className="event-plan-collapsed-picks" aria-label="Planned event picks">{slots.map(slot=><EventPickSlot actions={byKey.get(slot.key)?.actions} preview={byKey.get(slot.key)?.preview} key={slot.key??slot.number} slot={slot} levels={pickLevels.get(slot.key)} reference={reference} champions={event.champions} selected={selected} onSelect={()=>selectChampion(slot.champion)} onAssign={value=>{if(value){mark(value,slot.marking);setSelected(value);setInspection(null);}else if(slot.key)mark(slot.key,'Unplanned');}}/>)}</div>
    {expanded&&<EventJournal controlRef={lifecycleControl} accountId={accountId} accountLabel={account?.label} event={event} onStatus={onJournalStatus} beforeCapture={async()=>{clearTimeout(timer.current);await flush();if(pending.current||saving.current||halt.current)throw Error('Wait for your event picks to finish saving, then capture again.');}}/>}
    {active&&workspaceContainer&&workspaceView==='squads'&&createPortal(<section className="event-plan-workspace" aria-label="Event squad comparison"><EligibilityViews value={workspaceView} onChange={onWorkspaceView}/><div className="event-plan-desk"><div className="event-plan-detail"><header><div><h2>{comparison.main?.name??champion.name}</h2><span>Seat {comparison.main?.seat??champion.seat??'?'} · {comparison.state?.owned?'Owned':'Not owned'}{event.isSpoiler?' · Preview':''}</span></div></header>

      <div className="event-plan-legend"><span><i className="pass"/>Eligible</span><span><i className="review"/>Unsure</span><span><i className="blocked"/>Blocked</span><span>Choose a squad for each variant</span></div>
      {comparison.formations.length?<table className="event-plan-matrix"><thead><tr><th>Saved squad</th>{comparison.variants.map(v=><th key={v.number}><button aria-expanded={inspection?.number===v.number} onClick={()=>inspect(v.number)} title={v.name}>V{v.number} details</button></th>)}</tr></thead><tbody>{comparison.formations.map(f=><tr key={f.id}><td>{f.name}<small>v{f.version??1}{comparison.formations.some(other=>other.name===f.name&&(other.version??1)>(f.version??1))?' · Pinned older version':''}</small></td>{comparison.variants.map(v=>{
        const s=v.squads.find(s=>s.id===f.id),pin=decision.variants[v.number],chosen=pin?.formation_instance_id===f.id;
        return <td key={v.number}><button type="button" className="event-plan-score" aria-label={`V${v.number}: ${f.name} v${f.version??1}, ${s.percent??0}% eligible${s.needsMain?', event champion must be added':''}`} aria-pressed={chosen} onClick={()=>chooseSquad(v.number,f.id)} title={`${s.pass} eligible · ${s.review} unsure · ${s.blocked} blocked${s.needsMain?`\n${s.mainOwned?'Add':'Unlock and add'} ${champion.name}; adjust seat ${comparison.main?.seat??champion.seat??'?'}.`:''}${s.notes.length?'\n'+s.notes.join('\n'):''}`}><strong>{chosen?'✓ ':''}{s.percent===null?'—':`${s.percent}%`}</strong><span className="event-plan-meter" aria-hidden="true">{['pass','review','blocked'].map(status=><i key={status} className={status} style={{width:`${s.total?100*s[status]/s.total:0}%`}}/>)}</span>{s.needsMain&&<small>+ event champ</small>}{chosen&&pin.snapshot_id!==comparison.snapshot?.id&&<small>Roster rechecked</small>}</button></td>;
      })}</tr>)}</tbody></table>:<p className="event-plan-empty">No saved squads on {account?.label} yet. You can still mark all your event picks here.</p>}
      {!comparison.formations.length&&<div className="event-candidate-counts">{comparison.variants.map(v=><button key={v.number} type="button" aria-expanded={inspection?.number===v.number} onClick={()=>inspect(v.number)}>V{v.number} details</button>)}</div>}
      {inspection&&<section className="event-candidate-inspector" aria-label="Variant champion details"><header><h3>V{inspection.number} ? {comparison.variants.find(v=>v.number===inspection.number)?.name}</h3><button type="button" onClick={()=>setInspection(null)}>Close details</button></header><VariantCandidates key={`${key}/${inspection.number}`} data={data} accountId={accountId} champions={reference} eventChampion={champion.name} variant={champion.variants?.find(v=>v.number===inspection.number)} formationId={decision.variants[inspection.number]?.formation_instance_id}/></section>}
      <label className="event-plan-note">Planning note<textarea rows={2} maxLength={1000} placeholder="Why this pick? What do you want to develop?" value={decision.note} onChange={e=>edit({...decisions,[key]:{...decision,note:e.target.value}})}/></label>

    </div></div></section>,workspaceContainer)}
  </>;
}

function findIdentity(champions,eventChampion){
  const key=eventChampionKey(eventChampion);
  return champions.find(c=>eventChampionKey(c)===key||eventChampionKey({name:c.fullName})===key||eventChampionKey({name:c.shortName})===key);
}

function PlatinumIcon(){return <svg className="event-platinum-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 21 6.5v11L12 22.5 3 17.5v-11Z" fill="#b4e8f2" stroke="#5388b5" strokeWidth="1.5"/><path d="m12 5 6 3.5v7L12 19l-6-3.5v-7Z" fill="#7cc8e2" stroke="#e0f9fc"/><circle cx="12" cy="12" r="3" fill="#e0f9fc" stroke="#5388b5"/></svg>;}

function EventPickSlot({actions,preview,slot,levels,reference,champions,selected,onSelect,onAssign}){
  const [editing,setEditing]=useState(false),picker=useRef(null),button=useRef(null);
  const identity=slot.champion?findIdentity(reference,slot.champion):null,name=identity?.name??slot.champion?.name;
  const hint=slot.kind==='flex'?SUPPORTER_FLEX_TOOLTIP:slot.kind==='platinum'?'Optional Platinum Buy pick':slot.kind==='new'?'Default new champion included with this event':'Free event pick';
  const gear=useGearDetails(button,preview,name,actions,identity?.ranking,levels,hint+(slot.fixed?'':' / Right-click to change champion'));
  function choose(e){e.preventDefault();if(slot.fixed)return;setEditing(true);picker.current.focus();try{picker.current.showPicker?.();}catch{ /* Keep a visible select when native opening is unavailable. */ }}
  return <div className="event-pick-slot" data-editing={editing}>
    <button ref={button} type="button" className="event-pick-chip" data-pick-kind={slot.champion?slot.kind:undefined} aria-pressed={Boolean(slot.key&&slot.key===selected)} aria-label={`Slot ${slot.number}, ${slot.flag}, ${name??'unassigned'}`} title={hint+(slot.fixed?'':' · Right-click to change champion')} {...gear.props} onContextMenu={choose} onKeyDown={e=>{if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey)choose(e);}} onClick={e=>{if(!slot.champion)choose(e);else if(e.detail<2)onSelect();}}>
      <span className="event-pick-number">{slot.number}</span><EventPickPortrait preview={preview} key={identity?.id??slot.number} identity={identity} name={name}/><span className="event-pick-chip-label"><span>{name??'Unassigned'}</span><small className={'event-pick-flag '+slot.kind}>{slot.kind==='platinum'&&<PlatinumIcon/>}{slot.flag}{slot.assignment_count>1?` / ${slot.assignment_count} marked`:''}</small>{slot.champion&&levels&&<small className="event-pick-levels" title={preview?undefined:`Average item level: event baseline to ${levels.final?'final event capture':'latest synced roster'}. Rounded up.${levels.before===null?' No recorded baseline item level.':''}`}><span>{levels.before===null?'\u2014':levels.before.toLocaleString()}</span><span className="event-pick-level-arrow" aria-label="to">{'\u2192'}</span><span>{levels.after===null?'\u2014':levels.after.toLocaleString()}</span></small>}</span>
    </button>
    {gear.content}
    {!slot.fixed&&<select ref={picker} className="event-pick-inline-select" aria-label={`Choose champion for slot ${slot.number}`} tabIndex={editing?0:-1} value={slot.key??''} onBlur={()=>setEditing(false)} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setEditing(false);button.current.focus();}}} onChange={e=>{onAssign(e.target.value);setEditing(false);button.current.focus();}}><option value="">Unassigned</option>{champions.map(c=><option key={eventChampionKey(c)} value={eventChampionKey(c)}>{findIdentity(reference,c)?.name??c.name}</option>)}</select>}
  </div>;
}
function EventCandidate({actions,preview,promote,champion,identity,marking,selected,onSelect,onMark}){
  const [editing,setEditing]=useState(false),picker=useRef(null),button=useRef(null);
  const gear=useGearDetails(button,preview,identity?.name??champion.name,actions,identity?.ranking);
  function choose(e){e.preventDefault();setEditing(true);picker.current.focus();try{picker.current.showPicker?.();}catch{}}
  return <div className="event-candidate-card" data-editing={editing}>
    <button ref={button} type="button" aria-pressed={selected} title="Right-click to change event status" onClick={e=>{if(e.detail<2)onSelect();}} {...gear.props} onContextMenu={choose} onKeyDown={e=>{if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey)choose(e);}}><EventPickPortrait preview={preview} identity={identity} name={identity?.name??champion.name}/><span>{identity?.name??champion.name}<small>{eventMarkingLabel(marking)}</small>{promote&&<small>{preview?.below==null?'No rarity data':preview.below.length?preview.below.length+' below Epic':'Epic complete'}</small>}</span></button>
    {gear.content}
    <select ref={picker} aria-label={`Event pick for ${champion.name}`} tabIndex={editing?0:-1} value={marking} onBlur={()=>setEditing(false)} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setEditing(false);button.current.focus();}}} onChange={e=>{onMark(e.target.value);setEditing(false);button.current?.focus();}}>{EVENT_MARKINGS.map(value=><option key={value} value={value}>{eventMarkingLabel(value)}</option>)}</select>
  </div>;
}
