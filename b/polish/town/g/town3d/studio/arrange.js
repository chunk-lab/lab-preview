// 編集専用。元曲は空いている部分だけをブロックとして見せ、変更分だけを保存する。
import {clamp,copy,dances,daily,empty,insert,lengths,round,section} from './animation.js';

export const end=p=>round(p.at+p.length);
export const atTime=(list,t)=>list.find(p=>p.at<=t&&t<end(p))||list.at(-1);
const min=.08;
export function blocks(book,bars,song){
  const phrases=bars[song].phrases;
  let all=phrases.map(([at,dance],i)=>({
    base:true,dance,label:dances[dance],baseAt:at,baseLength:round((phrases[i+1]?.[0]??lengths[song])-at),at,length:round((phrases[i+1]?.[0]??lengths[song])-at),
    item:{...empty(song,lengths[song]),revue:true},in:at
  }));
  for(const p of book.shows[song])all=insert(all,p);
  return all;
}
export function storeBlocks(book,song,list){
  book.shows[song]=list.filter(p=>!(p.base&&p.at===p.in&&(p.rate||1)===1&&!p.divided&&p.length<=p.baseLength));
}
export function fit(p,at,length){
  if(!(length>0))throw Error('区間が短すぎます');
  return {...p,at,length};
}
function pack(list){
  let at=0;
  return list.map(p=>{const out={...p,at};at=end(out);return out;});
}
export function rearrange(parts,from,to,swap){
  const out=parts.slice(),a=parts[from],b=parts[to];
  if(swap){
    out[from]=fit(b,a.at,a.length);
    out[to]=fit(a,b.at,b.length);
  }else{
    out.splice(from,1);out.splice(to>from?to-1:to,0,a);
  }
  return pack(out);
}
export function boundary(parts,i,t){
  const a=parts[i-1],b=parts[i],out=parts.slice();
  if(!a||!b||end(b)-a.at<2*min)return out;
  const point=round(clamp(t,a.at+min,end(b)-min));
  out[i-1]=fit(a,a.at,round(point-a.at));out[i]=fit(b,point,round(end(b)-point));
  return out;
}
export function split(parts,i,time){
  const p=parts[i],cut=round(time-p.at);
  if(cut<min||p.length-cut<min)throw Error('分割点をブロックの内側に移動してください');
  const out=parts.slice();
  out.splice(i,1,{...p,length:cut,divided:true},
    {...p,at:round(time),length:round(p.length-cut),in:round(p.in+cut*(p.rate||1)),divided:true});
  return out;
}
export function pushIn(parts,i,part,duration=Infinity){
  const out=parts.slice();out.splice(i,0,part);
  return pack(out).filter(p=>p.at<duration).map(p=>end(p)>duration?{...p,length:round(duration-p.at)}:p);
}
export function snapTime(edges,time){
  return edges.reduce((a,b)=>Math.abs(b-time)<Math.abs(a-time)?b:a,time<edges[0]?edges[0]:edges.at(-1));
}
export function visibleClip(p){
  const rate=p.rate||1;
  if(!p.in&&rate===1&&p.length===p.item.duration)return copy(p.item);
  const clip=empty('stand',p.length);
  clip.parts=[{...copy(p),at:0,rate}];
  return clip;
}
export function groupOf(p){
  if(!p)return null;
  if(p.group)return p.group;
  if(p.ref)return 'ref:'+p.ref;
  if(p.base)return 'd:'+p.dance;
  if(p.item.source.startsWith('d:')||daily[p.item.source])return p.item.source;
  return null;
}
export function describe(p,book){
  const saved=book.library.find(x=>x.id===p.ref);
  return {key:groupOf(p),name:p.label,type:saved?.type||p.kind||(p.item.parts.length>1?'ルーチン':'動き')};
}
export function childAt(p,t){
  if(!p||p.divided||p.in||p.base||Object.values(p.item.tracks).some(row=>row.length))return;
  const rate=p.rate||1;
  const child=p.item.parts.find(q=>q.at<=(t-p.at)*rate+.00001&&(t-p.at)*rate<end(q)-.00001);
  if(!child)return;
  const at=round(p.at+child.at/rate),last=round(p.at+end(child)/rate);
  if(last>end(p)+.001)return;
  return {...child,at,length:round(last-at),rate:(child.rate||1)*rate};
}
function match(p,key){return key&&groupOf(p)===key;}
export function targets(book,bars,key){
  const hits=[];
  if(!key)return hits;
  function scan(list,song,base,scale){
    for(const p of list){
      const at=round(base+p.at*scale);
      if(match(p,key)){hits.push({song,at});continue;}
      if(!p.base&&!p.divided&&!p.in&&p.item.parts.length)scan(p.item.parts,song,at,scale/(p.rate||1));
    }
  }
  for(const song in lengths)scan(blocks(book,bars,song),song,0,1);
  return hits;
}
// 新しい動きを元の枠に収める。速度は変えず、枠の長さで繰り返す。
export function updateLinked(book,bars,origin,clip,name,saved){
  const key=origin.key;
  if(!key)throw Error('この区間には共通の保存元がありません');
  let count=0;
  function apply(p){
    if(match(p,key)){
      count++;
      const originStart=p.base?p.baseAt:0;
      const offset=p.divided?Math.max(0,p.in-originStart):0;
      const out={at:p.at,length:p.length,label:name,item:copy(clip),in:offset,group:saved?'ref:'+saved.id:key,kind:origin.type,divided:p.divided};
      if(p.preset!=null)out.preset=p.preset;
      else if(p.base&&p.at===p.in)out.preset=p.dance;
      if(saved){out.ref=saved.id;out.version=saved.version;}
      else if(p.ref){out.ref=p.ref;out.version='live';}
      return out;
    }
    if(p.base||p.divided||p.in||!p.item.parts.length)return p;
    const parts=p.item.parts.map(apply);
    if(parts.every((a,i)=>a===p.item.parts[i]))return p;
    return {...p,version:'live',item:{...p.item,parts}};
  }
  for(const song in lengths)storeBlocks(book,song,blocks(book,bars,song).map(apply));
  if(!count)throw Error('配置が変わりました。ライブから読み直してください');
  return count;
}

