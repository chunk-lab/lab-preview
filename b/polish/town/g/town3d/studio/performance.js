import {equipmentAt} from './equipment.js';
import {hands,encode,easeHands} from './hands.js';
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
// Keep the existing five channels. Modes 0/1 are the old wrist mount without/with auto correction.
export const forearmMic=2;
export const defaultMic=[1,0,0,0,0]; // mode, pitch, yaw, roll, grip in both hands
export const latest=(list,t)=>list?.findLast(k=>k.at<=t+.000001);
export function event(list,key){
  const i=list.findIndex(k=>Math.abs(k.at-key.at)<.0005);
  if(i>=0)list[i]=key;else list.push(key);
  list.sort((a,b)=>a.at-b.at);
}
export function activeHold(c,j,t){
  const h=latest(c.holds?.[j],t);
  return h&&(h.end==null||t<h.end)?h:null;
}
export function hold(c,j,t,value,end){
  const row=(c.holds??={})[j]??=[];
  event(row,{at:t,value:value.slice(),end:end!=null&&end>t?end:null});
}
// Local stage height in metres. Leave hips, travelling and facing to the dance.
export function heightAt(c,t){
  const row=c.heightKeys;
  if(!row?.length)return;
  const i=row.findLastIndex(k=>k.at<=t+.000001),a=row[i],b=row[i+1];
  if(!a||a.end!=null&&t>=a.end)return;
  if(t<=a.at+.000001)return a.value;
  // Two landings delimit untouched choreography between jumps.
  if(!b||a.end!=null&&a.end<b.at||!a.value&&!b.value)return a.value||undefined;
  let u=(t-a.at)/(b.at-a.at);
  // Keep both feet grounded through the compression frames (14..34 are airborne).
  if(jumpPhase(c,t)!=null)u=a.arc==='up'?Math.max(0,(24*u-14)/10):Math.min(1,u*24/10);
  const f=a.arc==='up'?u*(2-u):a.arc==='down'?u*u:
    c.curve==='hold'?0:c.curve==='linear'?u:smooth(u);
  return a.value+(b.value-a.value)*f;
}
// The stock two-foot jump spans frames 0..48, with knee compression at 12 and 36.
export function jumpAt(c,t){
  const row=c.heightKeys;
  if(!row?.length)return;
  const i=row.findLastIndex(k=>k.at<=t+.000001);
  const j=row[i]?.arc==='down'?i-1:i;
  const a=row[j],peak=row[j+1],b=row[j+2];
  if(!a?.legs||a.arc!=='up'||peak?.arc!=='down'||!b||peak.value<=0||
    a.end!=null&&t>=a.end||peak.end!=null&&t>=peak.end)return;
  const u=t<peak.at?(t-a.at)/(peak.at-a.at):1+(t-peak.at)/(b.at-peak.at);
  return {start:a,peak,end:b,phase:Math.max(0,Math.min(1,u/2))};
}
export const jumpPhase=(c,t)=>jumpAt(c,t)?.phase;

