import {spans} from './phrase.js';
import {offset} from './travel.js';
// Live layers are evaluated in insertion order, never baked into the source.
import {corrections} from './studio-adjust.js';
import {segment} from './studio-frames.js';
import {hands,encode,easeHands} from './hands.js';
import {defaultMic} from './performance.js';

const limit=x=>Math.max(0,Math.min(1,x));
export const endOf=v=>v.at+v.length;
export const overlaps=(v,a,b)=>endOf(v)>a+1e-6&&v.at<b-1e-6;
export const reflected=[0,1,2,3,4,5,9,10,11,6,7,8,15,16,17,12,13,14,18,20,19];
export function windowOf(v){
  const start=v.outside?v.at-v.enter:v.at,end=v.outside?endOf(v)+v.leave:endOf(v);
  return {at:Math.max(0,start),length:end-Math.max(0,start)};
}
export function ease(x,style){
  x=limit(x);
  return style==='linear'?x:style==='sharp'?limit((x-.35)*3.33):style==='wait'?limit((x-.5)*2)**2:x*x*(3-2*x);
}
export function weight(v,t){
  const w=windowOf(v);
  if(t<w.at||t>=endOf(w))return 0;
  const s=v.outside?1:Math.min(1,v.length/((v.enter+v.leave)||1));
  const a=v.enter?(t-(v.outside?v.at-v.enter:v.at))/(v.enter*s):1;
  const b=v.leave?((v.outside?endOf(v)+v.leave:endOf(v))-t)/(v.leave*s):1;
  return ease(Math.min(a,b),v.style);
}
export function sourceTime(v,t){
  const start=v.trimIn||0,d=(v.trimOut||v.item.duration)-start,elapsed=Math.min(v.length,Math.max(0,t-v.at))*(v.speed||1);
  const x=v.fit==='repeat'?elapsed%d:v.fit==='raw'?Math.min(d,elapsed):Math.min(d,elapsed*d/v.length);
  return start+Math.max(0,Math.min(d-.000001,v.reverse?d-x:x));
}
// Rebuild only where an actual boundary still exists. No seam samples are saved.
// Removing a move also removes its auto-generated entry/exit interpolation.
export function joins(list,rule,channel){
  const edges=new Set(rule.cuts||[]);
  for(const v of list){
    if(v.hidden||v.type==='phrase'||v.type==='repair'||v.type==='adjust'||!v.ids.includes(channel))continue;
    edges.add(v.at);edges.add(Math.round(endOf(v)*1000)/1000);
  }
  const points=[...edges].filter(x=>x>rule.at+.001&&x<endOf(rule)-.001).sort((x,y)=>x-y);
  return points.map((x,i)=>{
    const a=Math.max(rule.at,x-rule.leave,i?(points[i-1]+x)/2:0);
    const b=Math.min(endOf(rule),x+rule.enter,i+1<points.length?(points[i+1]+x)/2:Infinity);
    return [a,b];
  });
}
export function trackPlayer(T){
  const q=()=>new T.Quaternion(),read=(p,j)=>q().fromArray(p,4*j);
  function reflect(p,{map,transforms,rest}){
    const out=p.slice();
    for(let j=0;j<18;j++){
      const k=map[j],a=q().fromArray(rest[k]).invert().multiply(read(p,k)),f=q().fromArray(transforms[j]);
      a.set(a.x,-a.y,-a.z,a.w);
      q().fromArray(rest[j]).multiply(f).multiply(a).multiply(f.invert()).normalize().toArray(out,4*j);
    }
    out[73]*=-1;
    const h=hands(p[79]);out[79]=encode({l:h.r,r:h.l,swap:h.swap});
    return out;
  }
  function mix(out,target,ids,u,ref){
    if(!target||u<=0)return;
    for(const j of ids){
      if(j<18){
        const a=read(out,j),b=read(target,j);
        if(ref)b.premultiply(read(ref,j).invert()).premultiply(a);
        a.slerp(b,u).normalize().toArray(out,j*4);
      }else if(j===18){
        // Keep route, jump height and heading on the original song clock.
        for(let i=72;i<75;i++)out[i]+=u*(target[i]-(ref||out)[i]);
      }
    }
    if(ids.includes(19)||ids.includes(20)){
      const h=hands(out[79]),other=hands(target[79]);
      if(ids.includes(19))h.l=other.l;
      if(ids.includes(20))h.r=other.r;
      out[79]=easeHands(out[79],encode(h),limit(u));
    }
  }
  return function play(out,t,list,env){
    let guard=false,stance=null;
    const adjusted=[],occupied=new Map();
    let hasStep=false;
    const actor=env.actor||(p=>p);
    for(const v of list){
      if(v.hidden)continue;
      if(v.type==='adjust'){adjusted.push(v);continue;}
      if(v.type==='repair'){
        if(t<v.at||t>=endOf(v))continue;
        const sources=list.slice(0,list.indexOf(v)).filter(o=>o.type!=='repair'&&o.type!=='adjust');
        const sections=new Map();
        for(const j of v.ids){
          const pair=joins(sources,v,j).find(([a,b])=>t>=a&&t<b);
          if(!pair)continue;
          const key=pair.join(',');
          if(!sections.has(key))sections.set(key,{pair,ids:[]});
          sections.get(key).ids.push(j);
        }
        for(const {pair:[a,b],ids} of sections.values()){
          const left=env.clean(a,sources),right=env.clean(b,sources);
          mix(left,right,ids,ease((t-a)/(b-a),v.style));mix(out,left,ids,1);
        }
        continue;
      }
      const u=weight(v,t);
      if(!u)continue;
      if(v.type==='path'){
        const x=limit((t-v.at)/v.length),strength=u*(v.power??1);
        const [dx,dz]=offset(v,x);
        out[75]+=dx*strength;out[77]+=dz*strength;
        if(v.kind==='turn')out[78]+=(v.reverse?-1:1)*x*2*Math.PI*strength;
        continue;
      }
      if(v.type==='phrase'){
        const body=env.profile?.body?.();
        const frame=k=>Object.assign(actor(k.p).slice(),{toes:k.base?.toes,free:k.base?.free});
        for(const {a,b,f,u:gain,ids} of spans(v,(t-v.at)/v.length,ease)){
          const src=frame(a),target=Object.assign(src.slice(),{toes:src.toes});
          if(f>0&&b){
            const dest=frame(b);mix(target,dest,ids,f);
            target[76]+=f*(dest[76]-target[76]);
            target.toes=[0,1].map(i=>{
              const l=src.toes?.[i],r=dest.toes?.[i];
              return l&&r?q().fromArray(l).slerp(q().fromArray(r),f).toArray():f<.5?l:r;
            });
            if(body&&[0,12,13,14,15,16,17,18].every(j=>ids.includes(j)))
              body.connectFeet(target,src,dest,f,a.base,b.base);
          }
          mix(out,target,ids,u*gain);
          if(ids.includes(18))out[76]+=u*gain*(target[76]-out[76]);
          if(ids.some(j=>j>=12&&j<=18||j===0)){
            stance={kind:2};
            for(let i=0;i<2;i++)if(ids.includes(i?17:14)){
              out.toes=out.toes?.slice()||[null,null];
              const l=out.toes[i],r=target.toes?.[i];
              out.toes[i]=l&&r?q().fromArray(l).slerp(q().fromArray(r),u*gain).toArray():gain<.5?l:r;
            }
          }
        }
        continue;
      }
      if(v.type==='mic'){
        const base=out.mic||defaultMic;
        out.mic=[v.mic[0],...v.mic.slice(1,4).map((x,i)=>base[i+1]+u*(x-base[i+1])),base[4]];
        guard=v.guard;continue;
      }
      if(v.type==='pin'){env.profile?.pinParts(out,actor(v.p),v.ids,u);continue;}
      if(v.base&&v.ids.includes(18)){
        const b=v.base;
        stance=b;
        const clock=limit((t-v.at)/v.length);
        const rise=b.kind===2?b.height/100*4*clock*(1-clock):0;
        out[76]+=u*(rise-out[76]);
        if(b.toes&&b.feet.includes(3))out.toes=b.toes;
        else delete out.toes;
      }
      let target=v.p?actor(v.p):null;
      if(v.type==='keys'&&v.keys?.length){
        const {left,right,t:phase}=segment(v.keys,endOf(v)-t<.000002?1:limit((t-v.at)/v.length));
        const style=left.style||v.style;
        const f=style==='hold'?0:ease(phase,style);
        const body=env.profile?.body?.();
        const frame=k=>{
          const a=actor(k.p).slice(),b=k.base;
          if(!b)return a;
          a.toes=b.toes;a.free=b.free;
          if(body&&b.legLength&&Math.abs(b.legLength-body.length)>.00001){
            const retarget=body.build(b,a,a);
            retarget[76]=a[76];return retarget;
          }
          return a;
        };
        const start=frame(left),end=left===right?start:frame(right);
        target=start.slice();
        mix(target,end,v.ids,f);
        if(v.ids.includes(18)){
          const height=start[76]+(end[76]-start[76])*f;
          out[76]+=u*(height-out[76]);
          target.toes=f<.5?start.toes:end.toes;
          if(start.toes&&end.toes&&f>0&&f<1){
            target.toes=start.toes.map((a,i)=>a&&end.toes[i]?
              q().fromArray(a).slerp(q().fromArray(end.toes[i]),f).normalize().toArray():a);
          }
          if(body&&[12,13,14,15,16,17].every(j=>v.ids.includes(j))){
            if(f>0&&f<1)body.connectFeet(target,start,end,f,left.base,right.base);
            out.toes=target.toes;
          }
          stance={kind:2};
        }
      }else if(v.type==='bridge'){
        target=actor(v.p).slice();mix(target,actor(v.to),v.ids,ease((t-v.at)/v.length,v.style));
      }else if(v.type==='iso'){
        target=env.iso(out,v,t);
      }else if(v.item)target=env.read(v.item,sourceTime(v,t));
      // Recalculate the base on a different performer, preserving upper-body edits.
      if(v.base?.legLength&&target&&env.profile?.body&&v.base.kind<3){
        const body=env.profile.body();
        if(Math.abs(body.length-v.base.legLength)>.00001){
          const local=body.build(v.base,target,Object.assign(target.slice(),{free:v.base.free}));
          if(v.base.feet.includes(3))out.toes=local.toes;
          target=local;
        }
      }
      if(v.item?.studioFrame&&!v.stepMotion&&v.ids.includes(18)){
        out[76]+=u*(target[76]-out[76]);
        stance={kind:2};
      }
      let ref=v.ref?actor(v.ref):null;
      if(v.mirror){target=reflect(target,v.mirror);if(ref)ref=reflect(ref,v.mirror);}
      // Only simultaneously active motion sources share a channel. Removing
      // the bottom source immediately gives the remaining one its full weight.
      const motion=v.type==='move'||v.type==='keys';
      const power=u*(v.power??1),step=v.stepMotion&&v.ids.includes(18);
      const k=v.item?.step,turn=step&&(k===15||k===27);
      const turnOnly=turn&&hasStep&&v.blend!=null;
      if(step){
        if(turn){
          const phase=(t-v.at)*(v.speed||1)/(v.fit==='repeat'?v.item.duration:v.length);
          out[78]+=(v.reverse?-1:1)*power*(k===15?2:1)*Math.PI*phase;
        }else{
          // As in combo.decorate, travel adds to the route. Footwork owns
          // the legs when combined with a turn, regardless of insertion order.
          for(const i of [75,77,78])out[i]+=power*target[i];
          out[76]+=power*(target[76]-out[76])*(hasStep?v.blend??1:1);
          hasStep=true;
        }
        stance={kind:2};
      }
      if(!turnOnly){
        if(v.blend!=null&&motion&&!ref){
          const groups=new Map();
          for(const j of v.ids){
            const old=occupied.get(j)||0;
            const ratio=old?1-old*(1-v.blend):1;
            if(!groups.has(ratio))groups.set(ratio,[]);
            groups.get(ratio).push(j);
          }
          for(const [ratio,ids] of groups)mix(out,target,ids,power*ratio);
        }else mix(out,target,v.ids,power,ref);
      }
      if(motion&&!turn&&!(step&&k===0))for(const j of v.ids)occupied.set(j,Math.max(occupied.get(j)||0,u));
    }
    if(guard&&out.equipment==='hand')env.profile?.guardMic(out,env.mount,hands(out[79]).swap);
    if(stance)env.profile?.body?.().floorAfterMix(out,true,stance);
    if(adjusted.length&&corrections(T,out,adjusted,t,ease))
      env.profile?.body?.().floorAfterMix(out,true,{kind:2});
    return out;
  };
}
