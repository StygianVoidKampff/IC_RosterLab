import {mountPublicSetup} from './public-setup.mjs';
import {getSpoilersPreference} from './feature-state.mjs';
import {renderFormationWorkspace,renderChestCodes,renderEventPlan,renderAccountRoster,clearFormationWorkspace,renderChampionReference} from './formation-workspace.mjs';
import './credits-footer.mjs';
import {mountEventPlanner} from './event-planner.mjs';
import {findEventChampion} from './variant-rules.mjs';
import {squadNames,scoped,latestSnapshot,teamView,formationVersions} from './domain.mjs';

import {mountOracle} from './oracle-ui.mjs';

const $=s=>document.querySelector(s);

const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};




const state={account:null,team:'The Art',mode:'lab',alternates:false,choices:{},versions:{},eventChampions:{}};

let data;

function teamNames(){return squadNames(data,state.account);}

function familyKey(){return `${state.account}/${state.team}`;}
function applySavedSquad(formation,template){
  const index=data.formation_instances.findIndex(f=>f.id===formation.id);
  if(index<0)data.formation_instances.push(formation);else data.formation_instances[index]=formation;
  if(template&&!data.formation_templates.some(t=>t.id===template.id))data.formation_templates.push(template);
  state.versions[`${formation.account_id}/${formation.name}`]=formation.id;
  if(formation.account_id===state.account)state.team=formation.name;
  render();
}
function appendCreateSquad(nav){
  const button=el('button','squad-add','+');button.type='button';button.title='Create squad';button.setAttribute('aria-label','Create squad');
  button.addEventListener('click',()=>{
    const accountId=state.account,dialog=el('dialog','squad-create-dialog'),form=el('form'),heading=el('h2','','Create squad'),label=el('label','','Name'),input=el('input'),save=el('button','','Create'),cancel=el('button','','Cancel'),message=el('p');
    input.required=true;input.maxLength=80;input.setAttribute('aria-label','Squad name');let n=1;while(teamNames().includes('Squad '+n))n++;input.value='Squad '+n;
    save.type='submit';cancel.type='button';message.setAttribute('role','status');label.append(input);form.append(heading,label,save,cancel,message);dialog.append(form);document.body.append(dialog);
    cancel.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove());
    form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;message.textContent='';try{
      const response=await fetch('/api/local/squads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,name:input.value.trim()})}),result=await response.json();
      if(!response.ok)throw Error(result.error??'Could not create squad.');dialog.close();applySavedSquad(result.formation,result.template);
    }catch(error){message.textContent=error.message;save.disabled=false;}});dialog.showModal();input.select();
  });nav.append(button);
}

function selectedVersionId(){return state.versions[familyKey()]??formationVersions(data,state.account,state.team)[0]?.id??null;}

function choiceKey(){return `${familyKey()}/${selectedVersionId()}`;}

function selectedChoices(){return state.choices[choiceKey()]??{};}

