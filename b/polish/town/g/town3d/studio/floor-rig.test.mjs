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

import {defaults,modes} from './foundation.js';
import {all} from './parts.js';
for(const key of ['paid:idol_hikari','sora']){
  test(key+' base stance keeps both selected soles in contact over weight, spread and depth',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    for(const kind of [0,1])for(const spread of [0,3,6])for(const shift of [-1,0,1])
    for(const front of [-1,0,1])for(const mode of [0,1,2,3,4]){
      const s={...defaults(kind),spread,shift,front,feet:[mode,0]};
      if(!mode)assert.deepEqual(modes(s),shift<0?[1,4]:shift>0?[4,1]:[1,1]);
      const a=body.build(s,p),gaps=solver.measure(a);
      assert.ok(a.every(Number.isFinite));
      assert.ok(Math.min(...gaps)>=-1e-5,JSON.stringify(s));
      assert.ok(Math.max(gaps[14],gaps[17])<.006,JSON.stringify(s));
    }
  });
  test(key+' heel, forefoot and toe use different contact points on each shoe',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    for(let i=0;i<2;i++){
      const points=[2,3,4].map(mode=>{
        const s=defaults();s.feet[i]=mode;
        const a=body.build(s,p),contact=body.probe(a)[i];
        assert.ok(contact.gap>=0&&contact.gap<.006);
        return contact.local[2];
      });
      assert.ok(points[0]<0&&points[1]>0&&points[2]>points[1]+.003,points.join(' '));
    }
  });
  test(key+' pulling a hand keeps wrist flexion, lifting a foot leaves its partner planted',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(),a=body.build(s,p);
    for(const j of [8,11]){
      const result=body.move(a,s,j,[j===8?-.1:.1,.115,0],false,[0,-.05,0]);
      assert.ok(new T.Quaternion().fromArray(a,4*j).angleTo(new T.Quaternion().fromArray(result,4*j))<.001);
      assert.notDeepEqual(a.slice(j*4-8,j*4),result.slice(j*4-8,j*4));
    }
    for(const j of [14,17]){
      const result=body.move(a,s,j,[j===14?-.065:.065,.08,0]);
      const gaps=solver.measure(result);
      assert.ok(gaps[j]>.03&&gaps[31-j]<.006&&Math.min(...gaps)>=0);
      const down=body.move(a,s,j,[0,-.25,0]);
      assert.ok(Math.min(...solver.measure(down))>=-.0003);
    }
  });
  test(key+' lying poses, mixed contacts, timeline jump and legacy frame export',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const anim=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(200));
    anim.cast({idle:[[0],p.slice(72,75)]},json('cast.json')[key].sex,solver);
    for(const kind of [0,1,2,3,4,5]){
      const s=defaults(kind);if(kind<2)s.feet=[3,2];
      const frame=body.build(s,p);
      const layer={type:'pose',ids:all,base:{...s,toes:frame.toes,legLength:body.length},
        p:anim.relative(frame.slice()),at:0,length:1,enter:0,leave:0};
      const studioMix=JSON.parse(JSON.stringify([layer]));
      const c={...empty('gap',1),still:anim.relative(p.slice()),studioMix};
      for(const t of [0,.25,.5,.75,.99]){
        const pose=anim.sample(c,t);
        assert.ok(Math.abs(pose[76]-(kind===2?1.2*t*(1-t):0))<1e-6);
        const gap=Math.min(...solver.measure(pose));assert.ok(gap>=0&&gap<.002);
      }
      const data=anim.bake({short:[],long:[]},{},{},{short:{routine:{...newRoutine(),blank:true},tracks:{},studioMix}});
      const baked=Array.from(data.slice(data[16],data[16]+80));
      assert.ok(Math.abs(baked[76]-(kind===2?.3:0))<1e-6);
      const gap=Math.min(...solver.measure(baked));assert.ok(gap>=-.00001&&gap<.003);
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' raising the second foot preserves the pose, then lands on the requested soles',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    for(const kind of [0,1])for(const first of [0,1]){
      const s=defaults(kind);
      s.last=[{mode:2,roll:0},{mode:3,roll:0}];
      let a=body.build(s,p);
      for(const i of [first,1-first]){
        a=body.move(a,s,i?17:14,[i?.05:-.05,.08,0]);
        s.feet[i]=5;a.free[i]=true;
        const before=body.probe(a);
        a=body.classify(a,s);
        const after=body.probe(a);
        if(i===first){
          assert.equal(s.kind,kind);
          assert.ok(after[1-i].gap<.006&&after[i].gap>.01);
        }else{
          assert.equal(s.kind,2);
          assert.ok(a[76]>0);
          for(const k of [0,1])assert.ok(Math.abs(before[k].gap-after[k].gap-a[76]/2)<.003);
        }
      }
      const upper=a.slice(4,48);
      a=body.land(a,s,[0,1]);
      assert.equal(s.kind,kind);assert.equal(a[76],0);
      assert.deepEqual(s.feet,[2,3]);
      const soles=body.probe(a);
      assert.ok(soles.every(v=>v.gap>=0&&v.gap<.006));
      assert.ok(soles[0].local[2]<0&&soles[1].local[2]>0);
      assert.ok(Math.min(...solver.measure(a))>=-.00001);
      upper.forEach((n,i)=>assert.ok(Math.abs(n-a[i+4])<1e-6));
    }
  });
  test(key+' airborne menu, one-foot landing and jump playback',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const anim=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(200));
    anim.cast({idle:[[0],p.slice(72,75)]},json('cast.json')[key].sex,solver);
    for(const side of [0,1]){
      const s=defaults();s.feet=[5,5];
      let a=body.classify(body.build(s,p),s);
      assert.equal(s.kind,2);
      const layer={type:'pose',ids:all,base:{...s,toes:a.toes,free:a.free,legLength:body.length},
        p:anim.relative(a.slice()),at:0,length:1,enter:0,leave:0};
      const c={...empty('gap',1),still:anim.relative(p.slice()),studioMix:JSON.parse(JSON.stringify([layer]))};
      for(const t of [0,.25,.5,.75,.99]){
        const sample=anim.sample(c,t);
        assert.ok(Math.abs(sample[76]-s.height/100*4*t*(1-t))<1e-6);
        assert.ok(Math.min(...solver.measure(sample))<.002);
      }
      s.feet[side]=4;
      a=body.land(a,s,[side]);
      const soles=body.probe(a);
      assert.equal(s.kind,0);assert.equal(a[76],0);
      assert.ok(soles[side].gap>=0&&soles[side].gap<.006);
      assert.ok(soles[1-side].gap>.01);
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' toe drag follows the finger, shin and ankle align, landing restores the heel',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const v=a=>new T.Vector3().fromArray(a);
    for(const i of [0,1]){
      const j=14+i*3,s=defaults();
      s.feet[i]=2;
      const src=body.build(s,p),start=body.probe(src)[i];
      const handle=v(start.toe).sub(v(start.ankle));
      // The shorter rig cannot reach this close to the hip with a pointed
      // shoe. Stop at the knee limit rather than folding it through the leg.
      const tight=body.move(src,s,j,[0,.14,-.08],false,handle.toArray());
      const limit=body.probe(tight)[i],knee=v(limit.shin);
      assert.ok(knee.clone().sub(v(limit.hip)).angleTo(v(limit.ankle).sub(knee))<=145.01*Math.PI/180);
      assert.ok(Math.min(...solver.measure(tight))>=0);
      const delta=[0,.12,-.17];
      const a=body.move(src,s,j,delta,false,handle.toArray());
      const [foot,other]=[body.probe(a)[i],body.probe(a)[1-i]];
      const shin=v(foot.ankle).sub(v(foot.shin)),shoe=v(foot.toe).sub(v(foot.ankle));
      assert.ok(shin.angleTo(shoe)<.001);
      assert.ok(v(foot.toe).distanceTo(v(start.toe).add(v(delta)))<.002);
      assert.ok(other.gap>=0&&other.gap<.006&&foot.gap>.03);
      s.feet[i]=5;a.free[i]=true;
      const bent=body.turn(a,s,j,1,'angle',-22.5,false);
      s.ankle=[null,null];s.ankle[i]=bent.slice(j*4,j*4+4);
      const moved=body.move(bent,s,j,[0,.015,.015]);
      const rotation=t=>new T.Quaternion().fromArray(t,j*4);
      assert.ok(rotation(moved).angleTo(rotation(bent))<.001);
      s.ankle[i]=null;
      const pointed=body.pointFoot(moved,s,j);
      const t=body.probe(pointed)[i];
      assert.ok(v(t.ankle).sub(v(t.shin)).angleTo(v(t.toe).sub(v(t.ankle)))<.001);
      s.feet[i]=2;
      const landed=body.probe(body.land(pointed,s,[i]))[i];
      assert.ok(landed.gap>=0&&landed.gap<.006&&landed.local[2]<0);
    }
  });
  test(key+' moving pelvis and chest preserves planted shoes and upper body orientation',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const rotation=(a,end)=>{
      const rot=new T.Quaternion();
      for(let j=0;j<=end;j++)rot.multiply(new T.Quaternion().fromArray(a,4*j));
      return rot.normalize();
    };
    for(const kind of [0,1]){
      const s=defaults(kind);s.feet=[2,3];
      const src=body.build(s,p),feet=body.probe(src);
      const a=body.move(src,s,0,[.044,-.021,.018]);
      assert.notDeepEqual(src.slice(72,75),a.slice(72,75));
      assert.ok(rotation(src,0).angleTo(rotation(a,0))<.001);
      const b=body.move(a,s,3,[-.019,0,.014],true);
      assert.notDeepEqual(b.slice(4,16),a.slice(4,16));
      assert.ok(rotation(a,3).angleTo(rotation(b,3))<.001);
      const c=body.turn(b,s,3,0,'angle',22.5,false);
      assert.ok(rotation(b,3).angleTo(rotation(c,3))>.1);
      for(const frame of [a,b,c]){
        assert.ok(Math.min(...solver.measure(frame))>=-.00001);
        body.probe(frame).forEach((foot,i)=>{
          assert.ok(foot.gap<.006);
          for(const k of [0,2])assert.ok(Math.abs(foot.ankle[k]-feet[i].ankle[k])<.002);
        });
      }
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' step from standing keeps the planted shoe fixed and lifts the moving shoe',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const anim=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(200));
    anim.cast({idle:[[0],p.slice(72,75)]},json('cast.json')[key].sex,solver);
    const start=defaults(),end=defaults();end.x[0]=-.085;
    const a=body.build(start,p),b=body.build(end,p);
    const contact=body.probe(a)[1].ankle;
    const keys=[a,b].map((v,i)=>({at:i,p:anim.relative(v.slice()),base:{...(i?end:start),toes:v.toes,legLength:body.length}}));
    const row={type:'keys',ids:all,keys,at:0,length:1,enter:0,leave:0};
    const clip={...empty('gap',1),still:anim.relative(a.slice()),studioMix:[row]};
    for(let i=0;i<30;i++){
      const pose=anim.sample(clip,i/30),feet=body.probe(pose);
      assert.ok(Math.min(...solver.measure(pose))>=-.00001);
      assert.ok(feet[1].gap<.003);
      assert.ok(Math.hypot(...[0,2].map(k=>feet[1].ankle[k]-contact[k]))<.002);
      if(i===15)assert.ok(feet[0].gap>.012);
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' nearest / toe contact retains the current angle of a lifted shoe',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),v=a=>new T.Vector3().fromArray(a);
    for(const mode of [4,6])for(const i of [0,1]){
      const s=defaults(1),j=14+i*3;
      const stand=body.build(s,p);
      const raised=body.move(stand,s,j,[0,.075,.05]);
      const axis=frame=>{
        const foot=body.probe(frame)[i];return v(foot.toe).sub(v(foot.ankle)).normalize();
      };
      const before=axis(raised);s.feet[i]=mode;
      const after=body.land(raised,s,[i],true);
      const angle=before.angleTo(axis(after));
      assert.ok(angle<.002,'ankle drift '+angle);
      for(const f of body.probe(after))assert.ok(f.gap>=0&&f.gap<.005,'gap '+f.gap);
    }
  });
  test(key+' repeated crouch / stand from a sampled pose with stale depth',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(1);
    let a=body.build(s,p);
    for(let i=0;i<4;i++){
      const low=body.probe(a)[0].hip[1];
      s.drop=0;s.kind=0;
      a=body.move(a,s,0,[0,.45,0]);
      const high=body.probe(a)[0].hip[1];
      assert.ok(high-low>body.length*.19,'rise '+(high-low));
      for(const f of body.probe(a))assert.ok(f.gap>=0&&f.gap<.006,'gap '+f.gap);
      a=body.move(a,s,0,[0,-body.length*.31,0]);
    }
  });
}

