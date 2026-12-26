import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {arms,wideHands} from './gesture-data.js';
import {encode,hands,easeHands,validHand,labels} from './hands.js';
import {gesture,gestureNames,heartPose} from './gestures.js';
import {order,poseRank} from './dictionary-order.js';
import {idols} from './idol-poses.js';
import {isolations} from './routine.js';
test('new hand shapes survive storage and legacy pairs keep their original codes',()=>{
  for(let l=0;l<labels.length;l++)for(let r=0;r<labels.length;r++)for(const swap of [true,false]){
    const a=encode({l,r,swap});
    assert.deepEqual(hands(Math.fround(a)),{l,r,swap});
    if(l<19&&r<19)assert.equal(a,8+2*(l+19*r)+Number(swap));
    else if(l<=20&&r<=20)assert.equal(a,730+15*730**2+2*(l+21*r)+Number(swap));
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

test('OK transitions are lossless in Float32, including the largest pair and either mic side',()=>{
  assert.equal(labels[21],'オッケー');
  for(const swap of [true,false])for(let l=0;l<22;l++)for(let r=0;r<22;r++){
    const a=encode({l,r,swap}),b=encode({l:21,r:21,swap});
    for(const [from,to] of [[a,b],[b,a]])for(const i of [1,5,6,10]){
      const code=easeHands(from,to,i/11);
      assert.ok(validHand(code));assert.equal(Math.fround(code),code);
      assert.deepEqual(hands(code),hands(i<=5?from:to));
    }
  }
});
test('new hand shapes use unit rotations and curl the index toward the palm on both rigs',()=>{
  for(const bank of [arms,wideHands])for(const side of bank)for(const mode of ['half','kyun','ok']){
    const {frame,shape}=side[mode];
    assert.equal(shape.length,15);
    for(const v of [frame,...shape])assert.ok(Math.abs(Math.hypot(...v)-1)<.000002);
    const q=new T.Quaternion();
    for(const v of shape.slice(0,3))q.multiply(new T.Quaternion(...v));
    const tip=new T.Vector3(0,1,0).applyQuaternion(q);
    assert.ok(tip.z<-.25);
  }
});
test('one-handed kyun rolls the forearm without twisting the wrist or moving the opposite arm',()=>{
  const p=idols[15].p.slice(),right=p.slice(24,36);
  heartPose(T,p,'片手の小さな愛');
  const wrist=new T.Quaternion().fromArray(p,44).multiply(new T.Quaternion(-.068368,.060233,.15926,.983023).invert());
  const axis=new T.Vector3(...arms[1].lower).normalize();
  assert.ok(Math.abs(new T.Vector3(wrist.x,wrist.y,wrist.z).dot(axis))<1e-5);
  assert.deepEqual(p.slice(24,36),right);
});
