export const rarities=['Empty','Common','Uncommon','Rare','Epic','Legendary'];
export const colors=['#858b92','#bac0c6','#50ba74','#449efa','#b174ed','#f4bd48'];
export const pigments=[
  ['Support',1,'#35cdc4','+200% all champion damage'],
  ['DPS',2,'#fa7566','+400% self damage'],
  ['Tanking',8,'#62aaff','+100% max health'],
  ['Healing',4,'#90d664','+100% healing done']
];

function unlocked(feats,reference){
  if(!Array.isArray(feats?.owned))return null;
  const sources=new Map(reference?.map(f=>[f.name.trim().toLowerCase(),f.source]));
  const owned=feats.owned.filter(f=>!feats.legendary_ids?.includes(f.id)).map(f=>sources.get(f.name.trim().toLowerCase()));
  const count=source=>!sources.size?null:owned.filter(s=>s===source).length+(owned.some(s=>!s)?'+':'');
  return {total:feats.owned.length,gold:count('Gold Chest'),event:count('Event Bonus'),legendary:feats.legendary_ids?.length};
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
    slots,below,pigmentCounts,feats:unlocked(state.feats,identity?.feats),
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