let pageTurn;
function selectTeam(name){
  if(name===state.team)return;
  state.team=name;
  render();
  $(`#tab-${teamNames().indexOf(name)}`).focus();

  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  pageTurn=$('#main').animate([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:160,easing:'ease-out'});
}
function tabs(){

  const nav=$('#teams');nav.replaceChildren();

  if(!teamNames().length){
    const rosterTab=el('button','','Roster');rosterTab.id='tab-account-roster';rosterTab.setAttribute('role','tab');rosterTab.setAttribute('aria-selected','true');rosterTab.setAttribute('aria-controls','main');nav.append(rosterTab);appendCreateSquad(nav);$('#main').setAttribute('aria-labelledby',rosterTab.id);return;
  }
  const selectedEventName=state.eventChampions[state.account];
  const selectedEventChampion=selectedEventName?findEventChampion(data.champions,selectedEventName):null;
  teamNames().forEach(name=>{

    const button=el('button','',name);button.id='tab-'+teamNames().indexOf(name);button.setAttribute('role','tab');button.setAttribute('aria-selected',String(state.team===name));button.setAttribute('aria-controls','main');button.tabIndex=state.team===name?0:-1;

    button.dataset.team=name;
    if(selectedEventName){
      const family=`${state.account}/${name}`,versionId=state.versions[family]??formationVersions(data,state.account,name)[0]?.id??null;
      const view=teamView(data,state.account,name,state.choices[`${family}/${versionId}`]??{},versionId);
      const included=view.cards.some(card=>selectedEventChampion?card.identity?.id===selectedEventChampion.id:card.name===selectedEventName);
      if(included){
        const check=el('span','squad-champion-check','\u2713');check.setAttribute('aria-hidden','true');button.append(check);
        const description=`${selectedEventName} is in this lineup (v${view.instance.version??1}).`;
        button.title=description;button.setAttribute('aria-description',description);
      }
    }
    button.addEventListener('click',()=>selectTeam(name));

    button.addEventListener('keydown',event=>{let index=teamNames().indexOf(name);if(event.key==='ArrowRight')index=(index+1)%teamNames().length;else if(event.key==='ArrowLeft')index=(index+teamNames().length-1)%teamNames().length;else if(event.key==='Home')index=0;else if(event.key==='End')index=teamNames().length-1;else return;event.preventDefault();selectTeam(teamNames()[index]);});nav.append(button);

  });

  appendCreateSquad(nav);
  $('#main').setAttribute('aria-labelledby','tab-'+teamNames().indexOf(state.team));

}

function workflow(main){

  const flow=scoped(data,'workflows',state.account).find(w=>w.name===state.team);

  if(!flow){empty(main);return;}

  const grid=el('div','workflow');flow.steps.forEach((step,index)=>{const card=el('section','step');card.append(el('span','',`0${index+1}`),el('p','',step));const button=el('button','','View '+['Need for Speed','The King','The Miners'][index]);button.addEventListener('click',()=>{selectTeam(['Need for Speed','The King','The Miners'][index]);});card.append(button);grid.append(card);});main.append(grid,el('p','notice','The Free is a workflow, not a fixed lineup. Choose the best eligible DPS team for your push.'));

}

function empty(main){const section=el('section','empty');section.append(el('h2','','No roster synced yet'),el('p','','Open Connections to sync the selected account.'),el('p','','Each account keeps its own champions, formations and results.'));main.append(section);}

