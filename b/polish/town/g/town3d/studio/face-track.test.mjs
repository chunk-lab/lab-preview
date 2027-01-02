import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {engine} from './animation.js';
import {replaceCue,phonemes,compileFaces,bakeFaces} from './face-track.js';
import {readTake,shortFrames,faceFrames} from './face-take.js';
import {takeStride} from './equipment.js';
import {songData,setSongData} from './easy.js';
import {publicationBook} from './publication.js';

const wink={at:1,end:2,mode:3},mouth={at:0,end:2,notes:[[4,100,3]],fixed:true,level:2};
const faces={eyes:[wink],mouth:[mouth]};
test('independent lanes combine, blink settles, wink sides distinguish character right and left',()=>{
  const f=compileFaces('short',faces);
  assert.equal(f[0],14<<4);assert.equal(f[40],14<<4|9);assert.equal(f[60],0);
  assert.equal(compileFaces('short',{eyes:[{...wink,mode:4}]})[40],13);
  const blink=compileFaces('short',{eyes:[{...wink,mode:1,end:1.23}]});
  assert.equal(blink[33],5);assert.equal(blink[37],0);
  assert.equal(compileFaces('short',{eyes:[{...wink,mode:0}]})[40],1);
  assert.equal(compileFaces('short',{eyes:[{...wink,mode:5}]})[40],3);
});
test('lyrics become just weighted vowels, with rests and manual correction',()=>{
  const notes=phonemes('きょう、あ！');
  assert.deepEqual(notes.map(v=>v[0]),[4,2,-1,0,-1]);
  assert.ok(phonemes('hello').every(n=>n.every(Number.isFinite)));
  notes[0][0]=1;
  const f=compileFaces('long',{mouth:[{at:1,end:4,level:3,notes}]});
  assert.equal(f[33]>>4,6);assert.equal(f[119],0);
});
test('editing a lane is immutable, sorted, non-overlapping and bounded',()=>{
  const before=[wink],v={at:0,end:1,mode:0};
  assert.deepEqual(replaceCue(before,-1,v,2),[v,wink]);
  assert.deepEqual(replaceCue(before,0,v,2),[v]);
  assert.deepEqual(replaceCue(before,0,null,2),[]);
  for(const bad of [{at:-1,end:1},{at:.5,end:1.6},{at:2,end:4},{at:0,end:.01}])
    assert.throws(()=>replaceCue(before,-1,bad,3));
  assert.deepEqual(before,[wink]);
});
test('draft, easy mode and live publication preserve lanes without touching the other song',()=>{
  const book={revision:'a',library:[],shows:{short:[],long:[]},keys:{short:{tracks:{},faces},long:{tracks:{}}}};
  const work=structuredClone(book);
  setSongData(work,'short',JSON.parse(JSON.stringify(songData(book,'short'))));
  work.keys.short.faces.eyes[0].mode=4;
  const published=publicationBook(book,work,{kind:'live'},'b');
  assert.equal(published.keys.short.faces.eyes[0].mode,4);
  assert.equal(book.keys.short.faces.eyes[0].mode,3);
  assert.deepEqual(published.keys.long,book.keys.long);
});
test('face-only bake works over the untouched base motion and short/long clocks stay separate',()=>{
  const e=engine({T,score:{short:[0,0],long:[0,0]}},[]);
  const base={short:[],long:[]};
  assert.equal(e.bake(base).length,1);
  const data=e.bake(base,{}, {},{long:{tracks:{},faces}});
  const take=readTake(new Float32Array(data.buffer.slice(0)));
  assert.equal(take.body.length,8911);assert.equal(take.faces.length,faceFrames);
  assert.equal(take.faces[40],0);assert.equal(take.faces[shortFrames+40],14<<4|9);
  assert.equal(take.body[shortFrames+41],0);
});
test('legacy v1–3 body offsets, mic and equipment survive the optional byte tail',()=>{
  for(const version of [1,2,3]){
    const base=new Float32Array(8911+takeStride(version));
    base[0]=version;base[1]=8911;base[base.length-1]=2;
    assert.equal(bakeFaces(base,{}),base);assert.equal(readTake(base).faces,null);
    const withTrack=bakeFaces(base,{short:{faces}}),t=readTake(withTrack);
    assert.equal(withTrack.byteLength-base.byteLength,8912);
    assert.equal(t.version,version);assert.deepEqual(t.body.slice(1),base.slice(1));
    assert.equal(t.faces[40],14<<4|9);
    assert.equal(readTake(withTrack.slice(0,-1)),undefined);
  }
});

