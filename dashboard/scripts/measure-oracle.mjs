// Run with Node --env-file=../.env.local. Never prints credentials.
import fs from 'node:fs';
import {compileOracleRequest,usageSummary} from '../dist/oracle-budget.mjs';
import {buildOracleContext,ORACLE_INSTRUCTIONS} from '../dist/oracle-context.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../dist/data.json',import.meta.url),'utf8'));
const account=data.accounts.find(a=>a.platform==='Steam');
const input={account_id:account.id,team:'The King',model:'gpt-6-luna',message:'What would make the most sense to upgrade with Blacksmithing contracts? Compare my existing shared supports and note what is still unknown.',history:[],answer_mode:'concise'};
const compiled=compileOracleRequest(data,input,[]);
console.log(JSON.stringify({new_payload_bytes:compiled.serialized_bytes,old_reference_bytes:compiled.baseline_bytes,reduction_percent:Math.round((1-compiled.serialized_bytes/compiled.baseline_bytes)*100),output_cap:compiled.payload.max_output_tokens}));
if(!process.argv.includes('--live'))process.exit(0);
if(!process.env.OPENAI_API_KEY)throw Error('Key not configured');
async function post(path,body){
  const response=await fetch('https://api.openai.com/v1/'+path,{method:'POST',headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(55000)});
  const result=await response.json();if(!response.ok)throw Error(`API request failed (${response.status}; ${String(result.error?.code??'unknown').replace(/[^a-z_]/g,'')})`);return result;
}
const baseline={model:input.model,instructions:ORACLE_INSTRUCTIONS,input:[{role:'user',content:JSON.stringify({context:buildOracleContext(data,account.id,input.team),spoiler_sources:[],conversation_reference:[],current_question:input.message})}]};
const old=await post('responses/input_tokens',baseline);
const current=await post('responses/input_tokens',{model:input.model,input:compiled.payload.input});
console.log(JSON.stringify({old_input_tokens:old.input_tokens,new_input_tokens:current.input_tokens,input_reduction_percent:Math.round((1-current.input_tokens/old.input_tokens)*100)}));
const result=await post('responses',compiled.payload);
console.log(JSON.stringify({status:result.status,usage:usageSummary(result.usage),answer_preview:(result.output??[]).flatMap(x=>(x.content??[]).filter(c=>c.type==='output_text').map(c=>c.text)).join('\n').slice(0,700)}));
