import test from 'node:test';
import assert from 'node:assert/strict';
import {loadRanks,readOverall} from './local/tyredack.mjs';
import signatures from './local/portrait-signatures.json' with {type:'json'};

test('A new chart reads rank from the row rather than baking it into a champion ID',()=>{
  // Synthetic monochrome gradients with the same horizontal comparison bits. No artwork.
  const width=1140,height=1832,data=Buffer.alloc(width*height*4);
  const colors=['f78378','ffbe7b','ffdd8a','fcff7c','b9ff89','86fb7c','86fbfe','7cbfff','7e81f6'];
  for(let i=0;i<20;i++){
    const band=[0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,5,6,6,7,8][i];
    Buffer.from(colors[band],'hex').copy(data,4*(Math.floor((i+.5)*91.6)*width+14));
  }
  function draw(signature,index){
    const bits=Buffer.from(signature,'base64'),row=Math.floor(index/11),col=index%11;
    for(let j=0;j<16;j++){
      let v=128;
      for(let i=0;i<17;i++){
        const n=j*16+i;
        for(let y=0;y<5;y++){
          const k=4*((row*91.6+j*5+y+6|0)*width+(125+col*91.25+i*5+3|0));
          data.fill(v,k,k+20);
        }
        v+=bits[n>>3]&(1<<(n%8))?-4:4;
      }
    }
  }
  const entries=Object.entries(signatures);
  entries.forEach(([,s],i)=>draw(s,i));
  const chart={width,height,data};
  const first=readOverall(chart);
  assert.equal(first[entries[0][0]],'S');
  draw(entries[0][1],11);
  assert.throws(()=>readOverall(chart),/duplicate/);
  draw(entries[11][1],0);
  assert.equal(readOverall(chart)[entries[0][0]],'A+');
  assert.throws(()=>readOverall({...chart,width:1200}),/grid/);
});

test('Daily cache, manual refresh and fallback keep the last good ranking without repeated downloads',async()=>{
  let calls=0,stored={checked:123,syncedAt:'example',ranks:{42:'B+'},stale:false};
  const bucket={get:async()=>({json:async()=>stored}),put:async(_,value)=>{stored=JSON.parse(value);}};
  const options={now:()=>124,fetchPublic:async()=>{calls++;return new Response('no image');}};
  assert.equal((await loadRanks(bucket,options)).stale,false);
  assert.equal(calls,0);
  const result=await loadRanks(bucket,{...options,force:true});
  assert.equal(result.stale,true);
  assert.equal(result.ranks[42],'B+');
  assert.equal(result.syncedAt,'example');
  await loadRanks(bucket,options);
  assert.equal(calls,1);
});
