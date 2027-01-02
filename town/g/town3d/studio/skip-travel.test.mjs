import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {cycle} from './live.js';
import {cycleSeconds,motionClock} from './pace.js';
import {skipLegs,skipArms} from './skip.js';
import {travel,pathPoint,travelAt} from './travel.js';
import {center,stagePose} from './stage.js';
import {landingYaw} from './heading.js';
import {bundle,fitBand} from './bands.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const rest=()=>Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
test('both skip variants cycle through alternating knees at constant speed',()=>{
  const keys=new Float32Array(19*80);
  for(const k of [0,6,18])keys.set(rest(),k*80);
  for(const [i,k] of [[12,6],[15,18]])new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),1.3).toArray(keys,k*80+4*i);
  for(const step of [3,25]){
    assert.equal(cycle(step).beats,2);
    const v={type:'step',step,item:{step,beats:1,duration:.341},length:5};
    near(cycleSeconds(v),.682);
    const sample=beat=>{
      const p=rest();skipLegs(T,p,beat,{step,hopCm:11,kneeLift:.95},keys,0);skipArms(T,p,beat,.7);return p;
    };
    const a=sample(.5),b=sample(1.5);
    near(a[76],.11);near(b[76],.11);near(sample(1)[76],0);
    assert.ok(a[48]>.5&&b[60]>.5);near(a[60],0);near(b[48],0);
    assert.notDeepEqual(a.slice(24,28),b.slice(24,28));
    for(let n=0;n<3;n++)near(motionClock(v,n*.682+.5115).unit,.75);
    near(sample(2)[75],sample(0)[75]);
  }
});
test('facing follows the tangent, front lock overrides pose yaw, mid-route keys restore the path',()=>{
  const v={...travel('circle',0,5),pace:'linear',length:4};
  const sample=t=>pathPoint(v,center,t);
  near(Math.abs(sample(1).yaw),180);near(sample(2).yaw,-90);near(sample(3).yaw,0);
  v.face='inward';near(sample(1).yaw,-90);v.face='outward';near(sample(1).yaw,90);
  v.face='path';v.frontLock=true;const p=rest();p[78]=1.8;
  stagePose(p,travelAt([v],1,()=>center));near(p[78],0);
  v.headings=[{f:.25,face:'path'}];near(sample(.99).yaw,0);near(sample(2).yaw,-90);
  const old={...v,face:'keep'};delete old.frontLock;delete old.headings;
  near(pathPoint(old,{...center,yaw:42},1).yaw,42);
});
test('landing is absolute, reaches all eight directions before contact and holds after the clip',()=>{
  const jump={type:'step',step:14,jump:{cm:30},ids:[18],length:1,at:2,takeoff:30};
  const p=cycleSeconds(jump);
  for(let landing=0;landing<360;landing+=45){
    const group=bundle([{...jump,landing},travel('line',2,3)]);
    const at=t=>landingYaw([group],t,-1);
    near(at(2),Math.PI/6);
    near(Math.cos(at(2+p*.91)),Math.cos(landing*Math.PI/180));
    near(Math.sin(at(4)),Math.sin(landing*Math.PI/180));
  }
  near(landingYaw([jump],2.5,.8),.8);
  for(const spinSign of [-1,1]){
    const s={...jump,landing:150,spinSign,spins:1};
    assert.ok((landingYaw([s],2+p/2,0)-Math.PI/6)*spinSign>Math.PI);
  }
});
test('a grouped route follows timing and centre cancels dance translation at arrival',()=>{
  const route=travel('right',1,6),s={type:'step',step:3,ids:[18],at:1,length:route.length,item:{step:3,duration:.682}};
  const group=fitBand(bundle([s,route]),2,4);
  near(group.children[1].length,4);near(cycleSeconds(group.children[0]),.682);
  const point=travelAt([group,travel('center',6,3)],8,()=>center);
  const p=rest();p[75]=.4;p[77]=.23;stagePose(p,point);near(p[75],0);near(p[77],0);
});
