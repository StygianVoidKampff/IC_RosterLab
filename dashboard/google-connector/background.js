const appUrl=url=>{try{const u=new URL(url);return u.origin==='http://127.0.0.1:4176'&&u.pathname==='/';}catch{return false;}};
const googleUrl=url=>{try{const u=new URL(url);return u.origin==='https://www.google.com'&&['/search','/aimode'].includes(u.pathname);}catch{return false;}};
async function jobs(){return (await chrome.storage.session.get('jobs')).jobs??{};}
async function save(value){await chrome.storage.session.set({jobs:value});}
async function notify(job,message){try{await chrome.tabs.sendMessage(job.appTab,{channel:'ic-google-result',id:job.id,scope:job.scope,...message});}catch{}}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  (async()=>{
    const all=await jobs();
    if(appUrl(sender.url)){
      if(m.action==='hello')return {connected:true,version:'0.1.0'};
      if(m.action==='cancel'){for(const [key,job]of Object.entries(all))if(job.appTab===sender.tab.id&&job.id===m.id)delete all[key];await save(all);return {cancelled:true};}
      if(m.action!=='ask'||typeof m.id!=='string'||typeof m.scope!=='string'||typeof m.prompt!=='string'||!m.prompt.trim()||m.prompt.length>8100||typeof m.question!=='string')throw Error('Invalid or oversized Google request.');
      // One Google conversation per dashboard account/team scope, reused for follow-ups.
      const previous=Object.values(all).find(j=>j.appTab===sender.tab.id&&j.scope===m.scope);
      let tab=null;if(previous)try{const existing=await chrome.tabs.get(previous.googleTab);if(googleUrl(existing.url))tab=existing;}catch{}
      const job={id:m.id,scope:m.scope,appTab:sender.tab.id,question:m.question,prompt:previous&&tab?m.question:m.prompt,created:Date.now(),submitted:false};
      if(tab){job.googleTab=tab.id;all[String(tab.id)]=job;await save(all);await chrome.tabs.sendMessage(tab.id,{action:'run'});}
      else{
        // Long roster prompts are entered in Google's UI, not placed in a query URL.
        tab=await chrome.tabs.create({url:'https://www.google.com/aimode',active:true});job.googleTab=tab.id;all[String(tab.id)]=job;await save(all);
        try{await chrome.tabs.sendMessage(tab.id,{action:'run'});}catch{}
      }
      return {pending:true};
    }
    if(!googleUrl(sender.url))throw Error('Unsupported sender.');
    const job=all[String(sender.tab.id)];if(!job||Date.now()-job.created>180000)return {};
    if(m.action==='job')return {job};
    if(m.action==='submitted'){job.submitted=true;all[String(sender.tab.id)]=job;await save(all);return {};}
    if(m.action==='result'){
      if(!job.submitted||typeof m.text!=='string'||m.text.length<60||m.text.length>80000)throw Error('No valid Google AI answer.');
      const sources=Array.isArray(m.sources)?m.sources.filter(s=>typeof s.url==='string'&&/^https?:\/\//.test(s.url)).slice(0,30):[];
      job.completed=true;all[String(sender.tab.id)]=job;await save(all);
      await notify(job,{text:m.text,sources,source_type:'google_ai',google_url:sender.url,kind:m.kind,completed:true});return {};
    }
    if(m.action==='error'){await notify(job,{error:String(m.error??'Google did not produce an AI answer.').slice(0,500),google_url:sender.url});return {};}
    return {};
  })().then(reply,error=>reply({error:error.message}));return true;
});
