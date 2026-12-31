import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWiki,loadChampionReference} from './local/champion-reference.mjs';
const raw={data:[{id:54,seat:3,name:'Artemis',fName:'artemis',nameFull:'Artemis Entreri',roles:'DPS',stats:[14,20,15,16,16,13],abilities:[{name:'Observance',desc:'<b>Copies</b><br>positional buffs.<script>bad()</script>',raw:[{required_level:100,user_hash:'do not export'}]}],feats:{normal:[{name:'Feat',effect:'More damage',source:'Free'}]},items:[{effect:'More Observance',items:[{name:'Flute'}]}]}]};
test('Wiki reference uses safe text, stable champion IDs and source attribution; raw internals stay out',()=>{
  const [champion]=normalizeWiki(raw);
  assert.equal(champion.id,54);assert.equal(champion.seat,3);
  assert.equal(champion.source,'https://emmotes.github.io/ic_wiki/#artemis');
  assert.equal(champion.abilities[0].description,'Copies\npositional buffs.');
  assert.equal(champion.abilities[0].level,100);
  assert.equal(champion.equipment[0].name,'Flute');
  assert.equal(JSON.stringify(champion).includes('do not export'),false);
  assert.throws(()=>normalizeWiki({}),/unrecognized/);
  assert.throws(()=>normalizeWiki({data:[...raw.data,...raw.data]}),/duplicate/);
});
test('Reference is cached independently of accounts and remains readable during a source outage',async()=>{
  let stored,calls=0,now=Date.now();
  const bucket={get:async()=>stored?{json:async()=>JSON.parse(stored)}:null,put:async(key,text)=>{assert.equal(key,'public-champion-wiki/v3');stored=text;}};
  const fetchPublic=async url=>{calls++;assert.equal(url,'https://emmotes.github.io/ic_wiki/championData.json');return new Response(JSON.stringify(raw));};
  const first=await loadChampionReference(bucket,{fetchPublic,now:()=>now});
  await loadChampionReference(bucket,{fetchPublic,now:()=>now});assert.equal(calls,1);
  now+=86400001;
  const stale=await loadChampionReference(bucket,{now:()=>now,fetchPublic:async()=>{throw Error('offline');}});
  assert.equal(stale.stale,true);assert.deepEqual(stale.champions,first.champions);
});

test('Reference refresh coalesces concurrent reads and manual refresh bypasses its cache',async()=>{
  let stored,calls=0;
  const bucket={get:async()=>stored?{json:async()=>JSON.parse(stored)}:null,put:async(key,text)=>{stored=text;}};
  const fetchPublic=async()=>{calls++;return new Response(JSON.stringify(raw));};
  await Promise.all([loadChampionReference(bucket,{fetchPublic}),loadChampionReference(bucket,{fetchPublic})]);
  assert.equal(calls,1);
  await loadChampionReference(bucket,{fetchPublic});assert.equal(calls,1);
  await loadChampionReference(bucket,{fetchPublic,force:true});assert.equal(calls,2);
});

test('Only published feat effects for stats or alignment become highlights',()=>{
  const fixture=structuredClone(raw);
  fixture.data[0].feats={normal:[{id:11,name:'Change',effects:['increase_ability_score,cha,2','change_hero_alignment_tag,lcneutral,good','other,private']}],spoilers:[{name:'Future'}]};
  const [c]=normalizeWiki(fixture);
  assert.equal(c.feats.length,1);
  assert.deepEqual(c.feats[0].changes,['CHA +2','Neutral Good']);
  assert.equal(c.feats[0].id,11);
  assert.equal(JSON.stringify(c).includes('private'),false);
});
