import fs from 'node:fs';
import {eventText} from '../worker/event-research.mjs';

const steamFeed='https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=627690&count=40&maxlength=0&feeds=steam_community_announcements';
const archive=new URL('https://emmotes.github.io/ic_spoilers/archive.html');
const day=86_400_000;
const reference=JSON.parse(fs.readFileSync(new URL('./event-variant-reference.json',import.meta.url),'utf8'));
const slug=name=>name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const plain=text=>eventText(text.replace(/\[\/?[a-z][^\]]*\]/gi,''));

export function readPublishedEvents(feed){
  const rows=feed?.appnews?.newsitems;
  if(!Array.isArray(rows))throw Error('The publisher feed returned an unexpected format.');
  return rows.flatMap(row=>{
    const contents=row.contents??'';
    const title=(row.title??'').match(/^(.+?) is here with .+!$|^New Event:\s*(.+?)\s+20\d\d!?$|^(.+?)\s+20\d\d Event!?$/i);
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
    return [{id:row.gid,name,start:new Date(row.date*1000).toISOString(),source:'https://store.steampowered.com/news/app/627690/view/'+row.gid,champions:[...featured,...flex]}];
  }).sort((a,b)=>b.start.localeCompare(a.start));
}

export function readArchiveVariants(html){
  return [...html.matchAll(/<strong>\s*Variant\s+([123]):\s*([^<]+)<\/strong>\s*\(Complete Area (\d+)\)\s*<\/p>\s*<blockquote>([\s\S]*?)<\/blockquote>/gi)].map(([,number,name,area,rules])=>({
    number:Number(number),name:eventText(name),tier1:Number(area),
    rules:eventText(rules)
  }));
}

async function getPublic(url,fetchPublic){
  const response=await fetchPublic(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Public source unavailable.');
  return response;
}

export async function syncPublishedEvents(bucket,catalog,{includeSpoilers=false,fetchPublic=fetch}={}){
  let feed,links;
  try{
    [feed,links]=await Promise.all([
      getPublic(steamFeed,fetchPublic).then(response=>response.json()),
      includeSpoilers?getPublic(archive,fetchPublic).then(response=>response.text()).catch(()=>''):''
    ]);
  }catch{
    throw Error('Could not reach the publisher feed. Try Sync again.');
  }
  const releases=readPublishedEvents(feed).slice(0,2);
  if(!releases.length)throw Error('No event rosters were recognized in the publisher feed.');
  const archivePages=new Map([...links.matchAll(/href="(?:\/ic_spoilers\/)?archive\/([a-z0-9]+)\.html"/gi)].map(([,key])=>[key,new URL('archive/'+key+'.html',archive).href]));
  const checkedAt=new Date().toISOString();
  const previous=await savedEvents(bucket);
  for(const release of releases){
    const stored=previous.events.find(event=>event.id===release.id);
    release.champions=await Promise.all(release.champions.map(async champion=>{
      const identity=catalog.find(entry=>slug(entry.name)===slug(champion.name));
      const fallback=reference[champion.name];
      const saved=stored?.champions.find(entry=>entry.name===champion.name);
      const key=slug(champion.name);
      const source=archivePages.get(key);
      const variants=source?await getPublic(source,fetchPublic).then(response=>response.text()).then(readArchiveVariants).catch(()=>[]):[];
      if(variants.length===3)return {...champion,seat:champion.seat??identity?.seat??null,source,variants};
      return {...champion,seat:champion.seat??identity?.seat??null,source:saved?.source??fallback?.source??null,variants:saved?.variants?.length?saved.variants:fallback?.variants??[]};
    }));
    release.checkedAt=checkedAt;
  }
  const events=[...releases,...previous.events.filter(event=>!releases.some(release=>release.id===event.id))].sort((a,b)=>b.start.localeCompare(a.start));
  await bucket.put('public-event-library/v1',JSON.stringify({events}));
  return eventLibrary(events);
}

function eventLibrary(events){
  const now=Date.now();
  const active=events.find(event=>Date.parse(event.start)<=now&&now-Date.parse(event.start)<21*day);
  return {events,currentId:active?.id??null};
}

export async function savedEvents(bucket){
  const stored=await bucket.get('public-event-library/v1');
  return eventLibrary(stored?(await stored.json()).events:[]);
}
