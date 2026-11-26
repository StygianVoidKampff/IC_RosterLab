import test from 'node:test';
import assert from 'node:assert/strict';
import {compileOracleRequest} from './dist/oracle-budget.mjs';
import {parseEventSources,eventResearchRequest} from './worker/event-research.mjs';
// Use a synthetic account, not private data, for reproducible safety/coverage checks.
const formations=['The Art','The King','The Bloodline'].map((name,i)=>({id:'f'+i,account_id:'account',name,recipe:{dps:i===2?'Kas':'Artemis',choice_groups:[{options:['Artemis'],optional:false}],role_overrides:[],notes:[]}}));
const data={accounts:[{id:'account',label:'Test',platform:'Steam'}],champions:[{id:1,name:'Artemis'}],snapshots:[],formation_instances:formations,test_runs:[],conclusions:[],plans:[]};
test('Event recommendations retain saved DPS squad lineups and ask for useful ranked advice',()=>{
  const request=compileOracleRequest(data,{account_id:'account',team:'The Art',message:'Compare my event candidates',model:'gpt-6-luna',answer_mode:'detailed'});
  assert.equal(request.context.formations.length,3);
  const instructions=request.payload.input[0].content[0].text;
  assert.match(instructions,/concrete recommendation/);assert.match(instructions,/not.*guesswork/);
  assert.equal(request.payload.max_output_tokens,2200);
});
test('Research is explicit, bounded and spoiler-aware',()=>{
  const base={account_id:'account',team:'The Art',message:'Compare event champions',model:'gpt-6-luna'};
  assert.equal(compileOracleRequest(data,base).payload.tools,undefined);
  const researched=compileOracleRequest(data,{...base,research:true}).payload;
  assert.equal(researched.max_tool_calls,1);assert.equal(researched.tools[0].type,'web_search');
  assert.ok(!researched.tools[0].filters.allowed_domains.includes('emmotes.github.io'));
  assert.ok(compileOracleRequest(data,{...base,research:true,spoilers:true}).payload.tools[0].filters.allowed_domains.includes('emmotes.github.io'));
});

const rosterFixture='<h1>Feast of the Moon - November</h1>'+['Gromma','Turiel','Sentry','Widdle','Minthara'].map((name,i)=>`<span class="eventRosterChampion eventBuffsTooltipHolder" id="${name.toLowerCase()}">${name} (${i+1})<span class="eventBuffsTooltipContents"><strong>Event Buff Tiers:</strong>Example ability<strong>Event Reward Tiers:</strong>Historical feat</span></span>`).join('')+'<h1>Simril - December</h1><span class="eventRosterChampion">Not this event</span>';
const previewFixture='<h2>Feast of the Moon - 4 November 2026</h2><a href="newchamp.html"><span class="indexChampionTableChampion">New Champion</span>New</a><h2>Simril</h2>';
test('Event discovery reads the entire section and keeps unresolved upcoming champions',()=>{
 const pack=parseEventSources(previewFixture,rosterFixture,'Feast of the Moon 2026',[{id:1,name:'Gromma'}]);
 assert.deepEqual(pack.options.map(o=>o.name),['Gromma','Turiel','Sentry','Widdle','Minthara','New Champion']);
 assert.equal(pack.options[0].id,1);assert.equal(pack.options.at(-1).id,null);assert.match(pack.warning,/historical/);
 assert.equal(parseEventSources(previewFixture,rosterFixture,'Unknown event',[]).options.length,0);
 const payload=eventResearchRequest(pack,'gpt-6-luna');assert.equal(payload.max_tool_calls,2);assert.match(payload.input[0].content,/EVERY/);assert.doesNotMatch(JSON.stringify(payload),/account_id/);
});
test('Discovered alternatives enter the account comparison outside the saved shortlist',()=>{
 const d=structuredClone(data);d.champions.push({id:16,name:'Gromma'});
 const base={account_id:'account',team:'The Art',message:'Compare event options',model:'gpt-6-luna',spoilers:true,event_reference:{options:[{id:16,name:'Gromma',seat:3}]}};
 const c=compileOracleRequest(d,base);
 assert.ok(c.context.event_candidates.some(c=>c.name==='Gromma'));
 assert.match(c.payload.input[0].content[0].text,/Low gear alone is NOT/);
 assert.match(c.payload.input[0].content[0].text,/hypothesis, not an observed/);
 assert.equal(compileOracleRequest(d,{...base,spoilers:false}).context.event_reference,undefined);
});


test('Google handoff includes the whole selected-account roster and no credentials or other-account evidence',async()=>{
 const {googleHandoffPrompt,googleQuestionUrl}=await import('./dist/google-handoff.mjs');
 const d=structuredClone(data);d.champions.push({id:2,name:'Outside Team'});d.accounts.push({id:'epic',label:'Epic',platform:'Epic'});d.conclusions.push({account_id:'account',statement:'Sentry and Widdle developed'},{account_id:'epic',statement:'EPIC PRIVATE FACT'});d.credentials={hash:'SECRET HASH'};
 const prompt=googleHandoffPrompt(d,{account:'account',team:'The Art'},'Choose event champions',null,true);
 assert.match(prompt,/Outside Team/);assert.match(prompt,/Sentry and Widdle developed/);assert.match(prompt,/ic_spoilers/);assert.doesNotMatch(prompt,/SECRET HASH|EPIC PRIVATE FACT/);
 assert.doesNotMatch(googleHandoffPrompt(d,{account:'epic'},'Help',null,false),/Sentry and Widdle developed|ic_spoilers/);
 const url=new URL(googleQuestionUrl('Compare Turiel & Gromma'));assert.equal(url.hostname,'www.google.com');assert.match(url.searchParams.get('q'),/Turiel & Gromma/);assert.ok(!url.href.includes('Sentry'));
});
