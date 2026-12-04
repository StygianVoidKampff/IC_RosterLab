import React,{useEffect,useState} from 'react';
import {eventJournalRows} from '../dist/event-journal.mjs';
const stamp=value=>value?new Date(value).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not captured';
const level=state=>state?.owned===false?'Not owned':state?.average_item_level==null?'—':Math.ceil(state.average_item_level).toLocaleString();
export function EventJournal({accountId,event,beforeCapture,onStatus}){
  const [open,setOpen]=useState(false),[journal,setJournal]=useState(null),[sources,setSources]=useState([]),[sourceId,setSourceId]=useState(''),[afterId,setAfterId]=useState(''),[eventOnly,setEventOnly]=useState(true),[changedOnly,setChangedOnly]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function load(){
    setError('');
    try{const r=await fetch('/api/local/event-journal?'+new URLSearchParams({account_id:accountId,event_id:event.id})),value=await r.json();if(!r.ok)throw Error(value.error);setJournal(value.journal);setSources(value.sources);onStatus?.(!!value.journal.baseline);}
    catch(e){setError(e.message);}
  }
  useEffect(()=>{
    void load();
    const refresh=()=>void load();
    const visible=()=>{if(!document.hidden)refresh();};
    const stored=e=>{if(e.key==='ic-roster-lab.roster-updated')refresh();};
    document.addEventListener('roster:daily-refreshed',refresh);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('storage',stored);
    return ()=>{document.removeEventListener('roster:daily-refreshed',refresh);document.removeEventListener('visibilitychange',visible);window.removeEventListener('storage',stored);};
  },[]);
  async function capture(kind){
    setBusy(true);setError('');
    try{
      await beforeCapture();
      const r=await fetch('/api/local/event-journal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,event_id:event.id,expected_revision:journal.revision,kind,...(kind==='baseline'&&sourceId?{snapshot_id:sourceId}:{})})}),value=await r.json();
      if(!r.ok)throw Error(value.error);
      setJournal(value.journal);setSources(value.sources);onStatus?.(!!value.journal.baseline);setAfterId('');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const after=journal?.after.find(c=>c.id===afterId)??journal?.after.at(-1),last=journal?.after.at(-1)??journal?.baseline;
  const rows=eventJournalRows(journal,after,{eventOnly,changedOnly});
  return <details className="event-development-journal" onToggle={e=>setOpen(e.currentTarget.open)}><summary title="Captures preserve the full roster and picks at that moment. Gains include all development between syncs, not only event rewards. Average iLvl is rounded up.">Event journal {journal&&<span className={'event-baseline-status '+(journal.baseline?'saved':'missing')} role="img" aria-label={journal.baseline?'Event baseline saved':'Event baseline missing'} title={journal.baseline?'Journal baseline saved':'No journal baseline captured'}>{journal.baseline?'\u2713':'\u26A0'}</span>}</summary>{open&&<div className="event-journal-content">
    {error&&<p role="alert">{error}</p>}
    {!journal?<button type="button" onClick={load}>Load journal</button>:<>
      <div className="event-journal-actions">
        {!journal.baseline&&<><select aria-label="Baseline roster sync" value={sourceId} disabled={busy} onChange={e=>setSourceId(e.target.value)}><option value="">Latest saved sync · {stamp(sources[0]?.synced_at)}</option>{sources.map(s=><option key={s.id} value={s.id}>{stamp(s.synced_at)}</option>)}</select><button type="button" disabled={busy||!sources.length} onClick={()=>capture('baseline')}>Capture baseline</button></>}
        {journal.baseline&&<>
          <button type="button" title={'Capture the latest saved roster sync: '+stamp(sources[0]?.synced_at)} disabled={busy||!sources.length||sources[0]?.id===last.snapshot_id} onClick={()=>capture('after')}>Capture after</button>
          <span className="event-journal-baseline-date">Baseline roster: <time dateTime={journal.baseline.roster_synced_at}>{stamp(journal.baseline.roster_synced_at)}</time></span>
          <small title="When the baseline and its event picks were saved. The baseline roster date shows when the gear data was synced.">Picks recorded: <time dateTime={journal.baseline.captured_at}>{stamp(journal.baseline.captured_at)}</time></small>
          {!!journal.after.length&&<select aria-label="Compare after capture" value={after?.id??''} onChange={e=>setAfterId(e.target.value)}>{[...journal.after].reverse().map(c=><option key={c.id} value={c.id}>{stamp(c.roster_synced_at)}</option>)}</select>}
          <label><input type="checkbox" checked={eventOnly} onChange={e=>setEventOnly(e.target.checked)}/>Event champions only</label>
          <label><input type="checkbox" checked={changedOnly} onChange={e=>setChangedOnly(e.target.checked)}/>Changed only</label>
        </>}
      </div>
      {!journal.baseline?<p className="event-journal-note">Choose a saved pre-event sync if available. A capture uses its actual sync date; the baseline cannot be overwritten.</p>:<>
        {!after&&<p className="event-journal-note">Sync your roster after development, then capture after. All captures include the saved event picks.</p>}
        <div className="event-journal-table-wrap"><table className="event-journal-table"><thead><tr><th>Champion</th><th>Pick at baseline</th><th>Pick after</th><th>Baseline iLvl</th><th>After iLvl</th><th>Change</th></tr></thead><tbody>{rows.map(row=><tr key={row.key}><th scope="row">{row.name}</th><td>{row.beforePick}</td><td>{row.afterPick??'—'}</td><td>{level(row.before)}</td><td>{after?level(row.after):'—'}</td><td className={row.delta>0||row.newlyOwned?'journal-gain':undefined}>{row.newlyOwned?'New unlock':row.delta===null?'—':(row.delta>0?'+':'')+row.delta}</td></tr>)}</tbody></table>{!rows.length&&<p>No champions match these filters.</p>}</div>
      </>}
    </>}
  </div>}</details>;
}
