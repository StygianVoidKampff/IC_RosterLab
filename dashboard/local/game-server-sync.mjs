// Adapted from Emmotes/ic_servercalls (MIT), commit 255d9159262e9416942cf9e222a790f2d2ce7ccc.
// See ../vendor/ic_servercalls/LICENSE. This module exposes account reads only.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const SERVER_SOURCE={id:'idle_champions_server',name:'Idle Champions game servers',website:'https://www.idlechampions.com/',credit:'Direct account reads via Emmotes/ic_servercalls (MIT). Original account reference and portraits powered by Byteglow.'};
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const integer=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>{
  const number=typeof value==='number'?value:typeof value==='string'&&/^\d+$/.test(value)?Number(value):NaN;
  if(!Number.isSafeInteger(number)||number<min||number>max)fail('Game data contained an invalid numeric field.');return number;
};
// Scales may include a fractional balance; retain only whole spendable units.
const wholeScales=value=>{
  if(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value))return integer(value.split('.')[0]);
  if(typeof value==='number'&&Number.isFinite(value)&&value>=0)return integer(Math.trunc(value));
  fail('Game data contained an invalid numeric field.');
};
function serverUrl(value){
  let url;try{url=new URL(value);}catch{fail('Game server discovery returned an invalid address.');}
  if(url.protocol==='http:')url.protocol='https:';
  if(url.protocol!=='https:'||!/(?:^master|^ps[a-z0-9-]+)\.idlechampions\.com$/i.test(url.hostname)||url.pathname!=='/~idledragons/'||url.port||url.username||url.password||url.search||url.hash)fail('Game server discovery returned an unrecognized address.');
  return url.href;
}
export async function readGameAccount(credentials,{fetchPublic=fetch}={}){
  if(typeof credentials?.user_id!=='string'||typeof credentials?.hash!=='string'||!credentials.user_id||!credentials.hash)fail('Save credentials for this account in Settings first.');
  let server='https://master.idlechampions.com/~idledragons/';
  const boiler={language_id:'1',timestamp:'0',request_id:'0',mobile_client_version:'99999',include_free_play_objectives:'true',instance_key:'1',offline_v2_build:'1',localization_aware:'true'};
  const permitted=new Set(['getPlayServerForDefinitions','getuserdetails','getdefinitions']);
  async function call(name,params={}){
    if(!permitted.has(name))fail('Unsupported game read.');
    for(let attempt=0;attempt<4;attempt++){
      let result;
      try{
        const response=await fetchPublic(server+'post.php',{method:'POST',body:new URLSearchParams({...boiler,call:name,...params}),redirect:'error',signal:AbortSignal.timeout(30000)});
        if(!response.ok)throw Error();result=await response.json();
      }catch{fail('Could not read the game server. Your saved roster is unchanged.');}
      if(result.switch_play_server){server=serverUrl(result.switch_play_server);continue;}
      if(result.success!==true)fail(/Security hash failure/i.test(String(result.failure_reason))?'The game server rejected this account’s credentials. Check its userId and hash in Settings.':'The game server could not complete the roster read. Your saved roster is unchanged.');
      return result;
    }
    fail('The game server kept redirecting. Try syncing again.');
  }
  const discovery=await call('getPlayServerForDefinitions');server=serverUrl(discovery.play_server);
  const user=await call('getuserdetails',{user_id:credentials.user_id,hash:credentials.hash});
  const definitions=await call('getdefinitions',{supports_chunked_defs:'0',new_achievements:'1',challenge_sets_no_deltas:'0',filter:'hero_defines,legendary_effect_defines,hero_feat_defines,loot_defines'});
  return {details:user.details,definitions,raw_response:user};
}

function effectText(definition,level){
  if(!definition||!Array.isArray(definition.effects)||!definition.effects.length)fail('A Legendary effect definition is missing. Your saved roster is unchanged.');
  return definition.effects.map(effect=>{
    if(typeof effect.description!=='string')fail('A Legendary description is missing.');
    const base=Number(effect.effect_string?.split(',')[1]);
    const amount=base*2**(level-1);
    return Number.isFinite(amount)?effect.description.replace(/\$\(amount\)|\$amount\b/g,amount.toLocaleString('en-US',{maximumFractionDigits:4})):effect.description;
  }).join(' ');
}

