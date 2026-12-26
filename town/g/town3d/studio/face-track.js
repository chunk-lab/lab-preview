import {timeline} from '../../src/game/faceSpeech.js';
import {frameCount,withFaces} from './face-take.js';

export const eyes=['開く','まばたき','両目を閉じる','右ウインク','左ウインク','半目'];
export const vowels='あいうえお';
export function phonemes(text){
  // Keep only shapes and relative durations. No lyrics in the public book.
  return timeline(text).frames.map(f=>[f.vowel,Math.round(f.ms),Math.round(f.strength*3)]);
}
export function replaceCue(rows,index,item,duration){
  const next=rows.filter((_,i)=>i!==index);
  if(item){
    if(!(item.at>=0&&item.end<=duration&&item.end-item.at>=.034-1e-7))throw Error('曲の範囲内で、長さを0.034秒以上にしてください');
    if(next.some(v=>v.at<item.end&&v.end>item.at))throw Error('同じ段の区間と重なります。開始か終了を調整してください');
    next.push(item);
  }
  return next.sort((a,b)=>a.at-b.at);
}
// Low nibble: 0 natural, 1 open, 2–5 both, 6–9 right, 10–13 left.
// High nibble: 0 rest, 1–15 = five vowels × three opening levels.
const blink=[1,2,3,4,5,5,5,5,4,4,3,3,2,1];
function lid(mode,i,n){
  if(mode===0)return 1;
  if(mode===1)return blink[Math.floor(i*blink.length/n)];
  const depth=mode===5?2:4;
  const amount=Math.min(depth,Math.ceil((i+1)*depth/2),Math.ceil((n-i)*depth/3));
  return 1+amount+(mode===3?4:mode===4?8:0);
}
export function mouthFrames(item){
  const n=Math.round(item.end*30)-Math.round(item.at*30);
  const codes=new Uint8Array(n);
  lips(codes,0,n,item);
  return Array.from(codes,x=>(x>>4).toString(16)).join('');
}
function lips(codes,start,n,item){
  if(item.curve?.length===n){
    for(let j=0;j<n;j++)codes[start+j]|=parseInt(item.curve[j],16)<<4;
    return;
  }
  const {notes,level}=item,total=notes.reduce((s,v)=>s+v[1],0);
  let elapsed=0,from=0;
  for(const [v,weight,strength,hold] of notes){
    elapsed+=weight;
    const to=Math.round(elapsed*n/total);
    if(v>=0&&v<5)for(let j=from;j<to;j++){
      const peak=Math.max(1,Math.round(level*strength/3));
      const stage=item.fixed||hold?peak:Math.min(peak,j-from+1,to-j,Math.ceil((to-from)/2));
      codes[start+j]|=(v*3+stage)<<4;
    }
    from=to;
  }
}
export function compileFaces(song,track){
  if(!track?.eyes?.length&&!track?.mouth?.length)return;
  const codes=new Uint8Array(frameCount(song));
  for(const lane of ['eyes','mouth'])for(const item of track[lane]||[]){
    const start=Math.max(0,Math.round(item.at*30));
    const end=Math.min(codes.length,Math.max(start+1,Math.round(item.end*30)));
    if(end<=start)continue;
    if(lane==='eyes'){
      for(let i=start;i<end;i++)codes[i]=lid(item.mode,i-start,end-start);
    }else lips(codes,start,end-start,item);
  }
  // A non-singing interval suppresses the mouth only. Keep the original
  // notes underneath so that removing the interval restores manual work.
  for(const v of track.mute||[]){
    const end=Math.min(codes.length,Math.round(v.end*30));
    for(let i=Math.max(0,Math.round(v.at*30));i<end;i++)codes[i]&=15;
  }
  return codes;
}
export function bakeFaces(body,keys){
  return withFaces(body,compileFaces('short',keys?.short?.faces),compileFaces('long',keys?.long?.faces));
}

// Store each note's share as milliseconds when the user retimes a long tone.
// Other notes keep their actual time. Extending the clip is checked for collisions.
export function noteLengths(item){
  const total=item.notes.reduce((s,n)=>s+n[1],0);
  const ms=Math.round((item.end-item.at)*1000);
  let n=0,prev=0;
  return item.notes.map(note=>{
    n+=note[1];
    const end=Math.round(n*ms/total),length=end-prev;
    prev=end;return length;
  });
}
export function sustain(item,index,seconds){
  if(!item.notes[index]||item.notes[index][0]<0)throw Error('伸ばす母音を選んでください');
  if(!(seconds>=.034&&Number.isFinite(seconds)))throw Error('伸ばす秒数を入力してください');
  const ms=noteLengths(item);
  ms[index]=Math.round(seconds*1000);
  const notes=item.notes.map((n,i)=>[n[0],Math.max(1,ms[i]),n[2],i===index?1:n[3]||0]);
  const end=(Math.round(item.at*1000)+notes.reduce((s,n)=>s+n[1],0))/1000;
  const {curve,...rest}=item;
  return {...rest,notes,end};
}
