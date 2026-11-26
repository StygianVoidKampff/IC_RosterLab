import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOracleContext,validateEvent,AIDS,championComparison} from './dist/oracle-context.mjs';
import {compileOracleRequest,usageSummary,trimHistory} from './dist/oracle-budget.mjs';
import {createWorker as workerWithFeatureState} from './worker/index.mjs';
const createWorker=(assets,data,fetchApi=fetch,fetchPublic=fetch)=>workerWithFeatureState(assets,data,fetchApi,fetchPublic,{oraclePaused:false,eventJournalPaused:false});
const recipe={choice_groups:[{options:['Champion'],optional:false}],dps:'Champion',role_overrides:[],notes:[]};
const data={accounts:[{id:'steam',label:'Steam',platform:'Steam'},{id:'epic',label:'Epic',platform:'Epic'}],champions:[{id:1,name:'Champion'}],snapshots:[{id:'snap',account_id:'steam',provenance:{imported_at:'2026-10-30'},resources:{scales:15060,source_id:'user_report'},champions:[{id:1,owned:true,gear:[]}]}],formation_instances:[{id:'f',account_id:'steam',name:'Team',recipe}],test_runs:[{id:'t',account_id:'steam'}],conclusions:[{id:'c',account_id:'steam',statement:'Steam only'}],recommendations:[],plans:[]};
const event={name:'Event',status:'planning',selections:'Champion',expectations:'Expected support value',tier_targets:'Try tier 3',results:'',lessons:'',contains_spoilers:false};
function bucket(){const items=new Map();return {async get(k){const v=items.get(k);return v?{etag:v.etag,json:async()=>JSON.parse(v.text)}:null;},async put(k,text,opts={}){const v=items.get(k);if(opts.onlyIf instanceof Headers){if(v)return null;}else if(opts.onlyIf&&v?.etag!==opts.onlyIf.etagMatches)return null;const value={text,etag:String((Number(v?.etag)||0)+1)};items.set(k,value);return value;}};}
const req=(path,body,user='owner',origin='https://lab.test')=>new Request('https://lab.test'+path,{method:body?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user}:{}),...(body?{'Content-Type':'application/json',origin}:{})},...(body?{body:JSON.stringify(body.model?{paid_api_opt_in:true,...body}:body)}:{})});
test('Oracle context never inherits Steam evidence into Epic',()=>{
  const c=buildOracleContext(data,'epic','Team');assert.equal(c.snapshot,null);assert.deepEqual(c.formations,[]);assert.deepEqual(c.test_reports,[]);assert.deepEqual(c.conclusions,[]);
});
test('Spoiler event reviews require explicit opt-in and stay account-scoped',()=>{
  const events=[{...event,id:'e',account_id:'steam',contains_spoilers:true},{...event,id:'x',account_id:'epic'}];assert.equal(buildOracleContext(data,'steam','Team',{},events,false).event_cycles.length,0);assert.equal(buildOracleContext(data,'steam','Team',{},events,true).event_cycles.length,1);
});
test('All four shortcuts and missing shiny eligibility are explicit',()=>{
  assert.deepEqual(AIDS.map(a=>a.id),['scales','contracts','shiny','event']);assert.match(buildOracleContext(data,'steam','Team').missing_information.join(' '),/shiny/);
});
test('Journal validation refuses invalid stage and extra secret fields',()=>{
  assert.throws(()=>validateEvent({...event,status:'guaranteed'}));assert.throws(()=>validateEvent({...event,hash:'secret'}));assert.equal(validateEvent(event).name,'Event');
});
test('Worker rejects anonymous requests and cross-origin writes',async()=>{
  const worker=createWorker({},data);assert.equal((await worker.fetch(req('/api/oracle/config',null,null))).status,401);assert.equal((await worker.fetch(req('/api/events',{account_id:'steam',event},'owner','https://evil.test'))).status,403);
});
test('Event save retains planning baseline, detects conflicts and isolates user/account',async()=>{
  const worker=createWorker({},data),env={BUCKET:bucket()};
  const created=await (await worker.fetch(req('/api/events',{account_id:'steam',event}),env)).json();assert.equal(created.event.revision,1);
  const update={account_id:'steam',id:created.event.id,revision:1,event:{...event,status:'reviewed',results:'Tier 2',lessons:'Expected tier 3; support was underdeveloped'}};
  const saved=await (await worker.fetch(req('/api/events',update),env)).json();assert.equal(saved.event.history[0].expectations,event.expectations);assert.equal(saved.event.revision,2);
  assert.equal((await worker.fetch(req('/api/events',update),env)).status,409);
  assert.deepEqual((await (await worker.fetch(req('/api/events?account_id=epic'),env)).json()).events,[]);
  assert.deepEqual((await (await worker.fetch(req('/api/events?account_id=steam',null,'other'),env)).json()).events,[]);
  assert.equal((await worker.fetch(req('/api/events',{...update,account_id:'epic'}),env)).status,404);
});
test('Model request is grounded server-side and returns useful exhausted-credit error',async()=>{
  let payload;const worker=createWorker({},data,async(url,options)=>{payload=JSON.parse(options.body);return new Response(JSON.stringify({error:{code:'credit_balance_exhausted'}}),{status:429});});
  const response=await worker.fetch(req('/api/oracle/chat',{account_id:'epic',team:'Team',message:'How should I spend scales?',model:'gpt-6-luna',spoilers:false}),{OPENAI_API_KEY:'test-fixture',BUCKET:bucket()});
  assert.equal(response.status,402);assert.equal((await response.json()).code,'credits_required');const context=JSON.parse(payload.input[1].content[0].text).reference_data;assert.equal(context.snapshot,null);assert.deepEqual(context.conclusions,[]);assert.equal(payload.store,false);assert.ok(!JSON.stringify(payload).includes('test-fixture'));
});
test('Event candidate selections stay within the pool and respect the planning limit',()=>{
  assert.throws(()=>validateEvent({...event,candidate_ids:[1],champion_ids:[2]}));
  assert.throws(()=>validateEvent({...event,candidate_ids:[1,2],champion_ids:[1,2],selection_limit:1}));
  assert.deepEqual(validateEvent({...event,candidate_ids:[1],champion_ids:[1],selection_limit:1}).champion_ids,[1]);
  assert.equal(championComparison(data,'steam')[0].default_teams[0],'Team');assert.equal(championComparison(data,'epic')[0].owned,null);
});
test('Concise budget and cache placement exclude the changing question from cache writes',()=>{
  const x=compileOracleRequest(data,{account_id:'steam',team:'Team',message:'Scales?',model:'gpt-6-luna'});
  assert.equal(x.payload.max_output_tokens,700);assert.equal(x.payload.reasoning.effort,'none');assert.equal(x.payload.prompt_cache_options.mode,'explicit');assert.equal(typeof x.payload.input.at(-1).content,'string');
  assert.ok(x.payload.input[1].content[0].prompt_cache_breakpoint);
  const history=trimHistory(Array.from({length:20},()=>({role:'user',text:'x'.repeat(4000)})));assert.ok(history.length<=4);assert.ok(history.reduce((n,h)=>n+h.text.length,0)<=4000);
});
test('Event context compares the account-wide roster and includes chosen event IDs',()=>{
  const e={...event,id:'event-1',account_id:'steam',candidate_ids:[1],champion_ids:[1],selection_limit:1};
  const x=compileOracleRequest(data,{account_id:'steam',team:'Team',message:'Compare event picks',event_id:'event-1',model:'gpt-6-luna'},[e]);
  assert.equal(x.context.context_scope.full_roster_compared,true);assert.equal(x.context.roster_comparison.length,data.champions.length);assert.deepEqual(x.context.event_cycles[0].champion_ids,[1]);
});
test('Usage estimate accounts for ordinary, cached, 30-minute write and output tokens',()=>{
  const u=usageSummary({input_tokens:10000,output_tokens:1000,input_tokens_details:{cached_tokens:4000,cache_write_tokens:3000}});
  assert.ok(Math.abs(u.estimated_usd-0.001215)<1e-12);assert.equal(u.cached_input_tokens,4000);assert.equal(usageSummary(null),null);
});
test('Equivalent recent prompts reuse an answer without a second model request',async()=>{
  let calls=0;const worker=createWorker({},data,async()=>{calls++;return new Response(JSON.stringify({status:'completed',usage:{input_tokens:200,output_tokens:20},output:[{type:'message',content:[{type:'output_text',text:'Check current costs first.'}]}]}));});
  const input={account_id:'steam',team:'Team',message:'Scales?',model:'gpt-6-luna'},env={OPENAI_API_KEY:'test-fixture',BUCKET:bucket()};
  await worker.fetch(req('/api/oracle/chat',input),env);const cached=await(await worker.fetch(req('/api/oracle/chat',input),env)).json();assert.equal(calls,1);assert.equal(cached.reused,true);assert.equal(cached.usage.estimated_usd,0);
  await worker.fetch(req('/api/oracle/chat',input,'other'),env);assert.equal(calls,2);
});
test('Simple roster facts use zero model requests and strategic questions do not masquerade as facts',async()=>{
  let calls=0;const worker=createWorker({},data,async()=>{calls++;throw Error('Unexpected model request');});
  const result=await(await worker.fetch(req('/api/oracle/chat',{account_id:'steam',team:'Team',message:'Who is the DPS?',model:'gpt-6-luna'}),{})).json();
  assert.match(result.text,/Champion/);assert.equal(result.source_type,'roster_lookup');assert.equal(result.usage.input_tokens,0);assert.equal(calls,0);
  const strategic=await worker.fetch(req('/api/oracle/chat',{account_id:'steam',team:'Team',message:'Who should be the best DPS?',model:'gpt-6-luna'}),{});assert.equal(strategic.status,503);assert.equal(calls,0);
});
test('Basic investment advice uses summaries rather than every slot effect',()=>{
  const x=compileOracleRequest(data,{account_id:'steam',team:'Team',message:'What should I upgrade with Blacksmithing contracts?',model:'gpt-6-luna'});
  assert.deepEqual(x.context.gear,[]);assert.deepEqual(x.context.legendary_effects,[]);assert.ok(JSON.stringify(x.payload).length<9000);
});
test('Model responses are returned as plain text without client-side credential exposure',async()=>{
  const worker=createWorker({},data,async()=>new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Confirm your current balance first.'}]}]})));
  const response=await worker.fetch(req('/api/oracle/chat',{account_id:'steam',team:'Team',message:'Scales?',model:'gpt-6-luna'}),{OPENAI_API_KEY:'test-fixture',BUCKET:bucket()});assert.equal((await response.json()).text,'Confirm your current balance first.');
});



test('Spoiler opt-in discovers the complete event and caches mechanics separately from advice',async()=>{
 const payloads=[];let publicCalls=0;
 const publicFetch=async url=>{publicCalls++;return new Response(url.endsWith('event_roster.html')?'<h1>Event - November</h1><span class="eventRosterChampion">Champion (1)<span class="eventBuffsTooltipContents"><strong>Event Buff Tiers:</strong>Support<strong>Event Reward Tiers:</strong>Nothing</span></span>':'<h2>Event - November 2026</h2>');};
 const worker=createWorker({},data,async(url,options)=>{
  const payload=JSON.parse(options.body);payloads.push(payload);
  return new Response(JSON.stringify({status:'completed',usage:{input_tokens:250,output_tokens:30},output:[...(payload.tools?[{type:'web_search_call',action:{sources:[{url:'https://www.codenameentertainment.com/',title:'Official source'}]}}]:[]),{type:'message',content:[{type:'output_text',text:payload.tools?'Champion: sourced support mechanics. https://www.codenameentertainment.com/':'Develop Champion first; validate in a controlled test.'}]}]}));
 },publicFetch);
 const env={OPENAI_API_KEY:'test-fixture',BUCKET:bucket()};
 const saved=await(await worker.fetch(req('/api/events',{account_id:'steam',event:{...event,candidate_ids:[1]}}),env)).json();
 const base={account_id:'steam',team:'Team',event_id:saved.event.id,spoilers:true,research:false,model:'gpt-6-luna'};
 const ask=async(message,user='owner')=>(await(await worker.fetch(req('/api/oracle/chat',{...base,message},user),env)).json());
 const first=await ask('Compare event candidates');assert.equal(first.search_calls,1);assert.deepEqual(first.event_options,['Champion']);assert.equal(first.usage.input_tokens,500);assert.equal(payloads.length,2);
 const followup=await ask('Explain the event candidate tradeoff');assert.equal(followup.research_reused,true);assert.equal(followup.search_calls,0);assert.equal(payloads.at(-1).tools,undefined);assert.equal(publicCalls,2);
 assert.match(payloads.at(-1).input.at(-1).content,/previous_research/);
 await worker.fetch(req('/api/events',{account_id:'steam',event:{...event,candidate_ids:[1]}},'other'),env);const previous=payloads.length;await ask('Compare event candidates','other');assert.equal(payloads.length,previous+2);
 assert.equal((await ask('Research again for the event')).search_calls,1);
});

test('Google website is default and stale clients cannot start paid research',async()=>{
 let calls=0;const worker=createWorker({},data,async()=>{calls++;throw Error('No paid request expected');});
 const config=await(await worker.fetch(req('/api/oracle/config'),{OPENAI_API_KEY:'test-fixture'})).json();assert.equal(config.default_model,'google_web');
 const r=await worker.fetch(req('/api/oracle/chat',{account_id:'steam',team:'Team',message:'Compare all event options',model:'gpt-6-luna',spoilers:true,paid_api_opt_in:false}),{OPENAI_API_KEY:'test-fixture',BUCKET:bucket()});assert.equal(r.status,403);assert.equal(calls,0);
});

test('Paused features block old clients without searches, model calls or journal writes',async()=>{
 let calls=0;const unexpected=async()=>{calls++;throw Error('No requests expected');};
 const worker=workerWithFeatureState({},data,unexpected,unexpected);
 const env={OPENAI_API_KEY:'test-fixture',BUCKET:bucket()};
 assert.equal((await worker.fetch(req('/api/oracle/chat',{account_id:'steam',message:'Compare event options',model:'gpt-6-luna',paid_api_opt_in:true,spoilers:true}),env)).status,423);
 assert.equal((await worker.fetch(req('/api/events?account_id=steam'),env)).status,423);
 assert.equal((await worker.fetch(req('/api/events',{account_id:'steam',event}),env)).status,423);assert.equal(calls,0);
});
