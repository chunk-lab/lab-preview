// A correction is a change to a moving pose, owned by one body part at one
// instant. Its peak is relative to the window so BPM changes keep the beat.
import {hands,encode,easeHands} from './hands.js';
export const peak=v=>v.at+v.length*v.center;
export const zones=[
  ['右腕',[6,7,8,20]],['左腕',[9,10,11,19]],['右脚',[12,13,14]],['左脚',[15,16,17]],
  ['頭',[4,5]],['胸',[1,2,3]],['腰',[0,18]]
];
export function changedParts(a,b){
  const h=hands(a[79]),k=hands(b[79]);
  return zones.flatMap(([,group])=>group.filter(j=>{
    if(j>=19)return j===19?h.l!==k.l:h.r!==k.r;
    if(j===18)return [72,73,74,76].some(i=>Math.abs(a[i]-b[i])>1e-6);
    let d=0,n=0;
    for(let i=j*4;i<j*4+4;i++){d+=(a[i]-b[i])**2;n+=(a[i]+b[i])**2;}
    return Math.min(d,n)>1e-10;
  }));
}
export function correct(rows,time,beat,duration,initial,edited,reference,locks,base){
  const changes=changedParts(initial,edited);
  const next=rows.slice();
  for(const [part,group] of zones){
    const ids=group.filter(j=>changes.includes(j)&&!locks.includes(j));
    const foot=part==='右脚'?0:part==='左脚'?1:-1;
    const ankle=foot===0?14:17;
    if(foot>=0&&base.toes?.[foot]&&base.feet[foot]===3&&!locks.includes(ankle)&&!ids.includes(ankle)
      &&(!initial.toes?.[foot]||initial.toes[foot].some((x,i)=>Math.abs(x-base.toes[foot][i])>1e-6)))ids.push(ankle);
    if(!ids.length)continue;
    const i=next.findIndex(v=>v.type==='adjust'&&v.part===part&&Math.abs(peak(v)-time)<.00001);
    const old=next[i],at=Math.max(0,time-beat),length=Math.min(duration,time+beat)-at;
    const v={at,length,center:(time-at)/length,style:'soft',enter:0,leave:0,...old,
      name:part+' 手直し',type:'adjust',manual:true,part,ids:[...new Set([...(old?.ids||[]),...ids])],
      p:edited.slice(),ref:reference.slice(),toes:base.toes,feet:base.feet,kind:base.kind};
    if(old)next[i]=v;else next.push(v);
  }
  return next;
}
// Resolve only the nearest two edits per channel. Touching windows connect
// their offsets directly. A gap restores the unchanged motion in between.
export function corrections(T,out,rows,t,ease){
  const byJoint=new Map(),q=()=>new T.Quaternion();
  for(const v of rows){
    const x=peak(v);
    for(const j of v.ids){
      let pair=byJoint.get(j);if(!pair)byJoint.set(j,pair={});
      if(x<=t+1e-8){if(!pair.a||peak(pair.a)<=x)pair.a=v;}
      else if(!pair.b||peak(pair.b)>x)pair.b=v;
    }
  }
  let legs=false;
  for(const [j,pair] of byJoint){
    let {a,b}=pair,u;
    if(a&&Math.abs(t-peak(a))<1e-8){b=null;u=0;}
    else if(a&&b&&a.at+a.length>=b.at-1e-7&&a.center<1&&b.center>0){
      u=ease((t-peak(a))/(peak(b)-peak(a)),a.style);
    }else if(a&&t<a.at+a.length-1e-8){
      b=null;u=ease((t-peak(a))/(a.at+a.length-peak(a)),a.style);
    }else if(b&&t>b.at+1e-8){
      a=null;u=ease((t-b.at)/(peak(b)-b.at),b.style);
    }else continue;
    if(j>=12&&j<=18)legs=true;
    if(j<18){
      const delta=v=>v?q().fromArray(v.ref,j*4).normalize().invert().multiply(q().fromArray(v.p,j*4).normalize()):q();
      q().fromArray(out,j*4).multiply(delta(a).slerp(delta(b),u)).normalize().toArray(out,j*4);
      if(j===14||j===17){
        const i=j===14?0:1,rest=out.toes?.[i]||[0,0,0,1];
        const toe=v=>q().fromArray(v?.toes?.[i]||rest);
        if(a?.toes?.[i]||b?.toes?.[i]){
          out.toes=out.toes?.slice()||[null,null];
          out.toes[i]=toe(a).slerp(toe(b),u).normalize().toArray();
        }
      }
    }else if(j===18){
      for(const i of [72,73,74,76]){
        const d=v=>v?v.p[i]-v.ref[i]:0;
        out[i]+=d(a)*(1-u)+d(b)*u;
      }
    }else{
      const key=j===19?'l':'r';
      const code=v=>v?encode({...hands(out[79]),[key]:hands(v.p[79])[key]}):out[79];
      out[79]=easeHands(code(a),code(b),u);
    }
  }
  return legs;
}
