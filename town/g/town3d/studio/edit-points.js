// Manual points never imply interpolation. Connections and locks are independent
// objects in the same routine as the original easy editor bands, in song seconds.
import {hands,encode,easeHands} from './hands.js';
import {ease} from './studio-track.js';
import {zones} from './studio-adjust.js';
const ms=x=>Math.round(x*1000)/1000;
const eps=.000001;
export const intersects=(a,b)=>a.some(i=>b.includes(i));
export function blankEdits(){return {points:[],links:[],locks:[],mic:[]};}
export const inSpan=(v,t)=>t>=v.at-eps&&t<=v.end+eps;
export function blocked(d,t,ids){
  return d.locks.some(l=>inSpan(l,t)&&intersects(l.ids,ids));
}
export function selection(d,keys,range){
  if(range){
    const [a,b]=range;
    return [...new Set([a,...d.points.filter(k=>k.at>a&&k.at<b).map(k=>k.at),b])].sort((x,y)=>x-y);
  }
  return [...new Set(d.points.filter(k=>keys.includes(k.id)).map(k=>k.at))].sort((a,b)=>a-b);
}
export function put(d,k){
  if(blocked(d,k.at,k.ids))throw Error('この部位は固定中です。鍵から解除できます');
  // A new key replaces only the remaining part of a previously generated
  // transition. Its left side and any protected prefix remain untouched.
  for(const v of d.links.slice())if(v.at<=k.at&&v.end>k.at&&intersects(v.ids,k.ids))
    cutLinks(d,k.at,Math.min(v.end,k.until??Infinity),k.ids);
  d.points=d.points.filter(p=>p.id!==k.id);
  // A shorter overlay must reveal the original key again at the range end.
  for(const p of d.points)if(p.at===k.at&&!(k.authored&&k.rangeOnly!==false&&k.until<(p.until??Infinity)))p.ids=p.ids.filter(i=>!k.ids.includes(i));
  d.points=d.points.filter(p=>p.ids.length);
  d.points.push(k);d.points.sort((a,b)=>a.at-b.at);
}
export function movePoint(d,k,at){
  if(blocked(d,k.at,k.ids)||blocked(d,at,k.ids))throw Error('固定された点は移動できません');
  if(d.points.some(p=>p!==k&&p.at===at&&intersects(k.ids,p.ids)))throw Error('同じ部位の点があります');
  if(d.locks.some(l=>intersects(l.ids,k.ids)&&l.at<Math.max(k.at,at)&&l.end>Math.min(k.at,at)))throw Error('固定を越えて移動できません');
  delete k.edgeId;
  if(k.until!=null)k.until=ms(k.until+at-k.at);
  k.at=at;d.points.sort((a,b)=>a.at-b.at);
}
// Remove only the chosen channels of the time slice. Keep the source clock
// on either side, so a new connection cannot stretch an earlier one.
export function cutLinks(d,a,b,ids){
  d.links=d.links.flatMap(v=>{
    if(a>=v.end||b<=v.at||!intersects(v.ids,ids))return [v];
    const rest=v.ids.filter(i=>!ids.includes(i)),take=v.ids.filter(i=>ids.includes(i)),list=[];
    if(rest.length)list.push({...v,ids:rest});
    if(v.at<a)list.push({...v,end:a,ids:take});
    if(v.end>b)list.push({...v,at:b,ids:take});
    return list;
  });
}
export function windows(d,times,ids){
  if(times.length<2)throw Error('範囲か、異なる時刻の点を2つ以上選んでください');
  const list=[];
  const barriers=d.locks.filter(v=>v.at===v.end&&v.at<times.at(-1)&&v.at>times[0]);
  for(let n=1;n<times.length;n++){
    const a=times[n-1],b=times[n],bounds=new Set([a,b]);
    for(const v of d.locks)if(intersects(v.ids,ids))for(const x of [v.at,v.end])if(x>a&&x<b)bounds.add(x);
    const cuts=[...bounds].sort((x,y)=>x-y);
    for(let j=1;j<cuts.length;j++){
      const at=cuts[j-1],end=cuts[j],mid=(at+end)/2;
      const free=ids.filter(i=>!blocked(d,mid,[i])&&!barriers.some(l=>mid<l.at&&l.ids.includes(i)));
      if(free.length)list.push({at,end,ids:free});
    }
  }
  return list;
}
const size=j=>j>=19?1:4;
function pack(p,ids){
  const f=[];
  for(const i of ids){
    if(i>=19)f.push(hands(p[79])[i===19?'l':'r']);
    else if(i===18)f.push(p[72],p[73],p[74],p[76]);
    else f.push(...p.slice(4*i,4*i+4));
    if(i===14||i===17)f.push(...(p.toes?.[i===14?0:1]||[0,0,0,0]));
  }
  return f;
}
function apply(out,f,channels,ids,offset){
  let k=0;
  for(const i of channels){
    const use=ids.includes(i);
    if(use){
      if(i>=19){
        const h=hands(out[79]),side=i===19?'l':'r';
        if(h[side]!==f[k]){h[side]=f[k];out[79]=encode(h);}
      }else if(i===18){
        for(let j=0;j<3;j++)out[72+j]=f[k+j]+offset[j];
        out[76]=f[k+3];
      }else for(let j=0;j<4;j++)out[i*4+j]=f[k+j];
    }
    k+=size(i);
    if(i===14||i===17){
      if(use){
        out.toes=out.toes?.slice()||[null,null];
        out.toes[i===14?0:1]=f[k]||f[k+1]||f[k+2]||f[k+3]?f.slice(k,k+4):null;
      }
      k+=4;
    }
  }
}
function sampleRow(out,v,t,offset,ids=v.ids){
  const {start,stop,frames,channels}=v;
  const i=stop===start?0:Math.round((t-start)*(frames.length-1)/(stop-start));
  apply(out,frames[Math.max(0,Math.min(frames.length-1,i))],channels,ids,offset);
}
const origin=[0,0,0];
export function carry(out,d,t){
  for(const k of d.points){
    if(k.at>t+eps)break;
    if(!k.authored&&k.until==null)apply(out,k.values,k.channels,k.ids,origin);
  }
}
// Resolve competing assignments at edit time. A step starts a new instruction
// only on the channels it actually drives. A pose added to that step later
// still wins at the same instant. Keep the points intact for undo / removal.
export function planHolds(r){
  const d=r.edits;
  if(!d?.points.length)return;
  const starts=[];
  function visit(items){
    for(const v of items||[]){
      if(v.children)visit(v.children);
      else if(v.type!=='travel'&&v.ids?.length&&v.strength!==0&&v.ratio!==0)starts.push(v);
    }
  }
  visit(r.regions);visit(r.isolations);visit(r.steps);
  // Points are time-sorted. Track the next instruction separately for each joint.
  const next=new Map();
  for(let i=d.points.length-1;i>=0;i--){
    const k=d.points[i];
    delete k.remaining;
    delete k.stops;
    if(!k.authored)continue;
    const stop=(v,t)=>{
      for(const j of v.ids)if(k.ids.includes(j)){
        const ends=k.stops??={};
        ends[j]=Math.min(t,ends[j]??Infinity);
      }
    };
    for(const v of starts){
      if(v.at>=k.until||v.at<k.at)continue;
      if((v.poseOrder||0)>(k.poseOrder||0)||k.until==null&&v.at>k.at)stop(v,v.at);
    }
    for(const j of k.ids){
      const at=next.get(j);
      if(k.until==null&&at>k.at){
        const ends=k.stops??={};
        ends[j]=Math.min(at,ends[j]??Infinity);
      }
      if(!k.rangeOnly)next.set(j,k.at);
    }
    // Cache the remaining channels per boundary. No per-frame filtering of
    // older poses, including points that have entirely expired.
    if(k.stops)k.remaining=[...new Set(Object.values(k.stops))].sort((a,b)=>a-b)
      .map(at=>({at,ids:k.ids.filter(j=>!(k.stops[j]<=at))}));
  }
}
export function activePoseIds(k,t){
  if(t<k.at-eps||t>=k.until-eps&&t>k.at+eps)return [];
  if(k.remaining)for(let i=k.remaining.length-1;i>=0;i--){
    if(t>=k.remaining[i].at-eps)return k.remaining[i].ids;
  }
  return k.ids;
}
export function applyEdits(out,d,t,offset){
  const clips=d.clips;
  if(clips)for(const v of clips)if(t>=v.at-eps&&t<v.end-eps)sampleRow(out,v,t,offset);
  for(const k of d.points){
    if(k.at>t+eps)break;
    if(!k.authored&&k.until==null||t>=k.until-eps&&t>k.at+eps)continue;
    // A range paste temporarily owns only its pasted channels.
    let ids=activePoseIds(k,t);
    if(!ids.length)continue;
    if(clips)for(const v of clips)if(k.at<v.at&&t>=v.at-eps&&t<v.end-eps&&intersects(ids,v.ids))
      ids=ids.filter(i=>!v.ids.includes(i));
    if(k.keep&&k.motion&&t>k.at+eps)sampleRow(out,k.motion,t,offset,ids);
    else apply(out,k.values,k.channels,ids,offset);
  }
  for(const k of d.points)if(!k.authored&&Math.abs(k.at-t)<eps)apply(out,k.values,k.channels,k.ids,offset);
  // A point omitted from a multi-selection cannot flash into its middle.
  for(const v of d.links)if(inSpan(v,t)&&t<v.end-eps)sampleRow(out,v,t,offset);
  for(const v of d.mic)if(inSpan(v,t)){
    out.mic=v.mic;
    if(v.frames)sampleRow(out,v,t,offset);
  }
  for(const v of d.locks)if(inSpan(v,t)){
    sampleRow(out,v,t,offset);
    if(v.route){
      const i=v.at===v.end?0:Math.round((t-v.at)*(v.route.length-1)/(v.end-v.at));
      const xyz=v.route[i];
      out[75]=xyz[0];out[77]=xyz[1];out[78]=xyz[2];
    }
  }
}
export function point(p,ids,props){
  return {...props,ids,channels:[...ids],values:pack(p,ids)};
}
export function bake(span,get,neutral){
  const {at:start,end:stop,ids}=span,count=Math.ceil((stop-start)*30),frames=[];
  for(let n=0;n<=count;n++){
    const u=count?n/count:0;
    frames.push(pack(neutral(get(start+(stop-start)*u,u)),ids));
  }
  return {...span,start,stop,channels:[...ids],frames};
}
// Sample the underlying mix once during editing. The delta is local to the
// parent, so a change in the torso does not get applied twice to the arm.
export function bakeMotion(T,k,end,source,neutral){
  const first=source(k.at),start=neutral(first);
  apply(start,k.values,k.channels,k.ids,origin);
  const q=()=>new T.Quaternion();
  const rotations=k.ids.filter(j=>j<18).map(j=>[4*j,q().fromArray(start,4*j)
    .multiply(q().fromArray(first,4*j).invert())]);
  const root=k.ids.includes(18),delta=q();
  return bake({at:k.at,end,ids:k.ids.slice()},(t,u)=>{
    if(!u)return start;
    const base=source(t),p=start.slice();
    p.toes=start.toes;
    for(const [n,left] of rotations)delta.fromArray(base,n).premultiply(left).normalize().toArray(p,n);
    if(root)for(const j of [72,73,74,76])p[j]+=base[j]-first[j];
    return p;
  },p=>p);
}

