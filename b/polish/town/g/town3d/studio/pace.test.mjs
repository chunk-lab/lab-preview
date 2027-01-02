import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {motionClock,transfer,cycleSeconds,checkSpan,jumpSeconds} from './pace.js';
import {player,keyOf,newRoutine,endOf} from './routine.js';
import {asHold} from './pose-edit.js';
import {bundle,fitBand} from './bands.js';
import {all} from './parts.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b);
function pose(angle=0){
 const v=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
 new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle).toArray(v,24);
 return v;
}
const play=player(T),at=(regions,t)=>play({duration:12,routine:{...newRoutine(),regions}},t,pose(),(item,x)=>pose(x));
const step={type:'step',ids:[6],item:{duration:1},at:0,length:1,period:1,step:1};
test('loop tempo survives resize, nested scaling, explicit half-speed and trimming',()=>{
 const longer=fitBand(step,0,4);
 for(const t of [.1,.43,.8])at([longer],t+2).forEach((n,j)=>near(n,at([step],t)[j]));
 const group=fitBand(bundle([step]),0,4);
 assert.equal(group.children[0].period,1);
 near(motionClock(group.children[0],2.25).unit,.25);
 near(motionClock(fitBand({...step,speed:.5},0,3),.5).unit,.25);
 near(motionClock(fitBand({...step,offset:.25},0,.8),.25).unit,.5);
});
test('a one-shot ends in its last pose, with replay only on request',()=>{
 const turn=fitBand({...step,step:15},0,5);
 near(motionClock(turn,3).unit,1);
 near(motionClock({...turn,repeatMotion:true},3.4).unit,.4);
 near(motionClock({...turn,repeatMotion:false,speed:2},.5).unit,1);
});
test('jump height sets flight time independently of band duration',()=>{
 const jumped={...step,step:14,ids:all,length:3,jump:{jump:true,cm:30,turn:0,entry:keyOf(pose()),peak:keyOf(pose(.3)),exit:keyOf(pose(.1))}};
 const sec=cycleSeconds(jumped);
 assert.ok(Math.abs(jumpSeconds(120)-2*sec)<=.0011);
 near(at([jumped],sec/2)[76],.3);
 near(at([fitBand(jumped,0,5)],sec/2)[76],.3);
 near(at([jumped],1.5)[76],0);
 near(at([{...jumped,speed:.5}],sec)[76],.3);
 near(at([{...jumped,repeatMotion:true}],sec*1.5)[76],.3);
 assert.throws(()=>checkSpan({...jumped,length:.2}),/着地/);
});
test('terminal pose spans backwards and remains active at the exact media end',()=>{
 const held=asHold({type:'pose',ids:all,p:pose(2),leave:.3,enter:.5},12,2,12,true);
 assert.equal(held.at,10);assert.equal(endOf(held),12);assert.equal(held.leave,0);
 for(const t of [10,11,11.999,12])assert.deepEqual(at([held],t),held.p);
 assert.deepEqual(at([held],9.4),pose());
});
test('large transfers receive a longer eased arc and shortest-path heading',()=>{
 const short=transfer(pose(),pose(.3),[6]),large=transfer(pose(),pose(Math.PI),[6]);
 assert.ok(large>.75&&large>short*4);
 const held=asHold({type:'pose',ids:[6],p:pose(Math.PI),enter:large,leave:large},4,1,12);
 const a=t=>2*Math.asin(at([held],t)[26]);
 let peak=0;
 for(let i=1;i<=60;i++)peak=Math.max(peak,Math.abs(a(3+i/60)-a(3+(i-1)/60))*60);
 assert.ok(peak<6.1);
 const v=pose();v[78]=2*Math.PI-.01;near(transfer(pose(),v,[18]),.1);
});
test('a pose facing across the yaw seam takes the short turn',()=>{
 const p=pose();p[78]=Math.PI*2-.02;
 const v=asHold({type:'pose',p,ids:[18],enter:1},3,1,12);
 near(at([v],2.5)[78],-.01);
});
