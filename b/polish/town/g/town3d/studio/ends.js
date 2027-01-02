import {cycleSeconds,motionClock} from './pace.js';
import {combine} from './parts.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(x,key)=>key.style==='sharp'?clamp(x):clamp(x)**2*(3-2*clamp(x));
const rad=Math.PI/180,short=a=>Math.atan2(Math.sin(a),Math.cos(a));
const mix=(a,b,k)=>a+short(b-a)*k;
export function travelWindow(v){
  const entry=v.ends?.entry,exit=v.ends?.exit;
  const total=v.period||v.length;
  const delay=Math.min(total-.001,entry?.hold||0);
  const turn=exit?.after&&exit.yaw!=null?exit.fade??.24:0;
  const hold=Math.max(v.hold||0,(exit?.hold||0)+turn);
  const duration=Math.max(.001,total-delay-hold);
  return {delay,duration,arrival:delay+duration};
}
export function edgeWindow(v,slot){
  const e=v.ends?.[slot]||{},n=v.length;
  const peak=slot==='peak',end=slot==='exit';
  const spare=Math.max(0,n-(v.ends?.entry?.hold||0)-(v.ends?.exit?.hold||0));
  const limit=v.jump?Math.min(spare/2,cycleSeconds(v)*.4):spare/2;
  const hold=e.hold||0,fade=Math.min(e.fade??.24,limit);
  const at=peak?(v.ends?.entry?.hold||0)+cycleSeconds(v)/2+hold/2:end?n:0;
  return {at,hold,fade};
}
// Reserve a short connection to the surrounding choreography inside this
// band. Opening and final song frames remain fully posed.
export function posePad(v,slot,duration){
  if(slot==='peak'||!v.ends?.[slot]?.p||slot==='entry'&&v.at===0||
      slot==='exit'&&v.at+v.length>=duration-.00001)return 0;
  const {fade}=edgeWindow(v,slot);
  return Math.min(.18,fade*.5,v.length*.13);
}
function edgeAmount(v,slot,x,key,pad=0){
  const w=edgeWindow(v,slot);
  let d=slot==='exit'?v.length-x:x;
  if(pad){
    // The connector reads this pose as its endpoint, including at the seam.
    if(d<pad)return 1;
    d-=pad;w.fade-=pad;
  }
  if(slot==='peak'){
    const clock=motionClock(v,x);
    d=Math.abs(clock.unit-.5)*clock.period;
    w.hold=0;
  }
  return smooth(d<=w.hold+1e-7?1:1-(d-w.hold)/Math.max(.0001,w.fade),key);
}
// Use the band's own clock. Preserve travel, jump height and heading separately.
export function edgePose(out,v,t,blend,duration){
  if(!v.ends||t<v.at||t>v.at+v.length+.00001)return out;
  for(const slot of ['entry','exit','peak']){
    const key=v.ends[slot];if(!key)continue;
    if(key.poseId||!key.p||!key.ids?.length||slot==='peak'&&!v.jump)continue;
    const weight=edgeAmount(v,slot,t-v.at,key,posePad(v,slot,duration));
    if(!(weight>0))continue;
    const target=key.p.slice(),ground=out.ground;
    for(let i=75;i<=78;i++)target[i]=out[i];
    // Explicit local offsets are additive so stage travel and jump height survive.
    if(key.bodyOffset)for(let i=0;i<3;i++)target[75+i]+=key.bodyOffset[i];
    out=combine(out,blend(out,target,weight,'sharp'),key.ids);
    if(ground||key.ground)out.ground=weight>.5&&key.ground||ground;
  }
  return out;
}
export function edgeYaw(regions,t,yaw){
  let held=-Infinity,prior,cut=Infinity,active=[];
  function collect(rows){
    for(const v of rows||[]){
      if(v.at>t)continue;
      if(v.children)collect(v.children);
      const ends=v.ends,end=v.at+v.length;
      if(!ends)continue;
      if(ends.exit?.yaw!=null&&end<=t+.000001&&end>=held){
        held=end;prior=ends.exit;cut=Infinity;
      }
      if(t<end)active.push(v);
    }
  }
  collect(regions);
  if(prior){
    // Resolve the next orientation change by time, independent of layer order.
    function next(rows){
      for(const v of rows||[]){
        if(v.children)next(v.children);
        if(v.at>=held-.000001&&(v.type==='travel'||v.jump||v.ends?.entry?.yaw!=null||v.ends?.peak?.yaw!=null||[15,27].includes(v.step)))cut=Math.min(cut,v.at);
      }
    }
    cut=Infinity;next(regions);
    if(t<cut+.25)yaw=mix(prior.yaw*rad,yaw,smooth((t-cut)/.25,prior));
  }
  for(const v of active){
    const x=t-v.at;
    for(const slot of ['entry','peak','exit']){
      const e=v.ends[slot];if(e?.yaw==null||slot==='peak'&&!v.jump)continue;
      let amount=edgeAmount(v,slot,x,e);
      if(v.jump&&slot==='exit'&&v.landing!=null)continue;
      if(v.type==='travel')continue; // pathPoint also supplies the map arrow and next anchor.
      if(amount>0)yaw=mix(yaw,e.yaw*rad,amount);
    }
  }
  return yaw;
}
export function cropEnds(v,start,end,original){
  if(end<original.at+original.length-.0001)delete v.bridge;
  if(!original.ends)return v;
  v.ends={...original.ends};
  if(start>original.at+.0001)delete v.ends.entry;
  if(end<original.at+original.length-.0001)delete v.ends.exit;
  if(!Object.keys(v.ends).length)delete v.ends;
  return v;
}
