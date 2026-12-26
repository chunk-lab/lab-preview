import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {writePose,withKeys} from './phrase.js';
import {trackPlayer} from './studio-track.js';
import {lower} from './parts.js';

const play=trackPlayer(T);
function pose(arm=0,leg=0,other=0){
  const p=Array(80).fill(0);
  for(let j=0;j<18;j++){
    const angle=j===6?arm:j===12?leg:j===15?other:0;
    new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),angle).toArray(p,j*4);
  }
  return p;
}
const angle=(p,j)=>2*Math.atan2(p[j*4],p[j*4+3]);
const near=(v,w)=>assert.ok(Math.abs(v-w)<1e-6,v+' expected '+w);
const sample=(rows,t)=>play(pose(),t,rows,{read:(item,x)=>pose(0,x*.2,x*.3)});
const put=(rows,t,p,ids)=>writePose(rows,0,4,t,.5,{p},sample(rows,t),ids,[]);
const step={at:0,length:4,type:'move',stepMotion:true,blend:.5,ids:lower,item:{duration:4,step:1},enter:0,leave:0};

test('A → B → C holds the latest pose on every empty beat without duplicating poses',()=>{
  let rows=put([],0,pose(.2),[6]);
  near(angle(sample(rows,.5),6),.2);
  rows=put(rows,.5,pose(.8),[6]);
  near(angle(sample(rows,1),6),.8);
  rows=put(rows,1,pose(.8,.85),[12]);
  assert.equal(rows[0].keys.length,3);
  for(let i=0;i<240;i++){
    const t=i/60,z=Math.min(1,2*t);
    near(angle(sample(rows,t),6),.2+.6*z*z*(3-2*z));
    if(t>=1)near(angle(sample(rows,t),12),.85);
  }
});
test('a new arm pose between existing poses survives a step, a foot edit and reload',()=>{
  let rows=put(put([],0,pose(.1),[6]),1,pose(.9),[6]);
  rows.push(step);
  near(angle(sample(rows,.5),6),.5);
  rows=put(rows,.5,pose(.72),[6]);
  assert.equal(rows.length,2);
  near(angle(sample(rows,1),6),.9);
  const original=rows;
  rows=put(rows,1.5,pose(1.2,1.1),[6,12]);
  const restored=JSON.parse(JSON.stringify(rows));
  for(let n=0;n<240;n++){
    const t=n/60,p=sample(restored,t);
    near(angle(p,15),.3*t);
    if(t<=1)near(angle(p,12),angle(sample(original,t),12));
    if(t>=1.5){near(angle(p,12),1.1);near(angle(p,6),1.2);}
  }
  near(angle(sample(rows,1.25),12),(.25+1.1)/2);
  const v=rows[2],release=withKeys(v,[{...v.keys[0],release:.5}]);
  near(angle(sample([...original,release],2),12),.4);
  near(angle(sample([...original,{...v,hidden:true}],2),12),.4);
});
