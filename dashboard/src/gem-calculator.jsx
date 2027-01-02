import React,{useState} from 'react';
import {convertGems} from './scrying.mjs';
const fmt=(n,d=1)=>n.toLocaleString('en-US',{maximumFractionDigits:d});
export function GemCalculator({accountId,gems}){
  const key='gem-budget:'+accountId;
  const [inputs,set]=useState(()=>{
    try{return JSON.parse(localStorage.getItem(key))??{};}catch{return {};}
  });
  const [failed,warn]=useState(false);
  function update(changes){
    const next={...inputs,...changes};
    set(next);
    try{localStorage.setItem(key,JSON.stringify(next));warn(false);}catch{warn(true);}
  }
  const {amount=250000,unit='Gems',price=7500,yield25=4237}=inputs;
  const result=amount===''?null:convertGems(+amount,unit,+yield25,+price);
  const select=n=>update({amount:n,unit:'Gems'});
  return <section className="gem-tool">
    <div className="pool-actions"><h3>Gem calculator</h3>
      <input aria-label="Amount to convert" type="number" min="0" step="1" value={amount} onChange={e=>update({amount:e.target.value})}/>
      <select aria-label="Convert from" value={unit} onChange={e=>update({unit:e.target.value})}>
        <option>Gems</option><option>Gold chests</option><option>Tokens</option><option value="Packs">Event Champ Pack</option>
      </select>
    </div>
    {unit==='Gems'&&<input type="range" aria-label="Gem budget" min="0" max={Math.max(250000,Math.ceil(amount/250000)*250000)} step="500" value={amount} onChange={e=>select(+e.target.value)}/>}
    <div className="pool-actions">{[5000,25000,100000,250000].map(n=><button key={n} aria-pressed={unit==='Gems'&&+amount===n} onClick={()=>select(n)}>{n/1000}k</button>)}
      <button disabled={gems==null} onClick={()=>select(gems)}>Use projected gems</button>
    </div>
    {result?<div aria-live="polite">
      {unit!=='Gems'&&<p>{unit==='Gold chests'?'Gem cost':'Est. gem cost'} &middot; {fmt(result.cost)}</p>}
      <div className="pool-stats">{[['Gold chests',result.chests],['Avg. feats',result.feats],['Est. tokens',result.tokens],['Event Champ Packs',result.packs]].map(([label,value])=><div key={label}><small>{label}</small><strong>{fmt(value,2)}</strong></div>)}</div>
      <small>{fmt(+price)} tokens per pack &middot; 1 gold + 2 silver chests for one event champion</small>
      <div className="gem-columns"><div><h3>Estimated pack rewards</h3>
        <Row label="Total iLvls" n={result.levels}/><Row label="Average iLvl gain" n={result.levels/6}/><Row label="Epics" n={result.epics}/>
      </div><div><h3>Average drops</h3>
        <Row label="Bounty contracts" n={result.rolls}/><Row label="Blacksmith contracts" n={result.rolls*.16}/>
        <Row label="Basic potions" n={result.rolls*.8}/><Row label="Speed included" n={result.rolls*.16}/>
      </div></div>
    </div>:<p role="alert">Enter a whole amount and positive whole token rates.</p>}
    <details><summary>Rates &amp; sources</summary>
      <div className="pool-fields"><label>Tokens per 25 golds<input type="number" min="1" value={yield25} onChange={e=>update({yield25:e.target.value})}/></label>
      <label>Tokens per Event Champ Pack<input type="number" min="1" value={price} onChange={e=>update({price:e.target.value})}/></label></div>
      <small>Per pack, about <a href="https://www.reddit.com/r/idlechampions/comments/1rwadvh/" target="_blank" rel="noopener">16.5 total iLvls</a> across six slots and <a href="https://www.reddit.com/r/idlechampions/comments/x5chvd/" target="_blank" rel="noopener">0.16 epic drops</a>. Average iLvl assumes one champion. Epics include duplicates. Actual drops depend on pity and luck.</small>
<small>500 gems per gold chest. Feats average 1 in 25 while eligible feats remain. Basic potions exclude Gem Hunter.</small>

<small>Use bounties during events.</small>
<h3>Bounty contracts &middot; tokens each</h3>
<div className="line"><span>Tiny</span><b>12</b><span>Small</span><b>72</b></div>
<div className="line"><span>Medium</span><b>576</b><span>Large</span><b>1,152</b></div>
<h3>Blacksmithing &middot; total item levels</h3>
<div className="line"><span>Common / Uncommon</span><b>1 / 2</b></div>
<div className="line"><span>Rare / Epic</span><b>6 / 24</b></div>
<div className="line"><span>Legendary (gold)</span><b>120</b></div>
<small>Levels spread across uncapped gear.</small>
<small><a href="https://www.reddit.com/r/idlechampions/comments/o8dfur/" target="_blank" rel="noopener">Feats</a> &middot; <a href="https://www.reddit.com/r/idlechampions/comments/x5chvd/" target="_blank" rel="noopener">Chest sample</a> &middot; <a href="https://www.reddit.com/r/idlechampions/comments/yhphli/" target="_blank" rel="noopener">Bounties</a> &middot; <a href="https://www.reddit.com/r/idlechampions/comments/1auxscr/" target="_blank" rel="noopener">Smithing</a></small>
    </details>
  </section>;
}
function Row({label,n}){return <div className="line"><span>{label}</span><b>{fmt(n)}</b></div>;}
