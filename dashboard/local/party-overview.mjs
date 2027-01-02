import {readArchivedGameSync} from './sync-archive.mjs';

const list=value=>Array.isArray(value)?value:[];
const label=value=>typeof value==='string'?value.trim().slice(0,160)||null:null;
function number(value){
  if(typeof value==='string'&&/^-?\d+$/.test(value))value=Number(value);
  return Number.isSafeInteger(value)?value:null;
}
function natural(value){
  const n=number(value);
  return n!==null&&n>=0?n:null;
}
const positive=value=>natural(value)||null;
const positions=value=>list(value).map(positive);

function target(def,patron,tier){
  if(!def||patron===null||/^free play$/i.test(label(def.name)??''))return null;
  if(!patron)return positive(list(def.objectives)[0]?.area);
  const objectives=def.patron_objectives?.[patron];
  const rows=objectives?.[tier]??(Object.keys(objectives??{}).length===1?Object.values(objectives)[0]:null);
  return positive(list(rows).find(o=>o?.condition==='complete_area')?.area);
}

// Explicit allowlist: never forward raw game records to the browser.
export function normalizeParties(details){
  const result=new Map();
  for(const instance of list(details?.game_instances)){
    const id=positive(instance?.game_instance_id);
    if(!id||result.has(id))continue;
    const current=number(instance.current_adventure_id);
    const adventureId=positive(current);
    const running=!!adventureId;
    const defs=list(instance.defines?.adventure_defines);
    const matches=n=>defs.find(def=>positive(def?.id)===n);
    const def=running?matches(adventureId):null;
    const baseId=positive(def?.variant_adventure_id);
    const base=baseId?matches(baseId):defs.length===2&&def===defs[0]?defs[1]:null;
    const patronId=running?natural(instance.current_patron_id):null;
    const saves=running?list(instance.formation_saves_v2).filter(s=>list(s?.formation).length)
      .map(s=>({name:label(s.name),favorite:natural(s.favorite),formation:positions(s.formation)})):[];
    result.set(id,{
      id,active:positive(details.active_game_instance_id)===id,name:label(instance.custom_name),
      status:running?'adventure':current===-1?'map':'unknown',adventureId,
      adventure:label(base?.name)??label(def?.name),variant:base?label(def?.name):null,
      patronId,goal:target(def,patronId,positive(instance.current_patron_tier)),
      area:running?natural(instance.current_area):null,highest:running?natural(instance.highest_area):null,
      elapsed:running?natural(instance.seconds_since_reset):null,gems:running?natural(instance.stats?.this_reset_gems_earned):null,
      formation:running?positions(instance.formation):[],saves
    });
  }
  return [...result.values()].sort((a,b)=>a.id-b.id);
}

export function partyReader(directory,read=readArchivedGameSync){
  const cache=new Map();
  return async function overview(project,accountId){
    const snapshot=project.snapshots.filter(s=>s.account_id===accountId)
      .sort((a,b)=>b.provenance.imported_at.localeCompare(a.provenance.imported_at))[0];
    const sync=snapshot?.provenance.raw_sync_id;
    if(!sync)return {observedAt:null,parties:[]};
    if(cache.get(accountId)?.sync===sync)return cache.get(accountId).overview;
    const envelope=await read(directory,accountId,sync);
    if(envelope.account_id!==accountId||envelope.sync_id!==sync)throw Error('Snapshot mismatch');
    const details=envelope.response?.details??envelope.response?.raw_response?.details;
    const overview={observedAt:snapshot.provenance.imported_at,parties:normalizeParties(details)};
    cache.set(accountId,{sync,overview});
    return overview;
  };
}
