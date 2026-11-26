import {mountEventPlanner} from './event-planner.mjs';
import {TEAM_ORDER,scoped,latestSnapshot,teamView,benchmark,portraitUrl,formationVersions,manualBenchmark,benchmarkLabels} from './domain.mjs';

import {mountOracle} from './oracle-ui.mjs';

const $=s=>document.querySelector(s);

const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};

const number=n=>n===null?'—':n.toLocaleString(undefined,{maximumFractionDigits:1});

let benchmarkFeedback=null;

const state={account:null,team:'The Art',alternates:false,choices:{},versions:{}};

let data;

function familyKey(){return `${state.account}/${state.team}`;}

function selectedVersionId(){return state.versions[familyKey()]??formationVersions(data,state.account,state.team)[0]?.id??null;}

function choiceKey(){return `${familyKey()}/${selectedVersionId()}`;}

function selectedChoices(){return state.choices[choiceKey()]??{};}

function alternateToggle(){
  const label=el('label','toggle'),input=el('input');
  input.type='checkbox';
  input.checked=state.alternates;
  input.addEventListener('change',()=>{
    state.alternates=input.checked;
    render();
    document.querySelector('.formation-summary .toggle input')?.focus();
  });
  label.append(input,document.createTextNode('Show alternates'));
  return label;
}
let pageTurn;
function selectTeam(name){
  if(name===state.team)return;
  const forward=TEAM_ORDER.indexOf(name)>TEAM_ORDER.indexOf(state.team);
  state.team=name;
  render();
  $(`#tab-${TEAM_ORDER.indexOf(name)}`).focus();

  if(document.documentElement.dataset.theme!=='dnd'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const angle=forward?-14:14;
  const offset=forward?14:-14;
  pageTurn=$('#main').animate([
    {transform:`perspective(1400px) translateX(${offset}px) rotateY(${angle}deg) scale(.988)`,filter:'brightness(.89)'},
    {transform:'perspective(1400px) translateX(0) rotateY(0) scale(1)',filter:'brightness(1)'}
  ],{
    duration:390,
    easing:'cubic-bezier(.16,1,.32,1)'
  });
}
function tabs(){

  const nav=$('#teams');nav.replaceChildren();

  TEAM_ORDER.forEach(name=>{

    const button=el('button','',name);button.id='tab-'+TEAM_ORDER.indexOf(name);button.setAttribute('role','tab');button.setAttribute('aria-selected',String(state.team===name));button.setAttribute('aria-controls','main');button.tabIndex=state.team===name?0:-1;

    button.addEventListener('click',()=>selectTeam(name));

    button.addEventListener('keydown',event=>{let index=TEAM_ORDER.indexOf(name);if(event.key==='ArrowRight')index=(index+1)%TEAM_ORDER.length;else if(event.key==='ArrowLeft')index=(index+TEAM_ORDER.length-1)%TEAM_ORDER.length;else if(event.key==='Home')index=0;else if(event.key==='End')index=TEAM_ORDER.length-1;else return;event.preventDefault();selectTeam(TEAM_ORDER[index]);});nav.append(button);

  });

  $('#main').setAttribute('aria-labelledby','tab-'+TEAM_ORDER.indexOf(state.team));

}

function championCard(card,swapped){

  const article=el('article','card'+(card.roles.some(r=>r.toLowerCase()==='dps')?' dps':''));

  const head=el('div','champion-head');const imageUrl=card.identity?portraitUrl(card.identity):null;

  const fallback=()=>el('div','portrait-fallback',card.name.split(/\s+/).map(s=>s[0]).slice(0,2).join(''));

  if(imageUrl){const img=el('img','portrait');img.src=imageUrl;img.alt=card.name;img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.replaceWith(fallback()),{once:true});head.append(img);}else head.append(fallback());

  const info=el('div');info.append(el('h2','champion-name',card.name));const meta=el('div','champion-meta');meta.append(el('span','',`Seat ${card.identity?.seat??'—'}`),el('span','role',card.roles.join(' / ')));info.append(meta);head.append(info);

  const level=el('div','ilvl','Avg iLvl');level.append(el('span','',number(card.level)));head.append(level);article.append(head);

  const gear=el('div','gear');for(let slot=1;slot<=6;slot++){

    const g=card.gear.find(g=>g.slot===slot);const cell=el('div','gear-cell');cell.append(el('span','slot-label','S'+slot),el('span','slot-value',g?number(g.item_level):'—'));

    const strip=el('span','legendary-strip'+(g?.legendary?'':' blank'),g?.legendary?'L'+g.legendary.legendary_level:'—');if(g?.legendary)cell.title=g.legendary.effect;cell.append(strip);gear.append(cell);

  }article.append(gear);

  const legends=card.gear.filter(g=>g.legendary),summary=el('div','card-summary');summary.append(el('span','',card.gear.length?`Legendary ${legends.length}/6`:'Gear not available'),el('span','',card.gear.length?`Legendary levels ${legends.reduce((n,g)=>n+g.legendary.legendary_level,0)}`:''));article.append(summary);

  if(card.optional)article.append(el('p','optional-note','Optional choice group'));

  if(card.state&&!card.state.owned)article.append(el('p','optional-note','Not owned in this account'));

  if(state.alternates&&card.options.length>1){const row=el('div','swap-row');row.append(el('span','','Swap:'));card.options.filter(n=>n!==card.name).forEach(name=>{const button=el('button','',name);button.setAttribute('aria-label',`Swap ${card.name} for ${name}`);button.addEventListener('click',()=>{state.choices[choiceKey()]={...selectedChoices(),[card.index]:name};render();});row.append(button);});article.append(row);}

  return article;

}