// A step's edited ends are ordinary editable points, sharing one clock
// and one priority with poses added on the beat or by dragging a joint.
export function syncEnds(d,regions,stamp,commit=false,poseOrder=0){
  const ends=new Map();
  function visit(rows){
    for(const v of rows||[]){
      for(const [slot,e] of Object.entries(v.ends||{})){
        if(e.poseId&&e.p)ends.set(e.poseId,{slot,e,at:stamp(v,slot),end:ms(v.at+v.length)});
      }
      if(v.children)visit(v.children);
    }
  }
  visit(regions);
  d.points=d.points.filter(k=>!k.edgeId||ends.has(k.edgeId));
  for(const [id,{slot,e,at,end}] of ends){
    const old=d.points.find(k=>k.edgeId===id);
    if(!e.pendingPose&&(!old||old.at===at))continue;
    const ids=(e.pendingPose?e.ids:old.ids).filter(j=>!blocked(d,at,[j]));
    if(!ids.length){
      if(commit&&e.pendingPose)throw Error('この部位は固定中です。先に固定を解除してください');
      continue;
    }
    if(commit)delete e.pendingPose;
    const p=Object.assign(e.p.slice(),{toes:e.toes});
    const name=slot==='entry'?'入り':slot==='exit'?'抜き':'頂点';
    put(d,point(p,ids,{id,edgeId:id,at,name,poseOrder,rangeOnly:false,until:end>at?end:undefined,authored:true,keep:e.keep,thumb:e.thumb}));
  }
}

