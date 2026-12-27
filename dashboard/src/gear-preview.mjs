export const rarities=['Empty','Common','Uncommon','Rare','Epic','Legendary'];
export const colors=['#858b92','#bac0c6','#50ba74','#449efa','#b174ed','#f4bd48'];
export const pigments=[
  ['Support',1,'#35cdc4'],
  ['DPS',2,'#fa7566'],
  ['Tanking',8,'#62aaff'],
  ['Healing',4,'#90d664']
];

function unlocked(feats,reference=[]){
  if(!Array.isArray(feats?.owned))return null;
  const normalize=f=>f.name.trim().toLowerCase();
  const byId=new Map(reference.filter(f=>f.id!=null).map(f=>[f.id,f]));
  const byName=new Map(reference.map(f=>[normalize(f),f]));
  const matched=new Set(),highlights=[],sources=[];
  for(const f of feats.owned){
    const named=byName.get(normalize(f));
    const entry=byId.get(f.id)??(named?.id==null?named:null);
    if(entry)matched.add(entry);
    if(!feats.legendary_ids?.includes(f.id))sources.push(entry?.source);
    const changes=[];
    f.stat_bonuses?.forEach((n,i)=>{
      if(n>0)changes.push(['STR','DEX','CON','INT','WIS','CHA'][i]+' +'+n);
    });
    if(f.alignment)changes.push(f.alignment);
    if(changes.length||entry?.changes?.length)highlights.push({
      name:f.name,changes:changes.length?changes:entry.changes,
      status:feats.equipped_ids?.includes(f.id)?'Equipped':'Unlocked'
    });
  }
  for(const f of reference){
    if(!matched.has(f)&&f.changes?.length)highlights.push({name:f.name,changes:f.changes,status:'Locked'});
  }
  const count=source=>!reference.length?null:sources.filter(s=>s===source).length+(sources.some(s=>!s)?'+':'');
  return {total:feats.owned.length,available:reference.length?feats.owned.length+reference.length-matched.size:null,
    gold:count('Gold Chest'),event:count('Event Bonus'),legendary:feats.legendary_ids?.length,highlights};
}

export function gearPreview(state,identity){
  if(!state?.owned)return null;
  const items=state.gear??[];
  const slots=Array.from({length:6},(_,i)=>{
    const slot=i+1,item=items.find(g=>g.slot===slot);
    const empty=state.empty_slots?.includes(slot);
    return {...item,slot,rank:empty?0:item?.legendary?5:item?.rarity,
      gild:empty?0:item?.gild,pigment:empty?0:item?.pigment};
  });
  const ranks=slots.map(g=>g.rank).sort((a,b)=>a-b);
  const known=ranks.every(Number.isInteger);
  const below=known?slots.filter(g=>g.rank<4).map(g=>'S'+g.slot):null;
  const finishes=slots.every(g=>Number.isInteger(g.gild));
  const pigmentCounts=slots.every(g=>Number.isInteger(g.pigment))?
    pigments.map(([,bit])=>slots.filter(g=>g.pigment&bit).length):null;
  return {
    slots,below,pigmentCounts,counters:state.lifetime_counters??[],feats:unlocked(state.feats,identity?.feats),
    average:items.length?Math.ceil(items.reduce((sum,g)=>sum+g.item_level,0)/items.length):null,
    floor:known?colors[ranks[0]]:null,
    mixed:known&&ranks[0]!==ranks[5]?ranks.map(r=>colors[r]):null,
    shiny:finishes?slots.filter(g=>g.gild===1).length:null,
    golden:finishes?slots.filter(g=>g.gild===2).length:null,
    legendary:items.filter(g=>g.legendary).length,
    levels:items.reduce((sum,g)=>sum+(g.legendary?.legendary_level??0),0),
    caps:items.filter(g=>g.item_level_cap!=null)
  };
}

export function promotionOrder(preview){
  return preview?.below==null?8:preview.below.length||7;
}
