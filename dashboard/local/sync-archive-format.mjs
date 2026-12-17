// One regular sync.json member. Never extracts paths from an archive onto disk.
import {gzipSync,gunzipSync} from 'node:zlib';
const MEMBER='sync.json',BLOCK=512,MAX_BYTES=64*1024*1024;
function octal(header,offset,width,value){header.write(value.toString(8).padStart(width-1,'0')+'\0',offset,width,'ascii');}
export function packSyncArchive(value){
  const json=Buffer.from(JSON.stringify(value));
  if(json.length>MAX_BYTES-BLOCK*3)throw Error('Sync archive exceeds the supported size.');
  const header=Buffer.alloc(BLOCK);
  header.write(MEMBER);octal(header,100,8,0o600);octal(header,108,8,0);octal(header,116,8,0);octal(header,124,12,json.length);
  octal(header,136,12,Math.max(0,Math.floor(Date.parse(value.imported_at)/1000)||0));header.fill(32,148,156);header[156]=48;header.write('ustar\0',257);header.write('00',263);
  const checksum=header.reduce((sum,byte)=>sum+byte,0);header.write(checksum.toString(8).padStart(6,'0')+'\0 ',148,8,'ascii');
  return gzipSync(Buffer.concat([header,json,Buffer.alloc((BLOCK-json.length%BLOCK)%BLOCK+BLOCK*2)]));
}
export function unpackSyncArchive(bytes){
  const tar=gunzipSync(bytes,{maxOutputLength:MAX_BYTES});
  if(tar.length<BLOCK*3||tar.subarray(0,100).toString().replace(/\0.*$/s,'')!==MEMBER||tar[156]!==48)throw Error('Invalid sync tar archive.');
  const field=(offset,width)=>tar.subarray(offset,offset+width).toString('ascii').replace(/\0.*$/s,'').trim();
  const numeric=(offset,width)=>{const text=field(offset,width);if(!/^[0-7]+$/.test(text))throw Error('Invalid tar numeric field.');return parseInt(text,8);};
  const expected=numeric(148,8),size=numeric(124,12),header=Buffer.from(tar.subarray(0,BLOCK));header.fill(32,148,156);
  const end=BLOCK+Math.ceil(size/BLOCK)*BLOCK;
  if(header.reduce((sum,byte)=>sum+byte,0)!==expected||size>MAX_BYTES||tar.length!==end+BLOCK*2||tar.subarray(end).some(byte=>byte!==0))throw Error('Invalid sync tar checksum or length.');
  return JSON.parse(tar.subarray(BLOCK,BLOCK+size).toString('utf8'));
}
