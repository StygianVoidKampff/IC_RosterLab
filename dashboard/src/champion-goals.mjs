// Community milestones, ordered epic / shiny / golden. Prefer synced item caps.
const presets={
  Briv:[[4,'3 jumps',[3501,2251,1626]],[4,'4 jumps',[7501,4918,3626]]],
  Ellywick:[[2,'Gem bonus per card',[1287,775,519],'The Celestial Suite']],
  'Hew Maan':[[4,'Quest progress',[2501,1615,1172]]],
  Sentry:[[3,'Redshift',[751,418,251]]]
};
export function farmingGoals(name,state){
  return (presets[name]??[]).map(([slot,title,levels,feat])=>{
    const item=state?.gear?.find(g=>g.slot===slot);
    const cap=['Sentry','Hew Maan'].includes(name)?item?.item_level_cap:null;
    const target=cap??(item?.rarity===4?levels[item.gild]:null);
    const owned=state?.feats?.owned?.find(f=>f.name===feat);
    const equipped=owned&&state.feats.equipped_ids?.includes(owned.id);
    return {slot,title,target,requires:feat&&!equipped?feat:null};
  });
}
export function progress(state,{slot,target}){
  const gear=state?.gear??[],item=gear.find(g=>g.slot===slot);
  if(!state?.owned||!target||!item||item.item_level==null)return null;
  const gap=Math.max(0,target-item.item_level);
  const slots=gear.filter(g=>g.item_level_cap==null||g.item_level<g.item_level_cap).length;
  const capped=item.item_level_cap!=null&&target>item.item_level_cap;
  return {level:item.item_level,gap,capped,gold:gap===0?0:capped||gear.length!==6||!slots?null:Math.ceil(gap*slots/120)};
}