// Cross a step boundary without replacing the rest of the dance by a
// single interpolation. Each joint keeps the clock of its own source.
export function seams(regions,a,b,ids){
  const result=[];
  for(const i of ids){
    const edges=new Set();
    function visit(v){
      if(!v.ids?.includes(i))return;
      if(v.children)return v.children.forEach(visit);
      if(!['step','motion','iso'].includes(v.type))return;
      for(const x of [v.at,ms(v.at+v.length)])if(x>a&&x<b)edges.add(x);
    }
    regions.forEach(visit);
    const times=[a,...[...edges].sort((x,y)=>x-y),b];
    for(let n=1;n<times.length-1;n++){
      const t=times[n],at=ms(Math.max(t-.12,(times[n-1]+t)/2)),end=ms(Math.min(t+.12,(t+times[n+1])/2));
      if(at>=end)continue;
      const found=result.find(v=>v.at===at&&v.end===end);
      if(found)found.ids.push(i);
      else result.push({at,end,ids:[i]});
    }
  }
  return result;
}
// Resolve each channel against the point identities. For example an arm
// key between two leg keys is not an intermediate knee pose.
export function keyWindows(d,keys,ids){
  const picked=d.points.filter(k=>keys.includes(k.id));
  const groups=new Map();
  for(const i of ids){
    const times=[...new Set(picked.filter(k=>k.ids.includes(i)).map(k=>k.at))].sort((a,b)=>a-b);
    if(times.length<2)continue;
    const key=times.join('/');
    if(!groups.has(key))groups.set(key,{times,ids:[]});
    groups.get(key).ids.push(i);
  }
  if(!groups.size)throw Error('同じ部位の編集点を2つ以上選んでください');
  return [...groups.values()].flatMap(g=>windows(d,g.times,g.ids));
}
function endpoint(d,keys,w,t,env){
  if(!keys)return env.sample(t);
  const p=env.sample(t);
  for(const k of d.points){
    if(k.at!==t||!keys.includes(k.id))continue;
    const ids=k.ids.filter(i=>w.ids.includes(i)&&!blocked(d,t,[i]));
    if(ids.length)apply(p,k.values,k.channels,ids,env.offset||origin);
  }
  return p;
}
export function connect(d,times,ids,env,options={}){
  options={style:'soft',wait:0,rest:0,...options};
  const {cuts,keys,...settings}=options;
  const ranges=keys?keyWindows(d,keys,ids):windows(d,cuts?[times[0],times.at(-1)]:times,ids);
  if(cuts&&!options.remove){
    const trimmed=ranges.flatMap(v=>cuts.map(c=>({
      at:Math.max(v.at,c.at),end:Math.min(v.end,c.end),ids:v.ids.filter(i=>c.ids.includes(i))
    })).filter(w=>w.at<w.end&&w.ids.length));
    if(!trimmed.length)throw Error('選択した境目は固定されています');
    for(const w of ranges)cutLinks(d,w.at,w.end,w.ids);
    ranges.splice(0,ranges.length,...trimmed);
  }
  if(!ranges.length)throw Error('選択した区間は固定されています');
  for(const w of ranges)cutLinks(d,w.at,w.end,w.ids);
  if(options.remove)return;
  const q=()=>new env.T.Quaternion();
  for(const w of ranges){
    const a=endpoint(d,keys,w,w.at,env),b=endpoint(d,keys,w,w.end,env);
    const value=bake(w,(_,u)=>{
      const p=a.slice(),f=ease((u-options.wait)/(1-options.wait-options.rest),options.style);
      for(const i of w.ids)if(i<18)q().fromArray(a,4*i).slerp(q().fromArray(b,4*i),f).toArray(p,4*i);
      for(const i of [72,73,74,76])p[i]+=(b[i]-a[i])*f;
      p[79]=easeHands(a[79],b[79],f);
      p.toes=[0,1].map(i=>{
        const x=a.toes?.[i],y=b.toes?.[i];
        return x&&y?q().fromArray(x).slerp(q().fromArray(y),f).toArray():f<.5?x:y;
      });
      if(f>0&&f<1&&[0,12,13,14,15,16,17,18].every(j=>w.ids.includes(j))){
        const first=d.points.find(k=>k.at===w.at)?.base,last=d.points.find(k=>k.at===w.end)?.base;
        env.body?.connectFeet(p,a,b,f,first,last);
        if(first?.kind<2&&last?.kind<2&&p[76]<.001)env.body?.floorAfterMix(p,true,first);
      }
      return p;
    },env.neutral);
    d.links.push({...value,...settings});
  }
}
export function freeze(d,span,env){
  if(d.locks.some(l=>span.at<=l.end&&span.end>=l.at&&intersects(span.ids,l.ids)))throw Error('同じ部位の固定と重なります');
  const anchors=[],route=span.ref<0&&span.ids.includes(18)?[]:null;
  const row=bake(span,(t)=>{
    const p=env.sample(t);
    if(route)route.push([p[75],p[77],p[78]]);
    anchors.push(env.profile.anchor(p,span));
    return p;
  },env.neutral);
  // Split any older link at a point lock. Later edits can replace the right
  // side without moving the clock or deleting the left side.
  if(span.at===span.end)cutLinks(d,span.at,span.at,span.ids);
  if(route)row.route=route;
  row.anchors=anchors;
  row.original=row.frames;
  d.locks.push(row);
}
// Position solving uses the editor's existing two-link tool only when the
// underlying arrangement changes. Playback reads the saved channel values.
export function rebuild(d,env){
  for(const m of d.mic){
    if(!m.guard)continue;
    Object.assign(m,bake(m,t=>{
      const p=env.raw(t);p.mic=m.mic;
      env.profile.guardMic(p,env.mount,hands(p[79]).swap);
      return p;
    },env.neutral));
  }
  for(const v of d.locks){
    v.frames=v.original.map((f,i)=>{
      const t=v.at+(v.end-v.at)*i/Math.max(1,v.original.length-1);
      const p=env.raw(t);
      if(v.route)[p[75],p[77],p[78]]=v.route[i];
      const before=env.profile.anchor(p,v);
      apply(p,f,v.channels,v.ids,env.offset);
      env.profile.follow(p,v,v.anchors[i],before);
      return pack(env.neutral(p),v.ids);
    });
  }
}
export function affected(a,b,diff,rest=[]){
  const changed=diff(a,b);
  for(const [i,j] of [[0,14],[1,17]]){
    const x=a.toes?.[i]||rest[i],y=b.toes?.[i]||rest[i];
    if(x&&y?x.some((n,k)=>Math.abs(n-y[k])>1e-6):!!x!==!!y)changed.push(j);
  }
  return zones.flatMap(([,ids])=>intersects(changed,ids)?ids:[]);
}
