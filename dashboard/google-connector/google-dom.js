// Shared, read-only answer extraction. Never label ordinary search results as AI output.
globalThis.ICGoogleDom={
  answerRoot(doc=document){
    const headings=[...doc.querySelectorAll('h1,h2,h3,[role="heading"]')];
    const overview=headings.find(e=>/^AI Overview$/i.test(e.textContent.trim()));
    if(overview)return {root:overview.closest('[data-scope-id="turn"]'),kind:'AI Overview'};
    const replies=headings.filter(e=>/^AI Mode reply for /i.test(e.textContent.trim()));
    const last=replies.at(-1);if(last)return {root:last.closest('[data-scope-id="turn"]')??last.parentElement,kind:'AI Mode'};
    return null;
  },
  extract(doc=document){
    const found=this.answerRoot(doc);if(!found?.root)return null;
    const root=found.root;
    const clone=root.cloneNode(true);for(const e of clone.querySelectorAll('script,style,button,[role="button"],textarea,nav,form'))e.remove();
    const text=(clone.innerText??clone.textContent??'').trim();if(text.length<60)return null;
    const sources=[...root.querySelectorAll('a[href]')].map(a=>({title:a.innerText?.trim()||a.textContent?.trim()||a.href,url:a.href})).filter(s=>/^https?:\/\//.test(s.url));
    return {text,sources:[...new Map(sources.map(s=>[s.url,s])).values()],kind:found.kind};
  },
  input(doc=document){return [...doc.querySelectorAll('textarea')].find(e=>/Ask anything|Ask a follow.up/i.test((e.getAttribute('aria-label')??'')+' '+(e.getAttribute('placeholder')??''))&&!e.disabled);}
};
