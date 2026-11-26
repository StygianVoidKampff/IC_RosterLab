import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateEvent} from '../dist/oracle-context.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const data=JSON.parse(fs.readFileSync(path.join(root,'private/project.json'),'utf8'));
const imported=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!data.accounts.some(a=>a.id===imported.account_id)||!Array.isArray(imported.events))throw Error('Unknown account or invalid export');
for(const e of imported.events){if(e.account_id!==imported.account_id)throw Error('Cross-account event export');validateEvent(Object.fromEntries(Object.entries(e).filter(([k])=>['name','status','selections','expectations','tier_targets','results','lessons','contains_spoilers','candidate_ids','champion_ids','selection_limit'].includes(k))));}
const store=path.join(root,'private/local-store');fs.mkdirSync(store,{recursive:true});
const key=`event-journal/local-player/${imported.account_id}/records.json`,file=path.join(store,crypto.createHash('sha256').update(key).digest('hex')+'.json');
const text=JSON.stringify(imported.events),etag=crypto.createHash('sha256').update(text).digest('hex');
fs.writeFileSync(file,JSON.stringify({etag,text}),{flag:'wx'});
console.log(`Preserved ${imported.events.length} event records locally, including revisions and picks.`);
