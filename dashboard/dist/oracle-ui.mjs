import {championComparison} from './oracle-context.mjs';
import {renderMarkdown} from './markdown-view.mjs';
import {FEATURE_STATE,getSpoilersPreference} from './feature-state.mjs';

export function mountOracle({data,getSelection}){
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const panel=make('aside','oracle-dock');panel.id='oracle-panel';panel.hidden=true;
  const journalPanel=make('details','journal-panel'),journal=make('section','event-journal');
  journalPanel.hidden=FEATURE_STATE.eventJournalPaused;
  journalPanel.append(make('summary','journal-heading',FEATURE_STATE.eventJournalPaused?'Event journal · paused':'Event journal'),journal);
  document.querySelector('#main').after(journalPanel);

  const context=make('p','oracle-context'), status=make('p','oracle-status');
  status.setAttribute('role','status');
  const settings=document.querySelector('#connections-link');
  const setup=make('a','oracle-setup','Configure OpenRouter');
  if(settings)setup.href=settings.href;
  setup.hidden=true;
  const messages=make('div','oracle-messages');
  messages.setAttribute('aria-label','Conversation');
  messages.setAttribute('role','region');messages.tabIndex=0;
  const form=make('form','oracle-composer'),question=make('textarea'),send=make('button','oracle-send','Send');
  question.rows=2;question.maxLength=4000;question.required=true;
  status.id='oracle-status';
  question.setAttribute('aria-describedby',status.id);
  question.placeholder='Ask a question';
  question.title='Enter to send, Shift+Enter for a new line';
  question.setAttribute('aria-label','Question for DM Oracle');
  send.type='submit';send.disabled=true;const actions=make('div','oracle-composer-actions');
  actions.append(status,setup,send);
  form.append(question,actions);
  let history=[],historyVersion=0,controller=null,configured=false,currentEvent=null,events=[],dirty=false,helper;
  const contextHints=new Set();
  const account=()=>getSelection().account;
  let historyAccount=account();

  async function request(url,options){
    const response=await fetch(url,options);
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result)throw Error(result?.error??'The service could not be reached.');
    return result;
  }
  function followLatest(){
    return messages.scrollHeight-messages.scrollTop-messages.clientHeight<36;
  }
  function paintMessages(pending,follow=true){
    const rows=[...history];
    if(pending)rows.push({role:'user',text:pending});
    messages.replaceChildren(...rows.map(({role,text})=>{
      const row=make('div','oracle-message '+role);
      row.append(make('span','speaker',role==='assistant'?'DM Oracle':'You'),
        role==='assistant'?renderMarkdown(text):make('p','',text));
      return row;
    }));

    if(follow)messages.scrollTop=messages.scrollHeight;
  }
  function refreshContext(){
    const selection=getSelection();
    if(historyAccount!==selection.account){
      historyAccount=selection.account;historyVersion++;
      controller?.abort();controller=null;history=[];paintMessages();send.disabled=!configured;status.textContent='';
      if(!panel.hidden)void syncHistory();
    }
    context.textContent=[data.accounts.find(a=>a.id===selection.account)?.label,selection.team,
      selection.event_name==='Event plan'?null:selection.event_name].filter(Boolean).join(' · ');

  }
  let checkingConnection=false;
  async function connect(){
    if(configured||checkingConnection)return;
    checkingConnection=true;
    setup.hidden=true;
    status.textContent='Checking OpenRouter connection…';
    try{
      const result=await request('/api/oracle/config');
      configured=result.configured;
      status.textContent=configured?'':'An OpenRouter API key is required to send questions.';
      setup.hidden=configured||!settings||settings.hidden;
      if(!configured&&setup.hidden)status.textContent+=' Set OPENROUTER_API_KEY on the server.';
      send.disabled=!configured||!!controller;
    }catch(error){status.textContent=error.message;}
    finally{checkingConnection=false;}
  }
  function setView(view){
    panel.hidden=view==='closed';
    panel.dataset.view=view;
    document.body.classList.toggle('oracle-docked',view==='open');
    const launch=document.querySelector('.oracle-launch');
    launch?.setAttribute('aria-expanded',String(view==='open'));
    if(launch)launch.hidden=view!=='closed';
    const chat=panel.querySelector('.oracle-chat');
    if(chat)chat.hidden=view!=='open';
  }
  async function syncHistory(){
    if(controller)return;
    const version=historyVersion;
    try{
      const {messages}=await request('/api/oracle/history?'+new URLSearchParams({account_id:account()}));
      if(!controller&&historyVersion===version&&Array.isArray(messages)){history=messages;paintMessages();}
    }catch{/* A current reply can still be displayed if history is temporarily unavailable. */}
  }
  function openOracle(){
    if(FEATURE_STATE.oraclePaused)return;
    refreshContext();
    setView('open');
    question.focus({preventScroll:true});
    void connect();
    void syncHistory();
  }
  if(!FEATURE_STATE.oraclePaused){
    const launch=make('button','oracle-launch');
    launch.setAttribute('aria-label','Open DM Oracle');
    launch.title='DM Oracle';
    launch.type='button';
    launch.setAttribute('aria-expanded','false');
    launch.setAttribute('aria-controls',panel.id);
    document.body.append(launch);
    launch.addEventListener('click',openOracle);

    const header=make('div','oracle-dock-bar'),controls=make('div','oracle-dock-buttons');
    const collapse=make('button','oracle-collapse',String.fromCharCode(0x2192));
    panel.setAttribute('aria-label','Oracle chat');
    collapse.type='button';collapse.title='Collapse DM Oracle';
    collapse.setAttribute('aria-label','Collapse DM Oracle');
    collapse.addEventListener('click',()=>{setView('closed');launch.focus();});
    controls.append(collapse);header.append(context,controls);
    const chat=make('section','oracle-chat'),shortcuts=make('div','oracle-shortcuts');
    chat.id='oracle-chat';
    collapse.setAttribute('aria-controls',chat.id);
    shortcuts.setAttribute('aria-label','Oracle helpers');
    shortcuts.setAttribute('aria-label','Oracle context hints');
    shortcuts.append(make('span','oracle-hint-label','Context:'));
    for(const [mode,label] of [['event','Event planning'],['legendary','Legendary development'],['blacksmithing','Blacksmithing']]){
      const button=make('button','',label);
      button.type='button';button.setAttribute('aria-pressed','false');
      button.title='Toggle '+label.toLowerCase()+' context for your questions. Stays selected for follow-ups; does not send a request.';
      button.addEventListener('click',()=>{if(contextHints.has(mode))contextHints.delete(mode);else contextHints.add(mode);button.setAttribute('aria-pressed',String(contextHints.has(mode)));question.focus();});
      shortcuts.append(button);
    }
    const footer=make('div','oracle-dock-compose'),composer=make('div','oracle-input-row');
    composer.append(question,send);
    actions.replaceChildren(status,setup);
    form.replaceChildren(composer,actions);
    footer.append(shortcuts,form);
    chat.append(messages,footer);
    panel.append(header,chat);
    document.body.append(panel);
    document.addEventListener('roster:context',refreshContext);
    document.addEventListener('roster:event-selected',refreshContext);
    question.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){
        event.preventDefault();
        if(!send.disabled)form.requestSubmit();
      }
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const text=question.value.trim();
      if(!text||!configured||controller)return;
      const selection=getSelection(),mode=helper;
      question.value='';helper=undefined;historyVersion++;
      const pending=new AbortController();controller=pending;send.disabled=true;
      status.textContent='Waiting for OpenRouter…';
      paintMessages(text);
      try{
        let markings;
        try{
          const draft=JSON.parse(localStorage.getItem(`ic-roster-lab.event-plan/${selection.account}/${selection.event_edition}`));
          if(draft?.decisions)markings=Object.fromEntries(Object.entries(draft.decisions).map(([key,decision])=>[key,decision?.marking]));
        }catch{/* Saved event selections are available on the server. */}
        const response=await fetch('/api/oracle/chat',{method:'POST',headers:{'Content-Type':'application/json'},
          signal:pending.signal,body:JSON.stringify({account_id:selection.account,team:selection.team,
            formation_instance_id:selection.formation_instance_id,choices:selection.choices,message:text,
            event_id:selection.event_id,pick_markings:markings,helper:mode,context_hints:[...contextHints],spoilers:getSpoilersPreference()})});
        if(!response.ok){
          const error=await response.json().catch(()=>null);
          throw Error(error?.error??'Oracle could not start the response.');
        }
        if(!response.headers.get('content-type')?.includes('application/x-ndjson'))
          throw Error('Restart the dashboard server to enable streaming.');
        if(controller!==pending)return;
        const reply=make('div','oracle-message assistant'),answer=make('p','oracle-answer'),reader=response.body.getReader();
        reply.append(make('span','speaker','DM Oracle'),answer);
        messages.append(reply);
        const decoder=new TextDecoder();
        let buffer='',result='',complete=false,incomplete=false;
        while(!complete){
          const chunk=await reader.read();
          if(chunk.done)break;
          buffer+=decoder.decode(chunk.value,{stream:true});
          let newline;
          while((newline=buffer.indexOf('\n'))>=0){
            const update=JSON.parse(buffer.slice(0,newline));
            buffer=buffer.slice(newline+1);
            if(update.error)throw Error(update.error);
            if(update.text){
              const follow=followLatest();
              result+=update.text;
              answer.textContent=result;
              if(follow)messages.scrollTop=messages.scrollHeight;
              status.textContent='Responding…';
            }
            if(update.done){complete=true;incomplete=update.incomplete;break;}
          }
        }
        if(controller!==pending)return;
        if(!complete||!result.trim())throw Error('The reply was interrupted. Try sending your question again.');
        history.push({role:'user',text},{role:'assistant',text:result});
        history=history.slice(-120);
        status.textContent=incomplete?'Reply reached the length limit.':'';
        const follow=followLatest();
        answer.replaceWith(renderMarkdown(result));
        if(follow)messages.scrollTop=messages.scrollHeight;
      }catch(error){
        if(controller===pending){
          pending.abort();status.textContent=error.message;
          if(!question.value){question.value=text;helper=mode;}
        }
      }finally{
        if(controller===pending){controller=null;send.disabled=false;}
      }
    });
    refreshContext();
  }
  if(FEATURE_STATE.eventJournalPaused){
    journal.append(make('p','notice','The journal editor is paused. Saved records are preserved.'));
    return;
  }
  journalPanel.addEventListener('toggle',()=>{if(journalPanel.open)loadEvents();});
  let journalAccount=account();
  document.addEventListener('roster:context',()=>{
    if(journalAccount===account())return;
    journalAccount=account();loadEvents();
  });
  const journalHeader=make('div','event-toolbar'),eventSelect=make('select'),newEvent=make('button','','New event'),exportButton=make('button','','Export');eventSelect.setAttribute('aria-label','Saved event');journalHeader.append(eventSelect,newEvent,exportButton);journal.append(make('p','notice','Plan → choose → unlock tiers → compare → learn. Saved to this signed-in account’s cloud journal.'),journalHeader);
  const eventForm=make('form','event-form'),inputs={};const labels={name:'Event name',status:'Stage',selections:'Champion selections & reasons',expectations:'Expected benefits & assumptions',tier_targets:'Target tiers & attempt plan',results:'Actual tiers & results',lessons:'Expected vs actual · lessons for next event'};
  for(const field of Object.keys(labels)){const label=make('label','',labels[field]);const input=field==='status'?make('select'):field==='name'?make('input'):make('textarea');input.name=field;input.setAttribute('aria-label',labels[field]);if(field==='status'){for(const [value,name] of [['planning','Planning'],['active','In progress'],['reviewed','Reviewed']]){const option=make('option','',name);option.value=value;input.append(option);}}else{input.maxLength=field==='name'?120:6000;if(field!=='name')input.rows=3;}inputs[field]=input;label.append(input);eventForm.append(label);}
  const builder=make('fieldset','event-builder');builder.append(make('legend','','Build your event roster'),make('p','notice','Compare event candidates with this account’s entire imported roster. Add only champions available in the event; this search is your catalog, not an eligibility list.'));
  const limitLabel=make('label','','Planned selection limit (optional)'),limitInput=make('input');limitInput.type='number';limitInput.min='1';limitInput.max='20';limitInput.setAttribute('aria-label','Planned selection limit');limitLabel.append(limitInput);builder.append(limitLabel);
  const candidateSearch=make('input');candidateSearch.type='search';candidateSearch.placeholder='Find a champion to compare…';candidateSearch.setAttribute('aria-label','Find event candidate');const searchResults=make('div','candidate-search-results'),candidateCards=make('div','event-candidates'),pickSummary=make('p','oracle-status'),compareCandidates=make('button','','Review candidates with Oracle');compareCandidates.type='button';compareCandidates.hidden=FEATURE_STATE.oraclePaused;builder.append(candidateSearch,searchResults,pickSummary,candidateCards,compareCandidates);eventForm.insertBefore(builder,eventForm.children[2]);
  let candidateIds=new Set(),championIds=new Set();
  const fromNotes=make('button','','Add candidates from numbered notes');fromNotes.type='button';builder.insertBefore(fromNotes,candidateSearch);fromNotes.addEventListener('click',()=>{const names=inputs.selections.value.split('\n').filter(line=>/^\s*\d+[.)]\s+/.test(line)).map(line=>line.replace(/^\s*\d+[.)]\s+/,'').trim().toLowerCase());const matches=compareRows().filter(c=>names.includes(c.name.toLowerCase()));if(!matches.length){eventStatus.textContent='No exact champion names found in numbered notes. Search the catalog to add candidates.';return;}matches.forEach(c=>candidateIds.add(c.id));changed();paintCandidates();});
  function changed(){dirty=true;eventStatus.textContent='Unsaved changes';}
  function compareRows(){return championComparison(data,account());}
  function candidateDetail(row){return `${row.owned===true?'Owned':row.owned===false?'Unlock prospect':'Ownership unknown'} · avg iLvl ${row.average_item_level??'—'} · Legendary ${row.legendary_slots??'—'}/6${row.default_teams.length?' · '+row.default_teams.join(', '):' · no default named-team use recorded'}${row.candidate_teams.length?' · alternate in '+row.candidate_teams.join(', '):''}`;}
  function paintCandidates(){
    candidateCards.replaceChildren();pickSummary.textContent=`${championIds.size}${limitInput.value?'/'+limitInput.value:''} planned picks · ${candidateIds.size} candidates`;
    for(const row of compareRows().filter(c=>candidateIds.has(c.id))){const card=make('div','event-candidate');card.append(make('div','candidate-name',row.name),make('p','',candidateDetail(row)));const actions=make('div');const choose=make('button','',championIds.has(row.id)?'Selected':'Choose'),remove=make('button','quiet','Remove');choose.type=remove.type='button';choose.setAttribute('aria-label',`${championIds.has(row.id)?'Unselect':'Select'} ${row.name}`);choose.setAttribute('aria-pressed',String(championIds.has(row.id)));choose.addEventListener('click',()=>{if(championIds.has(row.id))championIds.delete(row.id);else{if(limitInput.value&&championIds.size>=Number(limitInput.value)){eventStatus.textContent='Your planned selection limit is reached. Unselect a champion or adjust the limit.';return;}championIds.add(row.id);}changed();paintCandidates();});remove.setAttribute('aria-label','Remove candidate '+row.name);remove.addEventListener('click',()=>{candidateIds.delete(row.id);championIds.delete(row.id);changed();paintCandidates();paintSearch();});actions.append(choose,remove);card.append(actions);candidateCards.append(card);}
  }
  function paintSearch(){searchResults.replaceChildren();const term=candidateSearch.value.trim().toLowerCase();if(!term)return;const rows=compareRows().filter(c=>!candidateIds.has(c.id)&&c.name.toLowerCase().includes(term)).slice(0,8);for(const row of rows){const add=make('button','',`${row.name} · ${row.owned===true?'owned':row.owned===false?'not owned':'unknown'}`);add.type='button';add.setAttribute('aria-label','Add candidate '+row.name);add.addEventListener('click',()=>{candidateIds.add(row.id);candidateSearch.value='';changed();paintCandidates();paintSearch();});searchResults.append(add);}if(!rows.length)searchResults.append(make('p','notice','No matching catalog entry. Use the notes for a preview champion not yet in your imported catalog.'));}
  candidateSearch.addEventListener('input',paintSearch);limitInput.addEventListener('input',()=>{changed();paintCandidates();});
  compareCandidates.addEventListener('click',()=>{
    openOracle();
    question.value=`Compare the saved candidates for ${inputs.name.value.trim()||'this event'} against my roster.`;
    question.focus();
  });
  const spoilerEventLabel=make('label','toggle'),spoilerEvent=make('input');spoilerEvent.type='checkbox';spoilerEventLabel.append(spoilerEvent,document.createTextNode('This event record contains spoilers'));inputs.contains_spoilers=spoilerEvent;eventForm.append(spoilerEventLabel);
  const eventStatus=make('p','oracle-status'),save=make('button','','Save event'),revisions=make('details','event-revisions');save.type='submit';eventForm.append(save,eventStatus);journal.append(eventForm,revisions);
  let draftAccount=null;
  function readDraft(){return {...Object.fromEntries(Object.keys(labels).map(k=>[k,inputs[k].value])),contains_spoilers:inputs.contains_spoilers.checked,candidate_ids:[...candidateIds],champion_ids:[...championIds],selection_limit:limitInput.value?Number(limitInput.value):null};}
  function fill(event=null){currentEvent=event;draftAccount=account();for(const k of Object.keys(labels))inputs[k].value=event?.[k]??(k==='status'?'planning':'');inputs.contains_spoilers.checked=event?.contains_spoilers??false;candidateIds=new Set(event?.candidate_ids??[]);championIds=new Set(event?.champion_ids??[]);limitInput.value=event?.selection_limit??'';candidateSearch.value='';paintCandidates();paintSearch();dirty=false;eventStatus.textContent=event?`Saved revision ${event.revision} · ${new Date(event.updated_at).toLocaleString()}`:'New event · not saved';revisions.replaceChildren(make('summary','','Previous saved revisions'));for(const h of [...(event?.history??[])].reverse()){const section=make('section');section.append(make('h2','',`Revision ${h.revision} · ${h.status}`),make('p','',`Expected: ${h.expectations||'Not recorded'}`),make('p','',`Target tiers: ${h.tier_targets||'Not recorded'}`),make('p','',`Results: ${h.results||'Not recorded'}`),make('p','',`Lessons: ${h.lessons||'Not recorded'}`));revisions.append(section);}}
  eventForm.addEventListener('input',()=>{dirty=true;eventStatus.textContent='Unsaved changes';});
  function options(){eventSelect.replaceChildren(make('option','','New event'));eventSelect.options[0].value='';for(const e of events){const option=make('option','',e.name+' · '+e.status);option.value=e.id;eventSelect.append(option);}eventSelect.value=currentEvent?.id??'';}
  async function loadEvents(){const id=account();if(dirty&&draftAccount===id)return;save.disabled=true;try{const result=await request('/api/events?account_id='+encodeURIComponent(id));if(id!==account())return;events=result.events;fill();options();}catch(error){if(id===account()){events=[];fill();options();eventStatus.textContent=error.message;}}finally{if(id===account())save.disabled=false;}}
  eventSelect.addEventListener('change',()=>fill(events.find(e=>e.id===eventSelect.value)??null));newEvent.addEventListener('click',()=>{eventSelect.value='';fill();});
  async function saveEvent(){const id=account();if(draftAccount!==id)return false;save.disabled=true;eventStatus.textContent='Saving…';try{const result=await request('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:id,id:currentEvent?.id??null,revision:currentEvent?.revision??null,event:readDraft()})});if(id!==account())return false;events=[...events.filter(e=>e.id!==result.event.id),result.event];fill(result.event);options();return true;}catch(error){if(id===account())eventStatus.textContent=error.message;return false;}finally{if(id===account())save.disabled=false;}}
  eventForm.addEventListener('submit',async event=>{event.preventDefault();await saveEvent();});
  exportButton.addEventListener('click',()=>{const blob=new Blob([JSON.stringify({schema_version:1,account_id:account(),events},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),link=make('a');link.href=url;link.download='ic-roster-lab-event-journal.json';link.click();URL.revokeObjectURL(url);});

}
