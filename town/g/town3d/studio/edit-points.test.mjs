import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {planHolds,blankEdits,bakeMotion,syncEnds,applyEdits,carry,selection,connect,freeze,movePoint,put,point,affected,seams} from './edit-points.js';
import {changedParts} from './studio-adjust.js';
const right=[6,7,8,20],left=[9,10,11,19];
const pose=x=>{
  const a=Array(80).fill(0);
  for(let j=0;j<18;j++)a[4*j+3]=1;
  for(const j of [6,9])new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),x).toArray(a,4*j);
  return a;
};
function setup(){
  const d=blankEdits();
  const sample=t=>{const p=pose(0);carry(p,d,t);applyEdits(p,d,t,[0,0,0]);return p;};
  const env={T,neutral:p=>p,profile:{anchor:()=>({})},sample};
  for(let i=0;i<5;i++)put(d,point(pose(i/2),right.concat(left),{at:i,id:i}));
  return {d,sample,env};
}
test('placing sequential keys holds the latest pose and never fills later beats',()=>{
  const {d,sample}=setup();
  for(let i=0;i<5;i++)assert.deepEqual(sample(i+.7),pose(i/2));
  assert.equal(d.links.length,0);
  assert.deepEqual(selection(d,[3,1,2]),[1,2,3]);
  assert.deepEqual(selection(d,[],[.5,2.5]),[.5,1,2,2.5]);
});
test('reapplying the right arm keeps both the left arm and previously fixed samples unchanged',()=>{
  const {d,sample,env}=setup();
  connect(d,[0,1,2,3,4],right.concat(left),env);
  const before=Array.from({length:121},(_,i)=>sample(i/30));
  freeze(d,{at:1,end:2,ids:right},env);
  connect(d,[0,1,2,3,4],right,env,{style:'sharp'});
  before.forEach((p,i)=>{
    const f=sample(i/30);assert.deepEqual(f.slice(36,48),p.slice(36,48));
    if(i>=30&&i<=60)assert.deepEqual(f,p);
  });
  assert.notDeepEqual(sample(2.25),before[68]);
  assert.throws(()=>movePoint(d,d.points[1],1.5));
  assert.throws(()=>put(d,point(pose(1),right,{at:1.7,id:8})));
  connect(d,[2,3,4],right,env,{remove:true});
  assert.deepEqual(sample(2.25).slice(24,36),pose(1).slice(24,36));
});
test('a fixed point splits a previous segment without stretching it when the continuation is replaced',()=>{
  const {d,sample,env}=setup();
  connect(d,[0,4],right,env);
  const before=Array.from({length:46},(_,i)=>sample(i/30));
  freeze(d,{at:1.5,end:1.5,ids:right},env);
  connect(d,[1.5,2,3],right,env,{style:'linear'});
  put(d,point(pose(.2),right,{at:2.25,id:10}));
  before.forEach((p,i)=>assert.deepEqual(sample(i/30),p));
  assert.throws(()=>movePoint(d,d.points[2],.7));
});
test('arm-only edits do not copy rest toes or unrelated moving feet',()=>{
  const a=pose(0),b=pose(0),rest=[[0,0,0,1],[0,0,0,1]];
  b.toes=structuredClone(rest);b.splice(24,4,...pose(.7).slice(24,28));
  assert.deepEqual(affected(a,b,changedParts,rest),right);
});

test('boundary repair replaces stale joins but preserves step interiors and other channels',()=>{
  const {d,sample,env}=setup();
  const cuts=seams([{at:0,length:2,type:'step',ids:right},{at:1,length:1,type:'motion',ids:left}],0,4,right);
  assert.deepEqual(cuts,[{at:1.88,end:2.12,ids:right}]);
  const before=sample(1.6);
  connect(d,[0,4],right,env);
  assert.notDeepEqual(sample(1.6),before);
  connect(d,[0,4],right,env,{cuts});
  assert.deepEqual(sample(1.6),before);
  assert.notDeepEqual(sample(1.99),before);
  assert.deepEqual(sample(1.99).slice(36,48),before.slice(36,48));
});

