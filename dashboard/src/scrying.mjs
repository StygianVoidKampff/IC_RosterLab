const natural=n=>Number.isSafeInteger(n)&&n>=0;
const id=r=>JSON.stringify([r.Session,r.Run]);

// Track the remaining pity counter, absorbing probability at full Epic.
export function forecast(missing,pity,golds){
  if(!natural(missing)||missing>6||!natural(pity)||pity<1||pity>10||!natural(golds))return null;
  const limit=missing?pity+10*(missing-1):0;
  let states=new Map([[missing*11+pity,1]]);
  for(let i=0;i<Math.min(golds,limit);i++){
    const next=new Map();
    const add=(k,p)=>next.set(k,(next.get(k)??0)+p);
    for(const [key,p] of states){
      const left=Math.floor(key/11),counter=key%11;
      if(!left){add(key,p);continue;}
      const hit=counter===1?1:0.12;
      add((left-1)*11+10,p*hit);
      if(counter>1)add(key-1,p*(1-hit));
    }
    states=next;
  }
  let expected=0,complete=0;
  for(const [key,p] of states){
    const left=Math.floor(key/11);
    expected+=(missing-left)*p;
    if(!left)complete+=p;
  }
  return {expected,complete,limit};
}

export function budget({missing,pity,free,owned,tokens,bounty,gems,yield25,price}){
  if(![free,owned,tokens,bounty,gems,yield25,price].every(natural)||!price||!yield25)return null;
  const available=tokens+bounty,projected=available+Math.floor(gems/500)*yield25/25;
  const packs=Math.floor(projected/price),result=forecast(missing,pity,free+owned+packs);
  if(!result)return null;
  const needed=Math.max(0,result.limit-free-owned);
  const extra=Math.max(0,Math.ceil((needed*price-available)*25/yield25)-Math.floor(gems/500))*500;
  return {...result,packs,needed,extra,projected};
}

// Zone samples are stronger evidence than the often empty formation at reset.
export function lineups(files){
  const slots=new Map(),counts=new Map();
  for(const {name,text} of files){
    if(name.endsWith('.formations.csv')){
      for(const line of text.split(/\r?\n/)){
        const match=line.match(/^(\d+),([\d/-]+)$/);
        if(match&&/\d/.test(match[2]))slots.set(match[1],match[2]);
      }
    }else if(name.endsWith('.log')){
      let key;
      for(const line of text.split(/\r?\n/)){
        if(line.startsWith('@')){
          const [version,session,run]=line.split(/\s+/);
          key=version==='@2'?JSON.stringify([session,Number(run)]):null;
        }else if(key){
          const [,kind,sample]=line.split(/\s+/,3);
          if(kind!=='Z')continue;
          const code=sample?.split(',')[8];
          if(!counts.has(key))counts.set(key,new Map());
          const group=counts.get(key);
          group.set(code,(group.get(code)??0)+1);
        }
      }
    }
  }
  return new Map([...counts].map(([k,group])=>{
    const [code]=[...group].filter(([c])=>slots.has(c)).sort((a,b)=>b[1]-a[1])[0]??[];
    return [k,slots.get(code)];
  }));
}