// Only cumulative counters. Never infer a lifetime count from a reset or adventure field.
const lifetimeFields=new Map([
  [22,{'Humanoids':'zorbu_lifelong_hits_humanoid','Beasts':'zorbu_lifelong_hits_beast','Undead':'zorbu_lifelong_hits_undead','Aberrations':'zorbu_lifelong_hits_aberration'}],
  [61,{'Persistent Focus':'JaheiraPersistentFocusStacks'}],
  [102,{'Lost Memories':'naharas_lost_memories'}],
  [126,{'Event tokens':'strongheart_event_token_collected'}],
  [140,{Stars:'jangsao_star_collector_stacks'}],
  [146,{Murder:'the_dark_urge_murder_stacks'}],
  [148,{'Electrum chests':'diana_electrum_collected'}],
  [152,{Scales:'bobby_scales_collected'}],
  [153,{'Mortal Pawn':'kas_mortal_pawn_stacks_all_time'}],
  [157,{'Corrupted gems':'eric_corrupted_gems_collected'}],
  [160,{Reagents:'sheila_reagents_collected'}],
  [163,{'Time Gate pieces':'hank_time_gate_pieces_collected'}],
  [166,{Books:'cazrin_books_collected'}]
]);

export function lifetimeCounters(id,stats){
  const counters=[];
  for(const [label,key] of Object.entries(lifetimeFields.get(id)??{})){
    const raw=stats?.[key];
    if((typeof raw==='string'||typeof raw==='number')&&/^\d+$/.test(String(raw))&&Number.isSafeInteger(Number(raw))){
      counters.push({label,value:Number(raw)});
    }
  }
  return counters;
}

