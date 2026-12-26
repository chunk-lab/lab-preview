import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,empty} from './animation.js';
import {bodyEdit,clearKeys} from './live.js';
import {scaleView} from './timeline.js';
import {gap,split} from './arrange.js';
import {all} from './parts.js';
import {clearSpan,splitLane} from './lanes.js';

// Rotations about a common axis let the test check every joint without WebGL.
class Rotation {
  fromArray(a,i){this.angle=Math.atan2(a[i],a[i+3]);return this;}
  slerp(b,u){this.angle+=(b.angle-this.angle)*u;return this;}
  normalize(){return this;}
  toArray(a,i){a.splice(i,4,Math.sin(this.angle),0,0,Math.cos(this.angle));return a;}
}
const pose=x=>{
  const p=Array(80).fill(0);
  for(let i=0;i<18;i++)new Rotation().fromArray([Math.sin(x),0,0,Math.cos(x)],0).toArray(p,i*4);
  p[72]=p[75]=p[76]=p[77]=p[78]=x;return p;
};
function scene(){
  const src=new Float32Array(100);
  src.set(pose(-.8));
  const anim=engine({T:{Quaternion:Rotation},score:{short:[80,1],long:[80,1]}},src);
  anim.cast({idle:[[0],[.0155744,-.000038455,.438662]]},'w');
  const c={...empty('short',4),curve:'linear',layers:{}};
  const sample=t=>anim.sample(c,t);
  function edit(at,options){
    const {row,holds}=bodyEdit(c,at,sample,options);
    c.layers.pose=row;c.holds=holds;
  }
  return {c,anim,sample,edit};
}
function check(p,x){
  for(let j=0;j<18;j++)assert.ok(Math.abs(p[j*4]-Math.sin(x))<1e-6,'joint '+j);
  for(const j of [72,75,76,77,78])assert.ok(Math.abs(p[j]-x)<1e-6,'position '+j);
}

test('A–C becomes A–B and B–C on insertion, replacement, retiming and deletion',()=>{
  const {edit,sample,c,anim}=scene();
  edit(0,{pose:pose(0)});edit(2,{pose:pose(.4)});
  check(sample(1),.2);
  edit(1,{pose:pose(.8)});
  check(sample(.5),.4);check(sample(.999),.7992);
  check(sample(1),.8);check(sample(1.001),.7996);check(sample(1.5),.6);
  edit(1,{pose:pose(.6)});check(sample(.5),.3);check(sample(1.5),.5);
  const saved=JSON.parse(JSON.stringify(c));
  check(anim.sample(saved,1.5),.5);
  const take=anim.bake({short:[],long:[]},{},{short:c.layers},{short:{tracks:{},curve:'linear'}});
  for(const i of [15,29,30,31,45])check(take.slice(take[1+i],take[1+i]+80),i<=30?i*.02:.6-(i-30)/150);
  const data=Buffer.from(anim.capture(c,0,2).data,'base64');
  assert.ok(Math.abs(data.readFloatLE((45*80+75)*4)-.5)<1e-6);
  edit(1,{to:1.5});check(sample(.75),.3);check(sample(1.75),.5);
  edit(1.5,{to:null});check(sample(1),.2);
});

test('An edited joint becomes a full pose even with an older dance and mixed legacy points',()=>{
  const {edit,sample,c}=scene();
  c.holds={};
  for(const j of all){
    const key=x=>j===18?pose(x).slice(72,79):j>=19?[0]:pose(x).slice(j*4,j*4+4);
    c.holds[j]=[{at:0,value:key(-.7)},{at:.5,value:key(0)},{at:2.5,value:key(.4)}];
  }
  const b=pose(.2);
  b.splice(24,4,...pose(.9).slice(24,28));
  edit(1.5,{pose:b});
  assert.equal(c.layers.pose.length,3);
  for(const [t,angle,other] of [[1,.45,.1],[1.5,.9,.2],[2,.65,.3]]){
    assert.ok(Math.abs(sample(t)[24]-Math.sin(angle))<1e-6);
    assert.ok(Math.abs(sample(t)[48]-Math.sin(other))<1e-6);
  }
  edit(1.5,{to:null});check(sample(1.5),.2);
});
test('Horizontal pinch follows the focal time and clamps to 100 ms or the whole song',()=>{
  const start={a:12,span:8};
  const v=scaleView(start,60,.25,.4,4);
  assert.equal(v.a+v.span*.4,14);assert.equal(v.span,2);
  assert.deepEqual(scaleView(v,60,.4,.4,.01),{a:0,span:60});
  assert.equal(scaleView(v,60,.4,.4,300).span,.1);
  assert.deepEqual(scaleView(start,60,.5,.5,1),start);
});

