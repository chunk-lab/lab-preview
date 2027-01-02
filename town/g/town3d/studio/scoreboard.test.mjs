import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sourceCues,splitCues,nextTime,resizeRegion} from './scoreboard.js';
import {player,newRoutine,rangeTimes,isoIds,isolations} from './routine.js';
import {all,lower,subsets} from './parts.js';
const run=player(T);
function pose(t){
  const p=Array(80).fill(0);
  for(let j=0;j<18;j++)new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),t*(j+1)*.02).toArray(p,j*4);
  p[73]=t;
  return p;
}
const at=(r,t)=>run({duration:62,routine:{...newRoutine(),regions:r}},t,pose(t),(item,x)=>pose(10+x));
const edit={at:0,length:1,type:'pose',ids:[11],p:pose(2),mode:'delta',reference:pose(0)};
test('two wrist corrections never bridge intervening choreography',()=>{
 const regions=[edit,{...edit,at:10}];
 for(let i=0;i<=720;i++){
   const t=i/60,p=at(regions,t),base=pose(t);
   if(t<1||t>=10&&t<11){
     assert.deepEqual(p.slice(0,44),base.slice(0,44));assert.deepEqual(p.slice(48),base.slice(48));
     assert.notDeepEqual(p.slice(44,48),base.slice(44,48));
   }else assert.deepEqual(p,base);
 }
 assert.deepEqual(rangeTimes({...newRoutine(),regions}),[0,1,10,11]);
});
test('pose, step and independent isolation compose without leaking beyond the range',()=>{
 const step={type:'step',item:{duration:1},at:1,length:2,period:1,ids:lower};
 const arm={...edit,at:1,mode:'hold',ids:subsets.左腕};
 const neck={type:'iso',kind:29,ids:isoIds(29),at:1,length:1,amp:1};
 for(const row of [[step,arm,neck],[arm,step,neck]]){
   const p=at(row,1.25);
   assert.deepEqual(p.slice(48,72),pose(10.25).slice(48,72));
   assert.deepEqual(p.slice(36,48),arm.p.slice(36,48));
   assert.notDeepEqual(p.slice(16,24),pose(1.25).slice(16,24));
   assert.deepEqual(at(row,.99),pose(.99));assert.deepEqual(at(row,3),pose(3));
   assert.deepEqual(at(JSON.parse(JSON.stringify(row)),1.25),p);
 }
});
test('all isolation candidates move only selected joints',()=>{
 for(let kind=0;kind<isolations.length;kind++){
   const ids=isoIds(kind),v={type:'iso',kind,at:0,length:1,ids,amp:1};
   const p=at([v],.23);
   assert.notDeepEqual(p,pose(.23),isolations[kind]);
   for(let i=0;i<18;i++)if(!ids.includes(i))assert.deepEqual(p.slice(i*4,i*4+4),pose(.23).slice(i*4,i*4+4));
 }
});
test('connecting just the wrist preserves legs and respects the hold and arrival',()=>{
 const v={type:'link',at:2,length:3,p:pose(2),to:pose(5),ids:[11],rest:2,style:'sharp'};
 const wrist=p=>p.slice(44,48);
 assert.deepEqual(wrist(at([v],3.9)),wrist(v.p));
 assert.notDeepEqual(wrist(at([v],4.4)),wrist(v.p));
 assert.deepEqual(at([v],4.4).slice(48),pose(4.4).slice(48));
 assert.deepEqual(at([v],5),pose(5));
 assert.notDeepEqual(wrist(at([{...v,rest:0}],3)),wrist(v.p));
 assert.deepEqual(wrist(at([{...v,rest:'auto'}],3)),wrist(v.p));
});
test('source markers follow actual beat boundaries, not equal-width blocks',()=>{
 const bars={phrases:[[0,24]],edges:[0,.3,.7,1,1.5,1.9,2.1,2.5,2.8]};
 const s=sourceCues('short',bars,{acts:[{name:'A',sequence:[0,1,1,0],spacing:2,step:0}],schedule:{short:[0]},poses:['a','b'],steps:['x']},2.8);
 assert.deepEqual(s.poses.map(p=>p.at),[0,.7,1.5,2.1]);
 const r=splitCues(s,[{at:1,kind:'pose'}]);assert.equal(r.poses.length,5);assert.equal(s.poses.length,4);
 assert.equal(nextTime(newRoutine(),r,.7,2.8),1);
 const a={at:1,length:1};resizeRegion(a,'right',8,4);assert.equal(a.length,3);resizeRegion(a,'left',.25,4);assert.equal(a.length,3.75);
});
