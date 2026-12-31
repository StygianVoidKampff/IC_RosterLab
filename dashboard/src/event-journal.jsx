import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {eventJournalRows,journalProgress} from '../dist/event-journal.mjs';
const stamp=value=>value?new Date(value).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not captured';
const level=state=>state?.owned===false?'Not owned':state?.average_item_level==null?'—':Math.ceil(state.average_item_level).toLocaleString();
export function EventJournal({accountId,accountLabel,event,beforeCapture,onStatus,controlRef}){
  const [controlHost,setControlHost]=useState(null),[confirmKind,setConfirmKind]=useState(null),[acknowledged,setAcknowledged]=useState(false);
  const confirmation=useRef(null);
  useLayoutEffect(()=>setControlHost(controlRef?.current??null),[controlRef]);
  useEffect(()=>{if(confirmKind)confirmation.current?.showModal();},[confirmKind]);
  const [open,setOpen]=useState(false),[journal,setJournal]=useState(null),[sources,setSources]=useState([]),[sourceId,setSourceId]=useState(''),[afterId,setAfterId]=useState(''),[eventOnly,setEventOnly]=useState(true),[changedOnly,setChangedOnly]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function load(){
    setError('');
    try{const r=await fetch('/api/local/event-journal?'+new URLSearchParams({account_id:accountId,event_id:event.id})),value=await r.json();if(!r.ok)throw Error(value.error);setJournal(value.journal);setSources(value.sources);onStatus?.(journalProgress(value.journal),value.journal);}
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
    setConfirmKind(null);
    setBusy(true);setError('');
    try{
      await beforeCapture();
      const r=await fetch('/api/local/event-journal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,event_id:event.id,expected_revision:journal.revision,kind,...(kind==='baseline'&&sourceId?{snapshot_id:sourceId}:{})})}),value=await r.json();
      if(!r.ok)throw Error(value.error);
      setJournal(value.journal);setSources(value.sources);onStatus?.(journalProgress(value.journal),value.journal);setAfterId('');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const after=journal?.after.find(c=>c.id===afterId)??journal?.after.at(-1),ended=!!journal?.after.length;
  const currentSource=confirmKind==='baseline'?(sources.find(s=>s.id===sourceId)??sources[0]):sources[0];
  const canEnd=!!sources.length&&sources[0].id!==journal?.baseline?.snapshot_id&&sources[0].synced_at>journal?.baseline?.roster_synced_at;
  const rows=eventJournalRows(journal,after,{eventOnly,changedOnly});
  return <section className="event-journal-section" aria-label="Event journal and actions"><details className="event-development-journal" onToggle={e=>setOpen(e.currentTarget.open)}><summary title="Captures preserve the full roster and picks at that moment. Gains include all development between syncs, not only event rewards. Average iLvl is rounded up.">Event journal</summary>{open&&<div className="event-journal-content">
    {!journal?<button type="button" onClick={load}>Load journal</button>:<>
      <div className="event-journal-actions">
        {journal.baseline&&<>
          {journal.after.length>1&&<select aria-label="Compare after capture" value={after?.id??''} onChange={e=>setAfterId(e.target.value)}>{[...journal.after].reverse().map(c=><option key={c.id} value={c.id}>{stamp(c.roster_synced_at)}</option>)}</select>}
          <label><input type="checkbox" checked={eventOnly} onChange={e=>setEventOnly(e.target.checked)}/>Event champions only</label>
          <label><input type="checkbox" checked={changedOnly} onChange={e=>setChangedOnly(e.target.checked)}/>Changed only</label>
        </>}
      </div>
      {!journal.baseline?<p className="event-journal-note">Start Event to save a baseline before comparing development.</p>:<>
        {!after&&<p className="event-journal-note">Sync your roster after development, then End Event to record the comparison.</p>}
        <div className="event-journal-table-wrap"><table className="event-journal-table"><thead><tr><th>Champion</th><th>iLvl · before → after</th><th>Picks · before → after</th></tr></thead><tbody>{rows.map(row=><tr key={row.key}><th scope="row">{row.name}</th><td className="journal-level-change"><span>{level(row.before)}</span>{after&&<><span className="journal-level-arrow" aria-label="to">→</span><span>{level(row.after)}</span><span className={row.delta>0||row.newlyOwned?'journal-delta journal-gain':'journal-delta'}>{row.newlyOwned?'(New unlock)':row.delta===null?'':`(${row.delta>0?'+':''}${row.delta})`}</span></>}</td><td>{!after||row.beforePick===row.afterPick?row.beforePick:<>{row.beforePick} → {row.afterPick??'—'}</>}</td></tr>)}</tbody></table>{!rows.length&&<p>No champions match these filters.</p>}</div>
      </>}
    </>}
  </div>}</details>
    {error&&<p className="event-plan-error" role="alert">{error}</p>}
    {controlHost&&createPortal(<>
      {!ended&&<button className="event-lifecycle-button" type="button" disabled={busy||!journal||!sources.length||(!!journal.baseline&&!canEnd)} title={!sources.length?'Sync this account first':journal?.baseline&&!canEnd?'Sync your roster before ending the event':journal?.baseline?'Save the final comparison; confirmation required':'Save the starting roster and event picks; confirmation required'} onClick={()=>{setAcknowledged(false);setConfirmKind(journal.baseline?'after':'baseline');}}>{busy?'Saving…':journal?.baseline?'End Event':'Start Event'}</button>}
    </>,controlHost)}
    {confirmKind&&<dialog className="event-capture-dialog" ref={confirmation} onCancel={()=>setConfirmKind(null)} onClose={()=>setConfirmKind(null)} aria-labelledby="event-capture-title">
      <h2 id="event-capture-title">{confirmKind==='baseline'?'Start':'End'} {event.name}?</h2>
      <p>{accountLabel??'This account'} · Roster synced <strong>{stamp(currentSource?.synced_at)}</strong></p>
      {confirmKind==='baseline'?<>
        <p>Save your starting roster and current event picks. This baseline cannot be replaced or cleared.</p>
        {sources.length>1&&<label>Baseline roster sync<select aria-label="Baseline roster sync" value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Latest saved sync</option>{sources.map(s=><option key={s.id} value={s.id}>{stamp(s.synced_at)}</option>)}</select></label>}
      </>:<>
        <p>This saves the final roster and current picks, and ends this account's event journal. You cannot undo this or record another ending. Finish your event development and sync your account first.</p>
        <label className="event-end-acknowledgement"><input type="checkbox" checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)}/>I've finished this event and understand this cannot be undone.</label>
      </>}
      <div className="event-capture-actions"><button type="button" autoFocus onClick={()=>setConfirmKind(null)}>Cancel</button><button type="button" disabled={confirmKind==='after'&&!acknowledged} onClick={()=>void capture(confirmKind)}>{confirmKind==='baseline'?'Save baseline and start':'End Event permanently'}</button></div>
    </dialog>}
  </section>;
}
