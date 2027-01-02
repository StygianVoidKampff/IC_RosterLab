import {useFarm} from './farm-feed.jsx';
import {GemCalculator} from './gem-calculator.jsx';
import {ChampionGoals} from './champion-goals.jsx';
import {Telemetry} from './party.jsx';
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
    <p>{result.needed===0?'No paid packs needed for full Epic under these assumptions.':result.extra?rate?'About '+fmt(result.extra/rate)+' more farming hours at the selected pace.':'Enter gems per hour to estimate time.':'Projected budget covers the guarantee.'} Open reward chests first and update the counter.</p></>:<p>Enter whole counts, a pity counter from 1 to 10 and positive rates.</p>}
    <details><summary>Scenario assumptions</summary>
      <p>Manual values are saved per account, event and champion in this browser. Compare one champion at a time. Do not add scenarios together. Already opened rewards count through current gear. Enter only unclaimed rewards under future golds (normally 3 per remaining tier).</p>
      <p>Use 4 for a first-ever chest series or the actual counter. Default 10 models a fresh reset. Each gold has an estimated 12% chance, with a guaranteed upgrade at pity. One pack contains 1 champion gold and 2 silvers. Only golds contribute epics. Gem conversion assumes regular golds at 500 gems each and average bounty drops.</p>
      <div className="pool-fields">{field('yield25','Tokens / 25 golds',4237,1000000000,1)}{field('price','Tokens / pack',7500,1000000000,1)}</div>
    </details>{warning&&<p role="alert">{warning}</p>}
  </div>;
}

export function ScryingPool(props){
  const {account,feeds,onFeed}=props;
  const [config,set]=useState(null);
  useEffect(()=>{
    const change=e=>set(e.detail);
    window.addEventListener('lab-feed-config',change);
    fetch('/api/local/farm-export?settings').then(r=>r.json()).then(set).catch(()=>set({}));
    return ()=>window.removeEventListener('lab-feed-config',change);
  },[]);
  if(!config)return <p>Loading telemetry...</p>;
  if(!config.enabled)return null;
  const index=config.target?.account===account.id?config.target.party-1:0;
  return <PartyDesk key={index} {...props} index={index} storage={JSON.stringify(['party-desk',account.id])+':'+index} feed={feeds[index]} onFeed={feed=>onFeed(index,feed)}/>;
}
function PartyDesk({data,index,storage,account,feed:manual,onFeed,onRate}){
  const farm=useFarm(account,index+1);
  const feed=farm.off?null:farm.feed??manual;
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
      setSession('');setPace(null);onFeed({...snapshot,source});setError('');setSession('');
    }catch(err){setError(err.message);}
  }
  useEffect(()=>{onRate(feed?(pace?pace.rate:stats.rate):null);},[feed,pace,stats.rate]);
  return <div className="scrying">
    <div className="pool-actions"><strong>Telemetry</strong>
      {feed&&<span>{feed.runs.length} total runs &middot; {feed.generated}</span>}
      {farm.feed&&<span>Party {index+1}</span>}
      {farm.message&&<span role="status">{farm.message}</span>}
      {!feed&&<span>Assign a farm export in Settings or import a snapshot.</span>}
    </div>
    {feed&&<Telemetry source={source} storage={storage+(farm.feed?':farm':':dashboard')} onStats={setPace}/>}
    <details open={!feed}><summary>Sessions and imports</summary>
      {!farm.feed&&<details open={!feed}><summary>Import party telemetry</summary>
      <p>Choose telemetry.json for this party. For legacy lineups, use the picker again and select briv_runs.formations.csv together with daily .log files from runs. Files stay in this tab.</p>
      <input type="file" multiple accept=".json,.csv,.log" aria-label="Import farm observations" onChange={load}/>
      </details>}
      {error&&<p role="alert">{error}</p>}
      {feed&&<div className="pool-actions"><select aria-label="Farm session" value={session} onChange={e=>{setPace(null);setSession(e.target.value);}}><option value="">All sessions</option>{sessions.map(s=><option key={s} value={s}>{s} ({all.filter(r=>r.session===s).length} runs)</option>)}</select><span>Snapshot {feed.generated} · {feed.runs.length} completed runs</span>{!farm.feed&&<button type="button" onClick={()=>{onFeed(null);setSession('');setPace(null);}}>Clear import</button>}</div>}
      </details>
      {feed&&<details><summary>Compare runs by lineup and settings</summary><div className="pool-actions">
        <label><input type="checkbox" checked={skip} onChange={e=>setSkip(e.target.checked)}/> Skip first runs</label>

      </div>
      <div className="pool-stats"><Stat name="Gems / hour" value={fmt(stats.rate)}/><Stat name="Measured gems" value={fmt(stats.gems)}/><Stat name="Hours" value={(stats.ms/3600000).toFixed(2)}/><Stat name="Failures / runs" value={stats.failures+' / '+stats.count}/></div>
      <p>Snapshot {feed.generated} &middot; {stats.excluded} excluded from pace. Includes recovery. Browser-only adjustments and potion status are unavailable.</p>

        <p>Most frequent nonempty lineup in zone samples. Hover for slot IDs. Settings show reset / stack / wait (ms) / minimum zone / haste / LevelUp / RNG. Unknown groups may mix squads.</p>
        <div className="pool-scroll"><table><thead><tr>{['Lineup','Settings','Runs','Failures','Excluded','G/H'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...groups].map(([key,rows])=>{const s=summary(rows);return <tr key={key}><td title={rows[0].team}>{rows[0].team.split('/').map(id=>data.champions.find(c=>String(c.id)===id)?.name??id).join(' / ')}</td><td title={rows[0].fingerprint??undefined}>{rows[0].config}{rows[0].fingerprint&&<small> &middot; {rows[0].fingerprint.slice(0,8)}</small>}</td><td>{s.count}</td><td>{s.failures}</td><td>{s.excluded}</td><td>{fmt(s.rate)}</td></tr>;})}</tbody></table></div>
      </details>}
  </div>;
}

