import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {player,newRoutine} from './routine.js';
import {edgePose,edgeYaw,posePad,travelWindow} from './ends.js';
import {minimumSpan,motionClock,cycleSeconds} from './pace.js';
import {bundle,fitBand,splitBand} from './bands.js';
import {sliceBand,placeSequence} from './sequence.js';
import {travel,pathPoint} from './travel.js';
import {center} from './stage.js';
import {all} from './parts.js';
const run=player(T);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const pose=(x=0)=>{
  const p=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
  for(const j of [6,9])new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),x).toArray(p,j*4);
  return p;
};
const arm=(p,j=6)=>2*Math.atan2(p[j*4],p[j*4+3]);
const sample=(v,t,duration=9)=>run({duration,routine:{...newRoutine(),regions:[v]}},t,pose(),()=>pose());
const ends={entry:{p:pose(1),ids:[6],hold:.2,fade:.25},exit:{p:pose(-1),ids:[9],hold:.3,fade:.25,yaw:90}};
const step={type:'step',step:1,item:{duration:1},at:1,length:4,ids:all,ends};
test('partial boundary poses join within each band and preserve unrelated joints',()=>{
  for(const v of [step,{...step,type:'iso',kind:0},{...step,type:'pose',p:pose()},{...travel('line',1,5),length:4,ends},bundle([{...step,ends:null}],false,step,{ends})]){
    near(arm(sample(v,.99)),0);near(arm(sample(v,1.2)),1);near(arm(sample(v,1.2),9),0);
    near(arm(sample(v,3)),0);near(arm(sample(v,4.7),9),-1);near(arm(sample(v,5.01),9),0);
    near(arm(sample(v,5,5),9),-1);
    assert.ok(posePad(v,'exit',9)>0);near(posePad(v,'exit',5),0);
  }
});
test('a jump apex pause does not slow takeoff or landing',()=>{
  const v={...step,jump:{cm:30},step:14,ends:{...ends,peak:{hold:.45,p:pose(1.4),ids:[9],fade:.12}}};
  v.length=minimumSpan(v);
  const n=cycleSeconds(v);
  near(v.length,n+.95);near(motionClock(v,.2+n/4).unit,.25);
  for(const u of [.01,.24,.44])near(motionClock(v,.2+n/2+u).unit,.5);
  near(motionClock(v,.2+n+.45).unit,1);
});
test('post-arrival turns reserve time and leave the character at centre',()=>{
  const v={...travel('center',0,3),ends:{entry:{yaw:45,hold:.2},exit:{yaw:180,fade:.5,after:true}},face:'front'};
  const pt=t=>pathPoint(v,{...center,x:1},t);
  near(travelWindow(v).arrival,1.5);near(pt(0).yaw,45);near(pt(.1).x,1);
  near(pt(1.5).x,0);near(pt(1.5).yaw,0);near(pt(1.75).yaw,90);near(pt(2).yaw,180);
  near(edgeYaw([v],4,0),Math.PI);
  near(edgeYaw([v,travel('circle',3,3)],4,0),0);
});
test('range save, nesting, resizing and splitting keep only the applicable endpoints',()=>{
  const group=bundle([step],false,step,{ends});
  const placed=placeSequence(group,6,8);
  near(placed.children[0].ends.exit.hold,.6);near(placed.ends.entry.fade,.5);
  const [l,r]=splitBand(group,3);
  assert.ok(l.ends.entry&&!l.ends.exit&&r.ends.exit&&!r.ends.entry);
  const clipped=sliceBand(group,1,3,['step']);assert.ok(!clipped.ends.exit&&!clipped.children[0].ends.exit);
  const longer=fitBand(step,2,6);longer.ends.entry.p[0]=.87;near(step.ends.entry.p[0],0);
});
test('an endpoint never teleports the actor to the stored pose location',()=>{
  const p=pose();p[75]=1.2;p[76]=.55;p[77]=-.4;p[78]=2;
  const result=edgePose(p,step,1.2,(_,b)=>b,9);
  assert.deepEqual(result.slice(75,79),p.slice(75,79));
});
