import {dances,insert,lengths,round,trim} from './animation.js';

export const songs={short:'ショート',long:'ロング'};
export const danceOf=clip=>clip.source.startsWith('d:')?Number(clip.source.slice(2)):null;
export const spanText=(a,b)=>a.toFixed(2)+'〜'+b.toFixed(2)+'秒';
export const interval=p=>spanText(p.at,p.at+p.length);
export const originText=f=>songs[f.song]+' '+spanText(f.a,f.b);
export const refOf=item=>item?{ref:item.id,version:item.version}:{};

// 現在のポーズだけを変更。手先と足先は親の回転を継承する。
export function neutralChain(j){
  if(j===0)return [...Array(18).keys(),19];
  if(j<=3)return [...Array.from({length:12-j},(_,i)=>j+i),19];
  if(j<6)return j===4?[4,5]:[5];
  if(j>=18)return [j];
  const end=j-j%3+2;
  const out=Array.from({length:end-j+1},(_,i)=>j+i);
  if(end===11)out.push(19);
  return out;
}

// 初期振付の時間帯を曲ごとに取得。個別に置いた動きには上書きしない。
export function slots(bars,song,dance){
  const list=bars[song].phrases;
  return list.flatMap(([at,index],i)=>index===dance?[{at,end:list[i+1]?.[0]??lengths[song]}]:[]);
}
export function replaceDance(book,bars,dance,item){
  if(!dances[dance]||danceOf(item.clip)!==dance)throw Error('元の振付を選んでください');
  for(const song in songs){
    const keep=book.shows[song].filter(p=>p.preset!==dance);
    let replacements=slots(bars,song,dance).map(({at,end})=>{
      const length=round(end-at);
      return {...trim(item.clip,0,item.clip.duration),at,length,
        preset:dance,label:item.name,...refOf(item)};
    });
    for(const p of keep)replacements=insert(replacements,p);
    book.shows[song]=replacements;
  }
}
export function uses(book,item){
  const out=[];
  for(const song in songs){
    for(const p of book.shows[song]){
      if(p.ref===item.id)out.push({song,...p,old:p.version!==item.version});
    }
  }
  return out;
}
// 古い端末の保存は名前だけでは結びつけず、中身も同じときに限る。
export function linkLegacy(book){
  function link(parts){
    for(const p of parts){
      if(!p.ref&&!p.base&&!p.group){
        const match=book.library.filter(i=>i.name===p.label&&JSON.stringify(i.clip)===JSON.stringify(p.item));
        if(match.length===1)Object.assign(p,refOf(match[0]));
      }
      if(p.item.parts.length)link(p.item.parts);
    }
  }
  for(const parts of Object.values(book.shows))link(parts);
  for(const item of book.library)link(item.clip.parts);
}