import {blankEdits,point,put,connect,freeze,applyEdits,rebuild} from './edit-points.js';
for(const key of ['paid:idol_hikari','sora']){
  test(key+' easy editor keeps stage and relative anchors independent of the next step',async()=>{
    const {solver,p}=await rig(key);
    const ready=solver.body().build(defaults(),p);
    const ids=[6,7,8,20];
    // Leave enough bend that a small stage translation is reachable.
    const base=solver.body().move(ready,defaults(),8,[.055,.13,.06],false);
    const offset=[0,0,0];
    for(const [ref,rotate] of [[-1,false],[6,true],[6,false],[5,true]]){
      const d=blankEdits(),span={at:0,end:1,ids,ref,rotate};
      const env={T,offset,profile:solver,sample:()=>base,neutral:p=>p,raw:()=>{
        const a=base.slice();a[75]=.015;a[78]=.09;return a;
      }};
      freeze(d,span,env);
      rebuild(d,env);
      const result=env.raw();applyEdits(result,d,.5,offset);
      const diff=solver.anchor(base,span).ends[8].map((n,i)=>n-solver.anchor(result,span).ends[8][i]);
      assert.ok(Math.hypot(...diff)<.001,ref+' '+rotate+' '+diff);
      assert.deepEqual(result.slice(32,36),base.slice(32,36));
      assert.deepEqual(result.slice(48,75),base.slice(48,75));
    }
  });
  test(key+' head uses stage or moving chest reference independently of step yaw',async()=>{
    const {solver,p}=await rig(key),base=solver.body().build(defaults(),p);
    for(const ref of [-1,2]){
      const d=blankEdits(),span={at:0,end:.5,ids:[4,5],ref,rotate:true};
      const env={T,offset:[0,0,0],profile:solver,sample:()=>base,neutral:p=>p,raw:()=>{
        const a=base.slice();a[78]=.37;return a;
      }};
      freeze(d,span,env);rebuild(d,env);
      const result=env.raw();applyEdits(result,d,.2,env.offset);
      const rot=x=>new T.Quaternion().fromArray(solver.anchor(x,span).angles[4]);
      assert.ok(rot(result).angleTo(rot(base))<.00001);
      assert.deepEqual(result.slice(24),env.raw().slice(24));
    }
  });
  test(key+' easy editor keeps feet above the floor and exports the displayed samples',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    const e=engine({T,score:{short:[80,1],long:[80,1]}},new Float32Array(200));
    e.cast({idle:[[0],p.slice(72,75)]},json('cast.json')[key].sex,solver);
    const edits=blankEdits(),routine={...newRoutine(),blank:true,edits},c={...empty('short',2),routine};
    const sample=x=>e.sample(c,x),neutral=v=>Object.assign(e.relative(v.slice()),{toes:v.toes});
    for(const [i,base] of [defaults(),defaults(1),defaults()].entries()){
      const pose=body.build(base,p);
      put(edits,point(neutral(pose),all,{base,id:i,at:i*.5}));
    }
    connect(edits,[0,.5,1],all,{T,body,neutral,sample});
    const data=e.bake({short:[],long:[]},{},{},{short:{routine,tracks:{}}});
    for(let i=0;i<=30;i++){
      const frame=sample(i/30);
      assert.ok(Math.min(...solver.measure(frame))>-.004);
      const ground=body.probe(frame);
      assert.ok(ground.some(foot=>foot.gap<.006));
      body.portable(frame);
      const start=data[i+1];
      assert.ok(frame.every((x,j)=>Math.abs(x-data[start+j])<.000011),'bake frame '+i);
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' steering the hand or shoe keeps the wrist or ankle fixed in all camera views',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(2);
    const initial=body.build(s,p);
    for(const j of [8,11,14,17]){
      const before=solver.anchor(initial,{ref:-1,ids:[j]}).ends[j];
      const ray=[.05,-.1,.03];
      let pose=initial;
      for(const plane of body.planes){
        pose=body.steer(pose,s,j,plane,ray,12);
        const after=solver.anchor(pose,{ref:-1,ids:[j]}).ends[j];
        assert.ok(after.every((x,i)=>Math.abs(before[i]-x)<1e-7));
        assert.deepEqual(pose.slice(0,4*j),initial.slice(0,4*j));
        assert.ok(pose.every(Number.isFinite));
      }
      assert.notDeepEqual(pose.slice(4*j,4*j+4),initial.slice(4*j,4*j+4));
      if(j<12){
        const neutral=body.alignTip(initial.slice(),s,j);
        const angle=a=>new T.Quaternion().fromArray(a,j*4);
        const turned=body.steer(neutral,s,j,body.planes[0],ray,178);
        assert.ok(angle(neutral).angleTo(angle(turned))<=95.001*Math.PI/180);
        const [x,y,z]=body.jointAngles(turned,j);
        assert.ok(Math.abs(z)<.0001);
        assert.ok(Math.hypot(x/(x>=0?95:75),y/(y>=0?30:60))<=1.00001);
      }
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' reset is parent-local and repeatable for all joints after camera and parent changes',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(2);
    const initial=body.build(s,p),part=(v,j)=>v.slice(j*4,j*4+4);
    for(let j=0;j<18;j++){
      const reference=part(body.neutral(initial,j),j);
      let current=initial;
      for(let k=0;k<12;k++){
        if(j>0)current=body.turn(current,s,j-1,k%4,'angle',k%2?32:-38,false);
        current=body.turn(current,s,j,k%4,k%3?'angle':'twist',k%2?60:-36,false);
        const reset=body.neutral(current,j);
        assert.deepEqual(part(reset,j),reference);
        assert.ok(Math.hypot(...body.jointAngles(reset,j))<1e-5);
        for(let i=0;i<18;i++)if(i!==j)assert.deepEqual(part(reset,i),part(current,i));
        current=reset;
      }
    }
  });
  test(key+' hand and ankle steering stays inside the original limits after repeated grabs and resets',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(2);
    for(const j of [8,11,14,17]){
      let frame=body.build(s,p);
      for(let i=0;i<32;i++){
        const sign=i%2?-1:1;
        frame=body.move(frame,s,j,[.035*sign,.023*sign,.03*Math.cos(i)]);
        frame=body.steer(frame,s,j,body.planes[i%4],[.06,-.08,.05],sign*165);
        const angles=body.jointAngles(frame,j);
        assert.ok(body.jointBounds(frame,j).every((v,k)=>Math.abs(v-angles[k])<1e-5),JSON.stringify({j,i,angles,limits:body.jointBounds(frame,j)}));
        if(i%5===0)frame=body.neutral(frame,j);
      }
      if(j<12)for(const sign of [1,-1,1,-1]){
        for(let n=0;n<6;n++)frame=body.turn(frame,s,j,0,'twist',sign*60);
        assert.ok(Math.abs(body.jointAngles(frame,j-1)[2]-sign*95)<1e-5);
        assert.ok(Math.abs(body.jointAngles(frame,j)[2])<1e-5);
      }
    }
  });
  test(key+' one-tap landing preserves toe-in, stance width and shoe pitch on repeated landings',async()=>{
    const {solver,p}=await rig(key),body=solver.body();
    for(const unequal of [false,true]){
      const s=defaults(2);
      let pose=body.build(s,p);
      for(const [j,sign] of [[14,1],[17,-1]]){
        pose=body.neutral(pose,j);
        pose=body.turn(pose,s,j,3,'angle',sign*15);
      }
      if(unequal)pose=body.turn(pose,s,14,1,'angle',12);
      const before=body.probe(pose);
      for(let n=0;n<5;n++){
        pose=body.land(pose,s,[0,1],true);
        for(const [i,f] of body.probe(pose).entries()){
          const was=before[i];
          assert.ok((i?-1:1)*(f.toe[0]-f.ankle[0])>.005);
          assert.ok(f.gap>=0&&f.gap<.001);
          for(const k of [0,2])assert.ok(Math.abs(was.ankle[k]-f.ankle[k])<.0005);
          for(const k of [0,1,2])assert.ok(Math.abs(was.toe[k]-was.ankle[k]-f.toe[k]+f.ankle[k])<.00001);
        }
      }
    }
  });
}

for(const key of ['paid:idol_hikari','sora']){
  test(key+' the wrist follows a grab through shoulder rotation, without twisting the hand',async()=>{
    const {solver,p}=await rig(key),body=solver.body(),s=defaults(2),base=body.build(s,p);
    for(const j of [8,11]){
      const point=f=>new T.Vector3().fromArray(solver.anchor(f,{ref:-1,ids:[j]}).ends[j]);
      for(const delta of [[0,.09,.12],[0,.21,.11],[j===8?.16:-.16,.10,0],[0,.2,-.07]]){
        const moved=body.move(base,s,j,delta,false,[0,0,0]);
        const error=point(base).add(new T.Vector3(...delta)).distanceTo(point(moved));
        assert.ok(error<(delta[2]<0?.013:.0001),'wrist target error '+error);
        assert.deepEqual(moved.slice(j*4,j*4+4),base.slice(j*4,j*4+4));
        for(const k of [j-1,j-2]){
          const angles=body.jointAngles(moved,k);
          assert.ok(body.jointBounds(moved,k).every((v,i)=>Math.abs(v-angles[i])<1e-5));
        }
      }
    }
  });
}
