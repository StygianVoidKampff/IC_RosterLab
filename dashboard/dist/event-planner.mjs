import {variantRestrictions} from './variant-restrictions.mjs';

export function mountEventPlanner(clearTarget){
  const panel=document.querySelector('.event-planner');
  const details=panel.querySelector('details');
  const sync=panel.querySelector('#planner-sync');
  const eventSelect=panel.querySelector('#planner-event');
  const championSelect=panel.querySelector('#planner-champion');
  const status=panel.querySelector('#planner-status');
  const spoilers=panel.querySelector('#planner-spoilers');
  const previewLink=panel.querySelector('#planner-spoiler-preview');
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
  let library={events:[],currentId:null},loaded=false;
  let targetZone=null,tierCells=[];
  const coverageNote=documentNode('span');
  panel.querySelector('#planner-clear-target').addEventListener('click',clearTarget);
  const activeEvent=()=>library.events.find(event=>event.id===eventSelect.value);
  const numberFormat=new Intl.NumberFormat();

  function highlightTargets(){
    coverageNote.textContent=targetZone===null?'Hover or select a zone on the scale above.':
      `Through Zone ${numberFormat.format(targetZone)} · highlighted tiers are within this target.`;
    for(const {cell,zone,mark} of tierCells){
      const covered=targetZone!==null&&zone<=targetZone;
      cell.classList.toggle('meets-target',covered);
      mark.hidden=!covered;
    }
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
    if(source){
      const link=documentNode('a','Open variant source');
      link.href=source;
      link.target='_blank';
      link.rel='noreferrer';
      rulesPopup.append(link);
    }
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
  details.addEventListener('toggle',()=>{if(!details.open)closeRules();});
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
    const champion=event?.champions.find(row=>row.name===championSelect.value);
    closeRules();
    content.replaceChildren();
    tierCells=[];
    if(!champion)return;

    const note=documentNode('p',undefined,'planner-note');
    note.append(coverageNote,' Check the variant rules for lineup restrictions.');
    if(!spoilers.checked&&archiveSource(champion.source))note.append(' Enable Show spoilers for archive text.');
    content.append(note);

    const table=documentNode('table',undefined,'planner-table');
    const head=table.createTHead().insertRow();
    for(const label of ['Variant','Required','Alignment','Role','Other restrictions','Tier 1','Tier 2','Tier 3','Tier 4']){
      const cell=documentNode('th',label);cell.scope='col';head.append(cell);
    }
    const body=table.createTBody();
    for(const variant of [1,2,3]){
      const row=body.insertRow(),record=champion.variants.find(item=>item.number===variant);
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
        tierCells.push({cell,zone,mark});
      }
    }

    const frame=documentNode('div',undefined,'planner-table-frame');
    frame.append(table);
    content.append(frame,documentNode('p','✓ Required · × Optional · 🔒 Fixed · ↔ Movable · ? Unverified','planner-note'));
    const sources=documentNode('p',undefined,'planner-note');
    const roster=documentNode('a','Publisher roster');
    roster.href=event.source;
    sources.append(roster);
    const variantSource=visibleSource(champion);
    if(variantSource){
      const variants=documentNode('a','Variant reference');
      variants.href=variantSource;
      sources.append(' · ',variants);
    }
    for(const link of sources.querySelectorAll('a')){link.target='_blank';link.rel='noreferrer';}
    content.append(sources);
    highlightTargets();
  }

  function fillChampions(){
    const champion=championSelect.value;
    championSelect.replaceChildren();
    for(const row of activeEvent()?.champions??[]){
      const option=documentNode('option',`${row.name}${row.seat?' · Seat '+row.seat:''} · ${row.role}`);
      option.value=row.name;
      championSelect.append(option);
    }
    if([...championSelect.options].some(option=>option.value===champion))championSelect.value=champion;
    championSelect.disabled=!championSelect.options.length;
    renderVariants();
  }

  function fillEvents(next,preferCurrent=false){
    const previous=eventSelect.value;
    library=next;
    eventSelect.replaceChildren();
    const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium'});
    for(const event of library.events){
      const option=documentNode('option',`${event.name} · ${date.format(new Date(event.start))}${event.id===library.currentId?' · Current':''}`);
      option.value=event.id;
      eventSelect.append(option);
    }
    const preferred=preferCurrent?library.currentId:previous;
    if([...eventSelect.options].some(option=>option.value===preferred))eventSelect.value=preferred;
    eventSelect.disabled=!eventSelect.options.length;
    fillChampions();
  }

  async function loadLibrary(method){
    sync.disabled=true;
    spoilers.disabled=true;
    try{
      const options=method==='POST'?{
        method,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({includeSpoilers:spoilers.checked})
      }:{method};
      const response=await fetch('/api/local/event-library',options);
      if(!response.ok){
        const error=await response.json().catch(()=>null);
        throw Error(error?.error??'Open the local lab to sync events.');
      }
      fillEvents(await response.json(),method==='POST');
      loaded=true;
      status.textContent=library.events.length?method==='POST'?`Synced · ${library.events.length} saved events`:'':'Use Sync events to load the current event.';
    }catch(error){status.textContent=error.message;}
    finally{sync.disabled=false;spoilers.disabled=false;}
  }

  spoilers.checked=false;
  spoilers.addEventListener('change',()=>{
    previewLink.hidden=!spoilers.checked;
    renderVariants();
  });
  eventSelect.addEventListener('change',fillChampions);
  championSelect.addEventListener('change',renderVariants);
  if(snapshot){
    fillEvents(JSON.parse(snapshot.textContent));
    if(!library.events.length)status.textContent='Saved events will appear here after a sync and dashboard export.';
    const local=documentNode('a','Open local lab to sync','planner-sync-link');
    local.href='http://127.0.0.1:4176/';
    sync.replaceWith(local);
    return;
  }
  fillEvents(library);
  details.addEventListener('toggle',()=>{if(details.open&&!loaded&&!sync.disabled)loadLibrary('GET');});
  sync.addEventListener('click',()=>{
    details.open=true;
    status.textContent='Syncing public event data…';
    loadLibrary('POST');
  });
}
