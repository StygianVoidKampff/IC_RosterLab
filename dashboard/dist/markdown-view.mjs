import {lexer} from './vendor/marked.esm.js';

export function safeMarkdownLink(value){
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
const decode=value=>String(value??'').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(raw,entity)=>{if(entity[0]==='#'){const n=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):raw;}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0'}[entity.toLowerCase()]??raw;});

// Render parsed Markdown with an explicit DOM allowlist. Raw HTML is always text.
export function renderMarkdown(source,doc=document){
  const root=doc.createElement('div');root.className='markdown-body';
  const element=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  function inline(parent,tokens=[]){for(const t of tokens){
    if(['strong','em','del'].includes(t.type)){const e=element(t.type);inline(e,t.tokens);parent.append(e);}
    else if(t.type==='codespan')parent.append(element('code',decode(t.text)));
    else if(t.type==='br')parent.append(element('br'));
    else if(t.type==='link'){const href=safeMarkdownLink(decode(t.href));if(href){const a=element('a');a.setAttribute('href',href);a.setAttribute('target','_blank');a.setAttribute('rel','noopener noreferrer');inline(a,t.tokens);parent.append(a);}else inline(parent,t.tokens??[{type:'text',text:t.text}]);}
    else if(t.type==='image')parent.append(doc.createTextNode(decode(t.text??'Image')));
    else if(t.tokens)inline(parent,t.tokens);
    else parent.append(doc.createTextNode(decode(t.text??t.raw??'')));
  }}
  function blocks(parent,tokens){for(const t of tokens){
    if(t.type==='space')continue;
    if(t.type==='heading'){const h=element('h'+Math.min(4,Math.max(2,t.depth)));inline(h,t.tokens);parent.append(h);}
    else if(t.type==='paragraph'||t.type==='text'){const p=element('p');inline(p,t.tokens??[{type:'text',text:t.text}]);parent.append(p);}
    else if(t.type==='list'){const list=element(t.ordered?'ol':'ul');if(t.ordered&&t.start!==1)list.setAttribute('start',String(t.start));for(const item of t.items){const li=element('li');if(item.task)li.append(doc.createTextNode(item.checked?'☑ ':'☐ '));blocks(li,item.tokens);list.append(li);}parent.append(list);}
    else if(t.type==='blockquote'){const quote=element('blockquote');blocks(quote,t.tokens);parent.append(quote);}
    else if(t.type==='code'){const pre=element('pre');pre.append(element('code',t.text));parent.append(pre);}
    else if(t.type==='hr')parent.append(element('hr'));
    else if(t.type==='table'){const wrap=element('div');wrap.className='markdown-table';const table=element('table'),head=element('thead'),row=element('tr'),body=element('tbody');for(const cell of t.header){const th=element('th');inline(th,cell.tokens);row.append(th);}head.append(row);for(const cells of t.rows){const tr=element('tr');for(const cell of cells){const td=element('td');inline(td,cell.tokens);tr.append(td);}body.append(tr);}table.append(head,body);wrap.append(table);parent.append(wrap);}
    else parent.append(element('p',t.text??t.raw??''));
  }}
  blocks(root,lexer(String(source??'').slice(0,80000),{gfm:true}));return root;
}