import {collect,pasteMotion,removeMotion} from './motion-copy.js';
test('a selected join reads its own key values, skips intervening keys and preserves another part at the same time',()=>{
  const {d,sample,env}=setup();
  put(d,point(pose(-.7),left,{at:2,id:8}));
  put(d,point(pose(2),left,{at:4,id:9}));
  const keys=[0,2,4];
  connect(d,[0,2,4],right.concat(left),{...env,sample:()=>pose(.18)},{keys,style:'linear'});
  assert.deepEqual(d.links.map(x=>x.ids),[right,right]);
  assert.deepEqual(sample(2),pose(1).map((x,i)=>i>=36&&i<48?pose(-.7)[i]:x));
  const before=sample(.5);
  connect(d,[0,2,4],right,env,{keys,style:'sharp'});
  assert.equal(d.links.length,2);
  assert.notDeepEqual(sample(.5),before);
  assert.deepEqual(sample(1).slice(36,48),pose(.5).slice(36,48));
  assert.throws(()=>connect(d,[0,2],left,env,{keys:[0,2]}));
});
test('copy just the selected point IDs with their connections and timing, then edit independently',()=>{
  const {d,sample,env}=setup(),keys=[0,2,4];
  connect(d,[0,2,4],right,env,{keys,style:'sharp'});
  const source=collect(d,{keys,ids:right},env);
  let n=20;pasteMotion(d,source,5,12,()=>++n);
  assert.deepEqual(d.points.slice(-3).map(p=>[p.at,p.id]),[[5,21],[7,22],[9,23]]);
  for(let i=0;i<=120;i++){
    assert.deepEqual(sample(5+i/30).slice(24,36),sample(i/30).slice(24,36));
    assert.deepEqual(sample(5+i/30).slice(36,48),pose(2).slice(36,48));
  }
  const unchanged=sample(.5);
  connect(d,[5,7,9],right,env,{keys:[21,22,23],style:'linear'});
  assert.deepEqual(sample(.5),unchanged);assert.notDeepEqual(sample(5.5).slice(24,36),unchanged.slice(24,36));
});
test('copy, repeat and erase an arm range over a moving destination without taking its legs or crossing a lock',()=>{
  const d=blankEdits(),sample=t=>{const p=pose(t);applyEdits(p,d,t,[0,0,0]);return p;};
  const env={T,neutral:p=>p,backing:()=>pose,sample,profile:{anchor:()=>({})}};
  put(d,point(pose(1.1),right,{id:1,at:.3,until:.6}));
  const part=collect(d,{range:[0,1],ids:right},env);
  let n=1;
  for(const at of [2,3])pasteMotion(d,part,at,8,()=>++n);
  for(const t of [2,3])for(let i=0;i<30;i++){
    const u=i/30;
    assert.deepEqual(sample(t+u).slice(24,36),sample(u).slice(24,36));
    assert.deepEqual(sample(t+u).slice(36),pose(t+u).slice(36));
  }
  assert.deepEqual(sample(4),pose(4));
  freeze(d,{at:5,end:5,ids:right},env);
  assert.throws(()=>pasteMotion(d,part,4.5,8,()=>++n));
  assert.throws(()=>pasteMotion(d,part,7.8,8,()=>++n));
  removeMotion({edits:d},collect(d,{range:[2,3],ids:right},env));
  assert.deepEqual(sample(2.3),pose(2.3));
  assert.deepEqual(sample(3.4).slice(24,36),pose(1.1).slice(24,36));
});

function movingStep(){
  const d=blankEdits();
  const sample=t=>{const p=pose(t);carry(p,d,t);applyEdits(p,d,t,[0,0,0]);return p;};
  const key=(at,x,props={})=>put(d,point(pose(x),right,{id:at,at,authored:true,...props}));
  return {d,sample,key};
}
const armAngle=(p,x)=>assert.ok(Math.abs(p[26]-pose(x)[26])<1e-6);
test('a pose takes over only the selected limb until an explicit connection',()=>{
  const {d,sample,key}=movingStep();
  key(1,.3);key(3,1.5);
  armAngle(sample(.9),.9);armAngle(sample(1),.3);armAngle(sample(2.99),.3);
  assert.deepEqual(sample(2).slice(36),pose(2).slice(36));
  connect(d,[1,3],right,{T,neutral:p=>p,sample},{style:'linear'});
  armAngle(sample(1),.3);armAngle(sample(2),.9);armAngle(sample(3),1.5);
  key(2,.2);armAngle(sample(1.5),.6);armAngle(sample(2.7),.2);
});
test('range ends reveal the same-start pose or the original step',()=>{
  const {sample,key}=movingStep();
  key(1,.4,{until:2});armAngle(sample(1.9),.4);armAngle(sample(2),2);
  key(3,.2);key(3,.5,{until:4,id:'range'});
  armAngle(sample(3.5),.5);armAngle(sample(4),.2);
});
test('preserving motion applies the source delta starting from the exact requested pose',()=>{
  const {d,sample,key}=movingStep();
  key(1,.2,{keep:true});const k=d.points[0];
  k.motion=bakeMotion(T,k,2,pose,p=>p.slice());
  armAngle(sample(1),.2);armAngle(sample(1.5),.7);armAngle(sample(2),1.2);
  assert.deepEqual(sample(1.5).slice(36),pose(1.5).slice(36));
});
test('pasted step ends supersede old points and never erase an intermediate joint edit',()=>{
  const {d,sample,key}=movingStep();
  key(1,1);key(1.5,.8);key(1.75,2);
  const end=poseId=>({poseId,pendingPose:true,p:pose(.4),ids:right});
  const bands=[{ends:{entry:end('a'),exit:end('b')}}];
  const sync=()=>syncEnds(d,bands,(_,s)=>s==='entry'?1:1.75,true);
  sync();sync();armAngle(sample(1),.4);armAngle(sample(1.6),.8);armAngle(sample(1.75),.4);
  key(1.75,.6);sync();armAngle(sample(1.75),.6);assert.equal(d.points.length,3);
});
test('new arm movement ends only the overlapping part of a timed pose, even at the same beat',()=>{
  const {d,sample}=movingStep();
  const k=point(pose(.3),[...right,...left],{id:1,at:1,until:3,authored:true,poseOrder:1});
  put(d,k);
  const v={at:2,ids:right,poseOrder:2};
  const plan=()=>planHolds({edits:d,regions:[{children:[v]}]});
  plan();armAngle(sample(1.5),.3);armAngle(sample(2),2);
  assert.deepEqual(sample(2).slice(36,48),pose(.3).slice(36,48));
  assert.deepEqual(sample(3).slice(36,48),pose(3).slice(36,48));
  v.at=1;plan();armAngle(sample(1),1);
  k.poseOrder=2;plan();armAngle(sample(1),.3);
  k.poseOrder=1;planHolds({edits:d});armAngle(sample(2),.3);
});
test('a temporary range reveals the prior pose, but a replacement cannot leave a stale pose behind',()=>{
  const {d,sample,key}=movingStep();
  key(1,.4);key(2,.5,{until:3,rangeOnly:true});key(4,.6,{until:5,rangeOnly:false});
  planHolds({edits:d});
  armAngle(sample(2.5),.5);armAngle(sample(3),.4);armAngle(sample(4),.6);armAngle(sample(5),5);
});