export function normalizeGameAccount(project,accountId,{details,definitions,archive_id},now=Date.now()){
  if(!project.accounts.some(a=>a.id===accountId))fail('Unknown account.');
  if(!Array.isArray(details?.heroes)||!Array.isArray(details?.loot)||!Array.isArray(definitions?.hero_defines)||!Array.isArray(definitions?.legendary_effect_defines)||!details.legendary_details?.legendary_items)fail('Incomplete game server response. Your saved roster is unchanged.');
  // Historical snapshots are immutable. Avoid cloning the entire account history on every refresh.
  const next={...structuredClone({...project,snapshots:[]}),snapshots:[...project.snapshots]},catalog=new Map(next.champions.map(c=>[c.id,c]));
  const previousSnapshot=next.snapshots.filter(s=>s.account_id===accountId).sort((a,b)=>a.provenance.imported_at.localeCompare(b.provenance.imported_at)).at(-1);
  const previousStates=new Map((previousSnapshot?.champions??[]).map(c=>[c.id,c]));
  const heroes=new Map(definitions.hero_defines.map(h=>[Number(h.id),h]));
  const effects=new Map(definitions.legendary_effect_defines.map(e=>[Number(e.id),e]));
  const featDefs=new Map((definitions.hero_feat_defines??[]).map(f=>[Number(f.id),f]));
  const accountHeroes=new Map(details.heroes.map(h=>[Number(h.hero_id),h]));
  const owned=new Set(details.heroes.filter(h=>Number(h.owned)===1).map(h=>integer(h.hero_id,1)));
  if(!owned.size)fail('The server returned an empty owned roster. Your saved roster is unchanged.');
  const demo=next.demo_seed;
  if(demo&&[...owned].some(id=>!demo.champion_ids.includes(id))){
    const ids=new Set(demo.champion_ids),names=new Set(next.champions.filter(c=>ids.has(c.id)).map(c=>c.name));
    next.champions=next.champions.filter(c=>!ids.has(c.id));for(const id of ids)catalog.delete(id);
    next.snapshots=next.snapshots.filter(s=>!demo.snapshot_ids.includes(s.id));
    for(const row of [...next.formation_templates,...next.formation_instances]){
      row.recipe.choice_groups=row.recipe.choice_groups.map(g=>({...g,options:g.options.filter(n=>!names.has(n))})).filter(g=>g.options.length);
      if(names.has(row.recipe.dps))row.recipe.dps=null;
      row.recipe.role_overrides=row.recipe.role_overrides.filter(r=>!names.has(r.champion));
      if(demo.formation_ids.includes(row.id)||demo.template_ids.includes(row.id))row.recipe.notes=[];
    }
    for(const a of next.accounts)if(demo.account_ids.includes(a.id)&&a.label===a.platform+' demo')a.label=a.platform;
    for(const profile of next.profiles)if(profile.label==='Demo player')profile.label='Local player';
    delete next.demo_seed;
  }
  for(const id of owned){
    const def=heroes.get(id);if(!def||typeof def.name!=='string')fail('An owned champion definition is missing.');
    const seat=integer(def.seat_id,1,12);
    if(!catalog.has(id)){
      const entry={id,name:def.english_name||def.name,seat,roles:null,portrait_url:`https://ic-img.byteglow.com/img/champions/${id}.png`,source_id:SERVER_SOURCE.id};
      next.champions.push(entry);catalog.set(id,entry);
    }else if(catalog.get(id).seat!==seat)fail('An existing champion seat changed. Review the definition before syncing.');
  }
  // Retain safe identities for account-visible unowned champions too, so squad
  // planning is not restricted to the already-unlocked roster. No gear is assumed.
  for(const [id,def] of heroes){
    const seat=Number(def?.seat_id);
    if(catalog.has(id)||!accountHeroes.has(id)||!Number.isInteger(id)||id<1||typeof def?.name!=='string'||!Number.isInteger(seat)||seat<1||seat>12)continue;
    const entry={id,name:def.english_name||def.name,seat,roles:null,portrait_url:`https://ic-img.byteglow.com/img/champions/${id}.png`,source_id:SERVER_SOURCE.id};
    next.champions.push(entry);catalog.set(id,entry);
  }
  const caps=new Map((definitions.loot_defines??[]).filter(d=>Array.isArray(d.max_level))
    .map(d=>[d.hero_id+'/'+d.slot_id+'/'+d.rarity,d.max_level]));
  const items=new Map();
  for(const item of details.loot){
    if(!owned.has(Number(item.hero_id)))continue;
    const slot=integer(item.slot_id,1,6),id=integer(item.hero_id,1),key=`${id}/${slot}`;
    const previous=items.get(key);
    if(!previous||Number(item.rarity)>Number(previous.rarity)||Number(item.rarity)===Number(previous.rarity)&&Number(item.enchant)>Number(previous.enchant))items.set(key,item);
  }
  const champions=[...catalog.values()].map(identity=>{
    if(!owned.has(identity.id))return {id:identity.id,owned:false,gear:[]};
    const gear=Array.from({length:6},(_,index)=>{
      const slot=index+1,item=items.get(`${identity.id}/${slot}`);
      const leg=details.legendary_details.legendary_items[String(identity.id)]?.[String(slot)];
      if(!item){
        if(leg||previousStates.get(identity.id)?.gear.some(g=>g.slot===slot))fail(`The response has incomplete gear data for ${identity.name}, slot ${slot}, which was previously equipped. Your saved roster is unchanged.`);
        return null;
      }
      let legendary=null;
      if(leg){const level=integer(leg.level,1,100),definition=effects.get(integer(leg.effect_id,1));legendary={legendary_level:level,effect:effectText(definition,level),base_effect:effectText(definition,1)};}
      const gearItem={slot,item_level:integer(item.enchant)+1,legendary};
      for(const [key,min,max] of [['rarity',1,4],['gild',0,2],['pigment',0,15]]){
        const value=String(item[key]);
        if(/^\d+$/.test(value)&&Number(value)>=min&&Number(value)<=max)gearItem[key]=Number(value);
      }
      // The game stores enchantments from zero, including each finish's cap.
      const cap=caps.get(identity.id+'/'+slot+'/'+gearItem.rarity)?.[gearItem.gild];
      if(Number.isSafeInteger(Number(cap))&&Number(cap)>0)gearItem.item_level_cap=Number(cap)+1;
      return gearItem;
    }).filter(Boolean);
    const state={id:identity.id,owned:true,gear,empty_slots:Array.from({length:6},(_,i)=>i+1).filter(slot=>!gear.some(g=>g.slot===slot))},hero=accountHeroes.get(identity.id);
    const counters=lifetimeCounters(identity.id,details.stats);
    if(counters.length)state.lifetime_counters=counters;
    if(Array.isArray(hero.unlocked_feats)&&Array.isArray(hero.active_feats)&&hero.feat_slots!=null&&Array.isArray(definitions.hero_feat_defines)){
      const legendaryIds=[...new Set((hero.legendary_feats??[]).map(id=>integer(id,1)))];
      const ownedIds=[...new Set([...hero.unlocked_feats.map(id=>integer(id,1)),...legendaryIds])],equippedIds=hero.active_feats.filter(id=>Number(id)>0).map(id=>integer(id,1));
      if(equippedIds.some(id=>!ownedIds.includes(id)))fail('An equipped feat is missing from the owned inventory. Your saved roster is unchanged.');
      state.feats={slots:integer(hero.feat_slots,0,10),equipped_ids:equippedIds,owned:ownedIds.map(id=>{
        const def=featDefs.get(id);
        if(!def||Number(def.hero_id)!==identity.id)fail('An owned feat definition is missing. Your saved roster is unchanged.');
        const stat_bonuses=[0,0,0,0,0,0];let alignment=null;
        for(const effect of def.effects??[]){
          const [type,key,value]=String(effect.effect_string??'').split(',');
          const index=['str','dex','con','int','wis','cha'].indexOf(key);
          if(type==='increase_ability_score'&&index>=0)stat_bonuses[index]+=integer(value,0,100);
          if(type==='change_hero_alignment_tag'){
            const lawful={lawful:'Lawful',lcneutral:'Neutral',chaotic:'Chaotic'}[key],good={good:'Good',geneutral:'Neutral',evil:'Evil'}[value];
            if(lawful&&good)alignment=lawful==='Neutral'&&good==='Neutral'?'True Neutral':`${lawful} ${good}`;
          }
        }
        return {id,name:String(def.name),stat_bonuses,alignment};
      })};
      if(hero.legendary_feats!=null)state.feats.legendary_ids=legendaryIds;
      if(equippedIds.filter(id=>!legendaryIds.includes(id)).length>state.feats.slots)fail('The equipped feat count exceeds available slots. Your saved roster is unchanged.');
    }
    return state;
  });
  const observed=new Date(now).toISOString();
  const snapshot={id:crypto.randomUUID(),account_id:accountId,provenance:{source_id:SERVER_SOURCE.id,ownership_synced_at:observed,gear_synced_at:observed,legendaries_synced_at:observed,imported_at:observed,import_method:'emmotes_ic_servercalls_readonly'},champions,resources:{scales:details.stats?.multiplayer_points==null?null:wholeScales(details.stats.multiplayer_points),reforge_cost:null,source_id:SERVER_SOURCE.id,observed_at:observed}};
  if(archive_id)snapshot.provenance.raw_sync_id=archive_id;
  if(!next.data_sources.some(s=>s.id===SERVER_SOURCE.id))next.data_sources.push(SERVER_SOURCE);
  next.snapshots.push(snapshot);next.accounts.find(a=>a.id===accountId).last_synced_at=observed;
  return {project:next,snapshot};
}

