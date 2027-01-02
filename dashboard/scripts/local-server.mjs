import http from 'node:http';
import {farmExport} from '../local/farm-export.mjs';
import {partyReader} from '../local/party-overview.mjs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {isIPv4} from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createWorker} from '../worker/index.mjs';
import {saveFormationVersion,saveFormationBenchmark,createSquad,saveSquadNotes,setSquadArchive} from '../local/formation-store.mjs';
import {savedEvents,createEventSync} from '../local/event-library.mjs';
import {readGameAccount,saveGameAccount} from '../local/game-server-sync.mjs';
import {protectLocalText,unprotectLocalText,createSyncArchiveStore} from '../local/sync-archive.mjs';
import {loadRanks} from '../local/tyredack.mjs';
import {loadChampionReference} from '../local/champion-reference.mjs';
import {readEventPlan,saveEventPlan} from '../local/event-plan-store.mjs';
import {readEventJournal,captureEventJournal,journalSources} from '../local/event-journal-store.mjs';
import {journalProgress} from '../dist/event-journal.mjs';
import {createChestCodeService} from '../local/chest-code-service.mjs';
import {createDailyRefresh} from '../local/daily-refresh.mjs';
import {createRedemptionSession} from '../local/code-redemption.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const dist=path.join(root,'dashboard/dist'),privateDir=path.join(root,'private/local-store');
fs.mkdirSync(privateDir,{recursive:true});
const farm=farmExport(process.env.IC_ROSTER_TELEMETRY_DIR,privateDir);
const partyOverview=partyReader(path.join(root,'private/sync-archive'));
const syncArchives=createSyncArchiveStore(path.join(root,'private/sync-archive'),{settingsFile:path.join(root,'private/settings.json')});
const archiveMaintenance=await syncArchives.maintain();
if(archiveMaintenance.converted||archiveMaintenance.pruned||archiveMaintenance.failed)console.log('Sync archive maintenance:',JSON.stringify(archiveMaintenance));
const data=JSON.parse(fs.readFileSync(path.join(root,'private/project.json'),'utf8'));
const port=Number(process.env.IC_ROSTER_PORT??4176);
const localHost=`127.0.0.1:${port}`;
const localOrigin=`http://${localHost}`;
const inCodespaces=process.env.CODESPACES==='true';
const lanAddressFile=path.join(privateDir,'lan-address');
const lanAddress=process.env.IC_ROSTER_LAN_ADDRESS??(
  !inCodespaces&&fs.existsSync(lanAddressFile)?fs.readFileSync(lanAddressFile,'utf8').trim():undefined
);
if(lanAddress&&(inCodespaces||!isIPv4(lanAddress)||!/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(lanAddress))){
  throw Error('IC_ROSTER_LAN_ADDRESS must be a private IPv4 address on this computer.');
}
const lanHost=lanAddress?`${lanAddress}:${port}`:null;
const lanPasswordFile=path.join(privateDir,'lan-password');
let lanAuthorization;
if(lanHost){
  try{fs.writeFileSync(lanPasswordFile,crypto.randomBytes(24).toString('base64url'),{flag:'wx',mode:0o600});}
  catch(error){if(error.code!=='EEXIST')throw error;}
  const password=fs.readFileSync(lanPasswordFile,'utf8').trim();
  if(!/^[\x20-\x7e]{1,256}$/.test(password))throw Error('The LAN password must be one line of printable ASCII.');
  lanAuthorization=Buffer.from('Basic '+Buffer.from('roster:'+password).toString('base64'));
}
const {CODESPACE_NAME:codespaceName,GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:forwardingDomain}=process.env;
if(inCodespaces&&(!/^[a-z0-9][a-z0-9-]*$/i.test(codespaceName??'')||
  !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(forwardingDomain??''))){
  throw Error('Codespaces forwarding metadata is missing or invalid.');
}
const forwardedHost=inCodespaces?`${codespaceName}-${port}.${forwardingDomain}`:null;
const forwardedOrigin=forwardedHost?`https://${forwardedHost}`:null;
const token=crypto.randomBytes(32).toString('hex');
const sessionCookie=`ic_local=${token}; HttpOnly; SameSite=Strict; Path=/${inCodespaces?'; Secure':''}`;
const vaultFile=path.join(privateDir,'game-connections.json'),envFile=process.env.IC_ROSTER_ENV_FILE??path.join(root,'.env.local');
const oracleKeyFile=path.join(privateDir,'oracle-api-key.dpapi');
async function oracleSetting(name){
  if(name==='OPENROUTER_API_KEY'&&!process.env[name]&&fs.existsSync(oracleKeyFile))return unprotectLocalText(fs.readFileSync(oracleKeyFile,'utf8'));
  const text=fs.existsSync(envFile)?fs.readFileSync(envFile,'utf8'):'';
  const line=text.split(/\r?\n/).find(l=>l.startsWith(name+'='));
  return process.env[name]??line?.slice(name.length+1).trim().replace(/^['"]|['"]$/g,'')??'';
}
const bucket={async get(key){const file=path.join(privateDir,crypto.createHash('sha256').update(key).digest('hex')+'.json');if(!fs.existsSync(file))return null;const value=JSON.parse(fs.readFileSync(file,'utf8'));return {etag:value.etag,json:async()=>JSON.parse(value.text)};},async put(key,text,options={}){const file=path.join(privateDir,crypto.createHash('sha256').update(key).digest('hex')+'.json'),previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;if(options.onlyIf instanceof Headers&&previous)return null;if(options.onlyIf?.etagMatches&&options.onlyIf.etagMatches!==previous?.etag)return null;const etag=crypto.createHash('sha256').update(text).digest('hex');fs.writeFileSync(file+'.tmp',JSON.stringify({etag,text}));fs.renameSync(file+'.tmp',file);return {etag};}};
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const assets={};for(const name of ['index.html','styles.css','party-snapshot.css','app.js','public-setup.mjs','credits-footer.mjs','formation-workspace.mjs','domain.mjs','oracle-context.mjs','oracle-ui.mjs','oracle-icon.svg','markdown-view.mjs','event-planner.mjs','variant-restrictions.mjs','variant-rules.mjs','event-mechanics.mjs','feature-state.mjs','vendor/marked.esm.js'])assets['/'+name]={body:fs.readFileSync(path.join(dist,name),'utf8'),type:types[path.extname(name)]};
assets['/dragon-ornament.webp']={body:fs.readFileSync(path.join(dist,'dragon-ornament.webp')),type:'image/webp'};
for(const name of ['logo.png','icons-unframed.png','banner-scroll.png'])assets['/assets/branding/'+name]={body:fs.readFileSync(path.join(dist,'assets/branding',name)),type:'image/png'};
assets['/data.json']={body:JSON.stringify(data),type:'application/json'};
if(inCodespaces)assets['/index.html'].body=assets['/index.html'].body.replace('<a id="connections-link" href="/settings">','<a id="connections-link" href="/settings" hidden>');
const worker=createWorker(assets,data);
const syncEvents=createEventSync(bucket,data.champions);
function send(res,status,value,type='application/json'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Set-Cookie':sessionCookie});res.end(type.startsWith('application/json')?JSON.stringify(value):value);}
function gameStatus(){const v=fs.existsSync(vaultFile)?JSON.parse(fs.readFileSync(vaultFile,'utf8')):{};return data.accounts.map(a=>({id:a.id,label:a.label,platform:a.platform,last_synced_at:a.last_synced_at,connected:!!v[a.id]}));}
async function gameCredentials(accountId){
  const vault=fs.existsSync(vaultFile)?JSON.parse(fs.readFileSync(vaultFile,'utf8')):{};
  if(!vault[accountId])throw Error('Save credentials for the selected account first.');
  if(process.platform!=='win32'||vault[accountId].startsWith('aesgcm:v1:'))return JSON.parse(await unprotectLocalText(vault[accountId]));
  return new Promise((resolve,reject)=>{
    const script="$v=[Console]::In.ReadToEnd(); $s=ConvertTo-SecureString $v; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }";
    const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    let value='';child.stdout.on('data',chunk=>value+=chunk);child.stderr.resume();
    child.on('error',()=>reject(Error('Could not unlock this account’s saved connection.')));
    child.on('close',code=>{try{if(code!==0)throw Error();resolve(JSON.parse(value));}catch{reject(Error('Could not unlock this account’s saved connection.'));}finally{value='';}});
    child.stdin.end(vault[accountId]);
  });
}
const rosterSyncs=new Map();
const chestCodes=createChestCodeService(path.join(root,'private/chest-codes'),{
  accountExists:id=>data.accounts.some(a=>a.id===id),
  sessionFor:async accountId=>{
    if(inCodespaces)throw Object.assign(Error('Code redemption currently requires the local Windows app.'),{status:400});
    if(rosterSyncs.has(accountId))throw Object.assign(Error('Wait for this account’s roster sync to finish.'),{status:409});
    return createRedemptionSession(await gameCredentials(accountId),{archive:response=>syncArchives.archive(accountId,{kind:'chest_code_operation',...response})});
  }
});
async function protectGameCredentials(value){
  if(process.platform!=='win32')return protectLocalText(JSON.stringify(value));
  return new Promise((resolve,reject)=>{const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$v=[Console]::In.ReadToEnd(); $s=ConvertTo-SecureString -String $v -AsPlainText -Force; ConvertFrom-SecureString -SecureString $s"],{windowsHide:true,stdio:['pipe','pipe','pipe']});let encrypted='';child.stdout.on('data',c=>encrypted+=c);child.stderr.resume();child.on('error',()=>reject(Error('Windows credential protection unavailable.')));child.on('close',code=>code===0&&encrypted.trim()?resolve(encrypted.trim()):reject(Error('Could not protect local credentials.')));child.stdin.end(JSON.stringify(value));});
}
function updateSavedData(project){
  for(const key of Object.keys(data))if(!Object.hasOwn(project,key))delete data[key];
  for(const [key,value] of Object.entries(project))data[key]=value;
  assets['/data.json'].body=JSON.stringify(data);
  // Keep the portable dashboard export in step with the canonical saved records.
  const publicFields=['schema_version','accounts','data_sources','champions','snapshots','formation_templates','formation_instances','test_runs','conclusions','recommendations','plans','workflows'];
  try{fs.writeFileSync(path.join(dist,'data.json'),JSON.stringify(Object.fromEntries(publicFields.map(k=>[k,data[k]]))));}catch{ /* Canonical save succeeded; exports can be regenerated. */ }
}
function syncAccountRoster(accountId){
  if(chestCodes.active(accountId))return Promise.reject(Object.assign(Error('Wait for code redemption to finish.'),{status:409}));
  if(rosterSyncs.has(accountId))return rosterSyncs.get(accountId);
  const pending=(async()=>{
    const result=await readGameAccount(await gameCredentials(accountId));
    const archive=await syncArchives.archive(accountId,result);
    const saved=saveGameAccount(path.join(root,'private/project.json'),accountId,{...result,archive_id:archive.sync_id});
    updateSavedData(saved.project);
    return {account_id:accountId,synced_at:saved.snapshot.provenance.gear_synced_at,owned:saved.snapshot.champions.filter(c=>c.owned).length,legendary_slots:saved.snapshot.champions.flatMap(c=>c.gear).filter(g=>g.legendary).length};
  })().finally(()=>{if(rosterSyncs.get(accountId)===pending)rosterSyncs.delete(accountId);});
  rosterSyncs.set(accountId,pending);return pending;
}
async function rankedChampions(force=false){
  const [reference,ranking]=await Promise.all([
    loadChampionReference(bucket,{force}),
    loadRanks(bucket,{force}).catch(()=>null)
  ]);
  return {...reference,champions:reference.champions.map(c=>({...c,ranking:{
    tier:ranking?.ranks[c.id]??null,syncedAt:ranking?.syncedAt??null,stale:ranking?.stale??true
  }}))};
}
const dailyRefresh=createDailyRefresh(path.join(privateDir,'daily-refresh.json'),{tasks:({force,includeSpoilers})=>({
  [includeSpoilers?'events:previews':'events:published']:()=>syncEvents({includeSpoilers}),
  champions:async()=>{const result=await rankedChampions(force);if(result.stale)throw Error('Champion reference unavailable.');},
  codes:()=>chestCodes.discover(),
  ...Object.fromEntries((!inCodespaces?gameStatus().filter(a=>a.connected):[]).map(account=>['roster:'+account.id,()=>syncAccountRoster(account.id)]))
})});
function refreshInBackground(){void dailyRefresh.run().catch(()=>console.error('Daily refresh could not complete. Saved data retained.'));}
const dailyTimer=setInterval(refreshInBackground,15*60*1000);dailyTimer.unref();
async function handleRequest(req,res){
  try{
    const host=req.headers.host;
    const onLan=req.socket.localAddress===lanAddress;
    if(onLan){
      if(host!==lanHost){send(res,403,{error:'Host is not configured for this app.'});return;}
      const authorization=Buffer.from(req.headers.authorization??'');
      if(authorization.length!==lanAuthorization.length||!crypto.timingSafeEqual(authorization,lanAuthorization)){
        res.writeHead(401,{'WWW-Authenticate':'Basic realm="IC Roster Lab"','Cache-Control':'no-store'});
        res.end('Sign in to IC Roster Lab.');
        return;
      }
    }
    const forwarded=Boolean(forwardedHost&&(
      host===forwardedHost||req.headers['x-forwarded-host']===forwardedHost||req.headers.origin===forwardedOrigin
    ));
    if(!onLan&&host!==localHost&&!(inCodespaces&&host===`localhost:${port}`)&&host!==forwardedHost){
      send(res,403,{error:'Host is not configured for this app.'});return;
    }
    const origin=onLan?`http://${lanHost}`:forwarded?forwardedOrigin:localOrigin;
    if(req.method==='POST'&&(req.headers.origin!==origin||!String(req.headers.cookie??'').split(';').some(c=>c.trim()===`ic_local=${token}`))){send(res,403,{error:'Open the app before making changes.'});return;}
    const url=new URL(req.url,origin);
    if(inCodespaces&&(url.pathname==='/settings'||url.pathname==='/api/local/connections')){
      send(res,404,{error:'Connections are available in the desktop setup.'});return;
    }
    if(url.pathname==='/settings'&&req.method==='GET'){send(res,200,fs.readFileSync(path.join(root,'dashboard/local/settings.html'),'utf8'),'text/html; charset=utf-8');return;}
    if(url.pathname==='/api/local/connections'&&req.method==='GET'){send(res,200,{api_connected:!!(await oracleSetting('OPENROUTER_API_KEY')),accounts:gameStatus()});return;}
    if(url.pathname==='/api/local/party-overview'&&req.method==='GET'){
      const accountId=url.searchParams.get('account_id');
      if(!data.accounts.some(a=>a.id===accountId)){send(res,404,{error:'Unknown account.'});return;}
      try{send(res,200,await partyOverview(data,accountId));}
      catch{send(res,503,{error:'Saved party data unavailable. Refresh your roster to try again.'});}
      return;
    }
    if(url.pathname==='/api/local/champion-reference'&&req.method==='GET'){
      try{send(res,200,await rankedChampions());}catch{send(res,502,{error:'Champion wiki is unavailable. Try again shortly.'});}return;
    }
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>40000){send(res,413,{error:'Request too large'});return;}chunks.push(chunk);}const body=Buffer.concat(chunks);
    if(url.pathname==='/api/local/champion-goals'&&['GET','POST'].includes(req.method)){
      const account=url.searchParams.get('account'),champion=Number(url.searchParams.get('champion'));
      if(!data.accounts.some(a=>a.id===account)||!data.champions.some(c=>c.id===champion)){
        send(res,404,{error:'Unknown account or champion.'});return;
      }
      const key=JSON.stringify(['champion-goals',account,champion]);
      const current=await bucket.get(key);
      if(req.method==='GET'){send(res,200,current?await current.json():{goals:[],revision:''});return;}
      let input;
      try{input=JSON.parse(body.toString());}catch{}
      const goals=input?.goals;
      if(!Array.isArray(goals)||goals.length>30||!goals.every(g=>typeof g?.title==='string'&&g.title.trim()&&g.title.length<=60&&
        typeof g.squad==='string'&&g.squad.length<=160&&Number.isInteger(g.slot)&&g.slot>=1&&g.slot<=6&&
        Number.isInteger(g.target)&&g.target>=1&&g.target<=10000000)){
        send(res,400,{error:'Invalid goals.'});return;
      }
      const saved={revision:crypto.randomUUID(),goals:goals.map(({title,squad,slot,target})=>({title,squad,slot,target}))};
      if(input.revision!==(current?(await current.json()).revision:'')||!await bucket.put(key,JSON.stringify(saved),{onlyIf:current?{etagMatches:current.etag}:new Headers()})){
        send(res,409,{error:'Goals changed.'});return;
      }
      send(res,200,saved);return;
    }
    if(url.pathname==='/api/local/farm-export'&&['GET','POST'].includes(req.method)){
      try{
        const [code,result]=farm(data.accounts,url.searchParams,req.method==='POST'?JSON.parse(body.toString()):undefined);
        send(res,code,result);
      }catch{send(res,500,{error:'Cannot access the farm connection.'});}
      return;
    }
    if(url.pathname==='/api/local/setup'&&(req.method==='GET'||req.method==='POST')){
      const file=path.join(privateDir,'onboarding.json');
      if(req.method==='POST'){
        const input=JSON.parse(body.toString());
        if(!input||Object.keys(input).length!==1||!['demo','setup'].includes(input.mode)){send(res,400,{error:'Choose Demo or account setup.'});return;}
        fs.writeFileSync(file,JSON.stringify({mode:input.mode}),{mode:0o600});
      }
      const hasConnections=gameStatus().some(a=>a.connected),pristine=!hasConnections&&data.accounts.every(a=>!a.last_synced_at);
      const saved=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
      send(res,200,{first_run:!inCodespaces&&pristine&&!saved,show_setup_hint:!inCodespaces&&pristine&&saved?.mode==='demo',has_connections:hasConnections});return;
    }
    if(url.pathname==='/api/local/daily-refresh'&&req.method==='GET'){
      send(res,200,dailyRefresh.status());return;
    }
    if(url.pathname==='/api/local/daily-refresh'&&req.method==='POST'){
      const input=body.length?JSON.parse(body.toString()):{};
      if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!['force','includeSpoilers'].includes(key))||Object.values(input).some(value=>typeof value!=='boolean')){send(res,400,{error:'Invalid refresh options.'});return;}
      const result=await dailyRefresh.run(input);
      send(res,200,{...result,events:await savedEvents(bucket)});return;
    }
    if(url.pathname==='/api/local/chest-codes'&&req.method==='GET'){
      try{const accountId=url.searchParams.get('account_id');send(res,200,{...await chestCodes.view(accountId),connected:!!gameStatus().find(a=>a.id===accountId)?.connected,local_redemption:!inCodespaces});}
      catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not read the protected code history.'});}return;
    }
    if(url.pathname.startsWith('/api/local/chest-codes/')&&req.method==='POST'){
      try{
        const input=JSON.parse(body.toString()),action=url.pathname.split('/').at(-1);
        if(action==='import')send(res,200,await chestCodes.importCodes(input));
        else if(action==='redeem')send(res,202,await chestCodes.start(input));
        else if(['discover','cancel'].includes(action)&&input&&Object.keys(input).length===1&&data.accounts.some(a=>a.id===input.account_id)){
          if(action==='cancel')send(res,200,chestCodes.cancel(input.account_id));
          else send(res,200,{...await chestCodes.discover(),...await chestCodes.view(input.account_id)});
        }else send(res,400,{error:'Invalid chest-code action.'});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'The code operation could not finish. Check Connections or retry; review unknown results before redeeming again.'});}return;
    }
    if(url.pathname==='/api/local/event-journal'&&(req.method==='GET'||req.method==='POST')){
      try{
        const input=req.method==='POST'?JSON.parse(body.toString()):Object.fromEntries(url.searchParams);
        const library=await savedEvents(bucket),event=library.events.find(e=>e.id===input.event_id);
        if(!event){send(res,404,{error:'This event is not in the saved library.'});return;}
        const directory=path.join(root,'private/event-journals');
        const journal=req.method==='GET'?readEventJournal(directory,data,input.account_id,event):captureEventJournal(directory,data,event,readEventPlan(path.join(root,'private/event-plans'),data,input.account_id,event),input);
        if(req.method==='GET'&&input.status_only==='1'){send(res,200,journalProgress(journal));return;}
        send(res,200,{journal,sources:journalSources(data,input.account_id)});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not load or capture the event journal. Saved records are unchanged.'});}
      return;
    }
    if(url.pathname==='/api/local/event-plans'&&(req.method==='GET'||req.method==='POST')){
      try{
        const input=req.method==='POST'?JSON.parse(body.toString()):Object.fromEntries(url.searchParams);
        const library=await savedEvents(bucket),event=library.events.find(e=>e.id===input.event_id);
        if(!event){send(res,404,{error:'This event is not in the saved library. Sync events and retry.'});return;}
        const directory=path.join(root,'private/event-plans');
        send(res,200,req.method==='POST'?saveEventPlan(directory,data,event,input):readEventPlan(directory,data,input.account_id,event));
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not save or load this event plan. Your saved decisions are unchanged.'});}
      return;
    }
    if(url.pathname==='/api/local/sync-roster'&&req.method==='POST'){
      if(inCodespaces){send(res,404,{error:'Saved account syncing is available in the local Windows setup.'});return;}
      const input=JSON.parse(body.toString());
      if(!input||Object.keys(input).length!==1||!data.accounts.some(a=>a.id===input.account_id)){send(res,400,{error:'Choose a local account to sync.'});return;}
      const accountId=input.account_id;
      if(chestCodes.active(accountId)){send(res,409,{error:'Wait for this account’s code redemption to finish before syncing its roster.'});return;}
      try{
        send(res,200,await syncAccountRoster(accountId));
      }catch(error){send(res,400,{error:error.status?error.message:['Saved game connections require Windows.','Save credentials for the selected account first.','Could not unlock this account’s saved connection.'].includes(error.message)?error.message:'Roster sync failed. Your saved roster is unchanged.'});}
      return;
    }
    if(url.pathname==='/api/local/connections'&&req.method==='POST'){
      const input=JSON.parse(body.toString());
      if(input.type==='openrouter'){
        if(typeof input.api_key!=='string'||!/^sk-or-[A-Za-z0-9_-]+$/.test(input.api_key))throw Error('Enter a valid API key.');
        const previous=fs.existsSync(envFile)?fs.readFileSync(envFile,'utf8'):'';
        const encrypted=await protectLocalText(input.api_key),temporary=oracleKeyFile+'.tmp';
        fs.writeFileSync(temporary,encrypted,{mode:0o600});fs.renameSync(temporary,oracleKeyFile);
        const lines=previous.split(/\r?\n/).filter(l=>!/^OPENROUTER_API_KEY=/.test(l));if(fs.existsSync(envFile))fs.writeFileSync(envFile,lines.join('\n')+'\n',{mode:0o600});
      }else if(input.type==='game'){
        if(!data.accounts.some(a=>a.id===input.account_id))throw Error('Unknown account.');
        if(typeof input.user_id!=='string'||typeof input.hash!=='string'||!input.user_id.trim()||!input.hash.trim()||input.user_id.length>200||input.hash.length>1000)throw Error('Enter the account userId and hash.');
        const encrypted=await protectGameCredentials({user_id:input.user_id.trim(),hash:input.hash.trim()});
        const v=fs.existsSync(vaultFile)?JSON.parse(fs.readFileSync(vaultFile,'utf8')):{};v[input.account_id]=encrypted;fs.writeFileSync(vaultFile,JSON.stringify(v),{mode:0o600});
      }else if(input.type==='disconnect_game'){
        const v=fs.existsSync(vaultFile)?JSON.parse(fs.readFileSync(vaultFile,'utf8')):{};delete v[input.account_id];fs.writeFileSync(vaultFile,JSON.stringify(v));
      }else throw Error('Unknown connection type.');
      send(res,200,{saved:true});return;
    }
    if(url.pathname==='/api/local/squad-archive'&&req.method==='POST'){
      try{
        const {project,ids}=setSquadArchive(path.join(root,'private/project.json'),JSON.parse(body.toString()));
        updateSavedData(project);send(res,200,{ids});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not update this squad.'});}
      return;
    }
    if(['/api/local/squads','/api/local/squad-notes'].includes(url.pathname)&&req.method==='POST'){
      try{
        const result=(url.pathname==='/api/local/squads'?createSquad:saveSquadNotes)(path.join(root,'private/project.json'),JSON.parse(body.toString()));
        updateSavedData(result.project);send(res,200,{formation:result.saved,...(result.template?{template:result.template}:{})});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not save this squad. Your saved data is unchanged.'});}return;
    }
    if(url.pathname==='/api/local/formations'&&req.method==='POST'){
      try{
        const {saved,project}=saveFormationVersion(path.join(root,'private/project.json'),JSON.parse(body.toString()));
        updateSavedData(project);
        send(res,200,{formation:saved});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'The formation could not be saved. Your previous versions are unchanged.'});}
      return;
    }
    if(url.pathname==='/api/local/benchmarks'&&req.method==='POST'){
      try{
        const {saved,project}=saveFormationBenchmark(path.join(root,'private/project.json'),JSON.parse(body.toString()));
        updateSavedData(project);
        send(res,200,{benchmark:saved});
      }catch(error){send(res,error.status??400,{error:error.status?error.message:'Could not save the benchmark.'});}
      return;
    }
    if(url.pathname==='/api/local/event-library'&&req.method==='GET'){
      send(res,200,await savedEvents(bucket));return;
    }
    if(url.pathname==='/api/local/event-library'&&req.method==='POST'){
      try{
        const includeSpoilers=body.length>0&&JSON.parse(body.toString())?.includeSpoilers===true;
        const onlyIfStale=body.length>0&&JSON.parse(body.toString())?.onlyIfStale===true;
        send(res,200,await syncEvents({includeSpoilers,onlyIfStale}));
      }catch(error){
        send(res,502,{error:error.message});
      }
      return;
    }
    if(url.pathname.startsWith('/api/local/')){send(res,404,{error:'Not found'});return;}
    const headers=new Headers();for(const [name,value]of Object.entries(req.headers))if(value&&name!=='oai-authenticated-user-id'&&!(onLan&&name==='authorization'))headers.set(name,String(value));headers.set('oai-authenticated-user-id','local-player');
    const connection=new AbortController();
    res.once('close',()=>{if(!res.writableEnded)connection.abort();});
    const response=await worker.fetch(new Request(url,{method:req.method,headers,signal:connection.signal,...(body.length?{body}: {})}),{OPENROUTER_API_KEY:url.pathname.startsWith('/api/oracle/')?await oracleSetting('OPENROUTER_API_KEY'):undefined,LLM_MODEL:await oracleSetting('LLM_MODEL'),BUCKET:bucket,
      readEventPlan:(account,event)=>readEventPlan(path.join(root,'private/event-plans'),data,account,event)});
    res.writeHead(response.status,{...Object.fromEntries(response.headers),'Set-Cookie':sessionCookie});
    if(response.headers.get('Content-Type')?.startsWith('application/x-ndjson'))res.flushHeaders();
    if(response.body)await pipeline(Readable.fromWeb(response.body),res).catch(()=>res.destroy());
    else res.end();
  }catch(error){const allowed=['Enter a valid API key.','Unknown account.','Enter the account userId and hash.','Unknown connection type.','Windows credential protection unavailable.','Could not protect local credentials.','Local game credential storage currently requires Windows protection.'];send(res,400,{error:allowed.includes(error.message)?error.message:'Local request failed. Check the entered values.'});}
}
http.createServer(handleRequest).listen(port,process.env.IC_ROSTER_BIND_ADDRESS??'127.0.0.1',()=>{
  console.log(`IC Roster Lab: ${forwardedOrigin??localOrigin}`);
  refreshInBackground();
  if(inCodespaces)console.log('Open port 4176 from the Ports tab and keep its visibility Private.');
  else console.log(`Connections: ${localOrigin}/settings`);
});
if(lanAddress)http.createServer(handleRequest).listen(port,lanAddress,()=>{
  console.log(`LAN: http://${lanHost}/ (username: roster, password file: ${lanPasswordFile})`);
});
