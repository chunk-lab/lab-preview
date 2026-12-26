import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {adjustParts} from './part-pad.js';

function fixture(){
  const stage=new T.Group(),bones=Array.from({length:18},()=>new T.Bone());
  stage.rotation.y=.7;
  const parent=[-1,0,1,2,3,4,3,6,7,3,9,10,0,12,13,0,15,16];
  bones.forEach((b,i)=>{
    (bones[parent[i]]||stage).add(b);
    b.position.y=i>=12?-.2:.12;
  });
  const pos=i=>bones[i].getWorldPosition(new T.Vector3());
  const rot=i=>bones[i].getWorldQuaternion(new T.Quaternion());
  const move=(j,x,a,linked=true,pins=[],locks=[])=>adjustParts({T,bones,stage},j,[x,0,0],[a,0,0],linked,new Set(pins),locks);
  return {pos,rot,move,stage,bones};
}
test('chest slide preserves orientation, yaw and bone lengths in a turned pose',()=>{
  const {pos,rot,move,stage,bones}=fixture();
  const start=pos(3),r=rot(3),offsets=bones.map(b=>b.position.clone());
  const {step}=move(3,2,0);
  const d=pos(3).sub(start).applyQuaternion(stage.quaternion.clone().invert());
  assert.ok(Math.abs(d.x-2*step)<.001);
  assert.ok(rot(3).angleTo(r)<1e-6);
  bones.forEach((b,i)=>assert.ok(b.position.equals(offsets[i])));
});
test('rotation keeps the pivot fixed and isolates head orientation unless linked',()=>{
  for(const linked of [true,false]){
    const {pos,rot,move}=fixture();
    const start=pos(3),head=rot(5);
    move(3,0,22.5,linked);
    assert.ok(start.distanceTo(pos(3))<1e-7);
    assert.ok(Math.abs(rot(5).angleTo(head)-(linked?Math.PI/8:0))<1e-6);
  }
});
test('pad pins and live joint locks block direct manipulation',()=>{
  for(const [pins,locks] of [[[3],[]],[[],[3]]]){
    const {pos,rot,move}=fixture();
    const start=pos(3),q=rot(3);
    move(3,2,45,true,pins,locks);
    assert.ok(start.distanceTo(pos(3))<1e-7&&rot(3).angleTo(q)<1e-6);
  }
});
