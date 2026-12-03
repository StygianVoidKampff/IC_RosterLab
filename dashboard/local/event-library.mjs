import fs from 'node:fs';
import {eventText,parseEventSources,EVENT_SOURCE_URLS} from '../worker/event-research.mjs';

const steamFeed='https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=627690&count=100&maxlength=0&feeds=steam_community_announcements';
const archive=new URL('https://emmotes.github.io/ic_spoilers/archive.html');
const day=86_400_000;
const reference=JSON.parse(fs.readFileSync(new URL('./event-variant-reference.json',import.meta.url),'utf8'));
const slug=name=>name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const plain=text=>eventText(text.replace(/\[\/?[a-z][^\]]*\]/gi,''));

export function readEventAugments(contents){
  const section=String(contents??'').match(/\[h[1-3]\]Event Augments\[\/h[1-3]\]([\s\S]*?)(?=\[h[1-3]\]|$)/i)?.[1];
  if(!section)return null;
  return [...section.matchAll(/\[\*\]([\s\S]*?)(?=\[\/\*\]|\[\*\]|\[\/list\]|$)/gi)].map(([,raw])=>plain(raw).slice(0,1200)).filter(Boolean).slice(0,12);
}

export function readPublishedEvents(feed){
  const rows=feed?.appnews?.newsitems;
  if(!Array.isArray(rows))throw Error('The publisher feed returned an unexpected format.');
  return rows.flatMap(row=>{
    const contents=row.contents??'';
    const title=(row.title??'').match(/^(.+?) is here with .+!$|^New Event:\s*(.+?)\s+20\d\d!?$|^(.+?)\s+20\d\d Event!?$|^(.+?)\s+\d{1,2}!?$/i);
    const flexSection=contents.match(/\[h[1-3]\]Flex Champions\[\/h[1-3]\][\s\S]*?\[table[^\]]*\]([\s\S]*?)\[\/table\]/i);
    if(!title||!flexSection||!Number.isFinite(row.date)||!/^\d+$/.test(row.gid))return [];
    const name=title.slice(1).find(Boolean);
    const flex=[...flexSection[1].matchAll(/\[td\]([\s\S]*?)\[b\]SEAT\s+(\d+)\[\/b\][\s\S]*?\[\/td\]/gi)].map(([,raw,seat])=>{
      const label=plain(raw);
      return {name:label.replace(/^REBALANCED\s+|\s*[-–]\s*REBALANCED!?$/gi,'').trim(),seat:Number(seat),role:/REBALANCED/i.test(label)?'Rebalanced flex':'Flex'};
    });
    const featuredSection=contents.slice(0,flexSection.index).split(/\[h[1-3]\]Featured Champions?\[\/h[1-3]\]/i).at(-1);
    const featured=[...featuredSection.matchAll(/\[h[1-3]\]([^\[\r\n]+)\[\/h[1-3]\]/gi)].map(([,label])=>({name:plain(label),seat:null,role:'Featured'}));
    if(!featured.length||!flex.length)return [];
    return [{id:row.gid,name,start:new Date(row.date*1000).toISOString(),source:'https://store.steampowered.com/news/app/627690/view/'+row.gid,augments:readEventAugments(contents),champions:[...featured,...flex]}];
  }).sort((a,b)=>b.start.localeCompare(a.start));
}

export function readArchiveVariants(html){
  return [...html.matchAll(/<strong>\s*Variant\s+([123]):\s*([^<]+)<\/strong>\s*\(Complete Area (\d+)\)\s*<\/p>\s*<blockquote>([\s\S]*?)<\/blockquote>/gi)].map(([,number,name,area,rules])=>({
    number:Number(number),name:eventText(name),tier1:Number(area),
    rules:eventText(rules)
  }));
}

