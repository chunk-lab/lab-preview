import test from 'node:test';
import assert from 'node:assert/strict';
import {placeKnots,scaleView} from './timeline.js';

test('pose, height and ankle at the same instant have separate touch targets',()=>{
  for(const x of [0,12,160,315,320]){
    const points=['pose','height','leg'].map(point=>({point,at:.25,x}));
    const buttons=placeKnots(points,320);
    assert.ok(buttons[0].left>=16&&buttons[2].left<=304);
    assert.ok(buttons.every((b,i)=>b.at===.25&&b.point===points[i].point&&
      (!i||b.left-buttons[i-1].left>=32)));
  }
});

test('overview keeps a dense group near its ticks and distant edits in place',()=>{
  const row=[250,0,1,2,3,4,5,6,7,8,9].map(x=>({x}));
  const buttons=placeKnots(row,320);
  assert.equal(buttons.at(-1).left,250);
  assert.ok(buttons.at(-2).left<100);
  assert.deepEqual(placeKnots([{x:100},{x:200}],320).map(k=>k.left),[100,200]);
  assert.deepEqual(scaleView({a:0,span:8},60,.25,.25,4),{a:1.5,span:2});
});
