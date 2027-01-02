import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {hands} from './hands.js';
import {engine,empty} from './animation.js';
import {all,subsets} from './parts.js';
import {newRoutine,rangeTimes} from './routine.js';
import {fitBand,bundle} from './bands.js';

const anim=engine({T,score:{short:[0,1],long:[0,1]}},[0]);
anim.cast({idle:[[0],[.1,.2,.3]]},'w');
const still=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
const source={...empty('gap',6),still,route:[{at:6,duration:6,x:2,z:.5,yaw:150,mode:'dance'}],
  tracks:{6:[[0,[0,0,0,1]],[6,[0,.6,0,.8]]],9:[[0,[0,0,0,1]],[6,[.6,0,0,.8]]]}};
const frame=(t,...regions)=>anim.sample({...source,routine:{...newRoutine(),regions}},t);
const snap={type:'pose',snap:true,p:anim.relative(frame(1)),at:1,length:2,ids:all,ground:'off',leave:0};
const near=(a,b)=>assert.ok(a.every((n,i)=>Math.abs(n-b[i])<1e-10));
test('a full snap holds position and orientation on a moving stage, then releases',()=>{
  near(frame(.99,snap),frame(.99));
  for(const t of [1,1.6,2.999])near(frame(t,snap),frame(1));
  near(frame(3,snap),frame(3));
});
test('a partial snap leaves the live position and other arm untouched',()=>{
  const left={...snap,ids:subsets.左腕};
  const p=frame(2,left);
  near(p.slice(36,48),frame(1).slice(36,48));
  near(p.slice(0,36),frame(2).slice(0,36));
  near(p.slice(48,79),frame(2).slice(48,79));
  assert.equal(hands(p[79]).r,hands(frame(2)[79]).r);
});
test('a nested wrist isolation overrides only its joint before returning to a resized hold',()=>{
  const wave={type:'iso',kind:31,ids:[11],at:1.5,length:1,period:1};
  const group=fitBand(bundle([snap,wave]),1,4);
  assert.deepEqual(rangeTimes({...newRoutine(),regions:[group]}),[1,2,4,5]);
  const p=frame(2.5,group),start=frame(1);
  assert.notDeepEqual(p.slice(44,48),start.slice(44,48));
  near(p.slice(0,44),start.slice(0,44));near(p.slice(48),start.slice(48));
  near(frame(4.5,group),start);near(frame(5,group),frame(5));
});
