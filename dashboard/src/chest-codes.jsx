import React,{useEffect,useRef,useState} from 'react';
import {CODE_STATUS,RETRYABLE_CODES,extractChestCodes} from '../dist/chest-codes.mjs';
const formatCode=code=>code.match(/.{1,4}/g).join('-');
async function request(url,body){
  const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined),value=await response.json();
  if(!response.ok)throw Error(value.error??'The chest-code request failed.');return value;
}
export function ChestCodes({account,data}){
  const [view,setView]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[tab,setTab]=useState('ready'),[selection,setSelection]=useState(new Set());
  const [text,setText]=useState(''),[candidates,setCandidates]=useState([]),[included,setIncluded]=useState(new Set()),[notice,setNotice]=useState('');
  const [month,setMonth]=useState(()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;});
  const dialog=useRef(null),alive=useRef(true),initialized=useRef(false),loading=useRef(false);
  async function load(selectReady=false){
    if(loading.current)return;loading.current=true;
    try{
      const next=await request('/api/local/chest-codes?'+new URLSearchParams({account_id:account.id}));
      if(!alive.current||next.account_id!==account.id)return;
      setView(next);
      if(selectReady||!initialized.current){setSelection(new Set(next.codes.filter(c=>c.status==='pending').map(c=>c.code)));initialized.current=true;}
      else setSelection(previous=>new Set([...previous].filter(code=>next.codes.some(c=>c.code===code&&(c.status==='pending'||RETRYABLE_CODES.has(c.status))))));
    }catch(e){if(alive.current)setError(e.message);}finally{loading.current=false;}
  }
  useEffect(()=>{
    alive.current=true;void load();
    const refreshed=()=>void load();document.addEventListener('roster:daily-refreshed',refreshed);
    const refresh=setInterval(()=>void load(),open?(view?.job?1600:15000):60000);
    return ()=>{alive.current=false;clearInterval(refresh);document.removeEventListener('roster:daily-refreshed',refreshed);};
  },[account.id,open,!!view?.job]);
  useEffect(()=>{if(open&&!dialog.current.open)dialog.current.showModal();},[open]);
  function close(){dialog.current?.close();setOpen(false);setText('');setCandidates([]);setIncluded(new Set());}
  async function operation(action,body,after){
    setBusy(true);setError('');setNotice('');try{const result=await request('/api/local/chest-codes/'+action,{account_id:account.id,...body});if(alive.current){after?.(result);await load(action==='discover'||action==='import');}}catch(e){if(alive.current)setError(e.message);}finally{if(alive.current)setBusy(false);}
  }
  const codes=view?.codes??[],pending=codes.filter(c=>c.status==='pending'),active=!!view?.job;
  const rows=tab==='history'?codes.filter(c=>c.status!=='pending'&&c.status!=='in_flight'):codes.filter(c=>c.status==='pending'||c.status==='in_flight');
  const chosen=rows.filter(c=>selection.has(c.code)&&(c.status==='pending'||RETRYABLE_CODES.has(c.status)));
  async function redeem(){
    if(!chosen.length)return;
    const retry=chosen.some(c=>c.status!=='pending');
    if(retry&&!window.confirm(`Retry ${chosen.filter(c=>c.status!=='pending').length} failed, unavailable or uncertain codes on ${account.label}? An earlier request may already have claimed a reward; the game will check again.`))return;
    await operation('redeem',{codes:chosen.map(c=>c.code),retry},result=>{setSelection(new Set());setView(previous=>({...previous,job:{id:result.job_id,total:result.total,completed:0,message:'Starting…',active:true}}));});
  }
  function rewards(code){
    if(code.status!=='redeemed')return code.advertised_reward||code.message||'Reward determined by the game';
    return code.rewards?.length?code.rewards.map(r=>{
      if(r.kind==='chest')return `${r.count}× ${{1:'Silver chest',2:'Gold chest',230:'Modron chest',282:'Electrum chest'}[r.id]??`Chest #${r.id}`}`;
      if(r.kind==='champion')return `Unlock ${data.champions.find(c=>c.id===r.id)?.name??`champion #${r.id}`}`;
      return `Skin #${r.id}`;
    }).join(' · '):'Rewards claimed; full details archived';
  }
  return <>
    <button type="button" className={'chest-trigger'+(pending.length?' has-codes':'')+(active?' redeeming':'')} aria-label={`Chest codes for ${account.label}${pending.length?`, ${pending.length} new candidates`:''}`} title={`Chest codes · ${account.label}`} onClick={()=>{setOpen(true);void load();}}>
      <OpenChestIcon/>
      {pending.length>0&&<span className="chest-count">{pending.length}</span>}{active&&<span className="chest-running-dot"/>}
    </button>
    <dialog ref={dialog} className="chest-dialog" aria-labelledby="chest-title" onCancel={close} onClick={e=>{if(e.target===dialog.current)close();}}>
      <header className="chest-dialog-header"><div><h2 id="chest-title">Chest codes <span>· {account.label}</span></h2><small>{view?.checked_at?`Public list checked ${new Date(view.checked_at).toLocaleString()}`:'Public list not checked yet'}</small></div><button type="button" aria-label="Close chest codes" onClick={close}>×</button></header>
      {error&&<p role="alert" className="chest-error">{error} <button type="button" onClick={()=>{setError('');void load();}}>Retry</button></p>}
      {notice&&<p role="status" className="chest-notice">{notice}</p>}
      {active&&<div className="chest-progress" role="status">Redeeming for {account.label} · {view.job.completed}/{view.job.total} · {view.job.message}<button disabled={busy} onClick={()=>operation('cancel',{},()=>setNotice('Stopping after the current request. Unattempted codes stay ready.'))}>Stop batch</button></div>}
      <nav className="chest-toolbar" aria-label="Chest code views"><button aria-pressed={tab==='ready'} onClick={()=>setTab('ready')}>Ready ({pending.length})</button><button aria-pressed={tab==='import'} onClick={()=>setTab('import')}>Import email codes</button><button aria-pressed={tab==='history'} onClick={()=>setTab('history')}>History</button><button className="chest-find" disabled={busy} onClick={()=>operation('discover',{},result=>setNotice(`Found ${result.found} public code candidates. The game verifies availability when you redeem.`))}>{busy?'Working…':'Find codes'}</button></nav>
      {tab==='import'?<section className="chest-import"><label>Paste codes or email text<textarea aria-label="Paste codes or email text" rows={5} value={text} maxLength={200000} placeholder="Paste a month of code emails or a list of codes…" onChange={e=>{setText(e.target.value);setCandidates([]);}}/></label><div className="chest-import-controls"><label>Batch month<input aria-label="Email import month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><button disabled={!text.trim()||busy} onClick={()=>{const found=extractChestCodes(text);setCandidates(found);setIncluded(new Set(found));setNotice(found.length?`Review ${found.length} extracted candidates for ${account.label}.`:'No whole 12- or 16-character codes found. Try pasting the codes directly.');}}>Preview codes</button></div><p className="chest-hint">Only selected codes and the batch month are saved. Email text, addresses and links are not sent to the server. Email imports stay private to {account.label}.</p>
        {!!candidates.length&&<><div className="chest-import-candidates">{candidates.map(code=><label key={code}><input type="checkbox" checked={included.has(code)} onChange={e=>setIncluded(previous=>{const next=new Set(previous);if(e.target.checked)next.add(code);else next.delete(code);return next;})}/><code>{formatCode(code)}</code>{codes.some(c=>c.code===code)&&<small>Already in queue/history</small>}</label>)}</div><button className="chest-primary" disabled={busy||!included.size||!view?.local_redemption} onClick={()=>operation('import',{codes:[...included],batch_month:month},result=>{setText('');setCandidates([]);setIncluded(new Set());setTab('ready');setNotice(`Added ${result.added} private codes to ${account.label}; duplicates were skipped.`);})}>Import {included.size} codes · {account.label}</button></>}
      </section>:<>
        <div className="chest-selection"><button type="button" disabled={active} onClick={()=>setSelection(new Set(rows.filter(c=>tab==='history'?RETRYABLE_CODES.has(c.status):c.status==='pending').map(c=>c.code)))}>{tab==='history'?'Select retryable':'Select ready'}</button><button type="button" onClick={()=>setSelection(new Set())}>Clear</button><span>{chosen.length} selected</span><button type="button" className="chest-primary chest-redeem" disabled={busy||active||!chosen.length||!view?.connected||!view?.local_redemption} onClick={redeem}><OpenChestIcon/>Redeem {chosen.length} codes · {account.label}</button></div>
        {!view?<p>Loading protected code history…</p>:!rows.length?<p className="chest-empty">{tab==='history'?'No redemption history on this account yet.':'No codes waiting here. Find public codes or import your email codes.'}</p>:<div className="chest-table-wrap"><table className="chest-table"><thead><tr><th><span className="sr-only">Select</span></th><th>Code / source</th><th>Reward</th><th>Status</th></tr></thead><tbody>{rows.map(c=>{const eligible=c.status==='pending'||RETRYABLE_CODES.has(c.status);return <tr key={c.code}><td><input type="checkbox" aria-label={`Select code ${c.code}`} checked={selection.has(c.code)&&eligible} disabled={!eligible||active} onChange={e=>setSelection(previous=>{const next=new Set(previous);if(e.target.checked)next.add(c.code);else next.delete(c.code);return next;})}/></td><td><code>{formatCode(c.code)}</code><small>{c.source==='email'?`Email · ${c.batch_month}`:c.source==='incendar'?`Public · ${c.reported_date??''}`:'Account history'}</small></td><td>{rewards(c)}</td><td><span className={'chest-code-status '+c.status}>{CODE_STATUS[c.status]??c.status}</span>{RETRYABLE_CODES.has(c.status)&&<small>{c.message||'Select explicitly to retry'}</small>}</td></tr>;})}</tbody></table></div>}
      </>}
      <footer className="chest-dialog-footer"><span>{!view?.local_redemption?'Redemption and private imports require the local Windows app.':!view.connected?<a href={'/settings?account='+encodeURIComponent(account.id)}>Connect this account before redeeming</a>:'Codes add rewards; chests are not opened.'}</span></footer>
    </dialog>
  </>;
}

function OpenChestIcon(){return <svg className="chest-icon" viewBox="0 0 36 36" aria-hidden="true"><path className="chest-lid" d="M5 13 8 4 29 7 31 16Z"/><path className="chest-inside" d="m5 20 4-6 19 1 3 5Z"/><circle className="chest-coins" cx="13" cy="18" r="3"/><circle className="chest-coins" cx="22" cy="18" r="3"/><path className="chest-base" d="M5 20h26v11H5Z"/><path className="chest-bands" d="M10 21v9m16-9v9M5 20h26"/><rect x="15" y="21" width="6" height="6" rx="1"/><path className="chest-spark" d="m31 1 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></svg>;}
