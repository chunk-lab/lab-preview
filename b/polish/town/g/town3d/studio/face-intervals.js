import {mouthFrames,noteLengths} from './face-track.js';

const tick=t=>Math.round(t*30);
const ms=t=>Math.round(t*1000);

// Keep the original opening at a cut, even in the middle of a vowel.
// The editable notes keep real durations. Only edited clips carry a compact
// envelope (one digit per frame), dropped when changing the notes or level.
function portion(item,a,b){
  const lengths=noteLengths(item),notes=[];
  let pos=ms(item.at),continues=a===pos&&item.continues;
  for(const [i,n] of item.notes.entries()){
    const end=pos+lengths[i],len=Math.min(b,end)-Math.max(a,pos);
    if(pos<a&&a<end)continues=true;
    if(len>0)notes.push([n[0],len,n[2],item.fixed||n[3]?1:0]);
    pos=end;
  }
  const at=a/1000,end=b/1000;
  const curve=mouthFrames(item).slice(tick(at)-tick(item.at),tick(end)-tick(item.at));
  return {at,end,notes,level:item.level,curve,...(continues?{continues:true}:{})};
}

export function splitCue(rows,index,time){
  const item=rows[index],point=ms(time);
  if(!item||!Number.isFinite(point)||point-ms(item.at)<34||ms(item.end)-point<34)
    throw Error('選んだ区間の内側に再生位置を合わせてください');
  const [left,right]=item.notes
    ? [portion(item,ms(item.at),point),portion(item,point,ms(item.end))]
    : [{at:item.at,end:point/1000},{at:point/1000,end:item.end}];
  return [...rows.slice(0,index),left,right,...rows.slice(index+1)];
}

export function joinCues(rows,index){
  const a=rows[index],b=rows[index+1];
  if(!a||!b||a.end>b.at)throw Error('結合できる次の区間がありません');
  const item={at:a.at,end:b.end};
  if(a.notes){
    const x=portion(a,ms(a.at),ms(a.end)),y=portion(b,ms(b.at),ms(b.end));
    const level=Math.max(x.level,y.level);
    for(const v of [x,y])for(const note of v.notes)note[2]=Math.max(1,Math.round(v.level*note[2]/3))*3/level;
    const gap=ms(b.at)-ms(a.end);
    if(gap)x.notes.push([-1,gap,3,0]);
    else if(y.continues&&x.notes.at(-1)[0]===y.notes[0][0]&&x.notes.at(-1)[2]===y.notes[0][2]&&x.notes.at(-1)[3]===y.notes[0][3]){
      x.notes.at(-1)[1]+=y.notes.shift()[1];
    }
    item.level=level;
    item.notes=x.notes.concat(y.notes);
    if(x.continues)item.continues=true;
    item.curve=x.curve+'0'.repeat(tick(b.at)-tick(a.end))+y.curve;
  }
  return [...rows.slice(0,index),item,...rows.slice(index+2)];
}