// 空白も独立した枠。元の振りは「初期化」まで復活させない。
export function gap(at,last,pose,beat=false){
  const length=round(last-at);
  const item=empty('gap',length);
  if(beat)item.beat=true;
  else if(pose){
    item.still=pose.slice();
    if(pose.mic){item.stillMic=pose.mic.slice();item.hasMic=true;}
  }
  return {label:beat?'ビート待機':'完全静止',gap:true,at,length,item,in:0};
}
export function erase(list,a,b,pose,beat=false){
  if(b<=a)throw Error('削除範囲を確認してください');
  return insert(list,gap(a,b,pose,beat));
}
export function sizePlan(list,i,start,last){
  const old=list[i],item={...old,at:start,length:round(last-start),divided:true};
  if(item.length<.05||start<0||last>end(list.at(-1))+.001)throw Error('曲の範囲内で長さを指定してください');
  const conflict=list.filter((p,n)=>i!==n&&!p.gap&&end(p)>start+.0001&&p.at<last-.0001);
  const replace=()=>insert(erase(list,old.at,end(old)),item);
  function shift(){
    const right=round(last-end(old)),left=round(start-old.at),duration=end(list.at(-1));
    let out=erase(list,old.at,end(old));
    if(right>0){
      const tail=list.slice(i+1).map(p=>({...p,at:round(p.at+right)})).filter(p=>p.at<duration);
      out=[...list.slice(0,i),item,...tail.map(p=>end(p)>duration?{...p,length:round(duration-p.at)}:p)];
    }else if(left<0){
      let head=list.slice(0,i).map(p=>({...p,at:round(p.at+left)})).filter(p=>end(p)>0);
      head=head.map(p=>p.at<0?{...p,in:p.in-p.at*(p.rate||1),at:0,length:end(p)}:p);
      out=[...head,item,...list.slice(i+1)];
    }
    return out;
  }
  return {conflict,replace,shift};
}
