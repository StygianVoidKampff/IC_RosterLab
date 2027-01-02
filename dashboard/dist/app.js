import {mountPublicSetup} from './public-setup.mjs';
import {getSpoilersPreference} from './feature-state.mjs';
import {renderFormationWorkspace,renderChestCodes,renderEventPlan,renderChampionReference} from './formation-workspace.mjs';
import './credits-footer.mjs';
import {mountEventPlanner} from './event-planner.mjs';
import {findEventChampion} from './variant-rules.mjs';
import {squadNames,teamView,formationVersions} from './domain.mjs';

import {mountOracle} from './oracle-ui.mjs';

const $=s=>document.querySelector(s);

const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};




const state={account:null,team:null,mode:'lab',alternates:false,choices:{},versions:{}};

let data;

function teamNames(){return squadNames(data,state.account);}

function familyKey(){return `${state.account}/${state.team}`;}
function applySavedSquad(formation,template){
  const index=data.formation_instances.findIndex(f=>f.id===formation.id);
  if(index<0)data.formation_instances.push(formation);else data.formation_instances[index]=formation;
  if(template&&!data.formation_templates.some(t=>t.id===template.id))data.formation_templates.push(template);
  state.versions[`${formation.account_id}/${formation.name}`]=formation.id;
  if(formation.account_id===state.account)state.team=formation.name;
  if(template)state.reveal={name:formation.name};
  render();
}
function createSquad(){
    const accountId=state.account,dialog=el('dialog','squad-create-dialog'),form=el('form'),heading=el('h2','','Create squad'),label=el('label','','Name'),input=el('input'),save=el('button','','Create'),cancel=el('button','','Cancel'),message=el('p');
    input.required=true;input.maxLength=80;input.setAttribute('aria-label','Squad name');let n=1;while(teamNames().includes('Squad '+n))n++;input.value='Squad '+n;
    save.type='submit';cancel.type='button';message.setAttribute('role','status');label.append(input);form.append(heading,label,save,cancel,message);dialog.append(form);document.body.append(dialog);
    cancel.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove());
    form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;message.textContent='';try{
      const response=await fetch('/api/local/squads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,name:input.value.trim()})}),result=await response.json();
      if(!response.ok)throw Error(result.error??'Could not create squad.');dialog.close();applySavedSquad(result.formation,result.template);
    }catch(error){message.textContent=error.message;save.disabled=false;}});dialog.showModal();input.select();

}

function selectedVersionId(){return state.versions[familyKey()]??formationVersions(data,state.account,state.team)[0]?.id??null;}

function choiceKey(){return `${familyKey()}/${selectedVersionId()}`;}

function selectedChoices(){return state.choices[choiceKey()]??{};}

function renderSquads(){
  const accountId=state.account;
  const selected=oracleEvent?.championName;
  const eventChampion=selected?findEventChampion(data.champions,selected):null;
  const rows=teamNames().map(name=>{
    const versions=formationVersions(data,accountId,name);
    const family=accountId+'/'+name;
    const id=versions.find(v=>v.id===state.versions[family])?.id??versions[0].id;
    const key=family+'/'+id, choices=state.choices[key]??{};
    const view=teamView(data,accountId,name,choices,id);
    const changed=view.cards.some(c=>c.name!==c.options[0]);
    return {name,versions,view,changed,archived:!!versions[0].archived,
      onActivate:()=>{state.team=name;},
      onVersion:id=>{state.versions[family]=id;renderSquads();},
      onSwap:(index,champion)=>{state.choices[key]={...choices,[index]:champion};renderSquads();},
      onSaved:formation=>{
        if(formation.name!==name){
          for(const version of versions){
            version.name=formation.name;
            const oldKey=family+'/'+version.id;
            if(state.choices[oldKey]){
              state.choices[accountId+'/'+formation.name+'/'+version.id]=state.choices[oldKey];
              delete state.choices[oldKey];
            }
          }
          delete state.versions[family];
          data={...data,formation_instances:[...data.formation_instances]};
          if(state.account===accountId)state.reveal={name:formation.name};
        }
        applySavedSquad(formation);
      },
      onBenchmark:test=>{
        const index=data.test_runs.findIndex(t=>t.id===test.id);
        if(index<0)data.test_runs.push(test);else data.test_runs[index]=test;
        renderSquads();
      },
      onArchive:async archived=>{
        const response=await fetch('/api/local/squad-archive',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({account_id:accountId,formation_instance_id:versions[0].id,archived})});
        const result=await response.json();
        if(!response.ok)throw Error(result.error??'Could not update squad.');
        for(const f of data.formation_instances)if(f.account_id===accountId&&result.ids.includes(f.id))f.archived=archived;
        data={...data,formation_instances:[...data.formation_instances]};
        render();
      }};
  });
  if(!rows.some(r=>r.name===state.team&&!r.archived))state.team=rows.find(r=>!r.archived)?.name??'';
  renderFormationWorkspace($('#main'),{data,accountId,rows,selected,eventChampion,createSquad,reveal:state.reveal,
    alternates:state.alternates,onAlternates:value=>{state.alternates=value;renderSquads();}});
  state.reveal=null;
}

