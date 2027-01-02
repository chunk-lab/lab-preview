// Coordinates are seconds on the containing clip. Each lane owns its cuts and source offsets.
import {subsets} from './parts.js';
export const laneNames={all:'全体',pose:'ポーズ',step:'ステップ',part:'部位'};
export const partNames=['両腕','右腕','左腕','両脚','右脚','左脚','手のみ','右手','左手','首','胴体','腰','上半身','下半身'];
export const laneIds=k=>subsets[k==='pose'?'上半身':k==='step'?'下半身':k]||[];
const round=x=>Math.round(x*1000)/1000;
export const finish=p=>round(p.at+p.length);
export const contains=(p,t)=>p.at<=t&&t<finish(p);
export const allEntries=layers=>Object.values(layers||{}).flat();
export function replaceSpan(row=[],a,b,entry){
  a=round(a);b=round(b);
  if(!Number.isFinite(a+b)||a<0||(entry?.body?b<=a:b-a<.029))throw Error('始点と終点を確認してください');
  const next=[];
  for(const [i,p] of row.entries()){
    const z=finish(p);
    if(z<=a||p.at>=b){
      // Removing the following step must not lengthen a held landing.
      const stop=row[i+1]?.at;
      if(p.keepLanding&&z<=a&&stop>=a&&stop<b&&!entry)
        next.push({...p,releaseAt:Math.min(p.releaseAt??Infinity,stop)});
      else next.push(p);
      continue;
    }
    if(p.at<a)next.push({...p,length:round(a-p.at),fadeOut:false,
      ...(p.keepLanding?{keepLanding:false}:{})});
    if(z>b)next.push({...p,at:b,length:round(z-b),in:(p.in||0)+(b-p.at)*(p.rate||1),fadeIn:false,
      ...(linkedPoint(p)?{point:false,pointMark:p.pointMark??0}:{})});
  }
  if(entry)next.push({...entry,at:a,length:round(b-a)});
  return next.sort((p,q)=>p.at-q.at);
}
export function clearSpan(layers,a,b){
  if(b-a<.029)return;
  for(const k of Object.keys(layers||{}))layers[k]=replaceSpan(layers[k],a,b);
}
export function splitLane(row,t){
  const p=row?.find(q=>contains(q,t));
  if(!p||t-p.at<.04||finish(p)-t<.04)throw Error('追加した区間の途中で分割してください');
  return replaceSpan(row,t,finish(p),{...p,in:(p.in||0)+(t-p.at)*(p.rate||1),fadeIn:false,...(linkedPoint(p)?{point:false,pointMark:p.pointMark??0}:{})});
}
// Keep the same fractional beat when the cursor is between two beat lines.
export function advanceBeats(edges,t,count){
  if(!edges.length)return Infinity;
  const i=edges.findLastIndex(x=>x<=t+.0001);
  if(i<0||i+count>=edges.length)return Infinity;
  const u=Math.max(0,(t-edges[i])/((edges[i+1]??t+1)-edges[i]||1));
  const j=i+count;
  return round(edges[j]+u*((edges[j+1]??(edges[j]+edges[j]-edges[j-1]))-edges[j]));
}
export function spanAt(t,lo,hi,duration,stops,beats,count){
  const a=round(lo||hi!=null?lo:t);
  const next=stops.find(v=>v>a+.029)??duration;
  const b=hi??(lo?duration:count?advanceBeats(beats,a,count):next);
  return [a,round(Math.min(duration,b))];
}
export function windowFor(mode,from,song,duration){
  if(mode==='live')return {song,offset:0,scale:1};
  if(mode==='motion'&&from?.song&&from.b>from.a&&duration>0)
    return {song:from.song,offset:from.a,scale:(from.b-from.a)/duration};
  return null;
}
export const toSong=(w,t)=>w?w.offset+t*w.scale:t;
export const toClip=(w,t)=>w?(t-w.offset)/w.scale:t;
// Crop without restarting a gesture or introducing another transition at a cut.
export function sliceRows(layers,a,b){
  const out={};
  for(const [key,row] of Object.entries(layers||{})){
    const clips=[];
    for(const p of row){
      const x=Math.max(a,p.at),z=Math.min(b,finish(p));
      if(z-x<.0005)continue;
      clips.push({...structuredClone(p),at:round(x-a),length:round(z-x),
        in:(p.in||0)+(x-p.at)*(p.rate||1),...sliceOrigin(p,a),
        ...(x>p.at&&linkedPoint(p)?{point:false,pointMark:p.pointMark??0}:{}),
        fadeIn:a>(p.fadeSpan?.at??p.at)?false:p.fadeIn,fadeOut:b<finish(p.fadeSpan??p)?false:p.fadeOut});
    }
    if(clips.length)out[key]=clips;
  }
  return out;
}
export function writeRows(target,rows,a,b){
  clearSpan(target,a,b);
  for(const [key,clips] of Object.entries(rows||{})){
    target[key]=[...target[key]||[],...clips.map(p=>({...structuredClone(p),at:round(p.at+a),...shiftOrigin(p,a)}))].sort((x,y)=>x.at-y.at);
  }
}

