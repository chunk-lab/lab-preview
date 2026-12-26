import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../src/world/studio-three.js';
import {engine,empty} from './animation.js';
import {jumpKeys,setJumpLegs,moveJumpLegs,legPoints} from './performance.js';

const data=file=>new Float32Array(Uint8Array.from(readFileSync(new URL(file,import.meta.url))).buffer);
const poses=data('poses.bin'),steps=data('steps.bin');
const revue=new Float32Array(17900);
revue.set(poses.subarray(0,80),17820);
const catalog={acts:[],schedule:{short:[0],long:[0]}};
const anim=engine({T,score:{short:[0,1],long:[0,1]},festival:{steps,poses,revue,catalog}},new Float32Array(100));
anim.cast({idle:[[0],[.0155744,-.000038455,.438662]]},'w');
function clip(){
  const c={...empty('short',2),revue:true,heightKeys:[]};
  jumpKeys(c.heightKeys,0,2,true,.6);
  jumpKeys(c.heightKeys,1,2,true,.6);
  return c;
}
const rotation=x=>[Math.sin(x/2),0,0,Math.cos(x/2)];
function check(p,j,x){
  assert.ok(Math.abs(new T.Quaternion().fromArray(p,j*4).dot(new T.Quaternion().fromArray(rotation(x))))>.999999);
}
test('Jump IK preserves the edited chain, opposite leg, height and landing',()=>{
  const c=clip(),base=clip();
  const changes={12:rotation(.6),13:rotation(-1),14:rotation(.2)};
  assert.ok(setJumpLegs(c,.3,changes));
  const frame=anim.sample(c,.3),original=anim.sample(base,.3);
  for(const [j,x] of [[12,.6],[13,-1],[14,.2]])check(frame,j,x);
  assert.deepEqual(frame.slice(0,48),original.slice(0,48));
  assert.deepEqual(frame.slice(60),original.slice(60));
  assert.equal(frame[76],.3);
  for(const t of [0,.15,.45,.6,.7,1.3])assert.deepEqual(anim.sample(c,t),anim.sample(base,t));
  assert.ok(!setJumpLegs(c,.7,changes));
  assert.ok(!setJumpLegs(c,.3,{6:rotation(.1)}));
  assert.ok(setJumpLegs(c,.3,{17:rotation(.9)}));
  check(anim.sample(c,.3),14,.2);check(anim.sample(c,.3),17,.9);
  const edit=JSON.parse(JSON.stringify(c));
  assert.deepEqual(anim.sample(edit,.3),anim.sample(c,.3));
  const take=anim.bake({short:[],long:[]},{},{},{short:{heightKeys:c.heightKeys,tracks:{}}});
  for(const i of [7,8,9,10,11,17,18]){
    const offset=take[1+i];
    assert.ok(offset);
    assert.deepEqual(take.slice(offset,offset+80),new Float32Array(anim.sample(c,i/30)));
  }
  const saved=anim.capture(c,0,.6);
  check(anim.sample(saved,.3),14,.2);
});
test('Ankle key edits rebuild both neighbouring segments and follow the jump timing',()=>{
  const c=clip();
  for(const [t,x] of [[.2,.1],[.4,.5],[.3,.9]])setJumpLegs(c,t,{14:rotation(x)});
  check(anim.sample(c,.25),14,.5);check(anim.sample(c,.35),14,.7);
  moveJumpLegs(c,.3,.32);check(anim.sample(c,.32),14,.9);
  assert.throws(()=>moveJumpLegs(c,.32,1.3));
  moveJumpLegs(c,.32,null);check(anim.sample(c,.3),14,.3);
  setJumpLegs(c,.3,{14:rotation(.9)});
  c.heightKeys[1].at=.24;
  assert.deepEqual(legPoints(c).map(k=>k.at),[.16,.24,.36]);
  check(anim.sample(c,.24),14,.9);
});
