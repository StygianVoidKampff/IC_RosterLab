import jpeg from 'jpeg-js';
import signatures from './portrait-signatures.json' with {type:'json'};

const doc='https://docs.google.com/document/d/1R_exQd-hmfyY8nD0-DGeQtMZ9MqfowIPQKx_rR8u0jM/export?format=html';
const cacheKey='tyredack-overall/v1';
const bands=[
  ['S',247,131,120],['A+',255,190,123],['A-',255,221,138],
  ['B+',252,255,124],['B-',185,255,137],['C+',134,251,124],
  ['C-',134,251,254],['D',124,191,255],['F',126,129,246]
];

// 256 relative brightness comparisons per portrait. No artwork or tier is stored here.
export function fingerprint({width,data},row,col){
  const cells=new Float32Array(17*16);
  for(let y=0;y<80;y++)for(let x=0;x<85;x++){
    const k=4*((row*91.6+y+6|0)*width+(125+col*91.25+x+3|0));
    cells[Math.floor(y/5)*17+Math.floor(x/5)]+=data[k]+2*data[k+1]+data[k+2];
  }
  const bits=Buffer.alloc(32);
  for(let i=0;i<256;i++){
    const j=i+Math.floor(i/16);
    if(cells[j]>cells[j+1])bits[i>>3]|=1<<(i%8);
  }
  return bits;
}

const templates=Object.entries(signatures).map(([id,key])=>[id,Buffer.from(key,'base64')]);
const popcount=Array.from({length:256},(_,i)=>i.toString(2).replaceAll('0','').length);
function identify(bits){
  let best=257,next=257,id;
  for(const [key,template] of templates){
    let distance=0;
    for(let i=0;i<32;i++)distance+=popcount[bits[i]^template[i]];
    if(distance<best){next=best;best=distance;id=key;}
    else if(distance<next)next=distance;
  }
  return best<=32&&next-best>=24?id:null;
}

export function readOverall(image){
  const {width,height,data}=image,rows=Math.round(height/91.6);
  if(width!==1140||rows<9||rows>40||Math.abs(height-rows*91.6)>5)throw Error('Unexpected tier grid');
  let band=-1;
  const ranks={};
  for(let row=0;row<rows;row++){
    const k=(Math.floor((row+.5)*91.6)*width+14)*4;
    const matches=bands.map(([,r,g,b],index)=>({index,d:Math.hypot(r-data[k],g-data[k+1],b-data[k+2])})).sort((a,b)=>a.d-b.d);
    const {index,d}=matches[0];
    if(d>20||index<band||index>band+1)throw Error('Unrecognized tier color or order');
    band=index;
    for(let col=0;col<11;col++){
      const id=identify(fingerprint(image,row,col));
      if(!id)continue;
      if(ranks[id])throw Error('Ambiguous duplicate champion');
      ranks[id]=bands[band][0];
    }
  }
  if(band!==bands.length-1||Object.keys(ranks).length<templates.length*.95)throw Error('Incomplete overall chart');
  return ranks;
}

async function download(fetchPublic){
  const response=await fetchPublic(doc,{signal:AbortSignal.timeout(12000)});
  if(!response.ok||!response.body)throw Error('Chart unavailable');
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>8_000_000)throw Error('Unexpected document size');
    chunks.push(chunk);
  }
  const html=Buffer.concat(chunks).toString();
  const first=html.match(/<img\b[^>]*?\bsrc="data:image\/jpeg;base64,([A-Za-z0-9+/=]+)"/i);
  if(!first)throw Error('Missing overall chart');
  return readOverall(jpeg.decode(Buffer.from(first[1],'base64'),{maxResolutionInMP:5,maxMemoryUsageInMB:96,tolerantDecoding:false}));
}

const pending=new WeakMap();
export function loadRanks(bucket,{fetchPublic=fetch,now=Date.now,force=false}={}){
  if(pending.has(bucket))return pending.get(bucket);
  const work=(async()=>{
    const cached=await (await bucket.get(cacheKey))?.json();
    const checked=now();
    if(!force&&cached&&checked-cached.checked<(cached.stale?3600000:86400000))return cached;
    let result;
    try{
      const ranks=await download(fetchPublic);
      result={ranks,checked,syncedAt:new Date(checked).toISOString(),stale:false};
    }catch{
      result={ranks:cached?.ranks??{},syncedAt:cached?.syncedAt??null,checked,stale:true};
    }
    await bucket.put(cacheKey,JSON.stringify(result));
    return result;
  })().finally(()=>pending.delete(bucket));
  pending.set(bucket,work);
  return work;
}