function render(){
  pageTurn?.cancel();
  if(!teamNames().includes(state.team))state.team=teamNames()[0]??'';
  document.dispatchEvent(new CustomEvent('roster:requirements-context',{detail:{mode:state.mode}}));

  document.dispatchEvent(new CustomEvent('roster:context'));

  tabs();const main=$('#main');const snapshot=latestSnapshot(data,state.account);
  renderChestCodes($('#chest-codes'),{data,account:data.accounts.find(a=>a.id===state.account)});
  const connections=document.querySelector('a[href^="/settings"]');
  if(connections)connections.href='/settings?account='+encodeURIComponent(state.account);

  const date=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});

  $('#lab-mode').hidden=state.mode!=='lab';
  $('#champion-reference').hidden=state.mode!=='champions';
  $('#event-plan').hidden=state.mode!=='event-plan';
  document.querySelectorAll('[data-lab-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.labMode===state.mode)));
  renderEventPlan($('#event-context'),{data,accountId:state.account,workspaceContainer:$('#event-plan'),active:state.mode==='event-plan',generalRequest:state.generalEligibilityRequest,onInspectChampion:(champion,openCodex=false,reveal=true)=>{if(openCodex)state.mode='champions';state.eventChampions[state.account]=champion.name;state.championRequest={name:champion.name,revision:(state.championRequest?.revision??0)+1};if(state.mode==='champions')render();if(state.mode==='lab'){
      tabs();
      if(reveal)document.dispatchEvent(new CustomEvent('roster:show-variant-targets'));
      else document.dispatchEvent(new CustomEvent('roster:champion-selected',{detail:{name:champion.name}}));
    }},onOpenEvents:()=>{state.mode='event-plan';render();}});
  if(state.mode==='event-plan')return;
  if(state.mode==='champions'){
    renderChampionReference($('#champion-reference'),{data,accountId:state.account,championRequest:state.championRequest});
    return;
  }



  if(!scoped(data,'formation_instances',state.account).length){renderAccountRoster(main,{data,accountId:state.account});return;}
  if(scoped(data,'workflows',state.account).some(w=>w.name===state.team)&&!scoped(data,'formation_instances',state.account).some(f=>f.name===state.team)){clearFormationWorkspace(main);workflow(main);return;}

  const view=teamView(data,state.account,state.team,selectedChoices(),selectedVersionId());

  if(!view.instance){clearFormationWorkspace(main);main.append(el('section','empty','No squad created for this account.'));return;}

  const changed=Object.keys(selectedChoices()).some(i=>selectedChoices()[i]!==view.instance.recipe.choice_groups[i].options[0]);

  const versions=formationVersions(data,state.account,state.team);
  renderFormationWorkspace(main,{
    data,view,versions,changed,alternates:state.alternates,
    accountLabel:data.accounts.find(a=>a.id===state.account)?.label??'Account',
    onAlternates:value=>{state.alternates=value;render();},
    onVersion:id=>{state.versions[familyKey()]=id;render();},
    onSwap:(index,name)=>{state.choices[choiceKey()]={...selectedChoices(),[index]:name};render();},
    onSaved:formation=>applySavedSquad(formation),
    onBenchmark:test=>{const index=data.test_runs.findIndex(t=>t.id===test.id);if(index<0)data.test_runs.push(test);else data.test_runs[index]=test;render();}
  });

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
document.addEventListener('roster:event-selected',event=>{oracleEvent=event.detail;});
mountEventPlanner(mountVariantTargets());
const themeKey='ic-roster-lab.theme';
function applyTheme(theme){
  if(!['system','light','dark','dnd'].includes(theme))return;
  pageTurn?.cancel();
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
    const teams=[...document.querySelectorAll('#teams [role="tab"]')].map(button=>button.dataset.team??button.textContent).filter(name=>teamNames().includes(name));
    if(teams.length<2)return;
    event.preventDefault();
    const index=teams.indexOf(state.team),step=event.key==='ArrowRight'?1:-1;
    selectTeam(teams[(index+step+teams.length)%teams.length]);
  });
  document.querySelectorAll('[data-lab-mode]').forEach(button=>button.addEventListener('click',()=>{state.mode=button.dataset.labMode;if(state.mode==='event-plan')state.generalEligibilityRequest=(state.generalEligibilityRequest??0)+1;render();}));
  const rosterRefresh=$('#roster-refresh'),syncNotice=$('#roster-sync-status');
  let noticeTimer;
  function showSyncNotice(message,error=false){
    clearTimeout(noticeTimer);syncNotice.textContent=message;syncNotice.hidden=false;syncNotice.classList.toggle('error',error);
    if(!error)noticeTimer=setTimeout(()=>{syncNotice.hidden=true;},6000);
  }
  rosterRefresh.disabled=location.protocol==='file:';
  if(rosterRefresh.disabled)rosterRefresh.title='Open the local app to sync roster data.';
  rosterRefresh.addEventListener('click',async()=>{
    if(rosterRefresh.disabled)return;
    rosterRefresh.disabled=true;rosterRefresh.classList.add('syncing');rosterRefresh.setAttribute('aria-busy','true');$('#account').disabled=true;
    showSyncNotice('Refreshing events, champions, codes and connected accounts...');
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
      const failures=Object.entries(result.sources).filter(([,source])=>source.error).map(([id])=>id.startsWith('roster:')?(data.accounts.find(a=>a.id===id.slice(7))?.platform??'Account'):id.startsWith('events:')?'Events':id==='champions'?'Champion reference':'Codes');
      showSyncNotice(failures.length?'Refresh incomplete: '+failures.join(', ')+'. Saved data retained.':'Events, champion reference, codes and all connected accounts refreshed.',!!failures.length);
    }catch(error){showSyncNotice(error.message,true);}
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
