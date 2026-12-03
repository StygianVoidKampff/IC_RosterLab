import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEventSources} from './worker/event-research.mjs';

const rosterFixture='<h1>Feast of the Moon - November</h1>'+['Gromma','Turiel','Sentry','Widdle','Minthara'].map((name,i)=>`<span class="eventRosterChampion eventBuffsTooltipHolder" id="${name.toLowerCase()}">${name} (${i+1})<span class="eventBuffsTooltipContents"><strong>Event Buff Tiers:</strong>Example ability<strong>Event Reward Tiers:</strong>Historical feat</span></span>`).join('')+'<h1>Simril - December</h1><span class="eventRosterChampion">Not this event</span>';
const previewFixture='<h2>Feast of the Moon - 4 November 2026</h2><a href="newchamp.html"><span class="indexChampionTableChampion">New Champion</span>New</a><h2>Simril</h2>';
test('Event discovery reads the entire section and keeps unresolved upcoming champions',()=>{
 const pack=parseEventSources(previewFixture,rosterFixture,'Feast of the Moon 2026',[{id:1,name:'Gromma'}]);
 assert.deepEqual(pack.options.map(o=>o.name),['Gromma','Turiel','Sentry','Widdle','Minthara','New Champion']);
 assert.equal(pack.options[0].id,1);assert.equal(pack.options.at(-1).id,null);assert.match(pack.warning,/historical/);
 assert.equal(parseEventSources(previewFixture,rosterFixture,'Unknown event',[]).options.length,0);
});