function dance(c,order){
  const item=empty('short',4);
  item.curve='linear';
  item.tracks[12]=[0,1,2,3,4].map((t,i)=>[t,pose(i%2 ? .7 : -.5).slice(48,52)]);
  c.layers.step=[{at:0,length:4,in:0,item,ids:[12],order,fadeIn:false,fadeOut:false}];
}
test('deleting B never raises the A–C span over a moving step added later',()=>{
  const {c,sample,edit}=scene();
  edit(0,{pose:pose(0)});edit(2,{pose:pose(.4)});
  edit(1,{pose:pose(.8)});dance(c,4);
  const times=[.25,.5,.75,1,1.25,1.5,1.75,2.5];
  const before=times.map(t=>sample(t)[48]);
  edit(1,{to:null});
  assert.deepEqual(times.map(t=>sample(t)[48]),before);
  assert.ok(Math.abs(sample(.5)[24]-Math.sin(.1))<1e-6);
});
test('inserting then deleting B restores the earlier step and both neighbours',()=>{
  const {c,sample,edit}=scene();
  edit(0,{pose:pose(0)});edit(2,{pose:pose(.4)});
  dance(c,3);
  const times=[.25,.5,.75,1,1.25,1.5,1.75,2.5];
  const before=times.map(sample);
  edit(1,{pose:pose(.8)});
  edit(1,{to:null});
  assert.deepEqual(times.map(sample),before);
});
test('deleting the last correction releases the original motion past the remaining key',()=>{
  const {c,sample,edit}=scene();
  dance(c,1);
  const times=[.5,.75,1,1.5,2.25,3.5];
  const before=times.map(sample);
  edit(.25,{pose:pose(0)});edit(1,{pose:pose(.4)});
  edit(1,{to:null});
  check(sample(.25),0);
  assert.deepEqual(times.map(sample),before);
  edit(2.25,{pose:pose(.6)});
  check(sample(1.25),.3);
});

test('an edit on the selection end and a bounded correction leave outside frames intact',()=>{
  for(const [at,limit] of [[1,1.5],[1.25,1.5],[1.5,1.5],[1.25,2]]){
    const {c,sample,edit}=scene();
    edit(0,{pose:pose(0)});edit(2,{pose:pose(.4)});
    const times=[0,.5,.999,1.501,1.75,2,3.99].filter(t=>t<1||t>limit),before=times.map(sample);
    edit(at,{pose:pose(.5),start:1,limit});
    edit(at,{pose:pose(.8),start:1,limit});
    check(sample(at),.8);
    assert.deepEqual(times.map(sample),before);
    edit(at,{to:null});
    assert.deepEqual(times.map(sample),before);
    check(sample(1.3),.26);
    assert.equal(c.layers.pose.length,2);
  }
});

test('splitting a moving span and clearing the middle preserve both source clocks',()=>{
  const {c,sample,edit}=scene();
  edit(0,{pose:pose(0)});edit(3,{pose:pose(.6)});dance(c,3);
  const times=[.25,.75,.999,1.5,1.999,2,2.25,2.75,3.75],before=times.map(sample);
  for(const key of ['pose','step'])c.layers[key]=splitLane(c.layers[key],1.5);
  assert.deepEqual(times.map(sample),before);
  clearSpan(c.layers,1,2);
  for(const [i,t] of times.entries())if(t<1||t>=2)assert.deepEqual(sample(t),before[i]);
});

