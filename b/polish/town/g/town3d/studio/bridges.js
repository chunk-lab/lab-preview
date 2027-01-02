import {posePad} from './ends.js';
import {transfer} from './pace.js';
import {easeHands} from './hands.js';
import {all,combine} from './parts.js';
export const presets=[
 ['smooth','なめらか',{}],['linear','一定',{curve:0}],['snap','キレ',{bias:-.58,stop:.23}],
 ['wait','タメ',{wait:.36,bias:.3}],['flow','流れる',{curve:.18,flow:true}],
 ['bounce','弾む',{tail:.23}],['chain','しなる',{order:'arms',lag:.26}],
 ['prep','予備動作',{prep:.18}]
].map(([key,name,p])=>({key,name,span:.56,curve:1,bias:0,wait:0,stop:0,tail:0,prep:0,lag:0,order:'sync',points:[],...p}));
export const clamp=(u,a=0,b=1)=>Math.min(b,Math.max(a,u));
const ease=x=>x*x*(3-2*x);
const rank=[0,1,2,2,3,4,3,4,5,3,4,5,1,2,3,1,2,3];
function delay(j,d){
  if(d.order==='sync')return 0;
  if(d.order==='arms')return j>=6&&j<12?(j%3)/2:0;
  const r=rank[j]||0;
  return d.order==='tip'?1-r/5:d.order==='chest'?Math.abs(r-2)/3:r/5;
}
export function progress(d,x,j,scale=1){
  if(x<=0||x>=1)return clamp(x);
  const lag=d.order==='sync'?0:d.lag*scale;
  const start=d.wait*scale+delay(j,d)*lag;
  let u=clamp((x-start)/Math.max(.001,1-start-d.stop*scale-lag*(1-delay(j,d))));
  const bias=d.bias*scale;
  u=u/(1+bias*(1-u));
  const f=u+(ease(u)-u)*d.curve;
  return f+scale*(d.tail*Math.sin(Math.PI*f)*f*f*4-d.prep*Math.sin(Math.PI*f)*(1-f)**2*4);
}
export function spanOf(v,d,duration){
  const seam=v.at+v.length;
  const pad=Math.min(d.span/2,v.length*.5,seam,duration-seam);
  return {start:seam-pad,end:seam+pad,span:pad*2};
}
export function bridgePlayer(T){
  const q=new T.Quaternion(),r=new T.Quaternion(),a0=new T.Quaternion(),a1=new T.Quaternion();
  // Match the incoming and outgoing tangents at a pass-through key.
  function pass(knots,n,u,j){
    const l=knots[n-1],r0=knots[n],before=knots[n-2],after=knots[n+1];
    a0.copy(q);a1.copy(r);
    if(before){
      const prev=new T.Quaternion().fromArray(before.p,j*4);
      const next=r.clone().multiply(prev.invert());
      if(next.w<0)next.set(-next.x,-next.y,-next.z,-next.w);
      a0.slerp(next.multiply(q), (r0.u-l.u)/(3*(r0.u-before.u)));
    }
    if(after){
      const back=q.clone().multiply(new T.Quaternion().fromArray(after.p,j*4).invert());
      if(back.w<0)back.set(-back.x,-back.y,-back.z,-back.w);
      a1.slerp(back.multiply(r),(r0.u-l.u)/(3*(after.u-l.u)));
    }
    const mid=a0.clone().slerp(a1,u);
    q.slerp(a0,u).slerp(mid,u).slerp(mid.slerp(a1.slerp(r,u),u),u);
  }
  function render(p,a,b,d,x,ids,span){
    const knots=[{u:0,p:a},...d.points,{u:1,p:b}];
    let n=1;while(n<knots.length-1&&knots[n].u<x)n++;
    const L=knots[n-1],R=knots[n],width=Math.max(.00001,R.u-L.u);
    const local=clamp((x-L.u)/width);
    const min=transfer(L.p,R.p,ids);
    const free=clamp(1-min/(width*span));
    const scale=Math.min(1,free/Math.max(.001,d.wait+d.stop+d.lag+Math.abs(d.bias)*.3+d.prep+d.tail));
    for(const j of ids){
      const u=progress(d,local,j,scale);
      if(j>=18){
        if(j===19||j===20){
          const h=easeHands(L.p[79],R.p[79],clamp(u));
          if(ids.includes(19)&&ids.includes(20))p[79]=h;
          else {const layer=p.slice();layer[79]=h;p[79]=combine(p,layer,[j])[79];}
        }
        continue;
      }
      q.fromArray(L.p,j*4).normalize();r.fromArray(R.p,j*4).normalize();
      if(d.points.length){
        const w=local*local*(1-local)*(1-local)*10;
        pass(knots,n,local+(u-local)*w,j);
      }
      else q.slerp(r,u);
      q.normalize();
      if(d.flow&&!d.points.length)q.slerp(r.fromArray(p,j*4),1-Math.sin(Math.PI*x)**2);
      q.toArray(p,j*4);
    }
    return p;
  }
  // Each joint can have a different pair of anchors (e.g. arm over footwork).
  // Only inspect neighbouring bands when an edge or a bridge is in range.
  function join(rows,seam,v,p,t,c,read,covered){
    const d=v?.bridge,normal=d&&spanOf(v,d,c.duration);
    if(d&&!(t>normal.start&&t<normal.end)&&Math.abs(t-seam)>.18001)return;
    const exits=[],entries=[];
    for(const o of rows){
      if(o.ends?.exit?.p&&Math.abs(o.at+o.length-seam)<1e-6)exits.push(o);
      if(o.ends?.entry?.p&&Math.abs(o.at-seam)<1e-6)entries.push(o);
    }
    if(!exits.length&&!entries.length){
      if(d&&normal.span>.001&&t>normal.start&&t<normal.end)
        render(p,read(normal.start),read(normal.end),d,(t-normal.start)/normal.span,v.type==='travel'?all:v.ids||all,normal.span);
      return;
    }
    const groups=new Map();
    const channels=d?(v.type==='travel'?all:v.ids||all):all;
    for(const j of channels){
      if(covered?.has(j))continue;
      const left=exits.findLast(o=>o.ends.exit.ids?.includes(j));
      const right=entries.findLast(o=>o.ends.entry.ids?.includes(j));
      // An unpaired endpoint belongs to the band all the way to the cut.
      // Never use the background at the cut as a substitute for a missing key.
      if(!d&&(!left||!right))continue;
      const before=left?(right?posePad(left,'exit',c.duration):0):seam-normal.start;
      const after=right?(left?posePad(right,'entry',c.duration):0):normal.end-seam;
      const start=seam-before,end=seam+after;
      if(t<start||t>=end||end-start<1e-7)continue;
      const anchored=!!(left||right);
      const key=start+':'+end+':'+anchored;
      if(!groups.has(key))groups.set(key,{start,end,anchored,ids:[]});
      groups.get(key).ids.push(j);
    }
    for(const {start,end,anchored,ids} of groups.values()){
      // With no lead-in, read the outgoing band just before the half-open cut.
      const a=read(start===seam?Math.max(0,start-.00001):start),b=read(end);
      const style=d||presets[0],x=(t-start)/(end-start);
      render(p,a,b,anchored&&style.flow?{...style,flow:false}:style,x,ids,end-start);
      if(anchored&&ids.includes(18)){
        const u=ease(x);
        for(let k=72;k<78;k++)p[k]=a[k]+(b[k]-a[k])*u;
      }
    }
  }
  function apply(rows,p,t,c,read){
    let cuts;
    for(const v of rows){
      if(v.children)apply(v.children,p,t,c,read);
      if(!v.ends)continue;
      const seam=v.at+v.length;
      if(v.ends.exit?.p&&t<seam&&t>=seam-posePad(v,'exit',c.duration))(cuts??=new Set()).add(seam);
      if(v.ends.entry?.p&&t>=v.at&&t<v.at+posePad(v,'entry',c.duration))(cuts??=new Set()).add(v.at);
    }
    if(cuts)for(const cut of cuts){
      const covered=new Set();
      for(const v of rows)if(v.bridge&&Math.abs(v.at+v.length-cut)<1e-6)
        for(const j of v.type==='travel'?all:v.ids||all)covered.add(j);
      if(covered.size<all.length)join(rows,cut,null,p,t,c,read,covered);
    }
    for(const v of rows)if(v.bridge)join(rows,v.at+v.length,v,p,t,c,read);
  }
  return (p,t,c,read)=>{
    const rows=c.routine.regions||[];
    apply(rows,p,t,c,read);
    for(const v of c.routine.connections||[])if(v.bridge)join(rows,v.at+v.length,v,p,t,c,read);
    return p;
  };
}
