import {arms} from './gesture-data.js';
export const isSkip=k=>k===3||k===25;
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>x*x*(3-2*x);
// Two beats: hop on the supporting foot, land, transfer, then swap sides.
// Use the calibrated knee raise from the same rig instead of folding the heel back.
export function skipLegs(T,p,beat,c,steps,base=6*96*80){
  const u=beat%1,side=Math.floor(beat)%2;
  const high=base+80*(6+side*12),lift=smooth(clamp(Math.min(u/.46,(1-u)/.39)));
  const a=new T.Quaternion(),b=new T.Quaternion();
  for(const j of [0,12,13,14,15,16,17]){
    const i=j*4,free=j>=12&&(j<15?0:1)===side;
    const amount=free?(c.kneeLift??.92):1;
    a.fromArray(steps,base+i).slerp(b.fromArray(steps,high+i),amount*lift).normalize().toArray(p,i);
  }
  const air=clamp((u-.19)/.62);
  p[73]=steps[base+73]+(steps[high+73]-steps[base+73])*lift;
  p[74]=steps[base+74]+(steps[high+74]-steps[base+74])*lift;
  p[75]=c.step===25?.285*(1-Math.cos(Math.PI*beat)):0;
  p[76]=(c.hopCm??(c.step===25?10:8))*.01*4*air*(1-air);
}
export function skipArms(T,p,beat,power){
  const chest=new T.Quaternion().set(-.5,-.5,-.5,.5);
  for(let j=0;j<4;j++)chest.multiply(new T.Quaternion().fromArray(p,4*j));
  for(const i of [0,1]){
    const frame=chest.clone().multiply(new T.Quaternion().fromArray(arms[i].shoulder));
    const axis=new T.Vector3(1,0,0).applyQuaternion(frame.invert());
    const swing=(i?1:-1)*Math.sin(Math.PI*beat)*power;
    const k=24+12*i;
    new T.Quaternion().setFromAxisAngle(axis,.56-.78*swing).multiply(new T.Quaternion().fromArray(p,k)).normalize().toArray(p,k);
  }
}
const prepared=new WeakSet();
// Built-in phrases 41/46 use the normal skip. Phrase 2 supplies the
// same knee keys as step 6, without loading the editor's motion bank in town.
export function prepareSkips(T,revue){
  if(prepared.has(revue)||revue.length!==489420)return;
  prepared.add(revue);
  for(const k of [41,46]){
    for(let i=0;i<96;i++){
      const at=17820+(96*k+i)*80;
      const p=revue.subarray(at,at+80),x=p[75];
      skipLegs(T,p,i/12,{step:3},revue,17820+2*96*80);
      p[75]=x;
    }
  }
}