test('removing a subsequent step or cutting through a turn never extends its landing',()=>{
  const {c,sample}=scene();
  dance(c,1);
  const turn={...c.layers.step[0],length:1,keepLanding:true};
  const next={...c.layers.step[0],at:1.5,length:1};
  c.layers.step=[turn,next];
  const before=sample(3),landing=sample(1.25);
  clearSpan(c.layers,1.5,2.5);
  assert.deepEqual(sample(1.25),landing);
  assert.deepEqual(sample(3),before);
  c.layers.step=[turn,next];
  clearSpan(c.layers,.5,.75);
  assert.equal(c.layers.step[0].keepLanding,false);
  assert.deepEqual(sample(1.25),landing);
});

test('legacy joint corrections keep moving on both sides of a deleted interval',()=>{
  for(const curve of ['smooth','linear']){
    const {c,sample}=scene();
    c.curve=curve;
    c.holds={6:[0,1,2,3].map(at=>({at,value:pose(at*.2).slice(24,28)}))};
    const times=[.25,.499,1.5,1.75,2,2.5],before=times.map(sample);
    clearKeys(c,.5,1.5);
    assert.deepEqual(times.map(sample),before);
    assert.ok(Math.abs(sample(.75)[24]-Math.sin(-.8))<1e-6);
  }
});

test('resolving the left neighbour over a step does not rewrite the preceding segment',()=>{
  const {c,sample,edit}=scene();
  edit(0,{pose:pose(.2)});edit(1,{pose:pose(.4)});edit(3,{pose:pose(.6)});
  dance(c,4);c.layers.step[0].at=1;
  const before=sample(.5);
  edit(2,{pose:pose(.1)});
  assert.deepEqual(sample(.5),before);
  edit(2,{to:null});
  assert.deepEqual(sample(.5),before);
});

test('each outgoing pose independently interpolates or waits for the next key',()=>{
  const {c,edit,sample}=scene();
  edit(0,{pose:pose(0)});edit(1,{pose:pose(.6)});edit(2,{pose:pose(.2)});
  c.layers.pose[0].connect=false;
  c.layers.pose[1].connect=true;
  c.curve='hold';
  check(sample(.999),0);check(sample(1),.6);check(sample(1.5),.4);
  edit(1,{pose:pose(.8)});
  check(sample(.9),0);check(sample(1.5),.5);
  edit(1,{to:1.2});
  check(sample(1.1),0);check(sample(1.6),.5);
});

test('static blocks hold through cuts and export both optional transitions and hard cuts',()=>{
  const {c,anim,sample}=scene();
  c.crossfade=true;
  const a=pose(.2),b=pose(.8);
  a.mic=[0,25,0,0,0];
  c.parts=JSON.parse(JSON.stringify([gap(.25,1,a),gap(2,3,b)]));
  for(const t of [.25,.26,.75,.99999]){
    check(sample(t),.2);assert.deepEqual(sample(t).mic,a.mic);
  }
  check(sample(1.5),-.8);
  for(const connect of [true,false]){
    c.parts[0].linkStill=connect;
    c.parts[0].linkOrder=1;
    dance(c,1);c.layers.step[0].at=1;c.layers.step[0].length=1;
    const expected=connect ? .5 : .2;
    check(sample(1.5),expected);check(sample(2),.8);
    const take=anim.bake({short:c.parts,long:[]},{},{short:c.layers});
    assert.equal(take[0],2);
    check(take.slice(take[46],take[46]+80),expected);
    assert.equal(take[take[16]+81],25);
    delete c.layers.step;
  }
  c.route=[{at:3,x:2,z:0,yaw:45,duration:3,mode:'dance'}];
  const first=sample(.25);
  c.parts=split(c.parts,0,.5);
  assert.deepEqual(sample(.9),first);
});
