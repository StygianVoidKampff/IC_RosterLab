import test from 'node:test';
import assert from 'node:assert/strict';
import {readPublishedEvents,readEventAugments,readUpcomingEvents,readArchiveVariants,readDefinitionVariants,createEventSync,savedEvents} from './local/event-library.mjs';
import {defaultEventId} from './dist/event-planner.mjs';

test('Planner defaults to a current event, otherwise the nearest upcoming event regardless of source order',()=>{
  const now=Date.parse('2026-11-26T12:00:00Z');
  const events=[
    {id:'winter',start:'2027-01-06T00:00:00Z',isSpoiler:true},
    {id:'simril',start:'2026-12-02T00:00:00Z',isSpoiler:true},
    {id:'feast',start:'2026-11-04T00:00:00Z'},
  ];
  assert.equal(defaultEventId(events,now),'simril');
  assert.equal(defaultEventId([{id:'active',start:'2026-11-20T00:00:00Z'},...events],now),'active');
  assert.equal(defaultEventId([{id:'ended',start:'2026-11-05T12:00:00Z'},...events],now),'simril');
  assert.equal(defaultEventId([{id:'preview',start:'2026-11-20T00:00:00Z',isSpoiler:true},{id:'published',start:'2026-11-20T00:00:00Z'}],now),'published');
  assert.equal(defaultEventId(events.filter(e=>!e.isSpoiler),now),'feast');
  assert.equal(defaultEventId([],now),null);
});

const contents='[h2]Featured Champions[/h2][h3]Lark[/h3][h2]Flex Champions[/h2][table][tr][td]Widdle[b]SEAT 2[/b][/td][/tr][/table]';
const feed={appnews:{newsitems:[{title:'Simril 9',gid:'123',date:1764792029,contents}]}};
const preview='<h2>Simril - 2 December 2026</h2><a href="tanis.html"><span class="indexChampionTableChampion">Tanthalas Half-Elven</span>New</a>';
const variants=[1,2,3].map(number=>`<p><strong>Variant ${number}: Challenge ${number}</strong> (Complete Area ${number*50+25})</p><blockquote><p>Tanis is required.</p></blockquote>`).join('');
const bucket=()=>{let value;return {get:async()=>value?{json:async()=>JSON.parse(value)}:null,put:async(key,text)=>{value=text;}};};

test('Public adventure fallback follows champion and parent IDs, excluding free plays and incomplete sets',()=>{
  const definitions={hero_defines:[{id:17,name:'Dhadius'}],adventure_defines:[
    {id:64,requirements:[{hero_unlocked:17,events_v2_id:4}]},
    ...[175,75,125].map((area,i)=>({id:65+i,variant_adventure_id:64,name:`Variant ${area}`,restrictions_text:'Only wise champions.',objectives:[{condition:'complete_area',area}]})),
    {id:99,variant_adventure_id:64,repeatable:true,name:'Free Play'}
  ]};
  const result=readDefinitionVariants(definitions,'Dhadius');
  assert.deepEqual(result.map(v=>[v.number,v.tier1]),[[1,75],[2,125],[3,175]]);
  assert.equal(result[0].rules,'Only wise champions.');
  assert.deepEqual(readDefinitionVariants(definitions,'Warden'),[]);
  definitions.adventure_defines.pop();definitions.adventure_defines.pop();
  assert.deepEqual(readDefinitionVariants(definitions,'Dhadius'),[]);
});

test('Published event parser accepts numbered event titles and excludes unrelated news',()=>{
  assert.equal(readPublishedEvents(feed)[0].name,'Simril');
  assert.equal(readPublishedEvents({appnews:{newsitems:[{...feed.appnews.newsitems[0],title:'Champion Update: Nordom'}]}}).length,0);
  assert.deepEqual(readPublishedEvents(feed)[0].champions.map(c=>c.name),['Lark','Widdle']);
});
test('Upcoming preview retains date, attribution, spoiler marker and new champion page',()=>{
  const [event]=readUpcomingEvents(preview,'');
  assert.equal(event.name,'Simril');
  assert.equal(event.start,'2026-12-02T00:00:00.000Z');
  assert.equal(event.isSpoiler,true);
  assert.equal(event.champions[0].previewSource,'https://emmotes.github.io/ic_spoilers/tanis.html');
  assert.equal(readArchiveVariants(variants).length,3);
});
test('Daily checks persist across restarts, serialize concurrent callers and allow forced refresh',async()=>{
  const store=bucket();let now=Date.now(),calls=0;
  const fetchPublic=async()=>{calls++;return Response.json(feed);};
  const sync=createEventSync(store,[],{now:()=>now,fetchPublic});
  await Promise.all([sync({onlyIfStale:true}),sync({onlyIfStale:true})]);
  assert.equal(calls,1);
  await createEventSync(store,[],{now:()=>now,fetchPublic})({onlyIfStale:true});
  assert.equal(calls,1);
  now+=86400001;
  await sync({onlyIfStale:true});assert.equal(calls,2);
  await sync();assert.equal(calls,3);
});
test('Spoiler opt-in fetches upcoming events and their actual variant page',async()=>{
  const store=bucket(),urls=[];
  const fetchPublic=async url=>{
    url=String(url);urls.push(url);
    if(url.includes('steampowered'))return Response.json(feed);
    return new Response(url.endsWith('tanis.html')?variants:url.endsWith('/ic_spoilers/')?preview:'');
  };
  const sync=createEventSync(store,[],{fetchPublic});
  await sync();assert.equal(urls.length,1);
  const result=await sync({includeSpoilers:true,onlyIfStale:true});
  const upcoming=result.events.find(e=>e.isSpoiler);
  assert.equal(upcoming.name,'Simril');
  assert.equal(upcoming.champions[0].variants.length,3);
  assert.equal(result.currentId,null);
  assert.ok(result.spoilersSyncedAt);
  await sync();
  assert.ok((await savedEvents(store)).events.some(e=>e.isSpoiler));
});
test('Source failures preserve saved events and throttle retries without blocking manual sync',async()=>{
  const store=bucket();let now=Date.now(),fail=false,calls=0;
  const fetchPublic=async()=>{calls++;if(fail)throw Error('offline');return Response.json(feed);};
  const sync=createEventSync(store,[],{now:()=>now,fetchPublic});
  const before=await sync();now+=86400001;fail=true;
  await assert.rejects(sync({onlyIfStale:true}),/Saved events are unchanged/);
  assert.deepEqual(await savedEvents(store),before);
  await sync({onlyIfStale:true});assert.equal(calls,2);
  fail=false;await sync();assert.equal(calls,3);
});

test('Published event augments retain source mechanics separately from champion abilities and offers',()=>{
  const augmented=contents+'[h2]Event Augments[/h2][list][*][b]Supercharged Damage Boon[/b]: More damage per Boon level.[/*][*][b]Golden Offers[/b]: A discount on a weekly offer.[/*][/list][h2]Other news[/h2]Not an augment.';
  assert.deepEqual(readEventAugments(augmented),['Supercharged Damage Boon: More damage per Boon level.','Golden Offers: A discount on a weekly offer.']);
  const parsed=readPublishedEvents({appnews:{newsitems:[{...feed.appnews.newsitems[0],contents:augmented}]}})[0];assert.equal(parsed.augments.length,2);assert.equal(parsed.source,'https://store.steampowered.com/news/app/627690/view/123');
  assert.equal(readEventAugments(contents),null);
});
