import {cropEnds} from './ends.js';
import {ms,endOf} from './routine.js';
import {bundle,fitBand,transform} from './bands.js';
import {all,lower} from './parts.js';
import {travel,travelAt} from './travel.js';
import {location} from './stage.js';
export const laneNames={pose:'ポーズ',step:'ステップ',iso:'アイソレ',travel:'移動'};
export function laneOf(v){
  return v.sourceLane|| (v.type==='travel'?'travel':v.isolation||v.type==='iso'||v.type==='link'?'iso':
    v.type==='pose'?'pose':'step');
}
// Clip the time window, retaining each loop's phase rather than stretching a partial cycle.
export function sliceBand(v,a,b,lanes){
  const start=Math.max(v.at,a),end=Math.min(endOf(v),b);
  if(end<=start)return null;
  if(v.children){
    const parts=v.children.map(o=>sliceBand(o,a,b,lanes)).filter(Boolean);
    return parts.length?cropEnds(bundle(parts,false,parts[0],v),start,end,v):null;
  }
  if(!lanes.includes(laneOf(v)))return null;
  const out={...v,at:start,length:ms(end-start)};
  if(v.insert)out.lead=ms(Math.min(v.lead||0,start-a));
  if(v.at<a){out.enter=0;out.offset=ms((v.offset||0)+a-v.at);}
  if(endOf(v)>b)out.leave=0;
  if(!v.insert&&out.length!==v.length)out.period=v.period||v.length;
  return cropEnds(out,start,end,v);
}
export function anchorAt(c,t){
  return travelAt(c.routine?.regions,t,x=>location(c.route,x))||location(c.route,t);
}
// Snapshot stage coordinates are absolute. Rebase just those values, leaving bone rotations alone.
function rebase(v,from,to){
  if(v.children)return {...v,children:v.children.map(k=>rebase(k,from,to))};
  if(!v.snap||!v.ids.includes(18))return v;
  const p=v.p.slice(),dx=p[75]-from.x,dz=p[77]-from.z,a=(to.yaw-from.yaw)*Math.PI/180;
  p[75]=to.x+Math.cos(a)*dx+Math.sin(a)*dz;
  p[77]=to.z-Math.sin(a)*dx+Math.cos(a)*dz;
  p[78]+=a;
  return {...v,p};
}
export function packRange(c,source,a,b,lanes,name,capture,sourceIds){
  const r=c.routine,list=[];
  const step=lanes.includes('step'),pose=lanes.includes('pose');
  if((step||pose)&&(!r.blank||r.steps.length||r.poses.length||c.parts.some(v=>v.item.source!=='gap'))){
    // Keep underlying song phrases separate from editable corrections and groups.
    const clean={...c,route:undefined,routine:{...r,regions:[],isolations:[],steps:step?r.steps:[],poses:pose?r.poses:[]}};
    const native=c.revue&&!r.blank&&!c.parts.length&&!r.steps.length&&!r.poses.length&&!r.muted?.length&&!r.connections?.length&&
      !Object.values(c.layers||{}).some(row=>row?.length)&&!Object.values(c.tracks||{}).some(row=>row?.length)&&
      !Object.values(c.holds||{}).some(row=>row?.length)&&![c.heightKeys,c.passes,c.micKeys].some(row=>row?.length);
    const cuts=(step?source.steps:source.poses).map(s=>s.at).filter(x=>x-a>=.029&&b-x>=.029);
    const boundaries=[...new Set([a,...cuts,b])].sort((x,y)=>x-y);
    const mask=sourceIds??(step&&pose?all:step?lower:all.filter(j=>!lower.includes(j)));
    if(!mask.length)throw Error("元の振付から使う部位を選んでください");
    for(let i=1;i<boundaries.length;i++){
      const at=boundaries[i-1],end=boundaries[i],length=ms(end-at);
      if(length<.029)continue;
      const label=source.steps.find(s=>at>=s.at&&at<endOf(s))?.label;
      list.push({type:'motion',name:label||'元の振付',at,length,period:length,ids:mask.slice(),
        item:native?{source:'phrase',duration:length,start:at,song:c.source,nativeMap:c.nativeMap,parts:[],tracks:{}}:capture(clean,at,end),sourceLane:step?'step':'pose'});
    }
  }
  if(lanes.includes('travel')&&c.route?.length){
    let from=a;
    for(const to of [...c.route.map(v=>v.at).filter(x=>x>a&&x<b),b]){
      const x=location(c.route,from),y=location(c.route,to);
      if(x.x!==y.x||x.z!==y.z||x.yaw!==y.yaw)
        list.push({...travel('line',from,to-from),length:ms(to-from),dx:y.x-x.x,dz:y.z-x.z,basis:'stage',face:'fixed',yaw:y.yaw});
      from=to;
    }
  }
  const edited=[...r.isolations.map(v=>({...v,type:'iso',isolation:true,period:v.length})),...(r.regions||[])];
  for(const v of edited){
    const item=sliceBand(v,a,b,lanes);
    if(item)list.push(item);
  }
  if(!list.length)throw Error('この範囲の選択した段に動きがありません');
  const duration=ms(b-a);
  const anchor=anchorAt(c,a);
  const children=transform(list,{at:a,length:duration},{at:0,length:duration})
    .map(v=>rebase(v,anchor,{x:0,z:0,yaw:0}));
  return {...bundle(children,false,children[0],{name,isolation:false}),at:0,length:duration,sequence:true};
}
export function placeSequence(group,at,length,anchor={x:0,z:0,yaw:0}){
  return rebase(fitBand(group,at,length),{x:0,z:0,yaw:0},anchor);
}
