import test from 'node:test';
import assert from 'node:assert/strict';
import {equipmentAt,equipmentCode,equipmentMode,takeStride} from './equipment.js';
test('legacy songs default to hand microphone',()=>assert.equal(equipmentAt({},12),'hand'));
test('song equipment changes at exact markers, then returns to hand',()=>{
 const c={equipment:'headset',equipmentKeys:[{at:3,mode:'none'},{at:6,mode:'hand'}]};
 for(const [t,m] of [[0,'headset'],[2.999,'headset'],[3,'none'],[5.999,'none'],[6,'hand']])assert.equal(equipmentAt(c,t),m);
});
test('take versions retain old frame widths and encode all three modes',()=>{
 assert.deepEqual([1,2,3].map(takeStride),[80,85,86]);
 for(const mode of ['hand','headset','none'])assert.equal(equipmentMode(equipmentCode(mode)),mode);
});
import * as studioThree from '../../src/world/studio-three.js';
import {headset} from './equipment.js';
test('the editor can construct equipment with its restricted Three.js exports',()=>{
  const head=new studioThree.Group();
  const set=headset(studioThree,head);
  assert.equal(set.parent,head);
  assert.equal(set.visible,false);
  assert.ok(set.children.length>0);
});
