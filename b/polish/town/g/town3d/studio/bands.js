import {cropEnds} from './ends.js';
import {paced,cycleSeconds,multiplier} from './pace.js';
import {ms,endOf} from './routine.js';
import {partSets,memberValue} from './flow.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function bounds(items){
  const at=Math.min(...items.map(v=>v.at));
  return {at,length:ms(Math.max(...items.map(endOf))-at)};
}
// Children use absolute song time. Transform endpoints together to avoid drifting seams.
export function fitBand(v,at,length){
  const ratio=length/v.length;
  const out={...v,at:ms(at),length:ms(length)};
  if(paced(v)){out.speed=multiplier(v);out.period=cycleSeconds(v);}
  for(const k of paced(v)?[]:['period','originalPeriod','offset','hold','lead','enter','leave','travel','rest'])
    if(typeof v[k]==='number')out[k]=ms(v[k]*ratio);
  if(v.type==='pose'&&v.snap){out.enter=v.enter;out.leave=v.leave;}
  if(v.overrides)out.overrides=v.overrides.map(o=>{
    const {at:a,length:l,...other}=fitBand({...o,at:v.at,length:v.length},at,length);
    return other;
  });
  if(v.children)out.children=transform(v.children,v,out);
  if(v.type==='travel'&&!out.period)out.period=out.length;
  if(v.ends){
    out.ends=structuredClone(v.ends);
    for(const e of Object.values(out.ends)){
      if(e.hold!=null)e.hold=ms(e.hold*ratio);
      if(e.fade!=null)e.fade=ms(e.fade*ratio);
    }
  }
  return out;
}
export function transform(items,from,to){
  const point=x=>ms(to.at+(x-from.at)*to.length/from.length);
  return items.map(v=>{
    const at=Math.min(point(v.at),endOf(to)-.001);
    return fitBand(v,at,Math.max(.001,ms(point(endOf(v))-at)));
  });
}
export function dragBounds(v,edge,delta,ratio,duration){
  let {at,length}=v;
  const min=Math.min(length,.04);
  if(edge==='left')at=clamp(at+delta,0,endOf(v)-min),length=endOf(v)-at;
  else if(edge==='right')length=clamp(length+delta,min,duration-at);
  else{
    length=clamp(length*ratio,min,duration);
    at=clamp(at+delta+(v.length-length)/2,0,duration-length);
  }
  return {at:ms(at),length:ms(length)};
}
export function bundle(children,align=false,anchor=children[0],old={}){
  const box=align?anchor:bounds(children);
  const parts=align?children.map(v=>fitBand(v,box.at,box.length)):children;
  const ids=[...new Set(parts.flatMap(v=>v.ids))];
  return {...old,type:'group',at:box.at,length:box.length,children:parts,ids,
    name:old.name||anchor.name||'グループ',isolation:old.isolation??!children.every(v=>v.type==='step')};
}
export function members(v){
  if(v.children)return v.children;
  if(v.type==='travel'||v.insert||v.type==='link')return [];
  const sets=partSets(v.ids);
  const units=sets.length>1?sets:sets.flatMap(s=>s.ids.filter(i=>i<18).map(j=>({ids:[j,...s.ids.filter(i=>i>=18)],name:s.name})));
  return units.map(s=>({...memberValue(v,s.ids),isolation:true}));
}
export function replaceAt(root,path,fn){
  if(!path.length)return fn(root);
  const [i,...tail]=path,v=root[i],children=replaceAt(members(v),tail,fn);
  const out=root.slice();
  if(children.length)out[i]=bundle(children,false,children[0],v.children?v:{name:v.name,isolation:v.isolation??v.type!=='step',separated:v.separated});
  else out.splice(i,1);
  return out;
}
export function separate(v){
  return members(v).map(o=>({...o,separated:true}));
}
export function protectedBand(v){
  return !!v.separated||!!v.children?.some(protectedBand);
}
export function splitBand(v,at){
  if(v.children){
    const a=[],b=[];
    for(const k of v.children){
      if(endOf(k)<=at)a.push(k);
      else if(k.at>=at)b.push(k);
      else {const [x,y]=splitBand(k,at);a.push(x);b.push(y);}
    }
    return [a,b].filter(p=>p.length).map(p=>{const part=bundle(p,false,p[0],{...v,separated:true});return cropEnds(part,part.at,endOf(part),v);});
  }
  if(v.type==='travel'&&!v.period)v={...v,period:v.length};
  return [{...v,length:ms(at-v.at),leave:0,separated:true},
    {...v,at,length:ms(endOf(v)-at),offset:ms((v.offset||0)+at-v.at),enter:0,separated:true}].map(part=>cropEnds(part,part.at,endOf(part),v));
}

// A hand choice owns only the fingers. Keep the wrist, the other hand and the mic live.
export function withFingers(v,shape){
  const same=o=>o.shapeSide===shape.shapeSide;
  const item={...shape,at:v.at,length:v.length};
  if(same(v))return {...v,...item};
  const children=v.children||[v];
  return bundle([...children.filter(o=>!same(o)),item],false,v,
    v.children?v:{name:v.name,isolation:v.isolation??v.type!=='step',separated:v.separated});
}