// Upcoming dates and rosters remain explicitly tentative, separate from published releases.
export function readUpcomingEvents(preview,roster,catalog=[]){
  return [...preview.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].flatMap(([,heading])=>{
    const match=eventText(heading).match(/^(.+?)\s+-\s+(\d{1,2})\s+([A-Za-z]+)\s+(20\d\d)$/);
    if(!match)return [];
    const [,name,date,month,year]=match;
    const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
    const monthIndex=months.findIndex(value=>value.toLowerCase()===month.toLowerCase());
    if(monthIndex<0)return [];
    const start=new Date(Date.UTC(Number(year),monthIndex,Number(date))).toISOString();
    const pack=parseEventSources(preview,roster,name,catalog);
    if(!pack.options.length)return [];
    return [{id:`preview-${slug(name)}-${year}`,name,start,source:EVENT_SOURCE_URLS[0],isSpoiler:true,
      champions:pack.options.map(option=>({name:option.name,seat:option.seat,role:option.upcoming_change??'Recurring roster',previewSource:option.preview_url}))}];
  });
}

async function getPublic(url,fetchPublic){
  const response=await fetchPublic(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Public source unavailable.');
  return response;
}

// Public definitions require no account credentials. Archived spoiler pages expire,
// so use the game's explicit adventure relationships to recover recurring variants.
export function readDefinitionVariants(definitions,championName){
  const hero=definitions?.hero_defines?.find(h=>[h.name,h.english_name].some(name=>name&&slug(name)===slug(championName)));
  if(!hero)return [];
  const adventures=definitions.adventure_defines??[];
  const bases=adventures.filter(a=>!a.repeatable&&!a.variant_adventure_id&&a.requirements?.some(r=>r.hero_unlocked===hero.id&&r.events_v2_id));
  for(const base of bases){
    const variants=adventures.filter(a=>!a.repeatable&&a.variant_adventure_id===base.id).map(a=>({
      adventure_id:a.id,name:eventText(a.name),rules:eventText(a.restrictions_text??''),
      tier1:a.objectives?.find(o=>o.condition==='complete_area')?.area
    })).sort((a,b)=>a.tier1-b.tier1);
    if(variants.length===3&&variants.every((v,i)=>v.tier1===[75,125,175][i]&&v.rules))return variants.map((v,i)=>({...v,number:i+1}));
  }
  return [];
}

async function publicAdventureDefinitions(fetchPublic){
  const post=async(server,call,params={})=>{
    const response=await fetchPublic(server+'post.php',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),body:new URLSearchParams({call,language_id:'1',mobile_client_version:'99999',localization_aware:'true',...params})});
    if(!response.ok)throw Error('Public definitions unavailable.');
    const result=await response.json();if(result.success!==true)throw Error('Public definitions unavailable.');return result;
  };
  const discovery=await post('https://master.idlechampions.com/~idledragons/','getPlayServerForDefinitions');
  const server=new URL(discovery.play_server);
  if(server.protocol==='http:')server.protocol='https:';
  if(server.protocol!=='https:'||!/^ps[a-z0-9-]+\.idlechampions\.com$/i.test(server.hostname)||server.pathname!=='/~idledragons/'||server.port||server.username||server.password||server.search||server.hash)throw Error('Invalid definitions server.');
  return post(server.href,'getdefinitions',{supports_chunked_defs:'0',filter:'hero_defines,adventure_defines'});
}

