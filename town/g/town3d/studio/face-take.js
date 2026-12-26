// v1–3: existing body, microphone and equipment. v4–6 append one byte
// per 30 Hz tick (two padding bytes). Offsets in the body never move.
import {takeStride} from './equipment.js';
export const shortFrames=1860, faceFrames=8910;
export const frameCount=song=>song==='long'?faceFrames-shortFrames:shortFrames;
const tail=2228;
function bytes(data){
  return new Uint8Array(data.buffer,data.byteOffset+data.byteLength-tail*4,faceFrames);
}
export function withFaces(body,short,long){
  if(!short&&!long)return body;
  const out=new Float32Array(Math.max(8911,body.length)+tail);
  out.set(body);out[0]=(body[0]||1)+3;
  const f=bytes(out);
  if(short)f.set(short);
  if(long)f.set(long,shortFrames);
  return out;
}
export function readTake(data){
  if(!data)return;
  if(data.length===1&&data[0]===0)return {body:data,version:1,faces:null};
  const tagged=data[0]>3,version=data[0]-(tagged?3:0);
  const end=data.length-(tagged?tail:0);
  if(![1,2,3].includes(version)||end<8911||(end-8911)%takeStride(version))return;
  return {version,body:tagged?data.subarray(0,end):data,faces:tagged?bytes(data):null};
}
