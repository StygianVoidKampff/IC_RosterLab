// Emmotes/ic_wiki data adapter. MIT notice: ../vendor/ic_wiki/LICENSE.
export const WIKI_SOURCE='https://emmotes.github.io/ic_wiki/';
const text=value=>String(value??'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<br\s*\/?>|<\/p>|<\/li>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\[\/?(?:color|size|b|i)[^\]]*\]/gi,'').trim().slice(0,20000);
const named=rows=>(Array.isArray(rows)?rows:[]).slice(0,200).map(row=>({name:text(row.name),description:text(row.desc??row.long_description??row.description),level:(row.raw??[]).find(r=>Number.isFinite(r.required_level))?.required_level??null}));
function publicFeat(f){
  const feat={name:text(f.name),description:text(f.effect),source:text(f.source),changes:[]};
  if(Number.isInteger(f.rarity))feat.rarity=f.rarity;
  if(Number.isSafeInteger(f.id))feat.id=f.id;
  for(const effect of Array.isArray(f.effects)?f.effects:[]){
    const [type,key,value]=String(effect).split(',');
    if(type==='increase_ability_score'&&['str','dex','con','int','wis','cha'].includes(key)&&/^\d+$/.test(value))
      feat.changes.push(key.toUpperCase()+' +'+value);
    if(type==='change_hero_alignment_tag'){
      const axis={lawful:'Lawful',lcneutral:'Neutral',chaotic:'Chaotic'}[key];
      const moral={good:'Good',geneutral:'Neutral',evil:'Evil'}[value];
      if(axis&&moral)feat.changes.push(axis==='Neutral'&&moral==='Neutral'?'True Neutral':axis+' '+moral);
    }
  }
  return feat;
}
export function normalizeWiki(raw){
  if(!Array.isArray(raw?.data)||!raw.data.length)throw Error('The champion wiki returned an unrecognized format.');
  const seen=new Set();
  return raw.data.filter(c=>Number.isInteger(c.id)&&(c.seat==null||Number.isInteger(c.seat)&&c.seat>=0&&c.seat<=12)&&typeof c.name==='string').map(c=>{
    if(seen.has(c.id))throw Error('The champion wiki contains duplicate identities.');seen.add(c.id);
    const slug=/^[a-z0-9_-]+$/.test(c.fName)?c.fName:'';
    return {id:c.id,name:text(c.name),fullName:text(c.nameFull||c.name),shortName:text(c.nameShort),seat:c.seat||null,roles:text(c.roles),species:text(c.species),classes:text(c.classes),alignment:text(c.alignment),gender:text(c.gender),affiliations:text(c.affiliations),affiliationsKnown:typeof c.affiliations==='string',backstory:text(c.backstory),spoiler:!!c.spoiler,stats:(c.stats??[]).slice(0,6).map(n=>n!=null&&Number.isFinite(Number(n))?Number(n):null),potentialStats:(c.statsFeats??[]).slice(0,6).map(n=>n!=null&&Number.isFinite(Number(n))?Number(n):null),patrons:(c.patrons??[]).filter(p=>p&&p!=='-').map(text),abilities:named(c.abilities),specializations:named(c.specs),attacks:named([...(c.attacks?.base??[]),...(c.attacks?.ult??[])]),equipment:(c.items??[]).slice(0,6).map((slot,index)=>({slot:index+1,name:text(slot.items?.at(-1)?.name),description:text(slot.effect)})),feats:(c.feats?.normal??[]).slice(0,200).map(publicFeat),source:WIKI_SOURCE+(slug?'#'+slug:''),portrait:`https://ic-img.byteglow.com/img/champions/${c.id}.png`};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
async function readChampionReference(bucket,{fetchPublic=fetch,now=Date.now,force=false}={}){
  const stored=await bucket.get('public-champion-wiki/v3'),cached=stored?await stored.json():null;
  if(!force&&cached?.featCatalogVersion===2&&now()-Date.parse(cached.checkedAt)<86400000)return cached;
  try{
    const response=await fetchPublic(WIKI_SOURCE+'championData.json',{signal:AbortSignal.timeout(20000),redirect:'error'});
    if(!response.ok)throw Error();
    const body=await response.text();if(body.length>8000000)throw Error();
    const champions=normalizeWiki(JSON.parse(body));if(!champions.length)throw Error();
    const result={champions,featCatalogVersion:2,source:WIKI_SOURCE,credit:'Champion reference by Emmotes’ Idle Champions Wiki',checkedAt:new Date(now()).toISOString()};
    await bucket.put('public-champion-wiki/v3',JSON.stringify(result));return result;
  }catch{if(cached)return {...cached,stale:true};throw Error('Champion wiki is unavailable. Try again shortly.');}
}

const pendingReferences=new WeakMap();
export function loadChampionReference(bucket,options={}){
  if(pendingReferences.has(bucket))return pendingReferences.get(bucket);
  const pending=readChampionReference(bucket,options).finally(()=>{if(pendingReferences.get(bucket)===pending)pendingReferences.delete(bucket);});
  pendingReferences.set(bucket,pending);return pending;
}