export function Calculator({data,accountId,snapshot,rate,edition,selected,events}){
  const [tab,choose]=useState('Gems'),[id,pick]=useState(null),[speed,setSpeed]=useState(''),[hours,time]=useState('24');
  const [squad,selectSquad]=useState('');
  const catalog=[...data.champions].sort((a,b)=>a.name.localeCompare(b.name));
  const eventNames=new Set(events.map(c=>c.name));
  useEffect(()=>{
    const inspect=e=>pick(e.detail);
    window.addEventListener('calculator-champion',inspect);
    return ()=>window.removeEventListener('calculator-champion',inspect);
  },[]);
  useEffect(()=>{if(selected)pick(data.champions.find(c=>c.name===selected.name)?.id);},[selected?.name,edition]);
  const champion=catalog.find(c=>c.id===id)??catalog[0];
  const state=snapshot?.champions.find(c=>c.id===champion?.id);
  const pace=speed===''?rate:Number(speed);
  const gems=pace>0&&Number(hours)>0?Math.floor(pace*Number(hours)):null;
  const scope=JSON.stringify(['scrying-v1',accountId,edition,champion?.id]);
  const squads=data.formation_instances.filter(f=>f.account_id===accountId&&!f.archived).sort((a,b)=>b.version-a.version);
  const team=squads.find(f=>f.id===squad)??squads[0];
  return <div className="scrying">
    <div className="pool-actions"><h2>Calculator</h2><button style={{marginLeft:'auto'}} onClick={()=>document.getElementById('lab-calculator').close()}>Close</button></div>
    <div className="pool-actions">{['Gems','Event packs','Blacksmithing','Squad'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>choose(t)}>{t}</button>)}</div>
    {['Gems','Event packs'].includes(tab)&&<div className="pool-fields"><label>Gems / hour {speed===''&&rate>0?'(Telemetry)':''}<input type="number" min="0" placeholder={rate>0?String(Math.round(rate)):'Enter rate'} value={speed} onChange={e=>setSpeed(e.target.value)}/></label>
      {tab==='Gems'&&<label>Hours<input type="number" min="0" value={hours} onChange={e=>time(e.target.value)}/></label>}</div>}
    {tab==='Gems'&&<div className="pool-stats"><Stat name="Projected gems" value={fmt(gems)}/><Stat name="Gold chests at 500 gems" value={fmt(gems==null?null:Math.floor(gems/500))}/></div>}
    {tab==='Gems'&&<GemCalculator accountId={accountId} gems={gems}/>}
    {['Event packs','Blacksmithing'].includes(tab)&&champion&&<>
      <select aria-label="Calculator champion" value={champion.id} onChange={e=>pick(Number(e.target.value))}>{[...catalog].sort((a,b)=>Number(eventNames.has(b.name))-Number(eventNames.has(a.name))).map(c=><option key={c.id} value={c.id}>{c.name}{eventNames.has(c.name)?' (event)':''}</option>)}</select>
      {tab==='Event packs'?<Development key={scope} scope={scope} champion={champion} preview={gearPreview(state,champion)} rate={pace>0?pace:null}/>:<ChampionGoals key={champion.id} {...{data,accountId,champion,state}}/>}
    </>}
    {tab==='Squad'&&(team?<><select aria-label="Calculator squad" value={team.id} onChange={e=>selectSquad(e.target.value)}>{squads.map(f=><option key={f.id} value={f.id}>{f.name} v{f.version??1}</option>)}</select>
      <SquadBudget team={team} snapshot={snapshot} catalog={catalog}/></>:<p>No saved squads.</p>)}
  </div>;
}
function SquadBudget({team,snapshot,catalog}){
  const [target,set]=useState('500');
  const rows=team.recipe.choice_groups.map(g=>{
    const name=g.options[0],id=catalog.find(c=>c.name===name)?.id;
    const gear=snapshot?.champions.find(c=>c.id===id)?.gear;
    const gap=gear?.length===6&&Number.isSafeInteger(+target)&&+target>0?Math.max(0,6*Number(target)-gear.reduce((sum,g)=>sum+g.item_level,0)):null;
    const capacity=gear?.reduce((s,g)=>s+Math.max(0,(g.item_level_cap??Infinity)-g.item_level),0);
    return {name,cost:gap==null||capacity<gap?null:Math.ceil(gap/120)};
  });
  return <><label>Target average item level per primary champion <input type="number" min="1" value={target} onChange={e=>set(e.target.value)}/></label>
    <p>{fmt(rows.reduce((n,r)=>n+(r.cost??0),0))} gold contracts minimum for known targets. Excludes alternates and unknowns.</p>
    {rows.map(r=><div key={r.name}>{r.name} &middot; {fmt(r.cost)}</div>)}</>;
}
