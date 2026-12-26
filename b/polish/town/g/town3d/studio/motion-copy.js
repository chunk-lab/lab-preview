// The clipboard holds a detached interval, in seconds. Keep point identities
// separate from the sampled backing motion so a pasted join can be replaced.
import {bake,blocked,cutLinks,intersects,selection} from './edit-points.js';
import {ms,endOf} from './routine.js';
import {splitBand} from './bands.js';
const clone=structuredClone;
const inside=(k,a,b)=>a<=k.at&&k.at<=b;
const take=(v,ids)=>v.ids.filter(j=>ids.includes(j));
const shifted=(v,delta)=>{
  const out=clone(v);
  for(const name of ['at','end','start','stop','until'])if(v[name]!=null)out[name]=ms(v[name]+delta);
  return out;
};
export function collect(d,{range,keys,ids,clipOnly},env){
  const times=selection(d,keys,range);
  if(!times.length)throw Error('編集点か範囲を選んでください');
  const a=times[0],b=times.at(-1);
  const points=d.points.filter(k=>(range?inside(k,a,b):keys.includes(k.id))&&intersects(k.ids,ids))
    .map(k=>({...k,ids:take(k,ids)}));
  if(!range&&!points.length)throw Error('選んだ部位の点がありません');
  const mask=range?ids:[...new Set(points.flatMap(k=>k.ids))];
  const links=[];
  for(const v of d.links){
    if(v.end<=a||v.at>=b)continue;
    const use=take(v,mask).filter(j=>range||[v.at,v.end].every(t=>points.some(k=>k.at===t&&k.ids.includes(j))));
    if(use.length)links.push({...v,ids:use,at:Math.max(a,v.at),end:Math.min(b,v.end)});
  }
  const result={a,b,ids:mask,points,links,clipOnly,range:!!range};
  if(range){
    // Capture the mixed backing once. No replay of the source choreography
    // or dependence on its future edits is needed at the paste destination.
    const raw=env.backing(points.map(k=>k.id));
    result.clip=bake({at:a,end:b,ids:mask},t=>raw(t===b?b-.000001:t),env.neutral);
    result.mic=mask.includes(19)&&mask.includes(20)?d.mic.filter(v=>v.at<b&&v.end>a)
      .map(v=>({...v,at:Math.max(a,v.at),end:Math.min(b,v.end)})):[];
  }
  return clone(result);
}
function check(d,a,b,ids){
  if(d.locks.some(v=>v.at<=b&&v.end>=a&&intersects(v.ids,ids)))
    throw Error('選択した部位に固定があります。範囲を変えるか固定を解除してください');
}
function splitRows(rows,a,b,ids){
  const tmp={links:rows||[]};cutLinks(tmp,a,b,ids);return tmp.links;
}
function trimPoints(d,match,ids){
  d.points=d.points.flatMap(k=>{
    if(!match(k))return [k];
    const rest=k.ids.filter(i=>!ids.includes(i));
    return rest.length?[{...k,ids:rest}]:[];
  });
}
function trimBands(regions,a,b,ids){
  return regions.flatMap(v=>{
    if(v.type==='travel'||endOf(v)<=a||v.at>=b||!intersects(v.ids,ids))return [v];
    if(v.children){
      const children=trimBands(v.children,a,b,ids);
      return children.length?[{...v,children,ids:[...new Set(children.flatMap(k=>k.ids))]}]:[];
    }
    const rest=v.ids.filter(j=>!ids.includes(j)),parts=[];
    if(v.at<a)parts.push(splitBand(v,a)[0]);
    if(rest.length){
      let mid=v.at<a?splitBand(v,a)[1]:v;
      if(endOf(mid)>b)mid=splitBand(mid,b)[0];
      parts.push({...mid,ids:rest});
    }
    if(endOf(v)>b)parts.push(splitBand(v,b)[1]);
    return parts;
  });
}
export function removeMotion(r,source){
  const d=r.edits,{a,b,ids,points,range}=source;
  check(d,a,b,ids);
  trimPoints(d,k=>points.some(x=>x.id===k.id),ids);
  if(range){
    d.clips=splitRows(d.clips,a,b,ids);
    cutLinks(d,a,b,ids);
    if(ids.includes(19)&&ids.includes(20))d.mic=splitRows(d.mic,a,b,ids);
    if(!source.clipOnly&&r.regions)r.regions=trimBands(r.regions,a,b,ids);
  }else{
    d.links=d.links.flatMap(v=>{
      const rest=v.ids.filter(i=>!points.some(p=>(p.at===v.at||p.at===v.end)&&p.ids.includes(i)));
      return rest.length?[{...v,ids:rest}]:[];
    });
  }
}
export function pasteMotion(d,source,at,duration,newId,next,moving=false){
  const {a,b,ids,range}=source,delta=ms(at-a),end=ms(b+delta);
  if(!Number.isFinite(at)||at<0||end>duration+.0005)throw Error('貼り付け先の長さが足りません');
  check(d,at,end,ids);
  if(moving)check(d,Math.min(a,at),Math.max(b,end),ids);
  const points=source.points.map(v=>({...shifted(v,delta),id:newId()}));
  if(range){
    // A point on the far boundary belongs to the following interval
    // unless this selection explicitly carries a point there.
    trimPoints(d,k=>k.at>=at&&k.at<end,ids);
    for(const k of points)if(k.at===end)trimPoints(d,p=>p.at===end,k.ids);
    cutLinks(d,at,end,ids);
    d.clips=splitRows(d.clips,at,end,ids);
    d.clips.push(shifted(source.clip,delta));
    if(source.mic.length){
      d.mic=splitRows(d.mic,at,end,ids);
      d.mic.push(...source.mic.map(v=>shifted(v,delta)));
    }
  }
  for(const k of points){
    delete k.edgeId;delete k.stops;delete k.remaining;delete k.poseOrder;
    if(range){k.until=Math.min(k.until??end,end);k.rangeOnly=true;}
    else{
      trimPoints(d,p=>p.at===k.at,k.ids);
      if(!k.authored&&k.until==null&&next)k.until=next(k.at);
      for(const v of d.links.slice())if(v.at<=k.at&&v.end>k.at)cutLinks(d,k.at,v.end,k.ids);
    }
    d.points.push(k);
  }
  d.points.sort((l,r)=>l.at-r.at);
  for(const link of source.links){
    const v=shifted(link,delta);
    cutLinks(d,v.at,v.end,v.ids);
    d.links.push(v);
  }
  return {points,end};
}
