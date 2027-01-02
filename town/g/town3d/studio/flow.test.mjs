import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {player,newRoutine} from './routine.js';
const run=player(T);
function pose(t){
  const p=Array(80).fill(0);
  for(let j=0;j<18;j++)new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),t*(j+1)*.02).toArray(p,j*4);
  p[73]=t;
  return p;
}
const at=(r,t)=>run({duration:62,routine:{...newRoutine(),regions:r}},t,pose(t),(item,x)=>pose(10+x));
import {partSets,memberValue,replaceMember,setWindow,isoLanes} from './flow.js';
test('grouped isolation keeps one clock and separate body channels',()=>{
 const block={type:'pose',at:2,length:2,ids:[4,5,9,10],p:pose(7)};
 const changed=replaceMember(block,[4,5],{...block,p:pose(6),at:0,length:9});
 assert.equal(partSets(changed.ids).length,2);
 assert.equal(memberValue(changed,[4,5]).at,2);
 assert.equal(memberValue(changed,[4,5]).length,2);
 assert.equal(block.overrides,undefined);
 const p=at([changed],3);
 assert.deepEqual(p.slice(16,24),pose(6).slice(16,24));
 assert.deepEqual(p.slice(36,44),pose(7).slice(36,44));
 assert.deepEqual(p.slice(24,36),pose(3).slice(24,36));
 assert.deepEqual(at([changed],4),pose(4));
 assert.deepEqual(isoLanes({isolations:[block,changed,{at:4,length:2}]}),[0,1,0]);
});
test('pose insertions respect adjacent cues and work in reverse edit order',()=>{
 const key=(at,n)=>setWindow({type:'pose',insert:true,at,p:pose(n),ids:[4]}, {poses:[{at:1},{at:3}]},[{at:2.6}],4);
 const a=key(1.5,7),b=key(2,8);
 assert.equal(a.lead,.5);assert.equal(a.length,1.1);
 for(const t of [0,1,2.6,3])assert.deepEqual(at([a,b],t),pose(t));
 for(const t of [1.25,1.5,1.75,2,2.4])assert.deepEqual(at([b,a],t),at([a,b],t));
 for(const k of [a,b])assert.deepEqual(at([b,a],k.at).slice(16,20),k.p.slice(16,20));
});