function versionSelect(view,versions){

  const label=el('label','version-picker','Version'),select=el('select');
  select.id='formation-version';
  select.setAttribute('aria-label','Formation version');

  const benchmarkedIds=new Set(scoped(data,'test_runs',state.account).filter(test=>test.kind==='manual_benchmark').map(test=>test.formation_instance_id));
  for(const f of versions){
    const untested=f.status==='untested'&&!benchmarkedIds.has(f.id);
    const option=el('option','',`v${f.version??1}${f.id===versions[0].id?' · latest':''}${untested?' · untested':''}`);
    option.value=f.id;
    select.append(option);
  }
  select.value=view.instance.id;
  select.addEventListener('change',()=>{
    state.versions[familyKey()]=select.value;
    render();
    $('#formation-version')?.focus();
  });
  label.append(select);
  return label;
}

function lineupEditor(view,latest){
  const editor=el('details','formation-editor');editor.append(el('summary','',`Edit lineup and save as v${latest+1}`));

  const form=el('form'),grid=el('div','formation-edit-grid'),selectors=[];
  if(view.instance.change_note)form.append(el('p','notice',view.instance.change_note));

  const catalog=[...data.champions].sort((a,b)=>a.name.localeCompare(b.name));

  view.cards.forEach((card,i)=>{const field=el('label','',`Choice ${i+1} · ${card.name}`),input=el('select');input.setAttribute('aria-label',`Champion in choice ${i+1}`);for(const c of catalog){const option=el('option','',c.name);option.value=c.name;input.append(option);}input.value=card.name;field.append(input);grid.append(field);selectors.push(input);});

  const dpsLabel=el('label','','Primary DPS '),dps=el('select');dps.setAttribute('aria-label','Formation primary DPS');

  function dpsOptions(){const previous=dps.value||view.instance.recipe.dps||'';dps.replaceChildren();const blank=el('option','','No primary DPS');blank.value='';dps.append(blank);for(const name of new Set(selectors.map(s=>s.value))){const option=el('option','',name);option.value=name;dps.append(option);}dps.value=[...dps.options].some(o=>o.value===previous)?previous:'';}

  dpsOptions();selectors.forEach(s=>s.addEventListener('change',dpsOptions));dpsLabel.append(dps);

  const noteLabel=el('label','','Version note '),note=el('input');note.maxLength=1000;note.placeholder='What changed and why?';note.setAttribute('aria-label','Formation version note');noteLabel.append(note);

  const save=el('button','',`Save as v${latest+1}`);save.type='submit';const status=el('p','notice');status.setAttribute('role','status');

  form.append(grid,dpsLabel,noteLabel,el('p','notice',`Creates a new saved version from v${view.instance.version??1}. Earlier versions and their benchmarks stay intact.`),save,status);editor.append(form);

  if(location.protocol==='file:'){save.disabled=true;status.textContent='Open the local app at http://127.0.0.1:4176/ to save versions.';}

  const accountId=state.account,teamName=state.team;

  form.addEventListener('submit',async event=>{event.preventDefault();save.disabled=true;status.textContent='Saving…';

    try{const response=await fetch('/api/local/formations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:accountId,base_instance_id:view.instance.id,expected_latest_version:latest,champions:selectors.map(s=>s.value),dps:dps.value||null,change_note:note.value})});const result=await response.json();if(!response.ok)throw Error(result.error??'Could not save the formation.');data.formation_instances.push(result.formation);state.versions[`${accountId}/${teamName}`]=result.formation.id;if(state.account===accountId&&state.team===teamName)render();}

    catch(error){status.textContent=error.message;save.disabled=false;}

  });return editor;

}

function benchmarkEditor(view,changed){

  const {id,account_id:accountId,version=1}=view.instance;

  const previous=manualBenchmark(view.tests);

  const editor=el('details','formation-editor benchmark-editor');

  const summary=el('summary','',previous?'Edit benchmark':'Record benchmark');

  const form=el('form'),fields=el('div','formation-edit-grid'),inputs={};

  for(const [metric,label] of Object.entries(benchmarkLabels)){

    const field=el('label','',label),input=el('input');

    input.type='text';

    input.maxLength=40;

    input.placeholder='e.g. 1.25e560';

    input.value=previous?.measurements.find(row=>row.metric===metric)?.value??'';

    inputs[metric]=input;

    field.append(input);

    fields.append(field);

  }



  const save=el('button','','Save benchmark'),status=el('p','notice');

  save.type='submit';

  status.setAttribute('role','status');

  const unavailable=changed?'Select the saved lineup or save your changes as a version to record its benchmark.':

    location.protocol==='file:'?'Open the local app at http://127.0.0.1:4176/ to save a benchmark.':'';

  save.disabled=Boolean(unavailable);

  const feedback=benchmarkFeedback===id;

  editor.open=feedback;

  status.textContent=unavailable||(feedback?'Benchmark saved.':'');

  form.append(el('p','notice',`Benchmark for v${version}. Enter either or both values.`),fields,save,status);

  editor.append(summary,form);

  if(feedback){

    benchmarkFeedback=null;

    queueMicrotask(()=>summary.focus());

  }



  form.addEventListener('submit',async event=>{

    event.preventDefault();

    if(save.disabled)return;

    const measurements=Object.fromEntries(Object.entries(inputs).map(([metric,input])=>[metric,input.value.trim()]));

    if(!Object.values(measurements).some(Boolean)){

      status.textContent='Enter Avg DPS or BUD Spike.';

      inputs.average_dps.focus();

      return;

    }

    save.disabled=true;

    Object.values(inputs).forEach(input=>input.readOnly=true);

    status.textContent='Saving…';

    try{

      const response=await fetch('/api/local/benchmarks',{

        method:'POST',

        headers:{'Content-Type':'application/json'},

        body:JSON.stringify({account_id:accountId,formation_instance_id:id,expected_saved_at:previous?.occurred_at??null,...measurements})

      });

      const result=await response.json();

      if(!response.ok)throw Error(result.error??'Could not save the benchmark.');

      const index=data.test_runs.findIndex(test=>test.id===result.benchmark.id);

      if(index===-1)data.test_runs.push(result.benchmark);

      else data.test_runs[index]=result.benchmark;

      if(state.account===accountId&&selectedVersionId()===id){

        benchmarkFeedback=id;

        render();

      }

    }catch(error){

      status.textContent=error.message;

      save.disabled=false;

      Object.values(inputs).forEach(input=>input.readOnly=false);

    }

  });

  return editor;

}

function benchmarkSummary(tests,changed){
  if(changed)return el('span','benchmark','Preview choices · unsaved');
  const recorded=manualBenchmark(tests);
  if(!recorded)return el('span','benchmark',benchmark(tests));

  const scores=el('dl','benchmark-scores');
  for(const [key,label] of Object.entries(benchmarkLabels)){
    const score=el('div','benchmark-score');
    const value=recorded.measurements.find(measurement=>measurement.metric===key)?.value;
    score.append(el('dt','',label),el('dd','',value??'—'));
    scores.append(score);
  }
  return scores;
}
function metric(label,value){const div=el('div','metric');div.append(el('span','',label),el('span','value',value));return div;}

function evidence(view,changed){

  const account=data.accounts.find(a=>a.id===state.account);

  const details=el('details','evidence');details.append(el('summary','',`${account.label} evidence & formation notes`));

  const body=el('div','evidence-body'),left=el('section'),right=el('section');left.append(el('h2','','Reported benchmark'));

  if(changed)left.append(el('p','','Lineup changed in this preview. The historical benchmark is not a result for these choices.'));

  if(!view.tests.length)left.append(el('p','subtitle','No benchmark has been recorded for this team.'));

  view.tests.forEach(test=>{

    for(const m of test.measurements)left.append(el('p','',`${benchmarkLabels[m.metric]??m.metric.replaceAll('_',' ')} ${m.value??'Unknown'}`));

    left.append(el('p','subtitle',test.source_note??''));

  });

  right.append(el('h2','','Notes & next evidence'));const list=el('ul');

  const notes=['Candidate pool. Positions and specializations are unspecified.',...view.instance.recipe.notes];if(view.instance.change_note)notes.unshift(`v${view.instance.version??1}: ${view.instance.change_note}`);

  if(state.team==='The Bloodline')notes.push('Kas remains DPS; King of Shadows is support / tank.','Potion-assisted BUD is recorded separately. Clean unpotted ceiling is not established.');

  if(state.team==='The King')notes.push('King of Shadows is the primary DPS. Alternate choices need their own controlled tests.');

  notes.push('Seats use the imported Byteglow catalog. General champion roles are not inferred; Core denotes the default recipe choice.','No controlled experiment log has been migrated. Account-tested conclusions do not transfer with templates.');

  notes.forEach(text=>list.append(el('li','',text)));right.append(list);body.append(left,right);details.append(body);return details;

}

function workflow(main){

  const flow=scoped(data,'workflows',state.account).find(w=>w.name===state.team);

  if(!flow){empty(main);return;}

  const grid=el('div','workflow');flow.steps.forEach((step,index)=>{const card=el('section','step');card.append(el('span','',`0${index+1}`),el('p','',step));const button=el('button','','View '+['Need for Speed','The King','The Miners'][index]);button.addEventListener('click',()=>{selectTeam(['Need for Speed','The King','The Miners'][index]);});card.append(button);grid.append(card);});main.append(grid,el('p','notice','The Free is a workflow, not a fixed lineup. Choose the best eligible DPS team for your push.'));

}

function empty(main){const section=el('section','empty');section.append(el('h2','','A fresh start for Epic'),el('p','','No Epic roster has been imported. Its formations, gear and test history start separately.'),el('p','','Steam templates can be evaluated here in a future update. Their benchmarks and conclusions will stay with Steam.'));main.append(section);}

function render(){
  pageTurn?.cancel();

  document.dispatchEvent(new CustomEvent('roster:context'));

  tabs();const main=$('#main');main.replaceChildren();const snapshot=latestSnapshot(data,state.account);

  const date=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});

  $('#sync').textContent=snapshot?`Ownership ${date(snapshot.provenance.ownership_synced_at)} · Gear & Legendaries ${date(snapshot.provenance.gear_synced_at)}`:'Epic · Not synced · Optimization not started';

  if(!snapshot){empty(main);return;}

  if(state.team==='The Free'){workflow(main);return;}

  const view=teamView(data,state.account,state.team,selectedChoices(),selectedVersionId());

  if(!view.instance){main.append(el('section','empty','No formation created for this account.'));return;}

  const changed=Object.keys(selectedChoices()).some(i=>selectedChoices()[i]!==view.instance.recipe.choice_groups[i].options[0]);

  const versions=formationVersions(data,state.account,state.team);
  const summary=el('div','summary formation-summary');
  summary.append(
    versionSelect(view,versions),
    benchmarkSummary(view.tests,changed),
    metric('Pool avg iLvl',number(view.summary.average)),
    metric('Legendary slots',`${view.summary.legendarySlots}/${view.summary.knownSlots}`),
    metric('Legendary levels',number(view.summary.legendaryLevels)),
    alternateToggle()
  );

  const cards=el('div','cards');
  view.cards.forEach(card=>cards.append(championCard(card)));
  const controls=el('section','formation-versions');
  controls.setAttribute('aria-label','Lineup and benchmark');
  controls.append(lineupEditor(view,versions[0].version??1),benchmarkEditor(view,changed));
  main.append(summary,cards,controls,evidence(view,changed));

}

