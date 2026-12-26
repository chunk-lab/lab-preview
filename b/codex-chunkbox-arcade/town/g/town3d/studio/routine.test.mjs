import {withFingers,fitBand} from './bands.js';
import {hands,encode} from './hands.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {newRoutine,keyOf,markers,markerAt,writeKey,placeStep,player,timing,isolations,isoIds,peakTime,migrate} from './routine.js';
import {subsets,lower} from './parts.js';
import {idols,groups} from './idol-poses.js';

function pose(x=0){
  const p=Array(80).fill(0);
  for(let j=0;j<18;j++)p[4*j+3]=1;
  p[73]=x;
  return p;
}
function angle(p,j,x){
  new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),x).toArray(p,4*j);
  return p;
}
const run=player(T);
const show=(data,t,base=pose(80+t),read=(_,t)=>pose(t))=>run({routine:data,duration:12},t,base,read);
const create=()=>({...newRoutine(),blank:true});
const jump=(at=1,turn=0)=>({at,length:1,base:pose(),jump:true,turn,cm:40,entry:keyOf(pose()),peak:keyOf(pose(.1)),exit:keyOf(pose(.2))});
const equal=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' '+b);

test('A-B-C replaces the old path and deleting B never edits C-D',()=>{
  const r=create();
  for(const [t,x] of [[0,0],[2,2],[3,5]])writeKey(r,t,keyOf(pose(x)));
  const later=show(r,2.5);
  writeKey(r,1,keyOf(pose(-3)));
  equal(show(r,.5)[73],-1.5);equal(show(r,1.001)[73],-2.995);
  equal(show(r,1.5)[73],-.5);
  writeKey(r,1,null);
  equal(show(r,1.25)[73],1.25);
  assert.deepEqual(show(r,2.5),later);
});
test('copy/paste then edit one arm, without old motion or shared arrays',()=>{
  const r=create(),a=pose(.2);a[76]=.07;
  writeKey(r,0,keyOf(a));writeKey(r,2,keyOf(show(r,0)));
  const k=markerAt(r,2).key;
  angle(k.p,7,1);
  assert.deepEqual(show(r,0),a);
  for(let i=0;i<80;i++)if(i<28||i>=32)assert.equal(show(r,1,idols[20].p)[i],a[i]);
  const soft=show(r,1);r.poses[0].style='sharp';
  assert.notDeepEqual(soft,show(r,1));equal(show(r,1)[30],Math.sin(.25));
});
test('hold, auto preparation and pass-through keep arrival time and following span',()=>{
  const r=create();
  for(const at of [0,1,2])writeKey(r,at,keyOf(pose(at)));
  const [a,b]=r.poses;
  a.rest=9;assert.ok(timing(a,b,1).rest<1);
  a.rest='auto';a.travel=.15;equal(show(r,.85)[73],0);
  assert.ok(show(r,.9)[73]>0);equal(show(r,1)[73],1);
  a.rest=0;equal(show(r,.5)[73],.5);equal(show(r,1.5)[73],1.5);
});
test('jump remains one editable arc and holds the landing heading',()=>{
  const r=create(),s=jump(1,180);
  placeStep(r,s,null,12);s.cm=15;
  const y=Array.from({length:101},(_,i)=>show(r,1+i/100)[76]);
  equal(Math.max(...y),.15);equal(y[50],.15);equal(y[100],0);
  for(let i=1;i<=100;i++)assert.ok(i<=50?y[i]>=y[i-1]:y[i]<=y[i-1]);
  equal(show(r,2.1)[78],Math.PI);equal(show(r,2.1)[73],.2);
  writeKey(r,3,keyOf(pose()));
  equal(show(r,2.5)[78],Math.PI/2);equal(show(r,3)[78],0);
});
test('adjacent jumps share one editable boundary even after reload and retiming',()=>{
  let r=create();
  placeStep(r,jump(1,180),null,12);placeStep(r,jump(2),null,12);
  assert.equal(markers(r).length,5);
  equal(show(r,2)[78],Math.PI);equal(show(r,2)[73],.2);
  r=JSON.parse(JSON.stringify(r));
  const key=keyOf(pose(.9));key.p[78]=Math.PI;
  writeKey(r,2,key);
  equal(show(r,1.999999)[73],.8999984);equal(show(r,2.000001)[73],.8999984);
  const old=r.steps[1];
  writeKey(r,2.25,keyOf(pose(.7)));
  placeStep(r,{...old,length:2},old,12);
  equal(peakTime(r.steps[1]),3);equal(show(r,2.5)[73],.7);
});
test('step entry/exit and partial overlays keep the original leg cycle',()=>{
  const r=create(),s={at:1,length:2,base:pose(),count:2,item:{duration:1},ids:lower,amp:1};
  placeStep(r,s,null,12);writeKey(r,1,keyOf(pose(.2)));writeKey(r,3,keyOf(pose(.5)));
  for(const t of [1.4,2.6])writeKey(r,t,keyOf(angle(pose(9),6,t),'arm',subsets.右腕));
  equal(show(r,1)[73],.2);equal(show(r,1.6)[73],.6);equal(show(r,2.3)[73],.3);equal(show(r,3)[73],.5);
  assert.throws(()=>placeStep(r,{...s,at:2},null,12));
});
test('34 isolation patterns only affect their own intervals and can overlap',()=>{
  assert.equal(isolations.length,34);
  const r=create();
  writeKey(r,0,keyOf(pose()));
  for(let kind=0;kind<isolations.length;kind++){
    r.isolations=[{at:1,length:1,kind,ids:isoIds(kind)}];
    assert.deepEqual(show(r,.9),pose());assert.deepEqual(show(r,2),pose());
    assert.notDeepEqual(show(r,1.23),pose(),isolations[kind]);
    assert.ok(show(r,1.23).every(Number.isFinite));
  }
  r.isolations=[0,13].map(kind=>({kind,at:1,length:1,ids:isoIds(kind)}));
  assert.notEqual(show(r,1.3)[18],0);assert.notEqual(show(r,1.3)[73],0);
});
test('legacy motion resumes after the last correction, existing cut points survive',()=>{
  const c={layers:{pose:[{at:0,body:true,point:true,item:{sequence:[pose(3)]}}]},duration:12};
  const r=migrate(c,()=>pose());
  equal(show(r,0)[73],3);equal(show(r,5)[73],85);
});
test('new gallery contains 115 different, finite full-body poses across 9 categories',()=>{
  assert.equal(groups.length,9);assert.equal(idols.length,115);
  assert.equal(new Set(idols.map(v=>v.name)).size,115);
  assert.equal(new Set(idols.map(v=>v.p.slice(0,72).join())).size,115);
  assert.deepEqual(groups.map((_,i)=>idols.filter(v=>v.group===i).length),[15,10,15,10,15,10,10,15,15]);
  for(const {p} of idols){
    assert.equal(p.length,80);assert.ok(p.every(Number.isFinite));
    for(let i=0;i<72;i+=4)assert.ok(Math.abs(Math.hypot(...p.slice(i,i+4))-1)<.00001);
  }
});

