// One bounded live evaluation; no credentials or changes to saved plans are emitted.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compileOracleRequest,usageSummary} from '../dist/oracle-budget.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const data=JSON.parse(fs.readFileSync(path.join(root,'private/project.json'),'utf8'));
const account=data.accounts.find(a=>a.platform==='Steam');
let events=[];for(const file of fs.readdirSync(path.join(root,'private/local-store')).filter(f=>/^[a-f0-9]{64}\.json$/.test(f))){const record=JSON.parse(fs.readFileSync(path.join(root,'private/local-store',file),'utf8'));if(record.text){const rows=JSON.parse(record.text);if(Array.isArray(rows)&&rows.some(e=>e.account_id===account.id))events=rows;}}
const event=events.find(e=>e.name==='Feast of the Moon 2026');
const request=compileOracleRequest(data,{account_id:account.id,team:'The Bloodline',event_id:event?.id,model:'gpt-6-luna',answer_mode:'detailed',research:true,spoilers:true,message:'Rank Turiel, Jang Sao, Minthara and Penelope as event development choices for this account. Use my saved squads, whole roster, prior priorities and current champion mechanics. Give a concrete first choice, tradeoffs and likely account-wide benefit; numerical damage forecasts are not required.'},events);
const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(request.payload),signal:AbortSignal.timeout(90000)});
const result=await response.json();if(!response.ok){console.log(JSON.stringify({status:response.status,code:result.error?.code,message:result.error?.message?.replace(/sk-[A-Za-z0-9_-]+/g,'[redacted]')}));process.exit(1);}
const answer=(result.output??[]).flatMap(i=>(i.content??[]).filter(c=>c.type==='output_text').map(c=>c.text)).join('\n');
const report={status:result.status,usage:usageSummary(result.usage),search_calls:(result.output??[]).filter(i=>i.type==='web_search_call').length,text:answer};
fs.writeFileSync(path.join(root,'private/oracle-evaluation.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
