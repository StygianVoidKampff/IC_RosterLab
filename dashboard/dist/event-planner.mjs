import {getSpoilersPreference,subscribeSpoilersPreference} from './feature-state.mjs';
import {variantRestrictions} from './variant-restrictions.mjs';
import {findEventChampion} from './variant-rules.mjs';

export function defaultEventId(events,now=Date.now()){
  const dated=events.filter(event=>Number.isFinite(Date.parse(event.start)));
  const active=dated.filter(event=>Date.parse(event.start)<=now&&now<Date.parse(event.start)+21*86400000)
    .sort((a,b)=>Date.parse(b.start)-Date.parse(a.start)||Number(!!a.isSpoiler)-Number(!!b.isSpoiler));
  if(active.length)return active[0].id;
  const upcoming=dated.filter(event=>Date.parse(event.start)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  return upcoming[0]?.id??dated.sort((a,b)=>Date.parse(b.start)-Date.parse(a.start))[0]?.id??null;
}

export function mountEventPlanner(clearTarget){
  const panel=document.querySelector('.event-planner');
  const toggle=panel.querySelector('#planner-toggle');
  const body=panel.querySelector('#planner-body');
  const sync=panel.querySelector('#planner-sync');
  const eventSelect=panel.querySelector('#planner-event');
  const championSelect=panel.querySelector('#planner-champion');
  const status=panel.querySelector('#planner-status');
  const spoilers=panel.querySelector('#planner-spoilers');
  const archiveSource=source=>source?.startsWith('https://emmotes.github.io/ic_spoilers/');
  const visibleSource=champion=>spoilers.checked||!archiveSource(champion.source)?champion.source:null;
  const content=panel.querySelector('#planner-variants');
  const documentNode=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  const targets=[...document.querySelectorAll('.variant-targets button')].map(button=>({
    variant:Number(button.dataset.variant),tier:Number(button.dataset.tier),
    zone:Number(button.querySelector('.target-zone').textContent),
    dps:button.querySelector('.target-dps').textContent
  }));
  const snapshot=document.querySelector('#event-library-data');
  let library={events:[],currentId:null},selectionExplicit=false,externalSelection=null;
  let inspectionName=null,requirementName='';
  let targetZone=null,tierCells=[],dailyStamp=null;
  const clearButton=panel.querySelector('#planner-clear-target');
  panel.querySelector('#planner-clear-target').addEventListener('click',clearTarget);
  const activeEvent=()=>library.events.find(event=>event.id===eventSelect.value);
  const numberFormat=new Intl.NumberFormat();

  function updateToggle(){
    const open=!body.hidden;
    const icon=documentNode('span',undefined,'brand-icon brand-icon-map');
    icon.setAttribute('aria-hidden','true');
    const label=documentNode('span',requirementName||'Variant targets','variant-map-label');
    toggle.replaceChildren(icon,label);
    toggle.setAttribute('aria-label',`${open?'Collapse':'Expand'} variant targets${requirementName?' for '+requirementName:''}`);
    toggle.title=`${open?'Collapse':'Expand'} event variant requirements. Select or hover a zone on the target scale to preview the highest reachable tier for V1, V2 and V3. Tier targets do not confirm lineup eligibility.`;
    if(!open){
      const summary=documentNode('span',undefined,'variant-tier-summary');
      for(const variant of [1,2,3]){
        const highest=targetZone===null?0:Math.max(0,...tierCells.filter(cell=>cell.variant===variant&&cell.zone<=targetZone).map(cell=>cell.tier));
        const entry=documentNode('span',undefined,'variant-tier-entry');
        entry.append(documentNode('span','V'+variant),documentNode('strong',highest?'T'+highest:'—'));
        entry.title=targetZone===null?'Select a target zone to preview tiers':highest?`Variant ${variant}: through Tier ${highest} at Zone ${numberFormat.format(targetZone)}`:`Variant ${variant}: no tier reached at this target`;
        summary.append(entry);
      }
      toggle.append(summary);
    }
  }

  function highlightTargets(){
    clearButton.hidden=targetZone===null;
    clearButton.title=targetZone===null?'No target selected':`Clear target Zone ${numberFormat.format(targetZone)}`;
    for(const {cell,zone,mark} of tierCells){
      const covered=targetZone!==null&&zone<=targetZone;
      cell.classList.toggle('meets-target',covered);
      mark.hidden=!covered;
    }
    updateToggle();
  }
  document.addEventListener('roster:target-zone',event=>{
    if(targetZone===event.detail)return;
    targetZone=event.detail;
    highlightTargets();
  });

  const rulesPopup=documentNode('div',undefined,'planner-full-rules');
  rulesPopup.id='planner-full-rules';
  rulesPopup.setAttribute('popover','manual');
  panel.append(rulesPopup);
  let rulesButton=null,rulesPinned=false;

  function closeRules(){
    if(!rulesButton)return;
    rulesPopup.hidePopover();
    rulesButton.setAttribute('aria-expanded','false');
    rulesButton=null;
    rulesPinned=false;
  }
  function showRules(button,record,source){
    if(rulesButton===button)return;
    closeRules();
    rulesPopup.replaceChildren(documentNode('p',record.rules));
    rulesButton=button;
    rulesButton.setAttribute('aria-expanded','true');
    rulesPopup.showPopover();
    positionRules();
  }
  function positionRules(){
    if(!rulesButton)return;
    const anchor=rulesButton.closest('td').getBoundingClientRect();
    const {clientWidth,clientHeight}=document.documentElement;
    const left=Math.min(anchor.left,clientWidth-rulesPopup.offsetWidth-8);
    const top=anchor.bottom+rulesPopup.offsetHeight<=clientHeight-8?
      anchor.bottom:anchor.top-rulesPopup.offsetHeight;
    rulesPopup.style.left=`${Math.max(8,left)}px`;
    rulesPopup.style.top=`${Math.max(8,top)}px`;
  }
  rulesPopup.addEventListener('pointerleave',event=>{
    if(!rulesPinned&&!rulesButton?.closest('td').contains(event.relatedTarget))closeRules();
  });
  function setExpanded(open){
    toggle.setAttribute('aria-expanded',String(open));
    body.hidden=!open;
    updateToggle();
    if(!open)closeRules();
  }
  toggle.addEventListener('click',()=>setExpanded(body.hidden));
  document.addEventListener('roster:show-variant-targets',()=>setExpanded(true));
  document.addEventListener('pointerdown',event=>{
    if(rulesButton&&!rulesPopup.contains(event.target)&&!rulesButton.closest('td').contains(event.target))closeRules();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeRules();});
  document.addEventListener('scroll',event=>{if(!rulesPopup.contains(event.target))positionRules();},true);
  window.addEventListener('resize',positionRules);

  const requirementIcons={
    optional:['×','not required'],
    required:['✓','required (movement unverified)'],
    fixed:['✓ 🔒','required and fixed in place'],
    movable:['✓ ↔','required and can be moved'],
    unknown:['?','requirement unverified']
  };

  function addRequirement(row,champion,summary){
    const cell=row.insertCell();
    cell.className='planner-required';
    const requirement=summary?.requirement??'unknown';
    const [symbol,meaning]=requirementIcons[requirement];
    const badge=documentNode('span',symbol,`planner-requirement ${requirement}`);
    badge.title=`${champion.name} ${meaning}`;
    badge.setAttribute('role','img');
    badge.setAttribute('aria-label',badge.title);
    cell.append(badge);
  }

  function addRestrictions(row,champion,record,summary){
    for(const key of ['alignment','role']){
      const cell=row.insertCell();
      cell.className='planner-restriction-category';
      cell.textContent=summary?(summary[key]??'—'):'Unverified';
    }
    const cell=row.insertCell();
    cell.className='planner-restrictions';
    cell.append(documentNode('span',summary?(summary.other??'—'):'Unverified'));
    const source=visibleSource(champion);
    if(!record?.rules||(archiveSource(champion.source)&&!source))return;

    const button=documentNode('button','Full rules','planner-rules-button');
    button.type='button';
    button.setAttribute('aria-label',`Full rules for ${record.name}`);
    button.setAttribute('aria-controls',rulesPopup.id);
    button.setAttribute('aria-expanded','false');
    cell.append(button);
    cell.addEventListener('pointerenter',event=>{
      if(event.pointerType==='mouse'&&!rulesPinned)showRules(button,record,source);
    });
    cell.addEventListener('pointerleave',event=>{
      if(!rulesPinned&&!rulesPopup.contains(event.relatedTarget)&&rulesButton===button)closeRules();
    });
    button.addEventListener('click',()=>{
      if(rulesPinned&&rulesButton===button){closeRules();return;}
      showRules(button,record,source);
      rulesPinned=true;
    });
  }

  function renderVariants(){
    const event=activeEvent();
    const relatedEvents=[event,...library.events.filter(e=>e!==event&&(spoilers.checked||!e.isSpoiler))].filter(Boolean);
    const related=inspectionName?relatedEvents.find(e=>findEventChampion(e.champions,inspectionName)):event;
    const champion=inspectionName?findEventChampion(related?.champions??[],inspectionName):event?.champions.find(row=>row.name===championSelect.value);
    closeRules();
    content.replaceChildren();
    tierCells=[];
    panel.hidden=!champion;
    if(!champion)return;
    requirementName=champion.name;
    panel.setAttribute('aria-label',champion.name+' event variant requirements');

    const table=documentNode('table',undefined,'planner-table');
    const head=table.createTHead().insertRow();
    for(const label of ['Variant','Required','Alignment','Role','Other restrictions','Tier 1','Tier 2','Tier 3','Tier 4']){
      const cell=documentNode('th',label);cell.scope='col';head.append(cell);
    }
    const tableBody=table.createTBody();
    for(const variant of [1,2,3]){
      const row=tableBody.insertRow(),record=champion.variants?.find(item=>item.number===variant);
      const label=documentNode('th',undefined,'planner-variant');
      label.append(documentNode('span',`V${variant} ${record?.name??'Name unavailable'}`));
      label.scope='row';
      row.append(label);
      const summary=variantRestrictions(champion.name,record);
      addRequirement(row,champion,summary);
      addRestrictions(row,champion,record,summary);
      for(const target of targets.filter(item=>item.variant===variant)){
        const cell=row.insertCell();
        const zone=target.tier===1?record?.tier1??target.zone:target.zone;
        const zoneLabel=documentNode('span','Zone '+numberFormat.format(zone));
        const mark=documentNode('span',' ✓','planner-reachable');
        mark.title='Within target zone';
        zoneLabel.append(mark);
        cell.append(zoneLabel,documentNode('small',zone===target.zone?target.dps+' DPS':'DPS estimate unavailable'));
        tierCells.push({cell,zone,mark,variant,tier:target.tier});
      }
    }

    const frame=documentNode('div',undefined,'planner-table-frame');
    frame.append(table);
    content.append(frame);
    highlightTargets();
  }

  function fillChampions(){
    eventSelect.title=activeEvent()?.isSpoiler?'Upcoming preview is tentative. Recurring roster details may reflect previous editions.':'Published event roster';
    const champion=championSelect.value;
    championSelect.replaceChildren();
    for(const row of activeEvent()?.champions??[]){
      const option=documentNode('option',`${row.name}${row.seat?' · Seat '+row.seat:''} · ${row.role}`);
      option.value=row.name;
      championSelect.append(option);
    }
    if([...championSelect.options].some(option=>option.value===champion))championSelect.value=champion;
    if(externalSelection?.eventId===eventSelect.value&&[...championSelect.options].some(option=>option.value===externalSelection.championName))championSelect.value=externalSelection.championName;
    championSelect.disabled=!championSelect.options.length;
    renderVariants();
  }

  function fillEvents(next,preferCurrent=false){
    const previous=eventSelect.value;
    library=next;
    eventSelect.replaceChildren();
    const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium'});
    const visible=library.events.filter(event=>spoilers.checked||!event.isSpoiler);
    for(const event of visible){
      const option=documentNode('option',`${event.name} · ${date.format(new Date(event.start))}${event.isSpoiler?' · Preview (tentative)':event.id===library.currentId?' · Current':''}`);
      option.value=event.id;
      eventSelect.append(option);
    }
    const defaultId=defaultEventId(visible);
    const preferred=externalSelection?.eventId??(preferCurrent||!selectionExplicit?defaultId:previous);
    if([...eventSelect.options].some(option=>option.value===preferred))eventSelect.value=preferred;
    else if(defaultId)eventSelect.value=defaultId;
    eventSelect.title=activeEvent()?.isSpoiler?'Upcoming preview is tentative. Recurring roster details may reflect previous editions.':'Published event roster';
    eventSelect.disabled=!eventSelect.options.length;
    fillChampions();
  }

  async function loadLibrary(method,automatic=false){
    if(sync.disabled)return;
    sync.disabled=true;
    spoilers.disabled=true;
    try{
      const options=method==='POST'?{
        method,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(automatic?{includeSpoilers:spoilers.checked}:{includeSpoilers:spoilers.checked,onlyIfStale:false})
      }:{method};
      const response=await fetch(automatic?'/api/local/daily-refresh':'/api/local/event-library',options);
      if(!response.ok){
        const error=await response.json().catch(()=>null);
        throw Error(error?.error??'Open the local lab to sync events.');
      }
      const result=await response.json();
      fillEvents(automatic?result.events:result,method==='POST'&&!automatic);
      if(automatic){
        const stamp=JSON.stringify(result.sources);
        if(stamp!==dailyStamp){dailyStamp=stamp;document.dispatchEvent(new CustomEvent('roster:daily-refreshed',{detail:result}));}
      }
      document.dispatchEvent(new CustomEvent('roster:events-updated',{detail:library}));
      const checked=spoilers.checked?library.spoilersSyncedAt:library.syncedAt;
      sync.title=checked?`Sync events · Last checked ${new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(checked))} · Daily refresh of all sources`:'Sync public event data';
      status.textContent=library.events.length?'':'No saved events yet. Sync to load events.';
    }catch(error){status.textContent=error.message+' Saved events remain available.';}
    finally{sync.disabled=false;spoilers.disabled=false;}
  }

  spoilers.checked=getSpoilersPreference();
  subscribeSpoilersPreference(enabled=>{
    spoilers.checked=enabled;
    fillEvents(library);
    if(enabled&&!snapshot)void loadLibrary('POST',true);
  });
  document.addEventListener('roster:event-selected',event=>{
    inspectionName=null;
    externalSelection=event.detail;selectionExplicit=true;spoilers.checked=event.detail.spoilers;
    fillEvents(library);
  });
  document.addEventListener('roster:champion-selected',event=>{
    inspectionName=event.detail.name;
    renderVariants();
  });
  document.addEventListener('roster:requirements-context',event=>{
    if(event.detail.mode!=='champions'){inspectionName=null;renderVariants();}
  });
  document.addEventListener('roster:events-updated',event=>fillEvents(event.detail));
  spoilers.addEventListener('change',()=>{
    fillEvents(library);
    if(spoilers.checked&&!snapshot)loadLibrary('POST',true);
  });
  eventSelect.addEventListener('change',()=>{selectionExplicit=true;fillChampions();});
  championSelect.addEventListener('change',()=>{
    externalSelection={eventId:eventSelect.value,championName:championSelect.value,spoilers:spoilers.checked};
    selectionExplicit=true;
    renderVariants();
    document.dispatchEvent(new CustomEvent('roster:event-champion-request',{detail:externalSelection}));
  });
  if(snapshot){
    fillEvents(JSON.parse(snapshot.textContent));
    if(!library.events.length)status.textContent='Saved events will appear here after a sync and dashboard export.';
    const local=documentNode('a','Open local lab to sync','planner-sync-link');
    local.href='http://127.0.0.1:4176/';
    sync.replaceWith(local);
    return;
  }
  fillEvents(library);
  // Runs even with the panel collapsed. Server timestamps throttle checks across tabs/reloads.
  void loadLibrary('GET').then(()=>loadLibrary('POST',true));
  // Frequent local checks update open views; persisted server timestamps limit external pulls to daily.
  setInterval(()=>{if(!document.hidden)void loadLibrary('POST',true);},60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void loadLibrary('POST',true);});
  sync.addEventListener('click',()=>{
    setExpanded(true);
    status.textContent='Syncing public event data…';
    loadLibrary('POST');
  });
}