// Store edits on the jump itself. Moving the apex or changing the duration
// keeps the leg poses in the same part of the ascent or descent.
const ms=t=>Math.round(t*1000)/1000;
function legTime({start,peak,end},key){
  const u=2*key.phase;
  return ms(u<=1?start.at+(peak.at-start.at)*u:peak.at+(end.at-peak.at)*(u-1));
}
export function legPoints(c){
  const out=[];
  for(const start of c.heightKeys||[]){
    if(!start.legKeys?.length)continue;
    const jump=jumpAt(c,start.at);
    if(jump?.start!==start)continue;
    for(const key of start.legKeys)out.push({at:legTime(jump,key),key,jump});
  }
  return out;
}
export function setJumpLegs(c,at,values){
  const jump=jumpAt(c,at);
  if(!jump||jump.phase<=0||jump.phase>=1)return false;
  const ids=Object.keys(values).map(Number);
  if(!ids.length||ids.some(i=>i<12||i>17))return false;
  const keys=jump.start.legKeys??=[];
  let key=keys.find(k=>legTime(jump,k)===at);
  if(!key){
    key={phase:jump.phase,joints:{}};
    keys.push(key);keys.sort((a,b)=>a.phase-b.phase);
  }
  for(const id of ids)key.joints[id]=values[id].slice();
  return true;
}
export function moveJumpLegs(c,at,to){
  const found=legPoints(c).find(k=>k.at===at);
  if(!found)throw Error('ジャンプの脚の点を選び直してください');
  const {jump,key}=found,keys=jump.start.legKeys;
  if(to==null){keys.splice(keys.indexOf(key),1);return;}
  const target=jumpAt(c,to);
  if(target?.start!==jump.start||to<=jump.start.at||to>=jump.end.at||
    keys.some(k=>k!==key&&legTime(jump,k)===to))
    throw Error('同じジャンプの中で、ほかの点と重ならない時刻を選んでください');
  key.phase=target.phase;
  keys.sort((a,b)=>a.phase-b.phase);
}
export function applyJumpLegs(c,t,p,interpolate){
  const jump=jumpAt(c,t);
  const keys=jump?.start.legKeys;
  if(!keys?.length)return;
  for(let j=12;j<=17;j++){
    const left=keys.findLast(k=>k.joints[j]&&legTime(jump,k)<=t+.000001);
    const right=keys.find(k=>k.joints[j]&&legTime(jump,k)>t+.000001);
    if(!left&&!right)continue;
    const offset=j*4;
    if(left&&right){
      const a=legTime(jump,left),b=legTime(jump,right);
      interpolate(p,offset,left.joints[j],0,right.joints[j],0,(t-a)/(b-a),4,c.curve||'smooth');
    }else{
      // Blend back to the live automatic jump at both edges. Never carry an
      // airborne correction into the next step or across a neighbouring jump.
      const key=left||right,at=legTime(jump,key);
      const edge=left?jump.end.at:jump.start.at;
      const fade=Math.min(.14,Math.abs(edge-at),(jump.end.at-jump.start.at)*.2);
      if(!fade||Math.abs(t-at)>=fade)continue;
      interpolate(p,offset,p,offset,key.joints[j],0,smooth(1-Math.abs(t-at)/fade),4,'linear');
    }
  }
}
export function jumpKeys(row,at,stop,legs=false,duration=.5){
  const end=Math.round(Math.min(stop,at+duration)*1000)/1000;
  if(end-at<.1199)throw Error('ジャンプには0.12秒以上の空きが必要です');
  if(row.some(k=>k.at>=at&&k.at<=end&&!(k.at===at&&!k.value)))
    throw Error('高さの点があるので、空いている時間を選んでください');
  const peak=Math.round((at+end)*500)/1000;
  event(row,{at,value:0,arc:'up',...(legs?{legs:true}:{})});
  event(row,{at:peak,value:.3,arc:'down'});
  event(row,{at:end,value:0});
  return peak;
}
export function performanceTimes(c){
  return [...Object.values(c.holds||{}).flat(),...legPoints(c),...c.heightKeys||[],...c.micKeys||[],...c.passes||[]].flatMap(k=>k.end==null?[k.at]:[k.at,k.end]);
}
// Each edited joint has its own neighbours. Only explicit end points expose the base again.
function between(c,row,t){
  const i=row.findLastIndex(k=>k.at<=t+.000001),a=row[i],b=row[i+1];
  if(!a||a.end!=null&&t>=a.end)return null;
  const target=a.end!=null&&(!b||a.end<b.at)?a.curveTarget:b;
  if(!target||c.curve==='hold')return [a,a,0];
  const start=a.curveStart??a.at;
  const u=Math.max(0,Math.min(1,(t-start)/(target.at-start)));
  return [a,target,c.curve==='linear'?u:smooth(u)];
}
export function applyPerformance(c,t,p,mixer,interpolate,body,hand=equipmentAt(c,t)==='hand'){
  let fingers;
  for(const [id,row] of Object.entries(c.holds||{})){
    const j=+id;
    let pair=between(c,row,t);
    // Older automatic joint holds must not reappear under a newly connected pose.
    if(body?.ids.includes(j)&&(!pair||!pair[0].explicit&&pair[0].at<=body.at))continue;
    // Blend a leg correction into the moving step on both sides of the edited keys.
    // The source frame is sampled at t so that the other joints keep dancing.
    if(!pair&&j<19&&c.curve!=='hold'){
      const next=row.find(k=>k.at>t);
      if(next?.stepStart!=null&&t>=Math.max(next.stepStart,next.at-.14)){
        const d=Math.min(.14,next.at-next.stepStart),k=4*j;
        pair=[{value:p.slice(k,k+next.value.length)},next,smooth(1-(next.at-t)/d)];
      }
    }
    if(!pair)continue;
    let [a,b,u]=pair;
    if(a===b&&c.curve!=='hold'&&a.end!=null){
      if(a.stepStart!=null&&j<19){
        const k=4*j,d=Math.min(.14,a.end-a.at);
        interpolate(p,k,a.value,0,p,k,smooth(1-(a.end-t)/d),a.value.length,'linear');
        continue;
      }
      // A manually recorded pose can precede a gallery pose on the same timeline.
      const next=mixer&&c.layers?.pose?.find(v=>v.point&&v.at===a.end&&v.ids.includes(j));
      if(next){
        const target=mixer.pose(next.item.sequence[0]);
        const alpha=smooth((t-a.at)/(a.end-a.at));
        b={value:j<19?target.slice(4*j,4*j+a.value.length):[target[79]]};
        u=alpha;
      }
    }
    if(j<19){
      const k=4*j,v=a.value;
      if(!u)p.splice(k,v.length,...v);
      else{
        interpolate(p,k,v,0,b.value,0,u,v.length,'linear');
        if(j===18){
          const d=b.value[6]-v[6];
          p[78]=v[6]+Math.atan2(Math.sin(d),Math.cos(d))*u;
        }
      }
    }else{
      const side=j===19?'l':'r';
      fingers??=[hands(p[79]),hands(p[79])];
      fingers[0][side]=hands(a.value[0])[side];
      fingers[1][side]=hands(b.value[0])[side];
      if(u)fingers.u=u;
    }
  }
  if(fingers){
    // A finger-only edit must not discard the held side from the preceding full pose.
    const left=c.holds[19],right=c.holds[20];
    const pair=right&&left?.findLast(k=>k.at<=t+.000001&&right.some(r=>r.at===k.at));
    if(pair&&(pair.end==null||t<pair.end)){
      const swap=hands(pair.value[0]).swap;
      fingers[0].swap=fingers[1].swap=swap;
      const next=left.find(k=>k.at>t+.000001&&right.some(r=>r.at===k.at));
      if(hand&&next&&mixer&&c.curve!=='hold'&&(pair.end==null||pair.end>=next.at)&&hands(next.value[0]).swap!==swap){
        const u=(t-pair.at)/(next.at-pair.at),mid=mixer.pose(90);
        const from=u<.5?pair:next;
        for(let j=6;j<12;j++){
          const row=c.holds[j];
          const key=row?.find(k=>k.at===from.at);
          if(!key||!row.some(k=>k.at===pair.at)||!row.some(k=>k.at===next.at)||
             row.some(k=>k.at>pair.at&&k.at<next.at))continue;
          interpolate(p,j*4,key.value,0,mid,j*4,smooth(Math.min(u,1-u)*2),4,'linear');
        }
        fingers[0].swap=fingers[1].swap=u<.5?swap:!swap;
      }
    }
    p[79]=easeHands(encode(fingers[0]),encode(fingers[1]),fingers.u||0);
  }
  const key=c.micKeys&&between(c,c.micKeys,t);
  if(key){
    const [a,b,u]=key;
    p.mic=a.value.slice();
    for(let i=1;i<4&&u;i++){
      const d=b.value[i]-a.value[i];
      p.mic[i]+=u*(Math.abs(d)>180?d-Math.sign(d)*360:d);
    }
  }
  if(!hand)return p;
  const pass=latest(c.passes,t);
  if(!pass||!mixer||pass.end!=null&&t>=pass.end)return p;
  const u=pass.length?Math.min(1,(t-pass.at)/pass.length):1;
  const contact=mixer.pose(90);
  const swap=u<.5?pass.left:pass.to;
  const src=pass.start;
  const target=pass.both?contact:pass.finish;
  // 受け渡しの中央に両手が同じ位置・軸を共有する区間を作る。
  const arms=u<.45?mixer.blend(src,contact,smooth(u/.45)):u<=.55?contact:
    mixer.blend(contact,target,smooth((u-.55)/.45));
  for(let j=6;j<12;j++){
    const newer=activeHold(c,j,t);
    if(u===1&&newer&&newer.at>pass.at)continue;
    if(u===1&&c.curve!=='hold'){
      const next=c.holds?.[j]?.find(k=>k.at>t+.000001);
      if(next&&(pass.end==null||next.at<=pass.end)){
        const a=pass.at+pass.length;
        interpolate(p,4*j,arms,4*j,next.value,0,(t-a)/(next.at-a),4,c.curve||'smooth');
        continue;
      }
    }
    for(let k=0;k<4;k++)p[4*j+k]=arms[4*j+k];
  }
  const h=hands(p[79]);
  if(swap!==h.swap){
    const free=swap?'r':'l',held=swap?'l':'r';
    if(!activeHold(c,swap?20:19,t))h[free]=h[held]===18?0:h[held];
  }
  p[79]=encode({...h,swap});
  p.mic=[...(p.mic||defaultMic)];
  p.mic[4]=pass.length?Math.max(pass.wasBoth?1-smooth((u-.54)/.14):0,Math.min(smooth((u-.32)/.13),pass.both?1:1-smooth((u-.55)/.13))):Number(pass.both);
  // The two mounts have different wrist roll. Fade the wrist offset safely through contact.
  if(!pass.both&&u<1){
    const factor=1-Math.min(smooth((u-.15)/.3),smooth((.85-u)/.3));
    for(let i=1;i<=3;i++)p.mic[i]*=factor;
  }
  return p;
}
export function passAt(c,t,length,both,start,mixer){
  const left=hands(start[79]).swap,to=both?left:!left;
  const finish=mixer.pose(to?80:0);
  // 片方を口元に、空いた腕を自然に下ろす。
  const relaxed=mixer.pose(to?45:23);
  const j=to?24:36;
  finish.splice(j,12,...relaxed.slice(j,j+12));
  event(c.passes??=[],{at:t,length,both,left,to,start:Array.from(start),finish,wasBoth:!!start.mic?.[4]});
}
// The editor and live show use exactly the same wrist-relative mount and world-up correction.
export function orientMic(T,mic,mount,settings=defaultMic){
  const [mode,x,y,z]=settings;
  mic.position.fromArray(mount.p);
  const q=mic.quaternion.fromArray(mount.q),v=()=>new T.Vector3(),Q=()=>new T.Quaternion();
  if(mode===1){
    const wrist=mic.parent.getWorldQuaternion(Q());
    const axis=v().set(0,1,0).applyQuaternion(wrist.clone().multiply(q));
    if(axis.y<.16){
      const up=axis.clone();up.y=.16+Math.abs(Math.min(0,axis.y));up.normalize();
      const correction=Q().setFromUnitVectors(axis,up);
      q.premultiply(wrist.clone().invert().multiply(correction).multiply(wrist));
    }
  }
  const grip=mic.parent.userData?.heartGrip;
  if(grip&&(grip.half||grip.kyun||grip.ok)){
    const s=grip.left?1:-1,ok=grip.ok||0,amount=grip.half+grip.kyun+ok;
    mic.position.lerp(v().set(-s*(.028-.007*grip.kyun),.051,-.023),amount);
    // Keep the grille outside the silhouette of the index and thumb.
    const axis=v().set(-s*amount,-.26*grip.half+.05*grip.kyun,-.48*grip.half-.31*grip.kyun-.25*ok).normalize();
    if(axis.lengthSq())q.slerp(Q().setFromUnitVectors(v().set(0,1,0),axis),amount);
  }
  if(mode===forearmMic){
    // The wrist origin is the elbow-to-wrist vector in the forearm frame.
    // Cancel wrist rotation on the prop only, keeping both bones untouched.
    const wrist=mic.parent,along=wrist.position.clone();
    if(along.lengthSq()>1e-12){
      q.setFromUnitVectors(v().set(0,1,0),along.normalize());
      q.premultiply(wrist.quaternion.clone().invert()).normalize();
    }
  }
  for(const [angle,axis] of [[x,[1,0,0]],[z,[0,0,1]],[y,[0,1,0]]]){
    if(angle)q.multiply(Q().setFromAxisAngle(v().set(...axis),angle*Math.PI/180));
  }
}
