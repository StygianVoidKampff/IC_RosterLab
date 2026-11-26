let running=false;
async function run(){
  if(running)return;running=true;
  try{
    const {job}=await chrome.runtime.sendMessage({action:'job'});if(!job||job.completed)return;
    const start=Date.now();let before='',submitted=job.submitted,stable='',stableAt=0;
    while(Date.now()-start<120000){
      if(/\/sorry\//.test(location.pathname)){await chrome.runtime.sendMessage({action:'error',error:'Google needs your attention in its browser tab. Complete its check there, then ask again.'});return;}
      if(!submitted){
        const input=ICGoogleDom.input();
        if(input){
          if(input.maxLength>0&&job.prompt.length>input.maxLength)throw Error('The account prompt exceeds Google’s current input limit.');
          before=ICGoogleDom.extract()?.text??'';
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,job.prompt);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
          await new Promise(r=>setTimeout(r,250));
          const buttons=[...document.querySelectorAll('button,[role="button"]')].filter(e=>/^Send$|^Submit$/i.test(e.getAttribute('aria-label')??e.textContent.trim())&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled&&e.getClientRects().length);
          if(buttons.length){submitted=true;await chrome.runtime.sendMessage({action:'submitted'});buttons.at(-1).click();}
        }
      }else{
        const expand=[...document.querySelectorAll('button,[role="button"]')].find(e=>/Show more AI Overview/i.test(e.getAttribute('aria-label')??''));if(expand)expand.click();
        const result=ICGoogleDom.extract();
        if(result&&result.text!==before){
          if(result.text!==stable){stable=result.text;stableAt=Date.now();}
          const busy=document.querySelector('[role="progressbar"],[aria-label="Generating"],button[aria-label="Stop"]');
          if(!busy&&Date.now()-stableAt>3500){await chrome.runtime.sendMessage({action:'result',...result});return;}
        }
      }
      await new Promise(r=>setTimeout(r,500));
    }
    throw Error('Google did not return a readable AI answer within two minutes. Open its tab to check the result; no paid fallback was used.');
  }catch(error){await chrome.runtime.sendMessage({action:'error',error:error.message}).catch(()=>{});}finally{running=false;}
}
chrome.runtime.onMessage.addListener(m=>{if(m.action==='run')run();});run();
