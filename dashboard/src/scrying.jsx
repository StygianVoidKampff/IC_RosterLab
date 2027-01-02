import {useFarm} from './farm-feed.jsx';
import {Formation,Telemetry,useLocalPlan} from './party.jsx';
import React,{useState,useMemo,useEffect} from 'react';
import {gearPreview} from './gear-preview.mjs';
import {budget,readSnapshot,summary} from './scrying.mjs';

const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:1}):'Unknown';
function Stat({name,value}){return <div><small>{name}</small><strong>{value}</strong></div>;}

function Development({champion,preview,scope,rate}){
  const [draft,setDraft]=useState(()=>{
    try{return JSON.parse(localStorage.getItem(scope))??{};}catch{return {};}
  });
  const [warning,setWarning]=useState('');
  function change(name,value){
    const next={...draft,[name]:value};
    setDraft(next);
    try{localStorage.setItem(scope,JSON.stringify(next));setWarning('');}catch{setWarning('Browser storage unavailable.');}
  }
  function field(name,label,initial,max=1000000000,min=0){
    return <label>{label}<input type="number" min={min} max={max} value={draft[name]??initial} onChange={e=>change(name,e.target.value)}/></label>;
  }
  const missing=preview?.below?.length??draft.missing;
  const defaults={pity:10,free:0,owned:0,tokens:0,bounty:0,gems:0,yield25:4237,price:7500};
  const values=Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,Number(draft[key]??value)]));
  const valid=missing!=null&&missing!==''&&Object.values(draft).every(x=>x!==''&&Number(x)<=1000000000);
  const result=valid?budget({...values,missing:Number(missing)}):null;
  return <div>
    <p>{champion.name} &middot; {preview?.below?6-missing+' / 6 Epic or better':'Gear unknown'} &middot; Avg. iLvl {fmt(preview?.average)}</p>
    <div className="pool-fields">
      {preview?.below==null&&field('missing','Missing epics','',6)}
      {field('pity','Golds to next epic',10,10,1)}
      {field('owned','Unopened champ golds',0)}
      {field('free','Future reward golds',0)}
      {field('tokens','Event tokens',0)}
      {field('bounty','Tokens from bounties',0)}
      {field('gems','Spendable gems',0)}
    </div>
    <div className="pool-actions">{[5000,25000,100000,250000].map(n=><button type="button" key={n} onClick={()=>change('gems',String(n))}>{n/1000}k gems</button>)}</div>
    {result?<><div className="pool-stats">
      <Stat name="Est. tokens" value={fmt(result.projected)}/>
      <Stat name="Event Champ Packs" value={fmt(result.packs)}/>
      <Stat name="Expected new epics" value={fmt(result.expected)}/>
      <Stat name="Full Epic chance" value={result.complete<1&&result.complete>.999?'99.9%+':fmt(result.complete*100)+'%'}/>
      <Stat name="Packs to guarantee" value={fmt(result.needed)}/>
      <Stat name="Est. extra gems" value={fmt(result.extra)}/>
    </div>
    <p>{result.needed===0?'No paid packs needed for full Epic under these assumptions.':result.extra?rate?'About '+fmt(result.extra/rate)+' more farming hours at the selected pace.':'Import farm runs to estimate hours.':'Projected budget covers the guarantee.'} Open reward chests first and update the counter.</p></>:<p>Enter whole counts, a pity counter from 1 to 10 and positive rates.</p>}
    <details><summary>Scenario assumptions</summary>
      <p>Manual values are saved per account, event and champion in this browser. Compare one champion at a time. Do not add scenarios together. Already opened rewards count through current gear. Enter only unclaimed rewards under future golds (normally 3 per remaining tier).</p>
      <p>Use 4 for a first-ever chest series or the actual counter. Default 10 models a fresh reset. Each gold has an estimated 12% chance, with a guaranteed upgrade at pity. One pack contains 1 champion gold and 2 silvers. Only golds contribute epics. Gem conversion assumes regular golds at 500 gems each and average bounty drops.</p>
      <div className="pool-fields">{field('yield25','Tokens / 25 golds',4237,1000000000,1)}{field('price','Tokens / pack',7500,1000000000,1)}</div>
    </details>{warning&&<p role="alert">{warning}</p>}
  </div>;
}

