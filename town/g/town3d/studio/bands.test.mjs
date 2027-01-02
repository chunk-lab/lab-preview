import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {bounds,bundle,dragBounds,fitBand,protectedBand,replaceAt,separate,splitBand,transform,members} from './bands.js';
import {newRoutine,player,rangeTimes} from './routine.js';
const arm={type:'iso',name:'右腕',at:1,length:2,period:2,ids:[6],kind:4,amp:1};
const neck={...arm,name:'首',at:2,length:3,period:1,kind:0,ids:[4,5]};
const pair=[arm,neck];
const neutral=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
const run=player(T);
const sample=(regions,t)=>run({routine:{...newRoutine(),regions}},t,neutral.slice(),()=>neutral.slice());
test('keeping clocks preserves playback, including gaps and the bake boundaries',()=>{
 const g=bundle(pair);
 assert.deepEqual(bounds([g]),{at:1,length:4});
 assert.deepEqual(rangeTimes({...newRoutine(),regions:[g]}),[1,2,3,5]);
 for(let f=0;f<360;f++)assert.deepEqual(sample([g],f/60),sample(pair,f/60));
});
test('align uses the upper band without mutating either input',()=>{
 const g=bundle(pair,true,neck);
 assert.deepEqual(g.children.map(v=>[v.at,v.length]),[[2,3],[2,3]]);
 assert.equal(arm.at,1);assert.equal(arm.period,2);
 assert.equal(g.children[0].period,3);
});
test('nested pinch stretches clocks, gaps and phases, two-finger pan only shifts',()=>{
 const g=bundle([bundle(pair),{...arm,at:6}]);
 const next=fitBand(g,3,14);
 assert.deepEqual(next.children.map(v=>[v.at,v.length]),[[3,8],[13,4]]);
 for(let i=0;i<70;i++){const p=sample([g],1+i/10);assert.ok(sample([next],3+i/5).every((q,j)=>Math.abs(q-p[j])<1e-12));}
 const moved=transform(pair,bounds(pair),dragBounds(bounds(pair),'move',.5,1,7));
 assert.deepEqual(moved.map(v=>[v.at,v.length]),[[1.5,2],[2.5,3]]);
});
test('two edge handles clamp independently and preserve opposite edge',()=>{
 assert.deepEqual(dragBounds(arm,'left',-.5,1,8),{at:.5,length:2.5});
 assert.deepEqual(dragBounds(arm,'right',9,1,8),{at:1,length:7});
 assert.deepEqual(dragBounds(arm,'move',4,2,7),{at:3,length:4});
});
test('split and extraction opt out of automatic alignment including inside groups',()=>{
 const g=bundle(pair);
 const pieces=splitBand(g,2.25);
 assert.ok(pieces.every(protectedBand));assert.ok(separate(g).every(protectedBand));
 assert.ok(protectedBand(bundle(pieces)));
 for(let i=0;i<50;i++)assert.deepEqual(sample(pieces,i/10),sample([g],i/10));
});
test('nested editing changes only selected channels, deleting final child prunes empty parent',()=>{
 const g=bundle([bundle(pair),arm]);
 const [next]=replaceAt([g],[0,0],a=>[a[0]]);
 assert.equal(next.children[1],arm);assert.equal(g.children[0].children.length,2);
 assert.deepEqual(replaceAt([next],[0,0],()=>[])[0].children,[arm]);
 assert.deepEqual(members(neck).map(v=>v.ids),[[4],[5]]);
});
