export function mountPublicSetup({getAccount,onTheme,onUpdated}){
  const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
  const gear=document.querySelector('#header-settings');
  const menu=make('div','settings-dropdown'),settingsChoice=make('button','','Settings & connections'),creditsChoice=make('button','','Credits & licenses');
  menu.id='header-settings-menu';menu.setAttribute('popover','auto');menu.setAttribute('aria-label','Settings options');
  settingsChoice.type=creditsChoice.type='button';menu.append(settingsChoice,creditsChoice);document.body.append(menu);
  gear.setAttribute('aria-expanded','false');gear.setAttribute('aria-controls',menu.id);
  menu.addEventListener('toggle',()=>gear.setAttribute('aria-expanded',String(menu.matches(':popover-open'))));
  const settings=make('dialog','settings-dialog'),header=make('header','settings-dialog-header'),close=make('button','','×'),frame=make('iframe','settings-frame');
  settings.setAttribute('aria-label','Settings');frame.title='Roster Lab settings';
  close.type='button';close.setAttribute('aria-label','Close settings');
  header.append(make('h2','','Settings'),close);settings.append(header,frame);document.body.append(settings);
  const nudge=make('span','setup-nudge','Setup here! ↑');nudge.hidden=true;gear.parentElement.append(nudge);
  async function request(url,body){const r=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined),value=await r.json();if(!r.ok)throw Error(value.error??'Could not load setup.');return value;}
  function openSettings(){menu.hidePopover();frame.src='/settings?'+new URLSearchParams({embedded:'1',account:getAccount()??''});if(!settings.open)settings.showModal();}
  close.addEventListener('click',()=>settings.close());
  settings.addEventListener('close',()=>{frame.src='about:blank';gear.focus();void refreshHint();});
  settings.addEventListener('click',e=>{if(e.target===settings)settings.close();});
  gear.addEventListener('click',()=>{
    if(menu.matches(':popover-open')){menu.hidePopover();return;}
    const rect=gear.getBoundingClientRect();menu.style.top=`${rect.bottom+6}px`;menu.style.left=`${Math.max(8,Math.min(rect.right-220,innerWidth-228))}px`;menu.showPopover();settingsChoice.focus();
  });
  settingsChoice.addEventListener('click',openSettings);
  creditsChoice.addEventListener('click',()=>{menu.hidePopover();document.dispatchEvent(new CustomEvent('roster:open-credits'));});
  document.addEventListener('click',e=>{const link=e.target.closest('a[href]');if(link&&new URL(link.href).pathname==='/settings'){e.preventDefault();openSettings();}});
  window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
    if(e.data?.type==='settings-theme')onTheme(e.data.theme);
    if(e.data?.type==='settings-saved'){onUpdated();void refreshHint();}
    if(e.data?.type==='settings-events')document.dispatchEvent(new CustomEvent('roster:events-updated',{detail:e.data.events}));
  });
  async function refreshHint(){try{const state=await request('/api/local/setup');nudge.hidden=!state.show_setup_hint;}catch{}}
  async function start(){
    if(location.protocol==='file:')return;
    let state;try{state=await request('/api/local/setup');}catch{return;}
    nudge.hidden=!state.show_setup_hint;if(!state.first_run)return;
    const welcome=make('dialog','welcome-dialog'),title=make('h2','','Welcome to IC Roster Lab'),description=make('p','','Explore the demo, or connect your own Steam and Epic accounts. Your account data stays in this installation.'),actions=make('div','welcome-actions'),demo=make('button','','Try demo'),setup=make('button','','Set up my accounts'),status=make('p','');
    welcome.setAttribute('aria-label','Welcome to IC Roster Lab');demo.type=setup.type='button';status.setAttribute('role','status');
    async function choose(mode){demo.disabled=setup.disabled=true;try{await request('/api/local/setup',{mode});welcome.close();welcome.remove();if(mode==='demo'){nudge.hidden=false;gear.focus();}else openSettings();}catch(e){status.textContent=e.message;demo.disabled=setup.disabled=false;}}
    demo.addEventListener('click',()=>void choose('demo'));setup.addEventListener('click',()=>void choose('setup'));
    welcome.addEventListener('cancel',e=>{e.preventDefault();void choose('demo');});
    actions.append(demo,setup);welcome.append(title,description,actions,status);document.body.append(welcome);welcome.showModal();
  }
  return {start,openSettings};
}
