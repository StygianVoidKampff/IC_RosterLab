// Owner-private Site only. Sites supplies trusted identity headers at its edge.
import {validateEvent} from '../dist/oracle-context.mjs';
import {openOracleStream} from './oracle-agent.mjs';
import {FEATURE_STATE} from '../dist/feature-state.mjs';

const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
function oracleError(error){
  if(error.constructor.name==='APIConnectionTimeoutError'||
     [error.name,error.cause?.name].some(name=>name==='AbortError'||name==='TimeoutError'))
    return ['OpenRouter took too long to answer. Try again or choose a faster model.',504];
  if(error.status===429)return ['OpenRouter is rate limiting requests. Try again shortly.',429];
  if(error.status===401||error.status===403)return ['OpenRouter rejected the configured key or model.',502];
  if(error.status===402)return ['OpenRouter requires credits for the configured model.',402];
  return ['OpenRouter could not complete the response. Try again.',502];
}
function oracleResponse(stream,onAnswer){
  const iterator=stream[Symbol.asyncIterator](),encoder=new TextEncoder();
  let answer='',incomplete=false;
  const send=(controller,value)=>controller.enqueue(encoder.encode(JSON.stringify(value)+'\n'));
  return new ReadableStream({
    async pull(controller){
      try{
        while(true){
          const {done,value}=await iterator.next();
          if(done){
            if(answer.trim())onAnswer(answer);
            send(controller,answer.trim()?{done:true,incomplete}:{error:'OpenRouter returned an empty answer.'});
            controller.close();return;
          }
          const choice=value.choices?.[0];
          if(choice?.finish_reason==='error')throw Error('Provider stream failed');
          if(choice?.finish_reason==='length')incomplete=true;
          if(choice?.delta?.content){
            answer+=choice.delta.content;send(controller,{text:choice.delta.content});return;
          }
        }
      }catch(error){send(controller,{error:oracleError(error)[0]});controller.close();}
    },
    cancel(){return iterator.return?.();}
  });
}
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
export function createWorker(assets,data,fetchApi=fetch,featureState=FEATURE_STATE){
  const histories=new Map();
  return {async fetch(request,env={}){
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/api/')){
      try{
        const user=request.headers.get('oai-authenticated-user-id');
        if(!user)throw fail('Sign in with ChatGPT to use the Oracle and event journal',401);
        if(request.method==='POST'&&request.headers.get('origin')!==url.origin)throw fail('Origin not allowed',403);
        if(path==='/api/oracle/chat'&&featureState.oraclePaused)throw fail('DM Oracle is paused. No model API request was made.',423);
        if(path==='/api/events'&&featureState.eventJournalPaused)throw fail('The event journal is paused. Saved records are preserved.',423);
        if(path==='/api/oracle/history'&&request.method==='GET'){
          const accountId=url.searchParams.get('account_id');
          if(!accountId)return json({messages:[]});
          accountFor(data,accountId);
          return json({messages:histories.get(JSON.stringify([user,accountId]))??[]});
        }
        if(path==='/api/oracle/config'&&request.method==='GET'){
          return json({configured:!!env.OPENROUTER_API_KEY,model:env.LLM_MODEL?.trim()||'openrouter/free'});
        }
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
          if(!env.OPENROUTER_API_KEY)throw fail('Configure OPENROUTER_API_KEY to use DM Oracle.',503);
          const signal=AbortSignal.any([request.signal,AbortSignal.timeout(90000)]);
          try{
            const historyKey=JSON.stringify([user,input.account_id]);
            const history=histories.get(historyKey)??[];
            const stream=await openOracleStream({data,input,env,fetchApi,signal,history});
            const remember=text=>{
              const messages=histories.get(historyKey)??[];
              histories.set(historyKey,[...messages,{role:'user',text:input.message.trim()},{role:'assistant',text}].slice(-120));
            };
            return new Response(oracleResponse(stream,remember),{headers:{...headers,'Content-Type':'application/x-ndjson; charset=utf-8'}});
          }catch(error){throw fail(...oracleError(error));}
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