// A migrated point keeps the original source clock until it is deliberately edited.
export const linkedPoint=p=>p&&(p.point||Number.isInteger(p.pointMark));
export const pointPose=p=>p.item.marks?.[p.pointMark]?.p??p.item.sequence?.[0];
const markTime=(p,m)=>(p.sourceClock?.at??p.at)+(m.at*p.item.duration-(p.sourceClock?.in??p.in??0))/(p.rate||1);
const anchor=p=>p.item.marks?.[p.pointMark??0]
  ?markTime(p,p.item.marks[p.pointMark??0]):p.at;
function continuation(p){
  const m=p.item.marks?.[(p.pointMark??0)+1];
  return m?{at:markTime(p,m),pose:m.p}:null;
}
function targetAt(row,p,b){
  const after=row.find(q=>q.at===b&&q.point);
  if(after)return {at:b,pose:pointPose(after)};
  const target=continuation(p);
  return target&&target.at>=b-.001?target:null;
}
function shiftOrigin(p,delta){
  return {...(p.fadeSpan?{fadeSpan:{...p.fadeSpan,at:p.fadeSpan.at+delta}}:{}),
    ...(p.sourceClock?{sourceClock:{...p.sourceClock,at:p.sourceClock.at+delta}}:{})};
}
// Cropping is a new placement: advance the original clock once, then translate it.
function sliceOrigin(p,a){
  const shifted=shiftOrigin(p,-a);
  if(p.sourceClock&&a>p.sourceClock.at)
    shifted.sourceClock={at:0,in:p.sourceClock.in+(a-p.sourceClock.at)*(p.rate||1)};
  return shifted;
}
// Rebuild an edited interval, retaining an invisible anchor or destination if present.
function retime(p,a,b,start,target,point=p.point){
  const pose=p.body?p.item.sequence[0]:pointPose(p),marks=[{at:0,p:pose}];
  if(target&&target.at>start)marks.push({at:1,p:target.pose});
  const duration=Math.max(.001,(marks.length===2?target.at:b)-start);
  const {stamped,pointMark,base,baseAt,baseLength,sourceClock,released,...placement}=p;
  return {...placement,at:a,length:round(b-a),point,
    ...(point?{}:{pointMark:0}),in:a-start,rate:1,once:true,
    fadeIn:p.fadeSpan?p.fadeIn:false,fadeOut:p.fadeSpan?p.fadeOut:false,
    item:{...p.item,sequence:[pose],duration,marks,loopPoses:false}};
}

// An unbounded pose ends at the next point. Rebuild only the two intervals touching the edit.
export function posePoint(row,a,b,entry,from=0,target){
  a=round(a);b=round(b);
  // Reconnect a terminal point when a new destination is added later.
  const prev=row.findLast(p=>p.at<a);
  if(prev?.released&&prev.at>=from&&a<=round(prev.at+prev.item.duration))
    row=row.map(p=>p===prev?{...p,length:round(a-p.at)}:p);
  const old=row.find(p=>contains(p,a)&&finish(p)===b&&linkedPoint(p));
  const tail=old?targetAt(row,old,b):null;
  const next=replaceSpan(row,a,b,{...entry,point:true,fadeIn:false,fadeOut:false});
  return next.map((p,i)=>{
    if(p.at===a&&p.point){
      const after=next[i+1];
      return retime(p,a,b,a,target??(after?.point&&after.at===b?{at:b,pose:pointPose(after)}:tail),true);
    }
    if(!linkedPoint(p)||p.at<from||finish(p)!==a)return p;
    return retime(p,p.at,a,anchor(p),{at:a,pose:pointPose(next[i+1])});
  });
}

