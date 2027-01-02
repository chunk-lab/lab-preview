// Authored poses and imported motions share the clock. A pose contains only
// the channels the author owns. Empty beats never contain snapshots.
import {keyAt,putKey,tick} from './studio-frames.js';
import {changedParts} from './studio-adjust.js';
export const when=(v,k)=>v.at+k.at*v.length;
export function poseOwner(rows,selected){
  // Editing an earlier arm pose after adding a leg step still belongs to
  // that arm's original sequence. Never bake the newer step into that pose.
  return rows.findLastIndex(v=>!v.hidden&&(v.type==='phrase'||v.type!=='repair'&&v.ids.some(j=>selected.includes(j))));
}
export function writePose(rows,at,end,time,beat,value,initial,scope,locks){
  const selected=scope||changedParts(initial,value.p);
  const index=poseOwner(rows,selected),prev=rows[index];
  const use=prev?.type==='phrase'&&!prev.hidden&&Math.abs(prev.at-at)<.00001&&Math.abs(prev.length-(end-at))<.00001;
  const v=use?prev:{type:'phrase',at,length:end-at,keys:[],name:'ポーズの流れ',enter:0,leave:0,style:'soft'};
  const x=Math.min(.999999,tick((time-at)/v.length)),current=keyAt(v.keys,x);
  const ids=new Set([...(current?.ids||[]),...selected]);
  // A stored channel carries forward until a later pose or an explicit release.
  const past=new Map();
  for(const k of v.keys)if(k.at<x)for(const j of k.ids)past.set(j,k);
  for(const [id,k] of past)if(k.release==null||k.release>x)ids.add(id);
  for(let i=0;i<2;i++){
    const toe=value.base?.toes?.[i],old=initial.toes?.[i];
    if(toe&&old&&toe.some((n,j)=>Math.abs(n-old[j])>1e-6))ids.add(i?17:14);
  }
  if(!ids.size&&!rows.length)for(let i=0;i<=20;i++)ids.add(i);
  const list=[...ids].filter(j=>!locks.includes(j));
  if(!list.length)return rows;
  const keys=putKey(v.keys,x,{...current,...value,ids:list,lead:beat/v.length});
  const next=rows.slice();
  next[use?index:rows.length]=withKeys(v,keys);
  return next;
}
export const withKeys=(v,keys)=>({...v,keys,ids:[...new Set(keys.flatMap(k=>k.ids))]});
// A transition only connects consecutive authored positions of the same part.
// Before its first pose a part follows the running motion. After the last,
// hold the pose by default. Releases blend back to the underlying motion.
export function spans(v,x,ease){
  const groups=new Map();
  for(const id of v.ids){
    let a,b;
    for(const k of v.keys){
      if(!k.ids.includes(id))continue;
      if(k.at<=x+1e-7)a=k;else{b=k;break;}
    }
    if(a?.release!=null&&x>=a.release-1e-7)a=null;
    let u=1,f=0;
    const curve=a?.curves?.[id]||a?.style||v.style;
    if(!a){
      if(!b)continue;
      const start=Math.max(0,b.at-b.lead);
      if(x<=start||b.at<=start)continue;
      u=ease((x-start)/(b.at-start),b.style||v.style);a=b;
    }else if(b&&(a.release==null||a.release>=b.at)){
      f=curve==='hold'?0:ease((x-a.at)/(b.at-a.at),curve);
    }else if(a.release!=null){
      u=ease((a.release-x)/Math.max(1e-7,Math.min(a.lead,a.release-a.at)),curve);
    }
    const tag=[a.at,b?.at,f,u].join('/');
    if(!groups.has(tag))groups.set(tag,{a,b,f,u,ids:[]});
    groups.get(tag).ids.push(id);
  }
  return groups.values();
}
