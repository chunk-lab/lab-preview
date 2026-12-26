import test from 'node:test';
import assert from 'node:assert/strict';
import {editJump,selectedJump,setSongData,songData} from './easy.js';
import {legPoints,setJumpLegs,heightAt} from './performance.js';

test('applying a trial replaces only the chosen song, with no shared mutable rows',()=>{
  const original={library:[{name:'turn'}],shows:{short:[1],long:[2]},layers:{short:{pose:[1]},long:{step:[3]}},routes:{short:[1]}};
  const trial=structuredClone(original);
  setSongData(trial,'short',{shows:[],keys:{tracks:{},heightKeys:[{at:1,value:.3}]}});
  const saved=JSON.parse(JSON.stringify(songData(trial,'short')));
  assert.deepEqual(original.layers.short.pose,[1]);
  setSongData(original,'short',saved);
  assert.deepEqual(original,trial);
  saved.keys.heightKeys[0].value=0;
  assert.equal(original.keys.short.heightKeys[0].value,.3);
});

test('height and duration edits preserve ankle timing, including after reload',()=>{
  const c={duration:5,heightKeys:[]};
  const jump=editJump(c,1,42,.6);
  assert.deepEqual(c.heightKeys,[]);
  assert.equal(jump.at,1.3);
  c.heightKeys=jump.row;
  assert.equal(heightAt(c,1.3),.42);
  assert.equal(selectedJump(c,1.6).start.at,1);
  setJumpLegs(c,1.15,{14:[1,0,0,0]});
  const updated=editJump(c,1.3,25,.8);
  assert.equal(updated.at,1.4);
  c.heightKeys=JSON.parse(JSON.stringify(updated.row));
  assert.equal(legPoints(c)[0].at,1.2);
  assert.equal(heightAt(c,1.4),.25);
  assert.deepEqual(editJump(c,1.8,0,0,'remove').row,[]);
});

test('consecutive jumps share the landing without deleting the adjacent jump',()=>{
  const c={duration:4,heightKeys:[]};
  c.heightKeys=editJump(c,0,30,.6).row;
  c.heightKeys=editJump(c,.6,40,.4,'add').row;
  assert.deepEqual(c.heightKeys.map(k=>k.at),[0,.3,.6,.8,1]);
  const left=editJump(c,.8,0,0,'remove').row;
  const right=editJump(c,.3,0,0,'remove').row;
  assert.equal(heightAt({heightKeys:left},.3),.3);
  assert.equal(heightAt({heightKeys:right},.8),.4);
  assert.throws(()=>editJump(c,.3,42,.7));
  assert.throws(()=>editJump(c,3.8,30,.5));
  assert.throws(()=>editJump(c,2,NaN,.5));
  assert.equal(c.heightKeys.length,5);
});