export function ScryingPool(props){
  const {account,feeds,onFeed}=props;
  const prefix=JSON.stringify(['party-desk',account?.id]);
  const [preferred,choose]=useLocalPlan(prefix+'active',null);
  const [overview,setOverview]=useState(null);
  const snapshotId=props.snapshot?.id;
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/local/party-overview?account_id='+encodeURIComponent(account.id),{signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw Error('No party data available');
        return response.json();
      }).then(result=>{if(!controller.signal.aborted)setOverview({...result,snapshotId});})
      .catch(()=>{if(!controller.signal.aborted)setOverview({snapshotId,parties:[],failed:true});});
    return ()=>controller.abort();
  },[account.id,snapshotId]);
  const current=overview?.snapshotId===snapshotId?overview:null;
  const instances=current?.parties??[];
  const active=instances.find(p=>p.active);
  const index=preferred??(active&&active.id<=4?active.id-1:0);
  const synced=instances.find(p=>p.id===index+1);
  const [library,saveLibrary]=useLocalPlan(prefix+'setups',[]);
  const [plans,save]=useLocalPlan(prefix,{});
  const party=plans[index]??{};
  function update(patch){save({...plans,[index]:{...party,...patch}});}
  return <div className="scrying">
    <header><h2>Parties</h2><span>{account?.label} · {!current?'Reading last sync...':current.failed?'Party archive unavailable. Refresh roster to retry.':instances.length?'Roster sync '+new Date(current.observedAt).toLocaleString():'Local plans only. No party snapshot.'}</span></header>
    <div className="party-list">{[0,1,2,3].map(i=>{
      const observed=instances.find(p=>p.id===i+1);
      const plan=plans[i],feed=feeds[i],last=feed?.runs.at(-1);
      return <button key={i} aria-pressed={index===i} onClick={()=>choose(i)}>
        <small>Party {i+1}{observed?.active?' · Active at sync':''}{plan?.purpose?' · '+plan.purpose:''}</small>
        <strong>{plan?.name||observed?.name||observed?.adventure||(observed?.status==='map'?'On the map':'Local plan')}</strong>
        {observed?.status==='adventure'&&<small>{(plan?.name||observed.name)&&observed.adventure?observed.adventure+' · ':''}{observed.variant&&observed.variant+' · '}{observed.area!=null?'Zone '+observed.area:'Area unknown'}</small>}
        {observed?.status==='map'&&(plan?.name||observed.name)&&<small>On the map</small>}
        {last&&<small>{feed.runs.length} imported runs · {last.time}</small>}
      </button>;
    })}</div>
    <PartyDesk synced={synced} library={library} saveLibrary={saveLibrary} restore={setup=>save({...plans,[index]:setup})} key={index} {...props} index={index} storage={prefix+':'+index} feed={feeds[index]} onFeed={feed=>onFeed(index,feed)} party={party} update={update}/>
  </div>;
}