function mountVariantTargets(){
  const strip=$('.variant-strip');
  const order=strip.querySelector('.target-order');
  const scroll=strip.querySelector('.variant-scroll');
  const popup=strip.querySelector('.variant-coverage');
  const targets=[...scroll.querySelectorAll('button')];
  let selected=-1,hovered=-1,focused=-1;

  function positionPopup(){
    if(popup.hidden)return;
    const anchor=targets[hovered>=0?hovered:focused].getBoundingClientRect();
    const bounds=strip.getBoundingClientRect();
    const width=popup.offsetWidth;
    const center=anchor.left+anchor.width/2-bounds.left;
    popup.style.left=`${Math.max(0,Math.min(center-width/2,bounds.width-width))}px`;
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
      hovered=index;
      showCoverage();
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
    hovered=-1;
    showCoverage();
  });
  order.addEventListener('pointerenter',()=>{
    hovered=-1;
    showCoverage();
  });
  scroll.addEventListener('scroll',positionPopup);
  window.addEventListener('resize',positionPopup);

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

mountEventPlanner(mountVariantTargets());
const themeSelect=$('#theme');

const themeKey='ic-roster-lab.theme';

function applyTheme(theme){
  pageTurn?.cancel();

  if(theme==='system')delete document.documentElement.dataset.theme;

  else document.documentElement.dataset.theme=theme;

}

try{

  const savedTheme=localStorage.getItem(themeKey);

  if([...themeSelect.options].some(option=>option.value===savedTheme))themeSelect.value=savedTheme;

}catch{}

applyTheme(themeSelect.value);

themeSelect.addEventListener('change',()=>{

  applyTheme(themeSelect.value);

  try{localStorage.setItem(themeKey,themeSelect.value);}catch{}

});

try{

  const response=await fetch('./data.json');if(!response.ok)throw new Error('data unavailable');data=await response.json();

  if(data.schema_version!==2)throw new Error('Unsupported model');

  state.account=data.accounts[0].id;data.accounts.forEach(a=>{const option=el('option','',a.label);option.value=a.id;$('#account').append(option);});$('#account').addEventListener('change',event=>{state.account=event.target.value;render();});render();

  mountOracle({data,getSelection:()=>({account:state.account,team:state.team,choices:selectedChoices(),formation_instance_id:selectedVersionId()})});

}catch(error){$('#main').replaceChildren(el('p','empty','Dashboard data could not be loaded. Export the validated project data and reload.'));console.error(error);}
