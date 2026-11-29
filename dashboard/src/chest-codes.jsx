import React,{useEffect,useRef,useState} from 'react';
import {CODE_STATUS,RETRYABLE_CODES,extractChestCodes} from '../dist/chest-codes.mjs';
const formatCode=code=>code.match(/.{1,4}/g).join('-');
const label=account=>account.platform??account.label;
async function request(url,body){
  const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined),value=await response.json();
  if(!response.ok)throw Error(value.error??'The chest-code request failed.');return value;
}
export function ChestCodes({data}){
  const accounts=data.accounts,accountIds=accounts.map(a=>a.id).join('/');
  const [views,setViews]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[tab,setTab]=useState('ready'),[scope,setScope]=useState('all');
  const [selection,setSelection]=useState({}),[imports,setImports]=useState({}),[notice,setNotice]=useState('');
  const [month,setMonth]=useState(()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;});
  const dialog=useRef(null),alive=useRef(true),initialized=useRef(new Set()),loading=useRef(null);
  async function load(selectReady=[]){
    if(loading.current){if(selectReady.length){await loading.current;return load(selectReady);}return;}
    const task=(async()=>{
      const results=await Promise.allSettled(accounts.map(a=>request('/api/local/chest-codes?'+new URLSearchParams({account_id:a.id}))));
      if(!alive.current)return;
      const loaded={},failed=[];
      results.forEach((result,index)=>{const a=accounts[index];if(result.status==='fulfilled'&&result.value.account_id===a.id)loaded[a.id]=result.value;else failed.push(label(a));});
      setViews(previous=>({...previous,...loaded}));
      const reset=new Set([...selectReady,...Object.keys(loaded).filter(id=>!initialized.current.has(id))]);
      Object.keys(loaded).forEach(id=>initialized.current.add(id));
      setSelection(previous=>{const next={...previous};for(const [id,view]of Object.entries(loaded))next[id]=reset.has(id)?new Set(view.codes.filter(c=>c.status==='pending').map(c=>c.code)):new Set([...(previous[id]??[])].filter(code=>view.codes.some(c=>c.code===code&&(c.status==='pending'||RETRYABLE_CODES.has(c.status)))));return next;});
      if(failed.length)setError('Could not load code history for '+failed.join(', ')+'. Other accounts are still available.');
    })();
    loading.current=task;try{await task;}finally{if(loading.current===task)loading.current=null;}
  }
  const active=Object.values(views).some(view=>view.job);
  useEffect(()=>{
    alive.current=true;void load();const refreshed=()=>void load();document.addEventListener('roster:daily-refreshed',refreshed);
    const refresh=setInterval(()=>void load(),open?(active?1600:15000):60000);
    return ()=>{alive.current=false;clearInterval(refresh);document.removeEventListener('roster:daily-refreshed',refreshed);};
  },[accountIds,open,active]);
  useEffect(()=>{if(open&&!dialog.current.open)dialog.current.showModal();},[open]);
  function close(){dialog.current?.close();setOpen(false);setImports({});}
  const visibleAccounts=scope==='all'?accounts:accounts.filter(a=>a.id===scope);
  const pending=accounts.reduce((n,a)=>n+(views[a.id]?.codes.filter(c=>c.status==='pending').length??0),0);
  const rowsFor=id=>(views[id]?.codes??[]).filter(c=>tab==='history'?c.status!=='pending'&&c.status!=='in_flight':c.status==='pending'||c.status==='in_flight');
  const chosenFor=id=>rowsFor(id).filter(c=>selection[id]?.has(c.code)&&(c.status==='pending'||RETRYABLE_CODES.has(c.status)));
  const canRedeem=id=>views[id]?.connected&&views[id]?.local_redemption&&!views[id]?.job;
  const batches=accounts.filter(a=>canRedeem(a.id)&&chosenFor(a.id).length).map(a=>({account:a,codes:chosenFor(a.id)}));
  const total=batches.reduce((n,batch)=>n+batch.codes.length,0);
  function setCodes(id,codes){setSelection(previous=>({...previous,[id]:new Set(codes)}));}
  function toggleCode(id,code,checked){setSelection(previous=>{const next=new Set(previous[id]??[]);if(checked)next.add(code);else next.delete(code);return {...previous,[id]:next};});}
  function editImport(id,change){setImports(previous=>({...previous,[id]:{text:'',candidates:[],included:new Set(),...previous[id],...change}}));}
  async function redeem(targets){
    if(!targets.length)return;
    const retryCount=targets.reduce((n,b)=>n+b.codes.filter(c=>c.status!=='pending').length,0);
    if(retryCount&&!window.confirm(`Retry ${retryCount} failed, unavailable or uncertain codes across ${targets.map(b=>label(b.account)).join(', ')}? An earlier request may already have claimed a reward; the game will check again.`))return;
    setBusy(true);setError('');setNotice('');
    try{
      const results=await Promise.allSettled(targets.map(b=>request('/api/local/chest-codes/redeem',{account_id:b.account.id,codes:b.codes.map(c=>c.code),retry:b.codes.some(c=>c.status!=='pending')})));
      let count=0;const failed=[];
      results.forEach((result,index)=>{const a=targets[index].account;if(result.status==='fulfilled'){count+=result.value.total;setCodes(a.id,[]);setViews(previous=>({...previous,[a.id]:{...previous[a.id],job:{id:result.value.job_id,total:result.value.total,completed:0,message:'Starting...',active:true}}}));}else failed.push(`${label(a)}: ${result.reason.message}`);});
      if(failed.length)setError(failed.join(' '));if(count)setNotice(`Redeeming ${count} codes across ${results.filter(r=>r.status==='fulfilled').length} accounts.`);await load();
    }finally{setBusy(false);}
  }
  async function findCodes(){setBusy(true);setError('');try{const result=await request('/api/local/chest-codes/discover',{account_id:accounts[0].id});setNotice(`Found ${result.found} public candidates for all accounts.`);await load(accounts.map(a=>a.id));}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function stop(a){setBusy(true);try{await request('/api/local/chest-codes/cancel',{account_id:a.id});await load();}catch(e){setError(`${label(a)}: ${e.message}`);}finally{setBusy(false);}}
  const importBatches=accounts.filter(a=>imports[a.id]?.included.size&&views[a.id]?.local_redemption),importTotal=importBatches.reduce((n,a)=>n+imports[a.id].included.size,0);
  async function importCodes(){
    setBusy(true);setError('');setNotice('');
    try{
      const results=await Promise.allSettled(importBatches.map(a=>request('/api/local/chest-codes/import',{account_id:a.id,codes:[...imports[a.id].included],batch_month:month})));
      const loaded=[],failed=[];let count=0;
      results.forEach((result,index)=>{const a=importBatches[index];if(result.status==='fulfilled'){count+=result.value.added;loaded.push(a.id);editImport(a.id,{text:'',candidates:[],included:new Set()});}else failed.push(`${label(a)}: ${result.reason.message}`);});
      if(failed.length)setError(failed.join(' '));setNotice(`Added ${count} private codes; duplicates were skipped.`);await load(loaded);if(!failed.length){setTab('ready');setScope('all');}
    }finally{setBusy(false);}
  }
  function rewards(code){
    if(code.status!=='redeemed')return code.advertised_reward||code.message||'Reward determined by the game';
    return code.rewards?.length?code.rewards.map(r=>r.kind==='chest'?`${r.count}× ${{1:'Silver chest',2:'Gold chest',230:'Modron chest',282:'Electrum chest'}[r.id]??`Chest #${r.id}`}`:r.kind==='champion'?`Unlock ${data.champions.find(c=>c.id===r.id)?.name??`champion #${r.id}`}`:`Skin #${r.id}`).join(' · '):'Rewards claimed; full details archived';
  }
  const rows=visibleAccounts.flatMap(account=>rowsFor(account.id).map(code=>({account,code})));
  return <>
    <button type="button" className={'chest-trigger'+(pending?' has-codes':'')+(active?' redeeming':'')} aria-label={`Chest codes for all accounts${pending?`, ${pending} new candidates`:''}`} title="Chest codes · all accounts" onClick={()=>{setScope('all');setTab('ready');setOpen(true);void load();}}><OpenChestIcon/>{pending>0&&<span className="chest-count">{pending}</span>}{active&&<span className="chest-running-dot"/>}</button>
    <dialog ref={dialog} className="chest-dialog" aria-labelledby="chest-title" onCancel={close} onClick={e=>{if(e.target===dialog.current)close();}}>
      <header className="chest-dialog-header"><h2 id="chest-title">Chest codes</h2><button type="button" aria-label="Close chest codes" onClick={close}>×</button></header>
      {error&&<p role="alert" className="chest-error">{error} <button type="button" onClick={()=>{setError('');void load();}}>Retry</button></p>}{notice&&<p role="status" className="chest-notice">{notice}</p>}
      {active&&<div className="chest-progress-total" role="status">Redeeming {Object.values(views).reduce((n,v)=>n+(v.job?.completed??0),0)} / {Object.values(views).reduce((n,v)=>n+(v.job?.total??0),0)} codes across {Object.values(views).filter(v=>v.job).length} accounts</div>}
      {accounts.filter(a=>views[a.id]?.job).map(a=>{const job=views[a.id].job;return <div key={a.id} className="chest-progress" role="status">{label(a)} · {job.completed}/{job.total} · {job.message}<button disabled={busy} onClick={()=>stop(a)}>Stop {label(a)}</button></div>;})}
      <nav className="chest-toolbar" aria-label="Chest code views"><button aria-pressed={tab==='ready'} onClick={()=>setTab('ready')}>Ready ({pending})</button><button aria-pressed={tab==='import'} onClick={()=>setTab('import')}>Import email codes</button><button aria-pressed={tab==='history'} onClick={()=>setTab('history')}>History</button><button className="chest-find" disabled={busy} onClick={findCodes}>{busy?'Working...':'Find codes'}</button></nav>
      {tab==='import'?<section className="chest-import">
        <div className="chest-import-controls"><label>Batch month<input aria-label="Email import month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><button className="chest-primary" disabled={busy||!importTotal} onClick={importCodes}>Import reviewed codes ({importTotal})</button></div>
        <div className="chest-account-imports">{accounts.map(a=>{const draft=imports[a.id]??{text:'',candidates:[],included:new Set()},codes=views[a.id]?.codes??[];return <section key={a.id} className="chest-account-import" aria-label={`${label(a)} email codes`}><h3>{label(a)}</h3><textarea aria-label={`Paste ${label(a)} email codes`} rows={5} disabled={busy} value={draft.text} maxLength={200000} placeholder={`Paste ${label(a)} codes or email text...`} onChange={e=>editImport(a.id,{text:e.target.value,candidates:[],included:new Set()})}/><button disabled={!draft.text.trim()||busy} onClick={()=>{const found=extractChestCodes(draft.text);editImport(a.id,{candidates:found,included:new Set(found)});if(!found.length)setNotice(`No whole 12- or 16-character codes found for ${label(a)}.`);}}>Preview {label(a)} codes</button><div className="chest-import-candidates">{draft.candidates.map(code=><label key={code}><input type="checkbox" disabled={busy} checked={draft.included.has(code)} onChange={e=>{const included=new Set(draft.included);if(e.target.checked)included.add(code);else included.delete(code);editImport(a.id,{included});}}/><code>{formatCode(code)}</code>{codes.some(c=>c.code===code)&&<small>Already in queue/history</small>}</label>)}</div><small>{draft.included.size} selected for {label(a)}</small></section>;})}</div>
        <p className="chest-hint">Each list stays private to its named account. Only reviewed codes and the month are sent; email text stays in this dialog.</p>
      </section>:<>
        <div className="chest-redeem-actions"><button className="chest-primary" disabled={busy||!total} onClick={()=>redeem(batches)}><OpenChestIcon/>Redeem for all accounts ({total})</button>{accounts.map(a=>{const codes=chosenFor(a.id);return <button key={a.id} disabled={busy||!canRedeem(a.id)||!codes.length} onClick={()=>redeem([{account:a,codes}])}>Redeem {label(a)} ({codes.length})</button>;})}<small>{total} code redemptions across {batches.length} accounts</small></div>
        <div className="chest-account-filters" aria-label="Chest code accounts"><button aria-pressed={scope==='all'} onClick={()=>setScope('all')}>All accounts</button>{accounts.map(a=><button key={a.id} aria-pressed={scope===a.id} onClick={()=>setScope(a.id)}>{label(a)} ({views[a.id]?.codes.filter(c=>c.status==='pending').length??0})</button>)}</div>
        <div className="chest-selection"><button disabled={busy} onClick={()=>visibleAccounts.forEach(a=>setCodes(a.id,rowsFor(a.id).filter(c=>tab==='history'?RETRYABLE_CODES.has(c.status):c.status==='pending').map(c=>c.code)))}>{tab==='history'?'Select retryable':'Select ready'}</button><button disabled={busy} onClick={()=>visibleAccounts.forEach(a=>setCodes(a.id,[]))}>Clear</button><span>{visibleAccounts.reduce((n,a)=>n+chosenFor(a.id).length,0)} selected in view</span></div>
        {!Object.keys(views).length?<p>Loading protected code history...</p>:!rows.length?<p className="chest-empty">{tab==='history'?'No redemption history here yet.':'No codes waiting here. Find public codes or import email codes.'}</p>:<div className="chest-table-wrap"><table className="chest-table"><thead><tr><th><span className="sr-only">Select</span></th><th>Account</th><th>Code / source</th><th>Reward</th><th>Status</th></tr></thead><tbody>{rows.map(({account:a,code:c})=>{const eligible=c.status==='pending'||RETRYABLE_CODES.has(c.status);return <tr key={a.id+'/'+c.code}><td><input type="checkbox" aria-label={`Select ${label(a)} code ${c.code}`} checked={!!selection[a.id]?.has(c.code)&&eligible} disabled={!eligible||!!views[a.id]?.job||busy} onChange={e=>toggleCode(a.id,c.code,e.target.checked)}/></td><td>{label(a)}</td><td><code>{formatCode(c.code)}</code><small>{c.source==='email'?`Email · ${c.batch_month}`:c.source==='incendar'?`Public · ${c.reported_date??''}`:'Account history'}</small></td><td>{rewards(c)}</td><td><span className={'chest-code-status '+c.status}>{CODE_STATUS[c.status]??c.status}</span>{RETRYABLE_CODES.has(c.status)&&<small>{c.message||'Select explicitly to retry'}</small>}</td></tr>;})}</tbody></table></div>}
      </>}
      <footer className="chest-dialog-footer">{accounts.filter(a=>views[a.id]&&!views[a.id].connected).map(a=><a key={a.id} href={'/settings?account='+encodeURIComponent(a.id)}>Connect {label(a)}</a>)}<span>Codes add rewards; chests are not opened.</span></footer>
    </dialog>
  </>;
}

function OpenChestIcon(){return <svg className="chest-icon" viewBox="0 0 36 36" aria-hidden="true"><path className="chest-lid" d="M5 13 8 4 29 7 31 16Z"/><path className="chest-inside" d="m5 20 4-6 19 1 3 5Z"/><circle className="chest-coins" cx="13" cy="18" r="3"/><circle className="chest-coins" cx="22" cy="18" r="3"/><path className="chest-base" d="M5 20h26v11H5Z"/><path className="chest-bands" d="M10 21v9m16-9v9M5 20h26"/><rect x="15" y="21" width="6" height="6" rx="1"/><path className="chest-spark" d="m31 1 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></svg>;}