function render(){
  document.dispatchEvent(new CustomEvent('roster:requirements-context',{detail:{mode:state.mode}}));

  document.dispatchEvent(new CustomEvent('roster:context'));


  renderChestCodes($('#chest-codes'),{data,account:data.accounts.find(a=>a.id===state.account)});
  const connections=document.querySelector('a[href^="/settings"]');
  if(connections)connections.href='/settings?account='+encodeURIComponent(state.account);

  const date=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});

  $('#lab-mode').hidden=state.mode!=='lab';
  $('#champion-reference').hidden=state.mode!=='champions';
  $('#parties').hidden=state.mode!=='parties';
  $('.shared-event-panel').hidden=state.mode==='parties';
  $('.event-planner').hidden=state.mode==='parties';
  $('#event-plan').hidden=state.mode!=='event-plan';
  document.querySelectorAll('[data-lab-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.labMode===state.mode)));
  renderEventPlan($('#event-context'),{data,accountId:state.account,partyContainer:$('#parties'),parties:state.mode==='parties',workspaceContainer:$('#event-plan'),active:state.mode==='event-plan',generalRequest:state.generalEligibilityRequest,onInspectChampion:(champion,openCodex=false,reveal=true)=>{if(openCodex)state.mode='champions';state.championRequest={name:champion.name,revision:(state.championRequest?.revision??0)+1};if(state.mode==='champions')render();if(state.mode==='lab'){
      if(reveal)document.dispatchEvent(new CustomEvent('roster:show-variant-targets'));
      else document.dispatchEvent(new CustomEvent('roster:champion-selected',{detail:{name:champion.name}}));
    }},onOpenEvents:()=>{state.mode='event-plan';render();}});
  if(state.mode==='event-plan'||state.mode==='parties')return;
  if(state.mode==='champions'){
    renderChampionReference($('#champion-reference'),{data,accountId:state.account,championRequest:state.championRequest});
    return;
  }



  renderSquads();
}

function mountVariantTargets(){
  const strip=$('.variant-strip');
  const order=strip.querySelector('.target-order');
  const scroll=strip.querySelector('.variant-scroll');
  const popup=strip.querySelector('.variant-coverage');
  const targets=[...scroll.querySelectorAll('button')];
  let selected=-1,hovered=-1,focused=-1,pointer=null;

  function positionPopup(){
    if(popup.hidden)return;
    const target=targets[hovered>=0?hovered:focused];
    if(!target)return;
    const anchor=target.getBoundingClientRect();
    const x=hovered>=0&&pointer?pointer.x:anchor.left+anchor.width/2;
    const y=hovered>=0&&pointer?pointer.y:anchor.bottom;
    popup.style.left=`${Math.max(8,Math.min(x+12,window.innerWidth-popup.offsetWidth-8))}px`;
    popup.style.top=`${y+14}px`;
    popup.style.maxHeight=`${Math.max(0,window.innerHeight-y-22)}px`;
  }

  function showCoverage(){
    const preview=hovered>=0?hovered:focused;
    const active=preview>=0?preview:selected;
    const zone=Number(targets[active]?.querySelector('.target-zone').textContent)||null;
    document.dispatchEvent(new CustomEvent('roster:target-zone',{detail:zone}));
    targets.forEach((target,index)=>{
      target.setAttribute('aria-pressed',String(index===selected));
      target.classList.toggle('covered',index<=active);
      target.classList.toggle('active',index===active);
      if(index===preview)target.setAttribute('aria-describedby',popup.id);
      else target.removeAttribute('aria-describedby');
    });
    popup.hidden=preview<0;
    if(preview<0)return;

    const current=targets[active];
    const dps=current.querySelector('.target-dps').textContent;
    const title=el('p','','Covers through Zone '+zone+' ('+dps+' min DPS)');
    const tiers=new Map();
    for(const target of targets.slice(0,active+1)){
      const {variant,tier}=target.dataset;
      if(!tiers.has(variant))tiers.set(variant,[]);
      tiers.get(variant).push(tier);
    }
    const list=el('ul');
    for(const [variant,covered] of tiers){
      const label=covered.length===1?'Tier '+covered[0]:'Tiers '+covered.join(', ');
      list.append(el('li','',`Variant ${variant} · ${label}`));
    }
    popup.replaceChildren(title,list);
    positionPopup();
  }

  order.addEventListener('click',()=>{
    const zoneFirst=strip.classList.toggle('zone-first');
    order.setAttribute('aria-pressed',String(zoneFirst));
  });

  targets.forEach((target,index)=>{
    const dps=target.querySelector('.target-dps').textContent;
    const zone=target.querySelector('.target-zone').textContent;
    const {variant,tier}=target.dataset;
    target.setAttribute('aria-label',`${dps} minimum DPS, Zone ${zone}, Variant ${variant} Tier ${tier}`);
    target.addEventListener('pointerenter',event=>{
      if(event.pointerType==='touch')return;
      hovered=index;pointer={x:event.clientX,y:event.clientY};
      showCoverage();
    });
    target.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      pointer={x:event.clientX,y:event.clientY};positionPopup();
    });
    target.addEventListener('focus',()=>{
      if(target.matches(':focus-visible'))focused=index;
      showCoverage();
    });
    target.addEventListener('blur',()=>{
      if(focused===index)focused=-1;
      showCoverage();
    });
    target.addEventListener('click',()=>{
      selected=index;
      showCoverage();
    });
  });

  strip.addEventListener('pointerleave',()=>{
    hovered=-1;pointer=null;
    showCoverage();
  });
  order.addEventListener('pointerenter',()=>{
    hovered=-1;pointer=null;
    showCoverage();
  });
  scroll.addEventListener('scroll',positionPopup);
  window.addEventListener('resize',positionPopup);
  window.addEventListener('scroll',positionPopup,{passive:true});

  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!popup.hidden){
      hovered=focused=-1;
      showCoverage();
    }
  });
  return ()=>{
    selected=hovered=focused=-1;
    showCoverage();
  };
}

