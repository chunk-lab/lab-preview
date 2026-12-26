import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {entries,revise,picked,migrateUses,scheduled,patchSchedule} from './catalogue.js';
import {presets,progress,bridgePlayer} from './bridges.js';
import {splitBand} from './bands.js';
import {all} from './parts.js';
const body=x=>{
  const p=Array.from({length:80},(_,i)=>i<72&&i%4===3?1:0);
  new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),x).toArray(p,28);
  return p;
};
test('hiding, sorting and restoring metadata never renumbers stock or rewrites a snapshot',()=>{
  const base=[{id:'pose/1',kind:'pose',name:'One'},{id:'pose/2',name:'Two'}];
  const c={order:{pose:['pose/2','pose/1']}};
  const clip=picked(base[0],{p:body(0)});
  const r=revise(c,base[0],{name:'Updated',value:{p:body(.6)},hidden:true});
  assert.equal(r.history[0].name,'One');
  assert.deepEqual(entries(c,'pose',base).map(v=>v.name),['Two']);
  assert.deepEqual(entries(c,'pose',base,true).map(v=>v.id),['pose/2','pose/1']);
  assert.equal(clip.name,'One');assert.deepEqual(clip.p,body(0));
});
test('migration is opt-in, covers nested placements, endpoints and copies without moving them',()=>{
  const row={id:'pose/1',name:'One',kind:'pose',version:3};
  const v={dictId:row.id,p:body(.1),at:4,ids:[7],length:1};
  const original={keys:{routine:{regions:[{children:[v,{ends:{exit:{...v}}},{...v,dictId:'pose/2'}]}]}}};
  const source={p:body(.65)};
  assert.equal(migrateUses(original,row,source),2);
  assert.deepEqual(v.p,body(.1));
  assert.equal(migrateUses(original,row,source,true),2);
  assert.deepEqual(v.p,source.p);assert.equal(v.at,4);assert.equal(v.length,1);assert.deepEqual(v.ids,[7]);
  assert.deepEqual(original.keys.routine.regions[0].children[2].p,body(.1));
});
test('step, isolation, travel and transition settings are versioned independently',()=>{
  for(const kind of ['step','iso','travel']){
    const row={id:kind+'/3',name:'test',kind,version:2};
    const v={type:kind,dictId:row.id,at:1,length:2,ids:[6],amp:1};
    const source={...v,at:0,length:1,amp:2};
    assert.equal(migrateUses(v,row,source,true),1);
    assert.deepEqual([v.at,v.length,v.amp,v.dictVersion],[1,2,2,2]);
  }
  const row={id:'bridge/chain',kind:'bridge',version:3};
  const v={bridge:picked(row,presets[6])};
  migrateUses(v,row,{...presets[6],lag:.4},true);
  assert.equal(v.bridge.lag,.4);assert.equal(v.bridge.dictVersion,3);
});
test('source schedule overrides only the requested pose joints and clock windows',()=>{
  const row={id:'pose/2',kind:'pose'},cues={poses:[{id:2,at:1,length:1},{id:3,at:2,length:1}]};
  const hits=scheduled(row,cues);
  assert.equal(hits.length,1);assert.deepEqual(scheduled(row,cues,[],{blank:true}),[]);
  const keys={};patchSchedule(keys,row,{ids:all,p:body(1)},hits,{p:body(0)});
  assert.deepEqual(keys.nativeMap[row.id].data.ids,[7]);
  patchSchedule(keys,row,{ids:all,p:body(0)},hits,{p:body(0)});
  assert.deepEqual(keys.nativeMap,{});
});
test('preset curves, recovery, anticipation and chain delays differ',()=>{
  const samples=presets.map(d=>[.11,.43,.82].map(x=>progress(d,x,8)));
  assert.ok(new Set(samples.map(x=>JSON.stringify(x))).size>=7);
  assert.ok(progress(presets[5],.9,8)>1);
  assert.ok(progress(presets[7],.1,8)<0);
  assert.ok(progress(presets[6],.4,6)>progress(presets[6],.4,8));
});
test('bridge crosses a waypoint exactly without changing trajectory or jump height and stays with right cut',()=>{
  const bridge={...presets[0],span:1,points:[{u:.5,p:body(.3)}]};
  const v={type:'pose',at:0,length:2,ids:[7],bridge};
  const [l,r]=splitBand(v,.7);assert.equal(l.bridge,undefined);assert.equal(r.bridge,bridge);
  const player=bridgePlayer(T),c={duration:5,routine:{regions:[l,r]}};
  const read=x=>body(x<2?0:.6);
  const angles=[];
  for(const t of [1.99,2,2.01]){
    const p=body(0);p[76]=.32;p[78]=1.4;
    player(p,t,c,read);assert.equal(p[76],.32);assert.equal(p[78],1.4);
    angles.push(2*Math.atan2(p[28],p[31]));
  }
  assert.ok(Math.abs(angles[1]-.3)<1e-6);
  assert.ok(angles[0]<.299&&angles[2]>.301);
});
test('legacy routine rows are counted and updated without changing placement or jump format',()=>{
  const step={at:2,length:3,ids:[12],item:{step:0},base:body(.2),entry:{p:body(.4)},offset:.2};
  const iso={at:1,length:2,kind:0,amp:.5,ids:[4]};
  const flight={...step,jump:true,item:{step:14},cm:20,peak:{p:body(.3)}};
  const data={keys:{routine:{steps:[step,flight,{...step,manual:true},{...step,dictId:'other'}],
    isolations:[iso,{...iso,kind:1}],regions:[{kind:0},{item:{step:0}}]}}};
  for(const [kind,id,source] of [['step',0,{item:{step:0,duration:2}}],['iso',0,{kind:0,amp:.9}],['step',14,{jump:{cm:32}}]]){
    const row={kind,id:kind+'/'+id,name:'new',version:2};
    const before=structuredClone(data);
    assert.equal(migrateUses(data,row),1);assert.deepEqual(data,before);
    assert.equal(migrateUses(data,row,source,true),1);
    assert.equal(migrateUses(data,row),1);
  }
  assert.deepEqual([step.item.duration,step.at,step.length,step.offset,step.dictVersion],[2,2,3,.2,2]);
  assert.deepEqual(step.base,body(.2));assert.deepEqual(step.entry.p,body(.4));
  assert.deepEqual([iso.amp,iso.at,iso.length,iso.dictId],[.9,1,2,'iso/0']);
  assert.equal(flight.jump,true);assert.equal(flight.cm,32);assert.deepEqual(flight.peak.p,body(.3));
});
