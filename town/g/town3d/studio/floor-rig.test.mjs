import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../src/world/studio-three.js';
import {Texture} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {floorRig} from './floor.js';
import {mixer} from './combo.js';
import {engine,empty} from './animation.js';
import {bodyEdit} from './live.js';

const file=name=>readFileSync(new URL(name,import.meta.url));
const json=name=>JSON.parse(file(name));
const floats=name=>new Float32Array(Uint8Array.from(file(name)).buffer);
const score=json('../../src/world/encore.json'),stand=json('../../src/world/stand_pose.json');
test('The town supplies every Three.js class used by the motion editor',()=>{
  for(const name of ['index','rig','floor','animation','combo','performance']){
    const source=file(name+'.js').toString();
    for(const [,key] of source.matchAll(/\bT\.([A-Za-z0-9_]+)/g)){
      assert.equal(typeof T[key],'function',name+'.js needs T.'+key);
    }
  }
});

async function rig(key){
  const spec=json('cast.json')[key];
  const glb=Uint8Array.from(file('../'+spec.path));
  // Parse geometry and skin weights in Node without decoding textures.
  const loader=new GLTFLoader();
  loader.register(()=>({name:'test-no-textures',loadTexture:async()=>new Texture()}));
  const {scene}=await loader.parseAsync(glb.buffer,'');
  scene.scale.multiplyScalar(spec.scale);
  const bones=score.bones.map(n=>scene.getObjectByName('mixamorig'+n));
  const solver=floorRig(T,scene,bones,stand[spec.sex]);
  const p=Array(80).fill(0);
  bones.forEach((b,i)=>p.splice(i*4,4,...stand[spec.sex][b.name]));
  bones[0].position.toArray(p,72);
  return {solver,p};
}
for(const key of ['paid:idol_hikari','sora'])test(key+' supports both floor poses and all three axes',async()=>{
  const {solver:f,p}=await rig(key);
  const a=f.preset('back',p),b=f.preset('crawl',p);
  assert.ok(Math.abs(f.angles(a)[0]+90)<.01);
  const low=f.measure(a),crawl=f.measure(b);
  assert.ok(Math.abs(Math.min(...low))<.005&&low[5]<.04);
  for(const i of [8,11,13,16])assert.ok(Math.abs(crawl[i])<.009,'contact '+i);
  let rotated=p;
  for(const [i,v] of [40,-65,22].entries())rotated=f.turn(rotated,i,v);
  assert.deepEqual(f.angles(rotated),[40,-65,22]);
  assert.deepEqual(rotated.slice(4,78),p.slice(4,78));
  for(const id of [14,17]){
    const value=new T.Quaternion().fromArray(p,id*4).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.25)).toArray();
    const moved=f.pivot(p,id,value);
    assert.deepEqual(moved.slice(72),p.slice(72));
    assert.ok(moved.every(Number.isFinite));
  }
});
test('Ground contacts follow interpolated poses and preserve explicit jumps in the export',async()=>{
  const {solver,p}=await rig('paid:idol_hikari');
  const e=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(90));
  e.cast({idle:[[0],[.0155744,-.000038455,.438662]]},'w',solver);
  const c={...empty('short',4),layers:{}};
  for(const [at,pose,ground] of [[0,p,'contact'],[1,solver.preset('back',p),'back'],[2,solver.preset('crawl',p),'crawl'],[3,p,'contact']]){
    c.layers.pose=bodyEdit(c,at,x=>e.sample(c,x),{pose,ground}).row;
  }
  const data=e.bake({short:[],long:[]},{},{short:c.layers});
  for(let i=0;i<90;i++){
    const frame=e.sample(c,i/30);
    assert.ok(Math.min(...solver.measure(frame))>-.008,'frame '+i);
    assert.deepEqual(Array.from(data.slice(data[1+i],data[1+i]+80)),Array.from(new Float32Array(frame)));
  }
  c.heightKeys=[{at:1,value:.3}];
  assert.equal(e.sample(c,1)[76],.3);
});
test('Hip sway defaults to half amplitude, preserving the rear turn',()=>{
  const steps=floats('steps.bin'),extra=floats('extra-steps.bin');
  const all=new Float32Array(steps.length+extra.length);
  all.set(steps);all.set(extra,steps.length);
  const m=mixer(T,floats('poses.bin'),all);
  for(const step of [36,37]){
    function range(swayAmount){
      const frames=Array.from({length:96},(_,i)=>m.sample({step,sequence:[92],swayAmount},i/12));
      const x=frames.map(p=>p[73]);
      if(step===37)assert.ok(Math.abs(frames[48][78]-Math.PI)<1e-5);
      return Math.max(...x)-Math.min(...x);
    }
    assert.equal(range(0),0);
    assert.ok(Math.abs(range()/range(1)-.5)<1e-6);
    assert.ok(Math.abs(range(.25)/range(1)-.25)<1e-6);
  }
});

import {idols} from './idol-poses.js';
import {newRoutine,keyOf,writeKey,placeStep} from './routine.js';

for(const key of ['paid:idol_hikari','sora'])test(key+' fits idol poses to the floor and exports the edited jump',async()=>{
  const {solver,p}=await rig(key);
  const e=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(90));
  e.cast({idle:[[0],p.slice(72,75)]},json('cast.json')[key].sex,solver);
  const routine={...newRoutine(),blank:true};
  const c={...empty('short',6),layers:{},routine};
  for(const [i,v] of idols.entries())writeKey(routine,i/30,{...keyOf(v.p),ground:v.ground});
  const entry=keyOf(idols[43].p);
  placeStep(routine,{at:4,length:1,cm:24,jump:true,turn:180,entry,peak:keyOf(idols[34].p),exit:entry},null,6);
  const data=e.bake({short:[],long:[]},{},{},{short:{routine,tracks:{}}});
  for(let i=0;i<170;i++){
    const frame=e.sample(c,i/30);
    if(i<idols.length){
      const low=Math.min(...solver.measure(frame));
      assert.ok(low>-.005&&low<.012,idols[i].name+' floor gap '+low);
    }
    if(i===135)assert.equal(frame[76],.24);
    assert.deepEqual(Array.from(data.slice(data[1+i],data[1+i]+80)),Array.from(new Float32Array(frame)));
  }
});
