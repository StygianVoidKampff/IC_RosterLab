import React,{useState,useEffect} from 'react';
import {farmingGoals,progress} from './champion-goals.mjs';
import {squadNames,formationVersions} from './domain.mjs';

export function ChampionGoals({data,accountId,champion,state}){
  const [record,set]=useState(null),[error,report]=useState(''),[busy,lock]=useState(false);
  const url='/api/local/champion-goals?'+new URLSearchParams({account:accountId,champion:champion.id});
  useEffect(()=>{
    const controller=new AbortController();
    fetch(url,{signal:controller.signal}).then(r=>r.json()).then(v=>{
      if(!Array.isArray(v.goals))throw Error();
      set(v);
    }).catch(()=>{if(!controller.signal.aborted)report('Saved goals unavailable.');});
    return ()=>controller.abort();
  },[url]);
  async function save(goals){
    report('');lock(true);
    try{
      const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...record,goals})});
      if(!r.ok)throw Error(r.status===409?'Goals changed elsewhere. Reopen Goals to reload.':'Could not save goals.');
      set(await r.json());
    }catch(e){report(e.message);}finally{lock(false);}
  }
  const name=data.champions.find(c=>c.id===champion.id)?.name??champion.name;
  const squads=squadNames(data,accountId).map(n=>formationVersions(data,accountId,n)[0])
    .filter(f=>!f.archived&&f.recipe.choice_groups.some(g=>g.options.includes(name)));
  const automatic=farmingGoals(name,state);
  const goals=[...automatic,...(record?.goals??[])];
  return <div className="champ-goals">
    {squads.length>0&&<p>Used in {squads.map(s=>s.name).join(' / ')}</p>}
    {goals.map((g,i)=>{
      const p=progress(state,g);
      return <div className="goal-line" key={i}>
        <div><strong>{g.title}</strong><small>{g.squad||'Farming'} &middot; S{g.slot}</small></div>
        <div>{p?<><span>{p.level} / {g.target} iLvl</span><progress max={g.target} value={p.level}/></>:'Gear data needed'}</div>
        <div>{p&&(p.capped?'Above item cap':p.gap?p.gold==null?p.gap+' levels left':'~'+p.gold+' gold contracts':'Item target met')}
        {g.requires&&<small>Requires equipped {g.requires}</small>}</div>
        {i>=automatic.length&&<button disabled={busy} onClick={()=>{if(confirm('Remove this champion goal?'))save(record.goals.filter((_,j)=>j!==i-automatic.length));}}>Remove</button>}
      </div>;
    })}
    {error&&<p role="alert">{error}</p>}
    {record&&<form onSubmit={e=>{
      e.preventDefault();
      const f=new FormData(e.currentTarget);
      save([...record.goals,{title:f.get('title').trim(),slot:Number(f.get('slot')),target:Number(f.get('target')),squad:f.get('squad')}]);
    }}>
      <label>Goal<input name="title" required maxLength={60} pattern=".*\S.*" placeholder="Goal name"/></label>
      <label>Purpose<select name="squad"><option value="">Farming</option>{squads.map(s=><option key={s.id}>{s.name}</option>)}</select></label>
      <label>Item<select name="slot">{[1,2,3,4,5,6].map(n=><option key={n} value={n}>S{n}</option>)}</select></label>
      <label>Target iLvl<input type="number" min="1" max="10000000" name="target" required/></label>
      <button disabled={busy||record.goals.length>=30}>Add goal</button>
    </form>}
    <small>Estimates assume 120 levels per gold contract spread across uncapped items. Recheck after each sync.</small>
  </div>;
}