export async function syncPublishedEvents(bucket,catalog,{includeSpoilers=false,fetchPublic=fetch,now=Date.now}={}){
  let feed,links,preview,roster;
  try{
    [feed,links,preview,roster]=await Promise.all([
      getPublic(steamFeed,fetchPublic).then(response=>response.json()),
      includeSpoilers?getPublic(archive,fetchPublic).then(response=>response.text()).catch(()=>''):'',
      includeSpoilers?getPublic(EVENT_SOURCE_URLS[0],fetchPublic).then(response=>response.text()):'',
      includeSpoilers?getPublic(EVENT_SOURCE_URLS[1],fetchPublic).then(response=>response.text()):''
    ]);
  }catch{
    throw Error('Could not reach an event source. Saved events are unchanged. Try Sync again.');
  }
  const releases=readPublishedEvents(feed).slice(0,2);
  if(!releases.length)throw Error('No event rosters were recognized in the publisher feed.');
  if(includeSpoilers){
    const upcoming=readUpcomingEvents(preview,roster,catalog);
    if(!upcoming.length)throw Error('No upcoming events were recognized in the spoiler preview. Saved events are unchanged.');
    releases.push(...upcoming.filter(event=>!releases.some(release=>slug(release.name)===slug(event.name)&&release.start.slice(0,4)===event.start.slice(0,4))));
  }
  const archivePages=new Map([...links.matchAll(/href="(?:\/ic_spoilers\/)?archive\/([a-z0-9]+)\.html"/gi)].map(([,key])=>[key,new URL('archive/'+key+'.html',archive).href]));
  const checkedAt=new Date(now()).toISOString();
  const previous=await savedEvents(bucket);
  for(const release of releases){
    const stored=previous.events.find(event=>event.id===release.id);
    release.champions=await Promise.all(release.champions.map(async champion=>{
      const identity=catalog.find(entry=>slug(entry.name)===slug(champion.name));
      const fallback=reference[champion.name];
      const saved=stored?.champions.find(entry=>entry.name===champion.name);
      const key=slug(champion.name);
      const source=champion.previewSource??archivePages.get(key);
      const variants=source?await getPublic(source,fetchPublic).then(response=>response.text()).then(readArchiveVariants).catch(()=>[]):[];
      if(variants.length===3)return {...champion,seat:champion.seat??identity?.seat??null,source,variants};
      return {...champion,seat:champion.seat??identity?.seat??null,source:saved?.source??fallback?.source??null,variants:saved?.variants?.length?saved.variants:fallback?.variants??[]};
    }));
    release.checkedAt=checkedAt;
  }
  const events=[...releases,...previous.events.filter(event=>!releases.some(release=>release.id===event.id||event.isSpoiler&&slug(release.name)===slug(event.name)&&release.start.slice(0,4)===event.start.slice(0,4)))].sort((a,b)=>b.start.localeCompare(a.start));
  if(includeSpoilers&&events.some(e=>e.champions.some(c=>c.variants?.length!==3))){
    const definitions=await publicAdventureDefinitions(fetchPublic).catch(()=>null);
    if(definitions)for(const event of events)for(const champion of event.champions){
      if(champion.variants?.length===3)continue;
      const variants=readDefinitionVariants(definitions,champion.name);
      if(variants.length===3)Object.assign(champion,{variants,source:'https://www.idlechampions.com/',variantSource:'idle_champions_server'});
    }
  }
  const state={events,syncedAt:checkedAt,spoilersSyncedAt:includeSpoilers?checkedAt:previous.spoilersSyncedAt??null};
  await bucket.put('public-event-library/v1',JSON.stringify(state));
  return eventLibrary(state);
}

function eventLibrary({events=[],syncedAt=null,spoilersSyncedAt=null}){
  const now=Date.now();
  const active=events.find(event=>!event.isSpoiler&&Date.parse(event.start)<=now&&now-Date.parse(event.start)<21*day);
  return {events,currentId:active?.id??null,syncedAt,spoilersSyncedAt};
}

export async function savedEvents(bucket){
  const stored=await bucket.get('public-event-library/v1');
  return eventLibrary(stored?await stored.json():{});
}

export function createEventSync(bucket,catalog,{now=Date.now,...options}={}){
  let queue=Promise.resolve(),lastAttempt=new Map();
  return ({includeSpoilers=false,onlyIfStale=false}={})=>{
    const pending=queue.catch(()=>{}).then(async()=>{
      const previous=await savedEvents(bucket),key=includeSpoilers?'spoilersSyncedAt':'syncedAt';
      if(onlyIfStale&&((now()-Date.parse(previous[key])<day)||(now()-(lastAttempt.get(key)??-Infinity)<3600000)))return previous;
      lastAttempt.set(key,now());
      return syncPublishedEvents(bucket,catalog,{...options,includeSpoilers,now});
    });
    queue=pending;
    return pending;
  };
}