function PartyDesk({synced,library,saveLibrary,restore,data,party,update,index,storage,account,snapshot,edition,champions,reference,selected,identify,onChoose,feed:manual,onFeed}){
  const farm=useFarm(account,index+1);
  const feed=farm.off?null:farm.feed??manual;
  const [title,setTitle]=useState('');
  const [view,setView]=useState(feed?'Telemetry':'Formation');
  useEffect(()=>{if(farm.off&&['Telemetry','Compare runs'].includes(view))setView('Formation');},[farm.off,view]);
  const [pace,setPace]=useState(null);
  const [error,setError]=useState(''),[skip,setSkip]=useState(true),[session,setSession]=useState('');
  const all=feed?.runs??[],sessions=[...new Set(all.map(r=>r.session))].reverse();
  useEffect(()=>{setPace(null);if(session&&!sessions.includes(session))setSession('');},[feed]);
  const runs=all.filter(r=>(!skip||r.run!==1)&&(!session||r.session===session)),stats=summary(runs);
  const source=useMemo(()=>{
    if(!feed||!session)return feed?.source;
    const src=feed.source;
    return {...src,runs:src.runs.filter(r=>r.Session===session),latest:src.latest?.session===session?src.latest:null,breaks:[]};
  },[feed,session]);
  const groups=new Map();
  for(const r of runs){
    const key=r.team+' | '+(r.fingerprint??r.config);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r);
  }
  async function load(e){
    const files=Array.from(e.target.files);
    e.target.value='';
    if(!files.length)return;
    try{
      const json=files.filter(f=>f.name.endsWith('.json'));
      if(json.length>1||(!json.length&&!feed))throw Error('Include one telemetry.json file.');
      const extra=files.filter(f=>/\.log$|\.formations\.csv$/.test(f.name));
      const input=await Promise.all(extra.map(async f=>({name:f.name,text:await f.text()})));
      const source=json.length?JSON.parse(await json[0].text()):feed.source;
      if(!json.length&&(!extra.some(f=>f.name.endsWith('.log'))||!extra.some(f=>f.name.endsWith('.formations.csv'))))throw Error('Select the formations CSV and at least one daily log together.');
      const snapshot=readSnapshot(source,input);
      if(!snapshot.runs.length)throw Error('No completed runs yet.');
      setSession('');setPace(null);onFeed({...snapshot,source});setView('Telemetry');setError('');setSession('');
    }catch(err){setError(err.message);}
  }
  const identity=selected&&identify(reference,selected);
  const preview=identity&&gearPreview(snapshot?.champions?.find(c=>c.id===identity.id),identity);
  const scope=JSON.stringify(['scrying-v1',account?.id,edition,identity?.id??selected?.name]);
  return <div className="scrying">
    {feed?.source.latest&&<article><strong>Last observation &middot; Zone {feed.source.latest.zone??'unknown'} &middot; Run {feed.source.latest.run}</strong><p>{feed.source.latest.time} &middot; Unfinished at capture. {farm.feed?'Checking for new exports every minute.':'Import again to refresh.'}</p></article>}
    <div className="pool-fields">
      <label>Party {index+1} name<input value={party.name??''} placeholder="Name this party" onChange={e=>update({name:e.target.value})}/></label>
      <label>Assignment<select value={party.purpose??''} onChange={e=>update({purpose:e.target.value})}><option value="">Unassigned</option>{['Gem farming','Trials · Scales of Tiamat','Event','Adventure','Patron','Idle'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Adventure / layout<input value={party.adventure??''} onChange={e=>update({adventure:e.target.value})}/></label>
    </div>
    <div className="pool-actions">{(farm.off?['Formation','Event development']:['Formation','Telemetry','Compare runs','Event development']).map(tab=><button key={tab} aria-pressed={view===tab} onClick={()=>setView(tab)}>{tab}</button>)}</div>
    {view==='Formation'&&<div className="pool-actions">
      <input aria-label="Setup name" placeholder="Setup name" maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/>
      <button disabled={!title.trim()} onClick={()=>{
        const name=title.trim();
        if(library.some(x=>x.name===name)&&!confirm('Replace the saved setup '+name+'?'))return;
        saveLibrary([{name,party},...library.filter(x=>x.name!==name)]);setTitle('');
      }}>Save Q / W / E</button>
      <select aria-label="Restore local setup" value="" disabled={!library.length} onChange={e=>{
        const saved=library[Number(e.target.value)];
        if(saved&&confirm('Replace this local party plan with '+saved.name+'? Imported observations stay with this party.'))restore(saved.party);
      }}><option value="" disabled>Restore setup ({library.length})</option>{library.map((item,i)=><option key={item.name} value={i}>{item.name}</option>)}</select>
    </div>}
    {view==='Formation'&&<Formation synced={synced} data={data} accountId={account?.id} reference={reference} party={party} update={update} observations={all.filter(r=>!session||r.session===session)}/>}
    <div hidden={view!=='Telemetry'&&view!=='Compare runs'}>
    <article>
      {farm.controls}
      {!farm.feed&&<details open={!feed}><summary>Import party telemetry</summary>
      <p>Choose telemetry.json for this party. For legacy lineups, use the picker again and select briv_runs.formations.csv together with daily .log files from runs. Files stay in this tab.</p>
      <input type="file" multiple accept=".json,.csv,.log" aria-label="Import farm observations" onChange={load}/>
      </details>}
      {error&&<p role="alert">{error}</p>}
      {feed&&<div className="pool-actions"><select aria-label="Farm session" value={session} onChange={e=>{setPace(null);setSession(e.target.value);}}><option value="">All sessions</option>{sessions.map(s=><option key={s} value={s}>{s} ({all.filter(r=>r.session===s).length} runs)</option>)}</select><span>Snapshot {feed.generated} · {feed.runs.length} completed runs</span>{!farm.feed&&<button type="button" onClick={()=>{onFeed(null);setSession('');setPace(null);}}>Clear import</button>}</div>}
      {feed&&view==='Compare runs'&&<><div className="pool-actions">
        <label><input type="checkbox" checked={skip} onChange={e=>setSkip(e.target.checked)}/> Skip first runs</label>

      </div>
      <div className="pool-stats"><Stat name="Gems / hour" value={fmt(stats.rate)}/><Stat name="Measured gems" value={fmt(stats.gems)}/><Stat name="Hours" value={(stats.ms/3600000).toFixed(2)}/><Stat name="Failures / runs" value={stats.failures+' / '+stats.count}/></div>
      <p>Snapshot {feed.generated} &middot; {stats.excluded} excluded from pace. Includes recovery. Browser-only adjustments and potion status are unavailable.</p>
      <details open><summary>Formation and settings comparison</summary>
        <p>Most frequent nonempty lineup in zone samples. Hover for slot IDs. Settings show reset / stack / wait (ms) / minimum zone / haste / LevelUp / RNG. Unknown groups may mix squads.</p>
        <div className="pool-scroll"><table><thead><tr>{['Lineup','Settings','Runs','Failures','Excluded','G/H'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...groups].map(([key,rows])=>{const s=summary(rows);return <tr key={key}><td title={rows[0].team}>{rows[0].team.split('/').map(id=>data.champions.find(c=>String(c.id)===id)?.name??id).join(' / ')}</td><td title={rows[0].fingerprint??undefined}>{rows[0].config}{rows[0].fingerprint&&<small> &middot; {rows[0].fingerprint.slice(0,8)}</small>}</td><td>{s.count}</td><td>{s.failures}</td><td>{s.excluded}</td><td>{fmt(s.rate)}</td></tr>;})}</tbody></table></div>
      </details></>}
    </article>
    <div hidden={view!=='Telemetry'}>{feed&&<Telemetry source={source} storage={storage+(farm.feed?':farm':':dashboard')} onStats={setPace}/>}</div>
    </div>
    {view==='Event development'&&!selected&&<p>Sync the event library to choose a champion.</p>}
    {view==='Event development'&&selected&&account&&<article><div className="pool-actions"><h3>Event development</h3>
      <select aria-label="Forecast champion" value={champions.indexOf(selected)} onChange={e=>onChoose(champions[e.target.value])}>{champions.map((c,i)=><option key={i} value={i}>{c.name}</option>)}</select></div>
      <Development key={scope} scope={scope} champion={selected} preview={preview} rate={pace?pace.rate:stats.rate}/>
    </article>}
  </div>;
}
