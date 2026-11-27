export const CHEST_CODE_SOURCE='https://incendar.com/idlechampions_codes.php';
export const CODE_STATUS={pending:'Ready',in_flight:'Redeeming',redeemed:'Redeemed',already_redeemed:'Already redeemed',expired:'Expired',invalid:'Invalid',unavailable:'Unavailable',failed:'Failed',unknown:'Outcome unknown'};
export const RETRYABLE_CODES=new Set(['failed','unknown','unavailable']);
export function normalizeChestCode(value){
  if(typeof value!=='string')return null;
  const code=value.trim().toUpperCase().replace(/-/g,'');
  return /^(?:[A-Z0-9*!@#$%^&]{12}|[A-Z0-9*!@#$%^&]{16})$/.test(code)?code:null;
}
const decode=text=>text.replace(/&amp;/gi,'&').replace(/&nbsp;/gi,' ').replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,hex,decimal)=>String.fromCodePoint(Math.min(0x10ffff,parseInt(hex??decimal,hex?16:10))));
export function extractChestCodes(text){
  if(typeof text!=='string')return [];
  const clean=decode(text.slice(0,200000).replace(/https?:\/\/[^\s<>"']+/gi,' ').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,' ').replace(/<[^>]*>/g,' '));
  const found=[];
  for(const match of clean.matchAll(/(?<![A-Za-z0-9*!@#$%^&-])(?:[A-Za-z0-9*!@#$%^&]-?){12}(?:(?:[A-Za-z0-9*!@#$%^&]-?){4})?(?![A-Za-z0-9*!@#$%^&-])/g)){
    const raw=match[0],code=normalizeChestCode(raw);
    if(code&&(raw===raw.toUpperCase()||/[-0-9*!@#$%^&]/.test(raw)||clean.trim()===raw))found.push(code);
  }
  return [...new Set(found)].slice(0,100);
}
export function parsePublicChestCodes(html){
  const result=new Map();
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1]);
    if(cells.length<4)continue;
    const input=cells[1].match(/<input\b[^>]*class\s*=\s*['"][^'"]*\bcode-box\b[^'"]*['"][^>]*>/i)?.[0];
    const value=input?.match(/\bvalue\s*=\s*(['"])(.*?)\1/i)?.[2],code=normalizeChestCode(value?decode(value):'');
    if(!code)continue;
    const plain=value=>decode(value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()).slice(0,300);
    result.set(code,{code,reported_date:plain(cells[0]),advertised_reward:plain(cells[3]),source:'incendar'});
  }
  return [...result.values()].slice(0,500);
}
