// One live end-to-end evaluation, with an isolated in-memory journal and public-source fixtures.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createWorker} from '../worker/index.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const data=JSON.parse(fs.readFileSync(path.join(root,'private/project.json'),'utf8'));
const account=data.accounts.find(a=>a.platform==='Steam');
const items=new Map();
for(const file of fs.readdirSync(path.join(root,'private/local-store')).filter(f=>/^[a-f0-9]{64}\.json$/.test(f))){const record=JSON.parse(fs.readFileSync(path.join(root,'private/local-store',file),'utf8'));try{const rows=JSON.parse(record.text);if(Array.isArray(rows)&&rows.some(e=>e.account_id===account.id))items.set(`event-journal/evaluation/${account.id}/records.json`,record.text);}catch{}}
const bucket={async get(k){return items.has(k)?{json:async()=>JSON.parse(items.get(k))}:null;},async put(k,text){items.set(k,text);return {etag:'evaluation'};}};
const stages=[];
const fetchApi=async(url,options)=>{const result=await fetch(url,options);const copy=await result.clone().json();stages.push({status:result.status,usage:copy.usage,output:copy.output,error:copy.error});fs.writeFileSync(path.join(root,'private/event-review-evaluation-stages.json'),JSON.stringify(stages,null,2));return result;};
const fetchPublic=async url=>new Response(fs.readFileSync(path.join(root,url.endsWith('event_roster.html')?'private/event-roster-source.html':'private/event-preview-source.html'),'utf8'));
const worker=createWorker({},data,fetchApi,fetchPublic);
const events=JSON.parse(items.get(`event-journal/evaluation/${account.id}/records.json`));
const event=events.find(e=>e.name==='Feast of the Moon 2026');
const input={account_id:account.id,team:'The Art',event_id:event.id,spoilers:true,research:false,model:'gpt-6-luna',answer_mode:'detailed',message:'Help me choose four champions to develop in Feast of the Moon. Compare all event options, including those outside my saved shortlist. Sentry and Widdle are already well developed. Explain the strongest choices, Gromma versus Turiel, and why you defer the others. Distinguish featured champions from flex choices.'};
const response=await worker.fetch(new Request('https://evaluation.test/api/oracle/chat',{method:'POST',headers:{origin:'https://evaluation.test','oai-authenticated-user-id':'evaluation','Content-Type':'application/json'},body:JSON.stringify(input)}),{OPENAI_API_KEY:process.env.OPENAI_API_KEY,BUCKET:bucket});
const result=await response.json();fs.writeFileSync(path.join(root,'private/event-review-evaluation.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({status:response.status,options:result.event_options,search_calls:result.search_calls,usage:result.usage,stages:result.usage_stages,error:result.error,text:result.text},null,2));