export function readSnapshot(data,files=[]){
  if(data?.version!==1||!Array.isArray(data.runs)||typeof data.generated!=='string')throw Error('Select a version 1 telemetry.json snapshot.');
  const teams=lineups(files),seen=new Set(),pairs=new Map();
  const source=new Map(data.runs.map(r=>[id(r),r]));
  for(const r of data.runs){
    if(r.throughRun!==r.Run+1)continue;
    const next=source.get(JSON.stringify([r.Session,r.throughRun]));
    if(!next||next.externalSpend||!natural(r.externalSpend)||![r,next].every(x=>Number.isSafeInteger(x.GemsThisRun)&&x.GemsThisRun<0&&natural(x.RunTimeMs)&&natural(x.RecoveryBeforeMs)&&x.RunTimeMs+x.RecoveryBeforeMs>0))continue;
    const total=r.GemsThisRun+next.GemsThisRun+r.externalSpend;
    if(total>=0&&total<Math.min(-r.GemsThisRun,-next.GemsThisRun)){
      const pair={total,ms:r.RunTimeMs+r.RecoveryBeforeMs+next.RunTimeMs+next.RecoveryBeforeMs};
      pairs.set(r,pair);pairs.set(next,pair);
    }
  }
  const runs=data.runs.map(r=>{
    if(!r||typeof r.Session!=='string'||!natural(r.Run)||typeof r.Timestamp!=='string'||!['SUCCESS','FAIL'].includes(r.Result)||!Array.isArray(r.events))throw Error('Invalid run record.');
    if(seen.has(id(r)))throw Error('Duplicate run in snapshot.');
    seen.add(id(r));
    const start=r.events.find(e=>e.kind==='RUN_START')??{};
    const ms=r.RunTimeMs+r.RecoveryBeforeMs,spend=r.externalSpend??0;
    const valid=natural(r.RunTimeMs)&&natural(r.RecoveryBeforeMs)&&ms>0&&Number.isSafeInteger(r.GemsThisRun)&&natural(spend)&&r.GemsThisRun+spend>=0&&!r.throughRun;
    const ids=r.metadata?.championIds,c=r.metadata?.configuration??{};
    const team=Array.isArray(ids)&&ids.length<=10&&ids.some(Boolean)&&ids.every(n=>n===null||(Number.isSafeInteger(n)&&n>0))
      ?ids.map(n=>n??'-').join('/'):teams.get(id(r))??'Unknown';
    const fingerprint=r.metadata?.configurationFingerprint;
    return {pair:pairs.get(r),session:r.Session,run:r.Run,time:r.Timestamp,failed:r.Result==='FAIL',
      gems:valid?r.GemsThisRun+spend:null,ms:valid?ms:0,team,
      fingerprint:typeof fingerprint==='string'&&/^[a-f0-9]{64}$/.test(fingerprint)?fingerprint:null,
      config:[c.resetZone??start.resetZone,c.stackZone??r.StackZone,c.waitMs??r.StackingRestartWaitMs,c.minZone??r.MinStackZone,c.target??r.TargetHaste,c.levelUpEnabled??start.levelUpEnabled,c.rngWaitingRoomEnabled??start.rngWaitingRoomEnabled].map(v=>v??'?').join(' / ')};
  }).sort((a,b)=>a.time.localeCompare(b.time));
  return {generated:data.generated,runs};
}

export function summary(runs){
  let ms=0,gems=0,failures=0,excluded=0;
  const pending=new Set();
  for(const r of runs){
    if(r.failed)failures++;
    if(r.pair){
      if(pending.delete(r.pair)){gems+=r.pair.total;ms+=r.pair.ms;}
      else pending.add(r.pair);
      continue;
    }
    if(r.gems===null){excluded++;continue;}
    gems+=r.gems;ms+=r.ms;
  }
  return {count:runs.length,failures,excluded:excluded+pending.size,gems,ms,rate:ms?gems*3600000/ms:null};
}

export function convertGems(amount,unit,yield25=4237,price=7500){
  if(![amount,yield25,price].every(Number.isSafeInteger)||amount<0||yield25<=0||price<=0)return null;
  const needed=unit==='Packs'?amount*price:amount;
  const chests=unit==='Gems'?Math.floor(amount/500):unit==='Gold chests'?amount:Math.ceil(needed*25/yield25);
  if(![needed*25,chests*yield25,chests*500].every(Number.isSafeInteger))return null;
  const tokens=Math.floor(chests*yield25/25),packs=Math.floor(tokens/price);
  return {chests,cost:chests*500,tokens,packs,feats:chests/25,rolls:chests*4/3,levels:packs*16.5,epics:packs*.16};
}