// Split legacy annotations into visible placements, not new animation curves.
// Retain the source item and its original clock (including the out-of-range marks).
export function pointsFor(row=[]){
  if(!row.some(p=>p.stamped))return row;
  return row.flatMap(p=>{
    const marks=p.item.marks,d=p.item.duration,rate=p.rate||1,end=finish(p),offset=p.in||0;
    if(!p.stamped||!marks?.length||!(d>0)||!(rate>0)||offset<0||p.base||
      !p.once&&offset+p.length*rate>d+.0000001)return [p];
    const times=marks.map(m=>markTime(p,m));
    // Millisecond timeline cannot represent coincident points. Leave such sources intact.
    if(times.some((t,i)=>!Number.isFinite(t)||i>0&&round(t)<=round(times[i-1])))return [p];
    const cuts=[p.at,...times.map(round).filter(t=>t>p.at&&t<end),end];
    const {stamped,...placement}=p;
    return cuts.slice(0,-1).map((a,i)=>{
      const b=cuts[i+1],idx=times.findLastIndex(t=>round(t)<=a);
      const visible=idx>=0&&round(times[idx])===a&&times[idx]>=p.at-1e-8;
      return {...placement,at:a,length:round(b-a),in:offset+(a-p.at)*rate,
        point:visible,...(idx>=0?{pointMark:idx}:{}),
        label:marks[idx]?.name??p.label,
        item:{...p.item},
        sourceClock:{at:p.at,in:offset},fadeSpan:{at:p.at,length:p.length}};
    });
  });
}
export function movePoint(row,time,to){
  const i=row.findIndex(p=>p.point&&p.at===time);
  if(i<0)throw Error('ポーズの点を選び直してください');
  const p=row[i],prev=row[i-1],b=finish(p);
  const join=linkedPoint(prev)&&finish(prev)===time;
  const gap=p.body ? .001 : .03;
  const first=join?round(prev.at+gap):prev?finish(prev):0;
  if(to===time)return row;
  if(to!=null&&(to<first||to>round(b-gap)))throw Error('前後の点と重ならない時刻を選んでください');
  const tail=targetAt(row,p,b),rest=row.filter(q=>q!==p);
  if(to==null){
    if(!join)return rest;
    const after=rest[i];
    // A bounded edit can leave the original curve running after its end.
    // Reuse that clock instead of treating the cut as a new stationary pose.
    if(after?.body&&!after.point&&after.at===b&&prev.body&&
       Math.abs(anchor(after)-anchor(prev))<.0005){
      const restored={...after,at:prev.at,in:prev.in,length:round(finish(after)-prev.at),
        point:prev.point,fadeIn:prev.fadeIn};
      if(prev.point)delete restored.pointMark;
      rest.splice(i-1,2,restored);
      return rest;
    }
    const dest=continuation(prev);
    if(prev.body&&(!dest||Math.abs(dest.at-time)>.0005)){
      // The selected range excluded the start of this curve, so it was
      // cropped rather than re-aimed. Uncrop only as far as its old end.
      const end=Math.min(b,round(dest?.at??anchor(prev)+prev.item.duration));
      if(end>time)rest[i-1]={...prev,length:round(end-prev.at)};
      return rest;
    }
    const left=prev.originalPose?{...prev,item:{...prev.item,sequence:[prev.originalPose]}}:prev;
    const joined=retime(left,prev.at,b,anchor(prev),tail);
    if(prev.body){
      delete joined.originalPose;
      // Priority belongs to the surviving points, never to the delete operation.
      const right=after?.point&&after.at===b?after:null;
      const own=prev.pointOrder??(prev.order===p.order?0:prev.order);
      joined.order=Math.max(own||0,right?.pointOrder??right?.order??0);
      if(!tail){
        // Without another destination, fade back into the live choreography.
        joined.length=Math.min(.14,joined.length);
        joined.fadeOut=true;
        joined.released=true;
      }
    }
    rest[i-1]=joined;
    return rest;
  }
  to=round(to);
  if(join)rest[i-1]=retime(prev,prev.at,to,anchor(prev),{at:to,pose:pointPose(p)});
  rest.splice(i,0,retime(p,to,b,to,tail,true));
  return rest;
}
