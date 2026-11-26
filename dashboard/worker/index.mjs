// Owner-private Site only. Sites supplies trusted identity headers at its edge.
import {buildOracleContext,validateEvent,ORACLE_INSTRUCTIONS} from '../dist/oracle-context.mjs';
import {compileOracleRequest,usageSummary,topicFor} from '../dist/oracle-budget.mjs';
import {localOracleAnswer} from '../dist/oracle-facts.mjs';
import {loadEventReference,eventResearchRequest,responseSources,responseText} from './event-research.mjs';
import {FEATURE_STATE} from '../dist/feature-state.mjs';

const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const MODELS=[{id:'gpt-6-luna',label:'GPT-6 Luna'}];
function key(user,account){return `event-journal/${encodeURIComponent(user)}/${account}/records.json`;}
async function body(request,max=32000){
  if(Number(request.headers.get('content-length'))>max)throw fail('Request too large',413);
  const reader=request.body?.getReader();if(!reader)throw fail('Request body required');
  const chunks=[];let length=0;
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>max){await reader.cancel();throw fail('Request too large',413);}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw fail('Invalid JSON');}
}
async function loadJournal(bucket,user,account){
  if(!bucket)throw fail('Event journal storage is not configured',503);
  const record=await bucket.get(key(user,account));
  return record?{events:await record.json(),etag:record.etag}:{events:[],etag:null};
}
function accountFor(data,id){const a=data.accounts.find(a=>a.id===id);if(!a)throw fail('Account unavailable',404);return a;}
export function createWorker(assets,data,fetchApi=fetch,fetchPublic=fetch,featureState=FEATURE_STATE){
  const replyCache=new Map();
  return {async fetch(request,env={}){
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/api/')){
      try{
        const user=request.headers.get('oai-authenticated-user-id');
        if(!user)throw fail('Sign in with ChatGPT to use the Oracle and event journal',401);
        if(request.method==='POST'&&request.headers.get('origin')!==url.origin)throw fail('Origin not allowed',403);
        if(path==='/api/oracle/chat'&&featureState.oraclePaused)throw fail('DM Oracle is paused. No model API request was made.',423);
        if(path==='/api/events'&&featureState.eventJournalPaused)throw fail('The event journal is paused. Saved records are preserved.',423);
        if(path==='/api/oracle/config'&&request.method==='GET')return json({configured:!!env.OPENAI_API_KEY,models:[{id:'google_web',label:'Google / Gemini website · no API'},...MODELS.map(m=>({...m,label:m.label+' · paid API'}))],default_model:'google_web',storage:!!env.BUCKET,access:'owner_private',billing:'Google/Gemini handoff uses no API. Paid models require explicit selection for each session.'});
        if(path==='/api/events'&&request.method==='GET'){
          const account=accountFor(data,url.searchParams.get('account_id'));
          const {events}=await loadJournal(env.BUCKET,user,account.id);return json({events});
        }
        if(path==='/api/events'&&request.method==='POST'){
          const input=await body(request);const account=accountFor(data,input.account_id);
          let record;try{record=validateEvent(input.event);}catch(error){throw fail(error.message);}
          if([...record.candidate_ids,...record.champion_ids].some(id=>!data.champions.some(c=>c.id===id)))throw fail('Champion not found in the catalog');
          const journal=await loadJournal(env.BUCKET,user,account.id);
          const previous=input.id?journal.events.find(e=>e.id===input.id):null;
          if(input.id&&!previous)throw fail('Event not found',404);
          if(previous&&previous.revision!==input.revision)throw fail('This event changed elsewhere. Reload before saving.',409);
          if(!previous&&journal.events.length>=100)throw fail('Event journal limit reached. Export records before starting a new journal.',409);
          const saved={...record,id:previous?.id??crypto.randomUUID(),account_id:account.id,revision:(previous?.revision??0)+1,updated_at:new Date().toISOString(),created_at:previous?.created_at??new Date().toISOString(),history:[...(previous?.history??[]),...(previous?[Object.fromEntries(Object.entries(previous).filter(([k])=>k!=='history'))]:[])].slice(-50)};
          const events=[...journal.events.filter(e=>e.id!==saved.id),saved];
          if(JSON.stringify(events).length>2000000)throw fail('Journal storage limit reached. Export your records before continuing.',413);
          const result=await env.BUCKET.put(key(user,account.id),JSON.stringify(events),{onlyIf:journal.etag?{etagMatches:journal.etag}:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:'application/json'}});
          if(!result)throw fail('Journal changed elsewhere. Reload before saving.',409);
          return json({event:saved});
        }
        if(path==='/api/oracle/chat'&&request.method==='POST'){
          const input=await body(request);accountFor(data,input.account_id);
          if(typeof input.message!=='string'||!input.message.trim()||input.message.length>4000)throw fail('Ask a question under 4,000 characters');
          const model=MODELS.find(m=>m.id===input.model);if(!model)throw fail('Choose an available model');
          const lookup=localOracleAnswer(data,input);
          if(lookup)return json({text:lookup,source_type:'roster_lookup',model:null,usage:{input_tokens:0,output_tokens:0,cached_input_tokens:0,cache_write_tokens:0,estimated_usd:0,estimate_only:true}});
          if(input.paid_api_opt_in!==true)throw fail('Paid Oracle calls are off by default. Use Google/Gemini or explicitly select a paid API model.',403);
          if(!env.OPENAI_API_KEY)throw fail('The Oracle API key has not been configured on this Site yet.',503);
          const journal=await loadJournal(env.BUCKET,user,input.account_id);
          if(!Array.isArray(input.history))input.history=[];
          input.team=String(input.team??'').slice(0,120);
          const selectedEvent=journal.events.find(e=>e.id===input.event_id)??journal.events.find(e=>input.message.toLowerCase().includes(e.name.toLowerCase()))??journal.events.at(-1);
          const eventTopic=topicFor(input.message+' '+input.history.filter(m=>m?.role==='user').map(m=>String(m.text).slice(0,1600)).slice(-2).join(' '))==='event';
          delete input.research_notes;delete input.research_sources;delete input.research_checked_at;delete input.event_reference;
          const doEventResearch=eventTopic&&input.spoilers===true&&selectedEvent&&(!selectedEvent.contains_spoilers||input.spoilers===true);
          let freshResearchUsage=null,freshSearchCalls=0;
          if(doEventResearch){
            input.event_reference=await loadEventReference(env.BUCKET,selectedEvent.name,data.champions,fetchPublic);
            if(!input.event_reference.options.length)throw fail('The event roster could not be discovered. No model request was made; retry the event sources or use a saved-roster comparison with spoilers off.',503);
            input.research=true;
          }
          let researchKey=null,reusedResearch=null;
          if(doEventResearch){
            const snapshot=data.snapshots.filter(s=>s.account_id===input.account_id).sort((a,b)=>a.provenance.imported_at.localeCompare(b.provenance.imported_at)).at(-1);
            const signature=JSON.stringify({version:3,event:selectedEvent.id,reference:input.event_reference?.options??null,model:model.id,revision:selectedEvent.revision,snapshot:snapshot?.id,spoilers:input.spoilers===true,day:new Date().toISOString().slice(0,10)});
            const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));
            researchKey=`oracle-research/${encodeURIComponent(user)}/${input.account_id}/${Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}.json`;
            const stored=await env.BUCKET.get(researchKey);
            if(stored&&!/research again|search again|refresh (?:the )?sources|recheck (?:the )?sources/i.test(input.message)){
              const notes=await stored.json();
              if(Date.now()-notes.saved_at<86400000){reusedResearch=notes;input.research=false;input.research_notes=notes.text;input.research_sources=notes.sources;input.research_checked_at=new Date(notes.saved_at).toISOString();}
            }
          }
          if(doEventResearch&&!reusedResearch){
            const researchResponse=await fetchApi('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(55000),redirect:'error',body:JSON.stringify(eventResearchRequest(input.event_reference,model.id))});
            const research=await researchResponse.json().catch(()=>null),notes=responseText(research),links=responseSources(research);
            if(!researchResponse.ok||!notes||research.status!=='completed')return json({error:'Event mechanics research did not complete. No recommendation was generated or automatically retried.',usage:usageSummary(research?.usage)},502);
            freshResearchUsage=usageSummary(research.usage);freshSearchCalls=(research.output??[]).filter(i=>i.type==='web_search_call').length;
            input.research=false;input.research_notes=notes;input.research_sources=links;input.research_checked_at=new Date().toISOString();
            if(researchKey&&links.length)await env.BUCKET.put(researchKey,JSON.stringify({saved_at:Date.now(),text:notes,sources:links})).catch(()=>{});
          }
          const previews=[];
          const compiled=compileOracleRequest(data,input,journal.events,previews);
          if(compiled.serialized_bytes>60000)throw fail('This question needs too much context. Name a smaller set of champions or one event.',413);
          // Cache only exact equivalent prompts, with user/account isolation and a short lifetime.
          const hashBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(compiled.payload)));
          const digest=Array.from(new Uint8Array(hashBytes),b=>b.toString(16).padStart(2,'0')).join('');
          const cacheKey=`oracle-replies/${encodeURIComponent(user)}/${input.account_id}/${digest}.json`;
          const cached=replyCache.get(cacheKey);
          if(cached&&Date.now()-cached.saved_at<600000)return json({...cached.answer,reused:true,usage:{input_tokens:0,output_tokens:0,cached_input_tokens:0,cache_write_tokens:0,estimated_usd:0,estimate_only:true}});
          replyCache.delete(cacheKey);
          const response=await fetchApi('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(55000),redirect:'error',body:JSON.stringify(compiled.payload)});
          const result=await response.json().catch(()=>null);
          if(!response.ok){const code=result?.error?.code;if(code==='credit_balance_exhausted'||code==='insufficient_quota')return json({error:'The API project has no credits remaining. Add or claim API credits before asking again.',code:'credits_required'},402);if(response.status===429)return json({error:'The Oracle is temporarily rate limited. Please try again later.',code:'rate_limited'},429);throw fail('The model request could not be completed. Check the Site API configuration.',502);}
          const text=(result?.output??[]).flatMap(x=>x.type==='message'?(x.content??[]).filter(c=>c.type==='output_text').map(c=>c.text):[]).join('\n');
          if(!text)throw fail('The model did not produce an answer within this limit. Try a shorter question.',502);
          const citations=(result.output??[]).flatMap(item=>item.type==='message'?(item.content??[]).flatMap(c=>(c.annotations??[]).filter(a=>a.type==='url_citation').map(a=>({title:a.title??a.url,url:a.url}))):item.type==='web_search_call'?(item.action?.sources??[]).map(s=>({title:s.title??s.url,url:s.url})):[]).filter(c=>typeof c.url==='string'&&/^https?:\/\//.test(c.url));
          const comparisonUsage=usageSummary(result.usage);
          const combinedUsage=freshResearchUsage&&comparisonUsage?{...comparisonUsage,...Object.fromEntries(['input_tokens','output_tokens','cached_input_tokens','cache_write_tokens','estimated_usd'].map(k=>[k,freshResearchUsage[k]+comparisonUsage[k]]))}:comparisonUsage;
          const answer={text,sources:[...new Map([...citations,...(input.research_sources??[]),...(input.event_reference?.sources??[]).map(url=>({url,title:'Event source'}))].map(c=>[c.url,c])).values()].slice(0,16),event_options:input.event_reference?.options.map(o=>o.name),research_reused:!!reusedResearch,research_checked_at:input.research_checked_at,search_calls:freshSearchCalls+(result.output??[]).filter(i=>i.type==='web_search_call').length,model:model.id,incomplete:result.status!=='completed',usage:combinedUsage,usage_stages:freshResearchUsage?{research:freshResearchUsage,comparison:comparisonUsage}:null,answer_mode:compiled.mode,context_bytes:compiled.serialized_bytes,baseline_bytes:compiled.baseline_bytes,source_labels:['Account data powered by Byteglow',...(input.spoilers?['Emmotes previews · spoilers · subject to change']:[])]};
          if(!answer.incomplete){replyCache.set(cacheKey,{saved_at:Date.now(),answer});if(replyCache.size>50)replyCache.delete(replyCache.keys().next().value);}
          return json(answer);
        }
        return json({error:'Not found'},404);
      }catch(error){return json({error:error.status?error.message:'The Oracle service is temporarily unavailable.'},error.status??503);}
    }
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const asset=assets[path==='/'?'/index.html':path];
    if(!asset)return new Response('Not found',{status:404});
    return new Response(request.method==='HEAD'?null:asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
  }};
}
