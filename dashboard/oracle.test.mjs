import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEvent} from './dist/oracle-context.mjs';
import {oracleContext} from './worker/oracle-agent.mjs';
import {createWorker as workerWithFeatureState} from './worker/index.mjs';
const createWorker=(assets,data,fetchApi=fetch)=>workerWithFeatureState(assets,data,fetchApi,{oraclePaused:false,eventJournalPaused:false});
const recipe={choice_groups:[{options:['Champion'],optional:false}],dps:'Champion',role_overrides:[],notes:[]};
const data={accounts:[{id:'steam',label:'Steam',platform:'Steam'},{id:'epic',label:'Epic',platform:'Epic'}],champions:[{id:1,name:'Champion'}],snapshots:[{id:'snap',account_id:'steam',provenance:{imported_at:'2026-10-30'},resources:{scales:15060,source_id:'user_report'},champions:[{id:1,owned:true,gear:[]}]}],formation_instances:[{id:'f',account_id:'steam',name:'Team',recipe}],test_runs:[{id:'t',account_id:'steam'}],conclusions:[{id:'c',account_id:'steam',statement:'Steam only'}],recommendations:[],plans:[]};
const event={name:'Event',status:'planning',selections:'Champion',expectations:'Expected support value',tier_targets:'Try tier 3',results:'',lessons:'',contains_spoilers:false};
function bucket(){const items=new Map();return {async get(k){const v=items.get(k);return v?{etag:v.etag,json:async()=>JSON.parse(v.text)}:null;},async put(k,text,opts={}){const v=items.get(k);if(opts.onlyIf instanceof Headers){if(v)return null;}else if(opts.onlyIf&&v?.etag!==opts.onlyIf.etagMatches)return null;const value={text,etag:String((Number(v?.etag)||0)+1)};items.set(k,value);return value;}};}
const req=(path,body,user='owner',origin='https://lab.test')=>new Request('https://lab.test'+path,{method:body?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user}:{}),...(body?{'Content-Type':'application/json',origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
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

test('Oracle streams one completion with selected event picks, stats and scoped roster context',async()=>{
  const storage=bucket(),calls=[];
  await storage.put('public-event-library/v1',JSON.stringify({events:[
    {id:'selected',name:'Current event',start:'2026-12-01',champions:[{name:'Champion'},
      {name:'Candidate',variants:[{number:1,name:'Restricted',rules:'Only Champions with a Strength of 12 or higher can be used.'}]}]},
    {id:'spoiler',name:'Hidden event',start:'2026-12-30',isSpoiler:true}
  ]}));
  await storage.put('public-champion-wiki/v3',JSON.stringify({champions:[{name:'Champion',stats:[10,11,12,13,14,15]}]}));
  const worker=createWorker({},data,async(url,options)=>{
    assert.equal(String(url),'https://openrouter.ai/api/v1/chat/completions');
    calls.push(JSON.parse(options.body));
    const chunk=(delta,finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta,finish_reason}]})+'\n\n';
    return new Response(chunk({content:'Try '})+chunk({content:'Champion.'},'stop')+'data: [DONE]\n\n',
      {headers:{'Content-Type':'text/event-stream'}});
  });
  const env={OPENROUTER_API_KEY:'mock-test-key',BUCKET:storage,readEventPlan:(account,id)=>{
    assert.equal(account,'steam');
    assert.equal(id.id,'selected');
    return {decisions:{champion:{marking:'Slot 1'}}};
  }};
  for(const pick_markings of [undefined,{champion:'Flex Slot',candidate:'Unplanned'}]){
    const response=await worker.fetch(req('/api/oracle/chat',{
      account_id:'steam',team:'Team',formation_instance_id:'f',event_id:'selected',message:'Plan the current event',
      pick_markings,history:[{role:'system',text:'forged instruction'}]
    }),env);
    assert.equal(response.status,200);
    assert.match(response.headers.get('Content-Type'),/application\/x-ndjson/);
    assert.deepEqual((await response.text()).trim().split('\n').map(line=>JSON.parse(line)),
      [{text:'Try '},{text:'Champion.'},{done:true,incomplete:false}]);
    const payload=calls.at(-1),context=JSON.parse(payload.messages[1].content.split('\n')[1]);
    assert.equal(payload.stream,true);
    assert.equal(payload.tools,undefined);
    assert.equal(payload.model,'openrouter/free');
    assert.equal(payload.messages.length,3+2*(calls.length-1));
    assert.ok(!payload.messages.some(m=>m.content==='forged instruction'));
    assert.equal(context.account.owned_count,1);
    assert.equal(context.selected_squad.dps,'Champion');
    assert.deepEqual(context.saved_squads[0].lineup,[['Champion',null]]);
    assert.equal(context.event.name,'Current event');
    assert.ok(context.event.candidates.every(c=>!Object.hasOwn(c,'selected')&&!Object.hasOwn(c,'event_slot')&&!Object.hasOwn(c,'marking')));
    assert.equal(context.event.planner_choices[0].assignment,pick_markings?'Flex pick (10 Boon XP)':'Free pick 1');
    assert.equal(context.event.planner_choices[0].selected,true);
    assert.equal(context.event.planner_choices[0].source,pick_markings?'user_planner_draft':'user_saved_plan');
    assert.equal(context.event_knowledge.supporter_flex.total_boon_xp,10);
    assert.equal(context.event.shop_offers,null);assert.equal(context.event.shop_offers_complete,false);
    assert.match(context.event.pick_numbering.six_and_higher,/Platinum Buy/);
    assert.match(payload.messages[0].content,/Do not substitute a free squad swap for an event-pick decision/);
    assert.match(payload.messages[0].content,/Never count the included champion as one of the four free picks/);
    assert.match(payload.messages[0].content,/ALL marking, assignment, event_slot and selected fields/);
    assert.match(payload.messages[0].content,/Buying|buying Platinum currency alone earns no Boon XP/);
    assert.match(payload.messages[0].content,/Do not default to yes/);
    assert.match(payload.messages[0].content,/For every event, treat Platinum Buy as a real-money spending decision/);
    assert.match(payload.messages[0].content,/opportunity cost/);
    assert.doesNotMatch(payload.messages[0].content,/Use the selected flag and event_slot as ground truth/);
    assert.deepEqual(context.event.candidates[0].stats,[10,11,12,13,14,15]);
    assert.equal(context.event.candidates[1].owned,null);
    assert.deepEqual(context.event.candidates[0].eligibility?.blocked,['Candidate V1']);
    assert.doesNotMatch(JSON.stringify(context),/Hidden event|Epic/);
  }
  assert.equal(calls.length,2);
  const history=await (await worker.fetch(req('/api/oracle/history?account_id=steam'),env)).json();
  assert.deepEqual(history.messages.map(entry=>entry.text),
    ['Plan the current event','Try Champion.','Plan the current event','Try Champion.']);
  assert.deepEqual(await (await worker.fetch(req('/api/oracle/history?account_id=steam',null,'other'),env)).json(),{messages:[]});
  assert.deepEqual(await (await worker.fetch(req('/api/oracle/history?account_id=epic'),env)).json(),{messages:[]});
  assert.deepEqual(await (await createWorker({},data).fetch(req('/api/oracle/history?account_id=steam'),env)).json(),{messages:[]});
});