let oracleEvent=null;
document.addEventListener('roster:event-selected',event=>{
  oracleEvent=event.detail;
  if(data&&state.mode==='lab')renderSquads();
});
mountEventPlanner(mountVariantTargets());
const themeKey='ic-roster-lab.theme';
function applyTheme(theme){
  if(!['system','light','dark','dnd'].includes(theme))return;

  if(theme==='system')delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=theme;
}
const publicSetup=mountPublicSetup({getAccount:()=>state.account,onTheme:applyTheme,onUpdated:()=>document.dispatchEvent(new CustomEvent('roster:daily-refreshed'))});
window.addEventListener('storage',e=>{if(e.key===themeKey)applyTheme(e.newValue??'dnd');});
try{

  const response=await fetch('./data.json');if(!response.ok)throw new Error('data unavailable');data=await response.json();

  if(data.schema_version!==2)throw new Error('Unsupported model');

  state.account=data.accounts[0].id;data.accounts.forEach(a=>{const option=el('option','',a.platform);option.value=a.id;$('#account').append(option);});$('#account').addEventListener('change',event=>{state.account=event.target.value;render();});render();
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||state.mode!=='lab'||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],dialog,[popover]:popover-open')||document.querySelector('dialog[open]'))return;
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    const teams=[...document.querySelectorAll('#main .squad-title')];
    if(teams.length<2)return;
    event.preventDefault();
    const index=teams.findIndex(b=>b.dataset.team===state.team),step=event.key==='ArrowRight'?1:-1;
    const next=teams[(index+step+teams.length)%teams.length];
    if(next.getAttribute('aria-expanded')==='false')next.click();
    next.focus({preventScroll:true});
    next.closest('article').scrollIntoView({block:'nearest'});
  });
  document.querySelectorAll('[data-lab-mode]').forEach(button=>button.addEventListener('click',()=>{state.mode=button.dataset.labMode;if(state.mode==='event-plan')state.generalEligibilityRequest=(state.generalEligibilityRequest??0)+1;render();}));
  const telemetryTab=$('[data-lab-mode="parties"]');
  async function showTelemetry(){
    let config={};
    try{config=await (await fetch('/api/local/farm-export?settings')).json();}catch{}
    telemetryTab.hidden=!config.enabled;
    if(telemetryTab.hidden&&state.mode==='parties'){state.mode='lab';render();}
    window.dispatchEvent(new CustomEvent('lab-feed-config',{detail:config}));
  }
  window.addEventListener('lab-telemetry',showTelemetry);
  window.addEventListener('focus',showTelemetry);
  showTelemetry();
  $('#open-calculator').onclick=()=>$('#lab-calculator').showModal();
  const rosterRefresh=$('#roster-refresh'),syncNotice=$('#roster-sync-status');
  let noticeTimer;
  function showSyncNotice(message,error=false){
    clearTimeout(noticeTimer);syncNotice.textContent=message;syncNotice.hidden=false;syncNotice.classList.toggle('error',error);
    if(!error)noticeTimer=setTimeout(()=>{syncNotice.hidden=true;},6000);
  }
  if(location.protocol!=='file:')fetch('/api/local/daily-refresh').then(r=>r.json()).then(status=>{
    if(rosterRefresh.disabled||status.running)return;
    const issues=data.accounts.map(a=>{
      const error=status.sources?.['roster:'+a.id]?.error;
      return error?a.platform+' - '+error:null;
    }).filter(Boolean);
    if(issues.length)showSyncNotice(issues.join(' '),true);
  }).catch(()=>{});
  rosterRefresh.disabled=location.protocol==='file:';
  if(rosterRefresh.disabled)rosterRefresh.title='Open the local app to sync roster data.';
  rosterRefresh.addEventListener('click',async()=>{
    if(rosterRefresh.disabled)return;
    rosterRefresh.disabled=true;rosterRefresh.classList.add('syncing');rosterRefresh.setAttribute('aria-busy','true');$('#account').disabled=true;
    showSyncNotice('Refreshing events, champions, codes and connected accounts...');clearTimeout(noticeTimer);
    try{
      const response=await fetch('/api/local/daily-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({force:true,includeSpoilers:getSpoilersPreference()})});
      const result=await response.json();if(!response.ok)throw Error(result.error??'Refresh failed.');
      const refreshed=await fetch('./data.json',{cache:'no-store'});
      if(!refreshed.ok)throw Error('Roster saved. Refresh the page to load the updated cards.');
      const next=await refreshed.json();if(next.schema_version!==2)throw Error('Roster saved. Refresh the page to reload the dashboard.');
      Object.assign(data,next);render();
      try{localStorage.setItem('ic-roster-lab.roster-updated',String(Date.now()));}catch{}
      document.dispatchEvent(new CustomEvent('roster:events-updated',{detail:result.events}));
      document.dispatchEvent(new CustomEvent('roster:daily-refreshed',{detail:result}));
      const failures=Object.entries(result.sources).filter(([,source])=>source.error).map(([id,source])=>id.startsWith('roster:')?(data.accounts.find(a=>a.id===id.slice(7))?.platform??'Account')+' - '+source.error:id.startsWith('events:')?'Events':id==='champions'?'Champion reference':'Codes');
      showSyncNotice(failures.length?'Refresh incomplete: '+failures.join(' / '):'Events, champion reference, codes and all connected accounts refreshed.',!!failures.length);
    }catch(error){showSyncNotice(error instanceof TypeError?'Refresh connection lost. Check server status and retry.':error.message,true);}
    finally{rosterRefresh.disabled=false;rosterRefresh.classList.remove('syncing');rosterRefresh.removeAttribute('aria-busy');$('#account').disabled=false;}
  });

  void publicSetup.start();
  mountOracle({data,getSelection:()=>({account:state.account,team:state.team,choices:selectedChoices(),formation_instance_id:selectedVersionId(),event_id:oracleEvent?.eventId??$('#planner-event').value,
    event_edition:document.querySelector('[aria-label="Event to plan"]')?.value,
    event_name:document.querySelector('.event-plan-frame-heading')?.textContent})});
  let lastRosterNotice=null;
  async function refreshSyncedRoster(force=false){
    if(location.protocol==='file:')return;
    const notice=force?String(Date.now()):localStorage.getItem('ic-roster-lab.roster-updated');
    if(!notice||notice===lastRosterNotice)return;
    try{
      const response=await fetch('./data.json',{cache:'no-store'});if(!response.ok)return;
      const next=await response.json();if(next.schema_version!==2)return;
      Object.assign(data,next);lastRosterNotice=notice;render();
    }catch{/* Keep the visible account if the local server is restarting. */}
  }
  document.addEventListener('roster:daily-refreshed',()=>void refreshSyncedRoster(true));
  window.addEventListener('storage',event=>{if(event.key==='ic-roster-lab.roster-updated')void refreshSyncedRoster();});
  window.addEventListener('focus',()=>void refreshSyncedRoster());

}catch(error){$('#main').replaceChildren(el('p','empty','Dashboard data could not be loaded. Export the validated project data and reload.'));console.error(error);}
