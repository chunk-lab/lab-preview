// 立ち位置は振付と分離した曲ごとの到着点。カメラの値は一切記録しない。
import {clamp,round} from './animation.js';
const rad=Math.PI/180;
export const limits={x:2.65,minZ:-1.05,maxZ:.95};
export const center={x:0,z:0,yaw:0,at:0,mode:'dance',duration:0};
export const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function putCue(route,cue,replace){
  return [...route.filter(c=>c.at!==replace&&Math.abs(c.at-cue.at)>.001),{...cue}]
    .sort((a,b)=>a.at-b.at);
}
export function location(route,t){
  let prev=center;
  for(const dest of route||[]){
    if(t>=dest.at){prev=dest;continue;}
    const duration=Math.min(dest.duration,dest.at-prev.at);
    const start=dest.at-duration;
    if(t<start||!duration)break;
    const u=clamp((t-start)/duration,0,1);
    const k=dest.mode==='walk'?u:u*u*(3-2*u);
    const dx=dest.x-prev.x,dz=dest.z-prev.z;
    const distance=Math.hypot(dx,dz);
    const turn=prev.yaw*rad+shortest((dest.yaw-prev.yaw)*rad)*k;
    const walk=dest.mode==='walk'&&distance>.01?Math.min(1,u*6,(1-u)*6):0;
    return {x:prev.x+dx*k,z:prev.z+dz*k,yaw:turn/rad,
      stride:u*Math.max(1,Math.round(distance/1.15)),walk,heading:Math.atan2(dx,dz)};
  }
  return prev;
}
export function stagePose(p,point){
  const yaw=point.yaw*rad,walk=point.walk||0;
  const angle=yaw+(walk?shortest(point.heading-yaw)*walk:0);
  const scale=(1-walk)*(1-(point.center||0));
  const x=p[75]*scale,z=p[77]*scale;
  p[75]=clamp(point.x+x*Math.cos(yaw)+z*Math.sin(yaw),-2.86,2.86);
  p[77]=clamp(point.z+z*Math.cos(yaw)-x*Math.sin(yaw),-1.14,1.11);
  p[78]=angle+(walk?shortest(p[78])*(1-walk):point.directed?shortest(p[78])*(1-(point.facingWeight??1)):p[78]);
  return p;
}
export function leadIn(route){
  if(!route?.length)return Infinity;
  return Math.max(0,round(route[0].at-route[0].duration));
}