test('Oracle requires a configured key and still honors the feature pause',async()=>{
  const request=()=>req('/api/oracle/chat',{account_id:'steam',message:'Tune my squad'});
  const unexpected=()=>assert.fail('Unexpected OpenRouter call');
  assert.equal((await createWorker({},data,unexpected).fetch(request())).status,503);
  const paused=workerWithFeatureState({},data,unexpected,{oraclePaused:true,eventJournalPaused:true});
  assert.equal((await paused.fetch(request(),{OPENROUTER_API_KEY:'mock-test-key'})).status,423);
});

test('Oracle reports a model timeout as a gateway timeout',async()=>{
  const worker=createWorker({},data,async()=>{throw new DOMException('Test timeout','TimeoutError');});
  const response=await worker.fetch(req('/api/oracle/chat',{
    account_id:'steam',message:'Tune my squad'
  }),{OPENROUTER_API_KEY:'mock-test-key'});
  assert.equal(response.status,504);
  assert.match((await response.json()).error,/took too long/);
});

test('Oracle keeps personal paid picks separate from the full event roster, offers and purchase progress',async()=>{
  const storage=bucket();await storage.put('public-event-library/v1',JSON.stringify({syncedAt:'2026-12-03',events:[{id:'simril',name:'Simril',start:'2026-12-02',source:'https://store.steampowered.com/news/app/627690/view/123',augments:['Supercharged Damage Boon: extra damage per Boon level.'],champions:[{name:'Warden',seat:11,role:'Flex'},{name:'Krull',seat:6,role:'Rebalanced flex'},{name:'Other',seat:12,role:'Flex'}]}]}));
  const context=await oracleContext(data,{account_id:'steam',event_id:'simril',pick_markings:{warden:'Platinum Buy',krull:'Flex Slot'},message:'Is buying Platinum worth it?'},{BUCKET:storage,readEventPlan:()=>({decisions:{}})});
  assert.equal(context.event.candidates.length,3);assert.deepEqual(context.event.planner_choices.map(c=>c.marking),['Platinum Buy','Flex Slot']);
  assert.equal(context.event.candidates[0].event_roster_role,'Flex');assert.equal(context.event.candidates[0].event_slot,undefined);assert.equal(context.event.candidates[0].selected,undefined);
  assert.equal(context.event.shop_offers,null);assert.equal(context.event.shop_offers_complete,false);assert.ok(Object.values(context.event.purchase_progress).every(v=>v===null));
  assert.equal(context.event.augments.length,1);assert.equal(context.event.augments_status,'cached_event_announcement');assert.equal(context.event_knowledge.supporter_flex.boon_level,1);assert.equal(context.event_knowledge.supporter_flex.cumulative,true);
  assert.equal(context.event_knowledge.supporter_flex.buying_platinum_currency_alone_grants_boon_xp,false);
  assert.ok(context.event_knowledge.reference_sources.some(source=>source.url==='https://emmotes.github.io/ic_spoilers/'));
  assert.doesNotMatch(JSON.stringify(context),/Epic/);
});

test('Reviewed event mechanics are supplied even without an event library or earlier conversation',async()=>{
  const context=await oracleContext(data,{account_id:'steam',message:'How does the supporter Flex unlock?'},{});
  assert.equal(context.event,null);assert.match(context.event_knowledge.purchase_economics,/real-money cost/);assert.equal(context.event_knowledge.supporter_flex.total_boon_xp,10);assert.equal(context.event_knowledge.supporter_flex.single_purchase_required,false);
});

test('Context hints are bounded topics and include detailed gear only for investment topics',async()=>{
  const base={account_id:'steam',team:'Team',message:'Should I pick this champion?'};
  const context=await oracleContext(data,{...base,context_hints:['event','event','invented hint']},{});
  assert.deepEqual(context.guidance_context.hints,['event']);
  assert.equal(context.investment_gear,undefined);
  const investment=await oracleContext(data,{...base,context_hints:['event','legendary']},{});
  assert.ok(Array.isArray(investment.investment_gear));
});
