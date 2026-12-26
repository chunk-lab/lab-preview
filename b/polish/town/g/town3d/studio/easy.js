// A trial owns only one song. Keep library data and other songs out of its save.
import {jumpAt,jumpKeys,legPoints} from './performance.js';

const fields=['shows','layers','keys','routes'];
export function songData(book,song){
  return Object.fromEntries(fields.map(k=>[k,book[k]?.[song]]));
}
export function setSongData(book,song,data){
  for(const k of fields){
    if(data[k]!=null)(book[k]??={})[song]=structuredClone(data[k]);
    else if(book[k])delete book[k][song];
  }
}

export function selectedJump(c,t){
  const jump=jumpAt(c,t);
  if(jump)return jump;
  // The landing key itself is just outside the airborne interval.
  const previous=jumpAt(c,t-.0001);
  if(previous?.end.at===t)return previous;
}

// Return a fresh row. Never erase neighbouring height keys or silently shorten a jump.
export function editJump(c,t,cm,seconds,mode){
  const row=structuredClone(c.heightKeys||[]),draft={heightKeys:row};
  const jump=selectedJump(draft,t),remove=mode==='remove';
  const old=mode==='add'&&jump?.end.at===t?null:jump,at=old?.start.at??t;
  let keepEnd=false;
  if(old){
    const i=row.indexOf(old.start);
    keepEnd=!!old.end.arc;
    row.splice(i,keepEnd?2:3);
    if(remove){
      if(old.start.shared||row[i-1]?.arc==='down')row.splice(i,0,{at,value:0});
      return {row,at};
    }
  }else if(remove)throw Error('ジャンプの点を選んでください');
  if(!Number.isFinite(cm)||cm<1||cm>180)throw Error('高さは1〜180 cmで指定してください');
  if(!Number.isFinite(seconds)||seconds<.12)throw Error('時間は0.12秒以上で指定してください');
  const end=Math.round((at+seconds)*1000)/1000;
  if(end>c.duration)throw Error('曲の終わりを越えています。時間を短くしてください');
  const sharedEnd=keepEnd&&old.end.at===end;
  if(sharedEnd)row.splice(row.indexOf(old.end),1);
  const shared=old?old.start.shared:row.some(k=>k.at===at&&!k.value);
  const peak=jumpKeys(row,at,end,true,seconds);
  const start=row.find(k=>k.at===at);
  if(shared)start.shared=true;
  if(sharedEnd)row[row.findIndex(k=>k.at===end)]=old.end;
  if(old?.start.legKeys)start.legKeys=old.start.legKeys;
  row.find(k=>k.at===peak).value=cm/100;
  const points=legPoints(draft).filter(p=>p.jump.start===start);
  if(points.some((p,i)=>p.at<=at||p.at>=end||p.at===points[i-1]?.at))
    throw Error('脚の修正点が重なります。時間を長くしてください');
  return {row,at:peak};
}