test('waves use separate left/right limits and return to the underlying pose',()=>{
  for(const [kind,j] of [[30,6],[31,11]]){
    const v={type:'iso',kind,ids:[j],at:1,period:2,length:2,leftDeg:40,rightDeg:10,amp:1};
    const at=t=>run({routine:{...newRoutine(),regions:[v]}},t,pose());
    const degree=t=>2*Math.asin(at(t)[4*j+2])*180/Math.PI;
    equal(degree(1.5),10);equal(degree(2.5),-40);
    v.reverse=true;equal(degree(1.5),-40);equal(degree(2.5),10);
    v.leftDeg=0;equal(degree(1.5),0);
    assert.deepEqual(at(3),pose());
  }
});
test('finger choice follows a resized band without changing wrist or opposite fingers',()=>{
  const shape={type:'pose',shapeSide:'l',at:0,length:1,ids:[19],p:pose()};
  shape.p[79]=encode({l:7,r:2,swap:false});
  const v={type:'iso',at:2,length:2,period:2,ids:[11],kind:31};
  const group=fitBand(withFingers(v,shape),3,4);
  const base=pose();base[79]=encode({l:1,r:9,swap:false});
  const at=(v,t)=>run({routine:{...newRoutine(),regions:[v]}},t,base);
  for(const t of [3,3.767,4.5,6.999]){
    const p=at(group,t);
    assert.deepEqual(p.slice(0,79),at(group.children[0],t).slice(0,79));
    assert.deepEqual(hands(p[79]),{l:7,r:9,swap:false});
  }
  assert.deepEqual(at(group,7),base);
  assert.equal(withFingers(group,shape).children.length,2);
});
