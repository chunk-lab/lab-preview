import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {encode,hands,easeHands,validHand} from './hands.js';
import {gesture,gestureNames,heartPose} from './gestures.js';
import {order,poseRank} from './dictionary-order.js';
import {idols} from './idol-poses.js';
import {isolations} from './routine.js';
test('new hand shapes survive storage and legacy pairs keep their original codes',()=>{
  for(let l=0;l<21;l++)for(let r=0;r<21;r++)for(const swap of [true,false]){
    const a=encode({l,r,swap});
    assert.deepEqual(hands(Math.fround(a)),{l,r,swap});
    if(l<19&&r<19)assert.equal(a,8+2*(l+19*r)+Number(swap));
    for(let i=1;i<11;i++){
      const code=easeHands(a,encode({l:20,r:20,swap}),i/11);
      assert.ok(validHand(code));assert.equal(Math.fround(code),code);
      assert.equal(hands(code).swap,swap);
    }
  }
});
test('wave meters change only the selected pivot, palm turn has its own axis',()=>{
  const results=[];
  for(let k=41;k<=44;k++){
    const get=amp=>gesture(T,idols[15].p.slice(),k,.25,amp);
    const zero=get(0),full=get(1),half=get(.5);
    const pivot=[6,7,8,8][k-41];
    for(let j=0;j<18;j++){
      const q=p=>new T.Quaternion().fromArray(p,4*j).normalize();
      const change=q(zero).angleTo(q(full));
      if(j===pivot||j===pivot+3){
        assert.ok(change>.4);assert.ok(Math.abs(q(zero).angleTo(q(half))-change/2)<1e-5);
      }else assert.ok(change<1e-5);
    }
    results.push(full);
  }
  assert.notDeepEqual(results[2],results[3]);
});
test('heart poses retain footwork, microphone side and normalized rotations',()=>{
  for(const {name,p} of idols.filter(v=>v.group===1)){
    const h=heartPose(T,p.slice(),name);
    assert.deepEqual(h.slice(48,79),p.slice(48,79));
    assert.equal(hands(h[79]).swap,hands(p[79]).swap);
    assert.ok(hands(h[79]).l>=19);
    for(let n=24;n<48;n+=4)assert.ok(Math.abs(Math.hypot(...h.slice(n,n+4))-1)<.00001);
  }
});
test('grouping is a permutation of stable IDs',()=>{
  for(const [key,n] of [['step',41+gestureNames.length],['iso',isolations.length]]){
    const cards=Array.from({length:n},(_,id)=>({id}));
    assert.deepEqual(order(cards,key).sort((a,b)=>a.id-b.id),cards);
  }
  assert.equal(poseRank('エアハート'),poseRank('胸元ハート'));
  assert.equal(poseRank('スタージャンプ'),poseRank('横へジャンプ'));
});
