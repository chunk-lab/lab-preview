import {groups,all} from './parts.js';
import {ms,endOf} from './routine.js';

export function partSets(ids){
  return groups.flatMap(([name,list])=>{
    const selected=list.filter(id=>ids.includes(id));
    return selected.length?[{name,ids:selected}]:[];
  });
}
export function partsTitle(ids){
  if(ids.length===all.length)return '全身';
  const parts=partSets(ids);
  return parts.map(p=>p.name).join('＋')||'部位を選択';
}

// A block has a single clock. Overrides only carry the channels they own.
export function replaceMember(block,ids,value){
  const next={...block};
  const overrides=(block.overrides||[]).map(o=>({...o,ids:o.ids.filter(i=>!ids.includes(i))})).filter(o=>o.ids.length);
  if(value){
    const {overrides:unused,at,length,offset,...member}=value;
    overrides.push({...member,ids:ids.slice()});
  }
  next.overrides=overrides;
  return next;
}
export function memberValue(block,ids){
  const item=block.overrides?.find(o=>ids.every(i=>o.ids.includes(i)))||block;
  const {overrides,...data}=item;
  return {...data,at:block.at,length:block.length,ids:ids.slice(),offset:block.offset};
}
export function setWindow(v,source,keys,duration){
  const times=[0,...source.poses.map(p=>p.at),...keys.map(p=>p.at),duration];
  let left=0,right=duration;
  for(const n of times){
    if(n<v.at&&n>left)left=n;
    if(n>v.at&&n<right)right=n;
  }
  v.lead=ms(v.at-left);
  v.length=ms(right-v.at);
  return v;
}
export function isoLanes(data){
  const lanes=[];
  return data.isolations.map(p=>{
    let i=lanes.findIndex(end=>end<=p.at);
    if(i<0)i=lanes.length;
    lanes[i]=endOf(p);
    return i;
  });
}
