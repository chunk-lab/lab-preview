import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {travel,travelAt,pathPoint,routes} from './travel.js';
import {newRoutine,player,rangeTimes} from './routine.js';
import {all} from './parts.js';
import {fitBand,bundle} from './bands.js';
import {packRange,placeSequence,sliceBand} from './sequence.js';
import {center} from './stage.js';
const pose=(j=0,angle=0)=>{
  const p=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
  new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle).toArray(p,j*4);return p;
};
const run=player(T);
const frame=(regions,t)=>run({duration:20,routine:{...newRoutine(),regions}},t,pose(),item=>item.p);
const angle=(p,j)=>2*Math.atan2(p[j*4+2],p[j*4+3]);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const base={at:1,length:2,type:'pose',ids:[6],p:pose(6,1)};
test('70:30 applies to common joints only and stops at the end of the first layer',()=>{
 const a={...base,type:'step',item:{p:pose(6,1)},mixKey:'m',orderInMix:0};
 const p=pose(6,-1);p.splice(36,4,...pose(9,.5).slice(36,40));
 const b={...base,ids:[6,9],p,length:3,mixKey:'m',orderInMix:1,ratio:.3,mixIds:[6]};
 near(angle(frame([a,b],1.5),6),.4);near(angle(frame([a,b],1.5),9),.5);
 near(angle(frame([a,b],3.2),6),-1);
 near(angle(frame([a,{...b,type:'step',item:{p}}],1.2),6),.4);
});
test('outer easing preserves the entire hold, including an isolation returning to the hold',()=>{
 const hold={...base,snap:true,outerFade:true,enter:.2,leave:.4};
 const override={...base,p:pose(6,-1),at:1.2,length:1,enter:.2,leave:.2};
 near(angle(frame([hold],.8),6),0);near(angle(frame([hold],.9),6),.5);
 near(angle(frame([hold,override],1.4),6),-1);near(angle(frame([hold,override],2.1),6),0);
 near(angle(frame([hold,override],2.2),6),1);near(angle(frame([hold],3),6),1);
 near(angle(frame([hold],3.2),6),.5);near(angle(frame([hold],3.4),6),0);
 assert.equal(rangeTimes({...newRoutine(),regions:[hold]})[0],.8);
});
test('two adjacent steps hand over directly, without a frame of the original dance',()=>{
 const a={...base,type:'step',item:{p:base.p},leave:.15};
 const b={...a,at:3,item:{p:pose(6,2)},enter:.3};
 near(angle(frame([a,b],2.999),6),1);near(angle(frame([a,b],3),6),1);
 near(angle(frame([a,b],3.15),6),1.5);near(angle(frame([a,b],3.3),6),2);
});
test('all travel presets stay on stage and a completed circle returns to its anchor',()=>{
 for(const [k] of routes){
   const v=travel(k,0,10);
   for(let f=0;f<=60;f++){
     const p=pathPoint(v,center,v.length*f/60);
     assert.ok(Math.abs(p.x)<=2.65&&p.z>=-1.05&&p.z<=.95&&Number.isFinite(p.yaw),k);
   }
 }
 const v=travel('circle',2,8),start={x:.5,z:.2,yaw:90},end=pathPoint(v,start,v.length);
 near(end.x,start.x);near(end.z,start.z);
});
test('distance is relative to facing, centre is absolute, and idle time scales with the band',()=>{
 const a={...travel('right',1,10),dx:1,face:'keep',hold:.5},origin=()=>({x:0,z:.5,yaw:90});
 const b=travel('center',3,5);
 const p=travelAt([a,b],2.4,origin);near(p.x,0);near(p.z,-.5);near(p.weight,0);
 const q=travelAt([a,b],5,origin);near(q.x,0);near(q.z,0);
 const stretched=fitBand(a,2,3);near(stretched.hold,1);near(pathPoint(stretched,center,2).x,1);
});
test('selected lanes, offsets and nested groups survive range save and placement',()=>{
 const iso={...base,type:'iso',kind:4,period:2,isolation:true};
 const group=bundle([iso,base]);const move=travel('circle',1,5);
 const c={routine:{...newRoutine(),regions:[group,move]},parts:[]};
 const pack=packRange(c,{steps:[],poses:[]},1.5,4,['iso','travel'],'sample',()=>{throw Error('no native tracks requested');});
 assert.equal(pack.children[0].children.length,1);
 const next=placeSequence(pack,10,5);
 assert.equal(next.length,5);assert.equal(next.children[0].children[0].at,10);
 assert.equal(next.children[0].children[0].offset,1);assert.equal(next.children[1].period,6);
 assert.equal(iso.at,1);assert.equal(pack.at,0);
 assert.equal(sliceBand({...base,ids:all},4,8,['pose']),null);
});