// Reserve one slot for the incoming sync before cloning and validating the project.
function reserveSnapshot(project,accountId){
  const rows=project.snapshots.filter(s=>s.account_id===accountId);
  if(rows.length<5)return false;
  const keep=new Set(rows.sort((a,b)=>Date.parse(a.provenance.imported_at)-Date.parse(b.provenance.imported_at)).slice(-4).map(s=>s.id));
  function references(value){
    if(!value||typeof value!=='object')return;
    if(typeof value.snapshot_id==='string')keep.add(value.snapshot_id);
    for(const child of Object.values(value))references(child);
  }
  for(const [key,value] of Object.entries(project))if(key!=='snapshots')references(value);
  const before=project.snapshots.length;
  project.snapshots=project.snapshots.filter(s=>s.account_id!==accountId||keep.has(s.id));
  return project.snapshots.length<before;
}

export function saveGameAccount(projectFile,accountId,result){
  // Read after the network call so newer formation/benchmark saves are preserved.
  const project=JSON.parse(fs.readFileSync(projectFile,'utf8'));
  const trimmed=reserveSnapshot(project,accountId);
  const normalized=normalizeGameAccount(project,accountId,result);
  const validator=fileURLToPath(new URL('../../scripts/validate_sync.py',import.meta.url));
  const temporary=projectFile+'.'+crypto.randomUUID()+'.tmp';
  try{
    fs.writeFileSync(temporary,JSON.stringify(normalized.project),{flag:'wx',mode:0o600});
    const fd=fs.openSync(temporary,'r');
    try{
      const checked=spawnSync('python',[validator],{stdio:[fd,'ignore','ignore'],windowsHide:true,timeout:15000});
      if(checked.status!==0)fail('The synchronized data failed project validation. Your saved roster is unchanged.');
    }finally{fs.closeSync(fd);}
    const recovery=projectFile+'.before-retention.json';
    if(trimmed&&!fs.existsSync(recovery)){
      const temp=recovery+'.'+crypto.randomUUID()+'.tmp';
      try{
        fs.copyFileSync(projectFile,temp,fs.constants.COPYFILE_EXCL);
        fs.chmodSync(temp,0o600);
        fs.renameSync(temp,recovery);
      }finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
    }
    fs.copyFileSync(projectFile,projectFile+'.before-sync.json');
    fs.chmodSync(projectFile+'.before-sync.json',0o600);
    fs.renameSync(temporary,projectFile);
  }
  finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return normalized;
}
