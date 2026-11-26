// Only the local dashboard can initiate jobs. The settings/credentials page is excluded.
if(location.origin==='http://127.0.0.1:4176'&&location.pathname==='/'){
  window.addEventListener('message',async event=>{
    if(event.source!==window||event.origin!==location.origin||event.data?.channel!=='ic-google-request')return;
    const m=event.data;if(!['hello','ask','cancel'].includes(m.action)||typeof m.id!=='string')return;
    try{const result=await chrome.runtime.sendMessage({action:m.action,id:m.id,prompt:m.prompt,question:m.question,scope:m.scope});window.postMessage({channel:'ic-google-response',id:m.id,...result},location.origin);}catch{window.postMessage({channel:'ic-google-response',id:m.id,error:'The Google connector disconnected. Reload the app in this browser.'},location.origin);}
  });
  chrome.runtime.onMessage.addListener(m=>{if(m.channel==='ic-google-result')window.postMessage({...m,channel:'ic-google-response'},location.origin);});
}