import {noteLengths,sustain} from './face-track.js';
import {suggest,voiceFrame} from './singing.js';

test('a long note changes one duration and holds exactly two seconds across all 60 frames',()=>{
  const start={at:1,end:1.6,level:3,notes:[[1,200,3],[0,200,3],[4,200,3]]};
  const item=sustain(start,1,2);
  assert.equal(item.end,3.4);
  assert.deepEqual(noteLengths(item),[200,2000,200]);
  const f=compileFaces('long',{mouth:[item]});
  assert.ok(f.slice(36,96).every(v=>v===48));
  assert.equal(f[35]>>4,4);assert.equal(f[96]>>4,13);
  assert.equal(f[102],0);
  assert.throws(()=>sustain(start,1,-1));
  assert.throws(()=>sustain({...start,notes:[[-1,100,3]]},0,1));
});
test('quiet frames and an isolated frequency are not classified as singing',()=>{
  const bins=new Float32Array(300);
  assert.equal(voiceFrame(bins,1)[0],0);
  bins[24]=40;assert.equal(voiceFrame(bins,1)[0],0);
  bins[48]=38;bins[72]=31;bins[96]=25;
  assert.ok(voiceFrame(bins,1)[0]>.6);
});
test('vocal proposals skip rests, preserve sustained shapes, and protect manual intervals',()=>{
  const frames=Array.from({length:300},(_,i)=>i>=30&&i<120||i>=180&&i<240?[.85,30,32,0]:[0,0,0,0]);
  const result=suggest(frames);
  assert.equal(result.length,2);
  assert.ok(result.every(cue=>cue.auto&&cue.notes.length===1&&cue.notes[0][3]));
  const f=compileFaces('short',{mouth:result});
  assert.equal(f[20],0);assert.equal(f[150],0);assert.equal(f[280],0);
  assert.ok(f.slice(34,116).every(code=>code===48));
  const checked=suggest(frames,[{at:1.9,end:2.35}]);
  assert.equal(checked.length,3);
  assert.ok(checked.every(cue=>cue.end<=1.9||cue.at>=2.35));
  assert.deepEqual(suggest([]),[]);
});

import {joinCues,splitCue} from './face-intervals.js';

test('mute survives save and reanalysis, closes only the mouth and is reversible',()=>{
  const mute=[{at:1.2,end:1.8}],track={...faces,mute};
  const saved=JSON.parse(JSON.stringify({short:{tracks:{},faces:track}}));
  const f=readTake(bakeFaces(new Float32Array(1),saved)).faces;
  assert.equal(f[35],14<<4|9);
  assert.equal(f[36],9);assert.equal(f[53],9);assert.equal(f[54],14<<4|9);
  assert.equal(compileFaces('short',faces)[40],14<<4|9);
  const proposals=suggest(Array.from({length:120},()=>[.9,32,30,1]),mute);
  assert.equal(proposals.length,2);
  assert.ok(proposals.every(v=>v.end<=1.2||v.at>=1.8));
  assert.deepEqual(joinCues(splitCue(mute,0,1.5),0),mute);
});
test('split and rejoin preserve every frame inside a vowel and a long tone',()=>{
  const original=[{at:.059,end:3.02,auto:true,level:3,notes:[[4,220,3],[0,2360,3,1],[1,381,3]]}];
  const animation=mouth=>compileFaces('short',{mouth});
  for(const cut of [.133,.279,1.215,2.946]){
    const parts=splitCue(original,0,cut);
    assert.equal(parts[0].end,cut);assert.equal(parts[1].at,cut);
    assert.ok(parts.every(v=>!v.auto));assert.equal(original[0].auto,true);
    assert.deepEqual(animation(parts),animation(original));
    const merged=joinCues(JSON.parse(JSON.stringify(parts)),0);
    assert.deepEqual(animation(merged),animation(original));
    assert.deepEqual(noteLengths(merged[0]),[220,2360,381]);
  }
  for(const t of [0,.06,3.02,4,NaN])assert.throws(()=>splitCue(original,0,t));
  assert.throws(()=>joinCues(original,0));
});
test('merge preserves the gap, opening levels and edits after a cut',()=>{
  const source=[mouth,{...mouth,level:1,at:2.55,end:4}];
  const merged=joinCues(source,0);
  assert.deepEqual(compileFaces('short',{mouth:merged}),compileFaces('short',{mouth:source}));
  assert.equal(merged[0].notes[1][0],-1);
  const changed=sustain(merged[0],0,2.4);
  assert.equal(changed.end,4.4);assert.ok(!changed.curve);
});
