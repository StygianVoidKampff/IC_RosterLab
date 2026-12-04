import {SUPPORTER_FLEX} from './event-mechanics.mjs';
import {currentFormations,teamView,latestSnapshot,TEAM_ORDER} from './domain.mjs';
import {variantRuleSet,evaluateVariant,findEventChampion,squadEligibility} from './variant-eligibility.mjs';

export const EVENT_MARKINGS=['Unplanned','New Champ','Slot 1','Slot 2','Slot 3','Slot 4','Flex Slot','Platinum Buy','Candidate Pick','Future','Parked','Meh'];
export const EVENT_PICK_SLOTS=[...[1,2,3,4].map(number=>({number,marking:`Slot ${number}`,flag:'Free',kind:'free'})),{number:5,marking:'Flex Slot',flag:'Flex',kind:'flex'},{number:6,marking:'Platinum Buy',flag:'Platinum',kind:'platinum',optional:true}];
export const isEventPick=marking=>EVENT_PICK_SLOTS.some(slot=>slot.marking===marking);
export const isUniqueEventPick=marking=>isEventPick(marking)&&marking!=='Platinum Buy';
export const eventMarkingLabel=marking=>/^Slot [1-4]$/.test(marking)?marking.replace('Slot ','Free pick '):marking==='Flex Slot'?`Flex pick (${SUPPORTER_FLEX.total_boon_xp} Boon XP)`:marking==='Platinum Buy'?'Platinum Buy pick':marking;
const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const eventChampionKey=champion=>({tanthalashalfelven:'tanis',talinuran:'talin',barrowinundurr:'barrowin',gazricknomrad:'gazrick'}[fold(champion.name)]??fold(champion.name));
const EVENT_PICK_ORDER=['New Champ','Slot 1','Slot 2','Slot 3','Slot 4','Flex Slot','Platinum Buy','Candidate Pick','Future','Parked','Meh','Unplanned'];
export function sortEventPicks(champions,decisions){
  const rank=champion=>{const index=EVENT_PICK_ORDER.indexOf(decisions[eventChampionKey(champion)]?.marking??'Unplanned');return index<0?EVENT_PICK_ORDER.length:index;};
  return [...champions].sort((a,b)=>rank(a)-rank(b));
}
export const eventEdition=event=>`${fold(event.name)}-${String(event.start).slice(0,4)}`;
export const emptyEventPlan=(accountId,event)=>({schema_version:1,account_id:accountId,event_id:event.id,edition:eventEdition(event),revision:0,updated_at:null,decisions:{}});
export function eventPlanSlots(event,decisions,includePlatinum=false){
  const newlyReleased=event.champions.filter(c=>/^new(?: champion)?$/i.test(c.role??''));
  const featured=event.champions.filter(c=>/^featured$/i.test(c.role??''));
  const defaults=newlyReleased.length?newlyReleased:featured;
  const defaultChampion=defaults.length===1?defaults[0]:null;
  const marked=event.champions.filter(c=>decisions[eventChampionKey(c)]?.marking==='New Champ');
  const champion=defaultChampion??(marked.length===1?marked[0]:null);
  const newSlot={number:0,marking:'New Champ',flag:'New',kind:'new',fixed:!!defaultChampion,key:champion?eventChampionKey(champion):null,champion,assignment_count:champion?1:0};
  const slots=EVENT_PICK_SLOTS.filter(slot=>!slot.optional).map(slot=>{
    const keys=Object.keys(decisions).filter(key=>decisions[key].marking===slot.marking),key=keys[0];
    return {...slot,key,champion:event.champions.find(c=>eventChampionKey(c)===key)??null,assignment_count:keys.length};
  });
  const platinum=Object.keys(decisions).filter(key=>decisions[key].marking==='Platinum Buy');
  for(const [index,key] of platinum.entries())slots.push({...EVENT_PICK_SLOTS[5],number:6+index,key,champion:event.champions.find(c=>eventChampionKey(c)===key)??null,assignment_count:1});
  if(includePlatinum)slots.push({...EVENT_PICK_SLOTS[5],number:6+platinum.length,key:null,champion:null,assignment_count:0});
  return [newSlot,...slots];
}
export function markEventChampion(decisions,key,marking){
  const next=structuredClone(decisions),old=next[key]?.marking??'Unplanned';
  if(isUniqueEventPick(marking)){
    const occupied=Object.keys(next).filter(k=>k!==key&&next[k].marking===marking);
    occupied.forEach((holder,index)=>{next[holder].marking=index===0&&isUniqueEventPick(old)&&old!==marking?old:'Unplanned';});
  }
  next[key]={note:'',variants:{},...next[key],marking};
  return next;
}

export function compareEventSquads(data,accountId,eventChampion,champions,decision={}){
  const snapshot=latestSnapshot(data,accountId),states=new Map((snapshot?.champions??[]).map(c=>[c.id,c]));
  const owned=new Set([...states.values()].filter(c=>c.owned).map(c=>c.id)),main=findEventChampion(champions,eventChampion.name);
  const formations=currentFormations(data,accountId);
  for(const pin of Object.values(decision.variants??{})){
    const saved=data.formation_instances.find(f=>f.id===pin.formation_instance_id&&f.account_id===accountId);
    if(saved&&!formations.some(f=>f.id===saved.id))formations.push(saved);
  }
  const variants=[1,2,3].map(number=>{
    const variant=eventChampion.variants?.find(v=>v.number===number),rules=variantRuleSet(eventChampion.name,variant);
    const evaluated=new Map(champions.map(champion=>[champion.id,evaluateVariant({...champion,accountFeats:states.get(champion.id)?.feats},rules,main)]));
    return {number,name:variant?.name??'Rules unavailable',text:variant?.rules??'',rules,squads:formations.map(f=>{
      const cards=teamView(data,accountId,f.name,{},f.id).cards;
      return {id:f.id,name:f.name,version:f.version??1,...squadEligibility(cards,evaluated,owned),needsMain:rules.required&&!cards.some(c=>c.identity?.id===main?.id),mainOwned:!!main&&owned.has(main.id),notes:cards.flatMap(c=>{
        if(c.identity&&!owned.has(c.identity.id))return [`${c.name}: Not owned on this account.`];
        const result=evaluated.get(c.identity?.id);
        return result&&(result.featRequired||result.status!=='pass')?[`${c.name}: ${result.reason}`]:[];
      })};
    })};
  });
  const ranked=[...formations].sort((a,b)=>{
    const score=f=>Math.min(...variants.map(v=>v.squads.find(s=>s.id===f.id)?.percent??-1));
    const order=f=>TEAM_ORDER.includes(f.name)?TEAM_ORDER.indexOf(f.name):TEAM_ORDER.length;
    return score(b)-score(a)||order(a)-order(b)||(b.version??1)-(a.version??1);
  });
  return {variants,formations:ranked,main,state:states.get(main?.id),snapshot};
}
