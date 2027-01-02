import {carry} from './edit-points.js';
import {edgePose} from './ends.js';
import {heart,armIds} from './gestures.js';
import {motionClock,transfer} from './pace.js';
import {stagePose} from './stage.js';
// Times are on the song clock. A step owns its boundary poses; timeline markers
// are views of those same objects. No interpolated frames are stored in the book.
import {all,lower,combine} from './parts.js';
import {easeHands,encode,hands} from './hands.js';
export const ms=n=>Math.round(n*1000)/1000;
export const endOf=s=>ms(s.at+s.length);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const isJump=n=>[13,14,16,21,40].includes(n);
export const peakTime=s=>ms(s.at+(s.flightPeriod||s.length)*(s.peakAt??.5));
export const newRoutine=()=>({poses:[],steps:[],isolations:[]});
export const keyOf=(p,name='姿勢',ids=all)=>({p:p.slice(),ids:ids.slice(),name,rest:0,style:'soft',...(p.mic?{mic:p.mic.slice()}:{})});
export const byTime=(a,b)=>a.at-b.at;
export const inside=(s,t)=>s.at<=t&&t<endOf(s);
function rawMarkers(r){
  const list=r.poses.map(key=>({at:key.at,key}));
  for(const step of r.steps){
    for(const slot of ['entry','peak','exit']){
      if(slot==='peak'&&!step.jump)continue;
      const at=slot==='entry'?step.at:slot==='exit'?endOf(step):peakTime(step);
      list.push({at,key:step[slot],step,slot});
    }
  }
  return list.sort(byTime);
}
export function markers(r){
  const unique=new Map();
  for(const m of rawMarkers(r)){
    const old=unique.get(m.at);
    if(!old||!old.key||m.key&&m.slot==='entry')unique.set(m.at,m);
  }
  return [...unique.values()];
}
export const markerAt=(r,t)=>markers(r).find(k=>k.at===t);
export function jumpOffset(s,t){
  if(!s?.jump)return 0;
  const mid=peakTime(s);
  const f=t<mid?(t-s.at)/(mid-s.at):1+(t-mid)/(s.at+(s.flightPeriod||s.length)-mid);
  const u=clamp((f-.2)/1.6,0,1);
  return (s.turn||0)*Math.PI/180*(s.reverse?-1:1)*u*u*(3-2*u);
}
function shifted(key,yaw){
  if(!key||!yaw)return key;
  const p=key.p.slice();p[78]+=yaw;
  return {...key,p};
}
export function writeKey(r,t,key,marker=markerAt(r,t)){
  r.poses=r.poses.filter(p=>p.at!==t);
  if(marker?.step){
    const angle=jumpOffset(marker.step,t);
    for(const m of rawMarkers(r))if(m.at===t&&m.step)
      m.step[m.slot]=shifted(key,angle-jumpOffset(m.step,t));
  }else if(key){
    r.poses.push({...key,at:t});
    r.poses.sort(byTime);
  }
}
export function placeStep(r,s,old,duration){
  const end=endOf(s);
  if(!Number.isFinite(end)||s.at<0||end>duration||s.length<(s.jump ? .12:.04))throw Error('開始時刻と長さを確認してください');
  if(r.steps.some(x=>x!==old&&x.at<end&&endOf(x)>s.at))throw Error('ほかのステップと重なります。長さまたは開始時刻を変更してください');
  const overlaps=rawMarkers(r).filter(k=>k.step&&k.step!==old&&(k.at===s.at||k.at===end));
  const inner=r.poses.filter(k=>old&&old.at<k.at&&k.at<endOf(old));
  const moved=inner.map(k=>ms(s.at+(k.at-old.at)*s.length/old.length));
  const times=new Set(r.poses.filter(k=>!inner.includes(k)).map(k=>k.at));
  for(const at of moved){
    if(times.has(at)||at<=s.at||at>=end||s.jump&&at===peakTime(s))throw Error('ポーズ同士が重なります。長さを調整してください');
    times.add(at);
  }
  for(const [slot,t] of [['entry',s.at],['exit',end],...(s.jump?[['peak',peakTime(s)]]:[])]){
    const key=r.poses.find(p=>!inner.includes(p)&&p.at===t);
    if(key){
      if(old&&s[slot])throw Error('境界に別のポーズがあります');
      s[slot]={...key};delete s[slot].at;
      r.poses.splice(r.poses.indexOf(key),1);
    }
  }
  inner.forEach((k,i)=>k.at=moved[i]);r.poses.sort(byTime);
  r.steps=r.steps.filter(x=>x!==old).concat(s).sort(byTime);
  for(const m of overlaps){
    const slot=m.at===s.at?'entry':'exit';
    if(m.key&&(!s[slot]||!old&&m.at===s.at))writeKey(r,m.at,m.key,m);
    else if(s[slot])writeKey(r,m.at,s[slot],{step:s,slot});
  }
}
export function minimumMove(a,b){
  if(!a||!b)return .12;
  return transfer(a.p,b.p,a.ids,a.style==='sharp');
}
export function timing(a,b,dt){
  const min=Math.min(dt,Math.max(a.rest==='auto'&&a.travel>0?a.travel:0,minimumMove(a,b)));
  const max=ms(Math.max(0,dt-min));
  const rest=a.rest==='auto'?max:clamp(+a.rest||0,0,max);
  return {max,rest,travel:ms(dt-rest)};
}
export const isolations=[
  '首・左右スライド','首・前後','首回し','首かしげ','右肩アップ','左肩アップ','肩・交互','肩・前回し','肩・後ろ回し',
  '胸・前後','胸・左右','胸・円運動','胸打ち','腰・左右','腰・前後','腰・円運動','腰・８の字','ヒップバウンス',
  'ボディウェーブ','逆ウェーブ','胴体ツイスト','右腕ウェーブ','左腕ウェーブ','左右連続ウェーブ','両腕巻き上げ',
  'ヒップウォーク','ボディロール','肩と腰の連動','うなずき','左右に振る','腕を振る','手を振る','両手ハート','キュン'
];
export const isSwing=v=>v?.type==='iso'&&(v.kind===30||v.kind===31);
export function isoIds(n){
  if(n===32||n===33)return armIds.slice();
  if(n===30)return [6,9];
  if(n===31)return [8,11];
  if(n<4||n===28||n===29)return [4,5];
  if(n<9)return n===4?[6]:n===5?[9]:[6,9];
  if(n<13)return [1,2,3];
  if(n<18)return [0,18];
  if(n<=20)return [0,1,2,3,4];
  if(n<=24)return n===21?[6,7,8]:n===22?[9,10,11]:[6,7,8,9,10,11];
  if(n===25)return lower.slice();
  return [0,1,2,3,6,9,18];
}
const tau=2*Math.PI;
function isolate(T,p,s,u,rotate,swing){
  if(s.kind===32||s.kind===33)return heart(T,p,s.kind===32?'half':'kyun',.057,.012,.17,.025*(s.amp??1)*Math.sin(tau*u*(s.reverse?-1:1)));
  const n=s.kind,cycles=s.count||1;
  const elapsed=u*cycles,phase=(elapsed%1);
  const wait=clamp(s.wait||0,0,.9);
  const v=clamp((phase-wait)/(1-wait),0,1);
  const time=(s.reverse?-1:1)*tau*v;
  const w=s.style==='sharp'?Math.asin(Math.sin(time))*2/Math.PI:Math.sin(time);
  const b=(1-Math.cos(time))*.5;
  const power=s.amp??.5;
  const turn=(j,x=0,y=0,z=0)=>rotate(p,j,x*power,y*power,z*power);
  if(n===30||n===31){
    const ids=isoIds(n).filter(j=>s.ids.includes(j));
    const degrees=power*w*(w<0?s.leftDeg??30:s.rightDeg??30);
    if(swing)swing(p,ids,degrees);
    else for(const j of ids)rotate(p,j,0,0,degrees);
  }else if(n===28||n===29){
    const pitch=n===28?22*b:0,yaw=n===29?31*w:0;
    turn(4,pitch*.57,yaw*.57);turn(5,pitch*.43,yaw*.43);
  }else if(n===0||n===1){
    const d=w*19;turn(4,n===1?d:0,0,n===0?d:0);turn(5,n===1?-d:0,0,n===0?-d:0);
  }else if(n===2)turn(4,b*19,w*22,w*13);
  else if(n===3)turn(4,0,0,28*w);
  else if(n<9){
    for(const [j,k] of [[6,-1],[9,1]]){
      if(n===4&&j===9||n===5&&j===6)continue;
      turn(j,n>=7?22*w*(n===7?1:-1):0,0,n===6?22*w:32*b*k);
    }
  }else if(n<13){
    const x=n===9?w:n===11?b:n===12?-(b**2):0,z=n===10||n===11?w:0;
    turn(1,19*x,0,18*z);turn(3,-15*x,0,-14*z);
  }else if(n<18){
    p[73]+=power*(n===13||n===15||n===16?w*.061:0);
    p[72]+=power*(n===14?w*.05:n===15?b*.06:n===16?Math.sin(2*time)*.04:0);
    if(n===17)p[74]+=power*.042*b;
    turn(0,n===14?w*14:0,n===16?w*25:0,n===17?0:w*14);
  }else if(n===18||n===19||n===26){
    for(let j=0;j<5;j++){
      const a=time+(n===19?-1:1)*j*1.25;
      turn(j,17*Math.sin(a)*b,0,n===26?Math.cos(a)*b*15:0);
    }
  }else if(n===20){turn(1,0,24*w);turn(3,0,18*w);}
  else if(n<25){
    for(const j of [6,9])for(let i=0;i<3;i++){
      if(n===21&&j===9||n===22&&j===6)continue;
      const a=time-i*1.3+(j===9&&n===23?Math.PI:0);
      turn(j+i,22*b*Math.cos(a),n===24?50*b:0,(j===6?-1:1)*b*(n===24?65:36*Math.sin(a)));
    }
  }else{
    turn(0,0,w*15,w*13);p[73]+=power*.047*w;
    if(n===25){turn(12,22*w);turn(15,-22*w);turn(13,24*b);turn(16,24*b);}
    else{turn(2,0,-12*w,-18*w);turn(6,0,0,-12*w);turn(9,0,0,-12*w);}
  }
}

// Evaluate only authored neighbours. A hold consumes the beginning of the span;
// the target is reached at its actual timestamp, never after it.
export function player(T){
  const q=new T.Quaternion(),r=new T.Quaternion(),off=new T.Quaternion();
  const rad=Math.PI/180;
  function rotate(p,j,x=0,y=0,z=0){
    off.setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'YXZ'));
    q.fromArray(p,4*j).multiply(off).normalize().toArray(p,4*j);
  }
  function blend(a,b,u,style,fromRest=false){
    if(u<=0)return a.slice();
    if(u>=1)return b.slice();
    const soft=style!=='sharp',v=soft&&fromRest?u*u*(3-2*u):u;
    const out=a.slice();
    for(let j=0;j<18;j++){
      const i=4*j;
      if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3])continue;
      q.fromArray(a,i);r.fromArray(b,i);
      const arm=j>=6&&j<12;
      const arc=soft&&arm?Math.min(1,2*Math.acos(Math.min(1,Math.abs(q.dot(r))))):0;
      const k=arc*Math.sin(Math.PI*v);
      const f=v-k*(j%3)*.042;
      q.slerp(r,f).normalize().toArray(out,i);
      if(k)rotate(out,j,-8*k,0,(j<9?-1:1)*10*k);
    }
    for(let i=72;i<78;i++)out[i]=a[i]+(b[i]-a[i])*v;
    const dy=b[78]-a[78];
    out[78]=a[78]+(Math.abs(dy)>Math.PI?Math.atan2(Math.sin(dy),Math.cos(dy)):dy)*v;
    out[79]=easeHands(a[79],b[79],v);
    return out;
  }
  function interpolate(left,right,t){
    const a=left.key,b=right.key;
    if(t<=left.at)return a.p.slice();
    const {rest,travel}=timing(a,b,right.at-left.at);
    return blend(a.p,b.p,clamp((t-left.at-rest)/travel,0,1),a.style,rest>0||transfer(a.p,b.p,a.ids.filter(j=>j<18))>.32);
  }
  function reflect(p,{map,transforms,rest}){
    const result=p.slice(),basis=new T.Quaternion();
    for(let j=0;j<18;j++){
      const k=map[j];
      q.fromArray(rest[k]).invert().multiply(r.fromArray(p,k*4));
      q.set(q.x,-q.y,-q.z,q.w);
      basis.fromArray(transforms[j]);
      off.fromArray(rest[j]).multiply(basis).multiply(q).multiply(basis.invert()).normalize().toArray(result,j*4);
    }
    result[73]*=-1;result[75]*=-1;result[78]*=-1;
    const h=hands(p[79]);result[79]=encode({l:h.r,r:h.l,swap:!h.swap});
    return result;
  }
  // Evaluate bounded edits on top of the untouched song. Never connect two
  // unrelated corrections just because they are neighbours in the timeline.
  function applyRegions(c,t,out,read,regions=c.routine.regions||[]){
    // Order inserted keys by song time without reordering the other layers.
    const keys=regions.filter(s=>s.insert).sort(byTime);
    let cursor=0;
    for(const layer of regions){
      const s=layer.insert?keys[cursor++]:layer;
      const final=t===c.duration&&endOf(s)===c.duration;
      if(s.insert){
        if(t<s.at-s.lead||t>=endOf(s)&&!final)continue;
        const same=o=>o.ids.length===s.ids.length&&o.ids.every(i=>s.ids.includes(i));
        const previous=keys.findLast(o=>same(o)&&o.at<s.at&&endOf(o)>s.at);
        const next=keys.find(o=>same(o)&&o.at>s.at&&o.at<endOf(s));
        let amount=t<s.at?1-(s.at-t)/Math.max(.001,s.lead):1-(t-s.at)/s.length;
        if(t<s.at&&previous)amount=Math.max(0,(t-previous.at)/(s.at-previous.at));
        if(t>=s.at&&next&&t<next.at)amount=1;
        if(t>=s.at&&next&&t>=next.at)continue;
        if(endOf(s)===c.duration&&t>=s.at)amount=1;
        if(amount<=0){out=edgePose(out,s,t,blend,c.duration);continue;}
        const ease=s.style==='sharp'?amount:amount*amount*(3-2*amount);
        const target=s.mirror?reflect(s.p,s.mirror):s.p;
        const ground=out.ground;
        out=combine(out,blend(out,target,ease*(s.strength??1),'sharp'),s.ids);
        out=edgePose(out,s,t,blend,c.duration);
        if(ground)out.ground=ground;
        continue;
      }
      if(s.type==='travel'){if(inside(s,t)||final)out=edgePose(out,s,t,blend,c.duration);continue;}
      const outside=s.snap&&s.outerFade;
      if(s.children&&!final&&!inside(s,t)&&!s.enter&&!s.leave){
        if(s.children.some(v=>v.outerFade))out=applyRegions(c,t,out,read,s.children);
        continue;
      }
      if(!final&&!inside(s,t)&&!(outside&&t>=ms(s.at-(s.enter||0))&&t<ms(endOf(s)+(s.leave||0))))continue;
      if(s.children){
        const base=out;
        out=applyRegions(c,t,out,read,s.children);
        const edge=Math.min(1,s.enter?(t-s.at)/s.enter:1,s.leave?(endOf(s)-t)/s.leave:1);
        if(edge<1)out=combine(base,blend(base,out,edge,s.style,s.style!=='sharp'),s.ids);
        out=edgePose(out,s,t,blend,c.duration);
        continue;
      }
      if(s.overrides?.length){
        const {overrides,...base}=s;
        const extra=overrides.map(v=>({...v,ids:v.ids.filter(i=>s.ids.includes(i)),at:s.at,length:s.length,offset:s.offset})).filter(v=>v.ids.length);
        base.ids=s.ids.filter(i=>!extra.some(o=>o.ids.includes(i)));
        out=applyRegions(c,t,out,read,base.ids.length?[base,...extra]:extra);
        continue;
      }
      const elapsed=t-s.at;
      const f=s.offset||0,period=s.period||s.length;
      const unit=((elapsed+f)/period)%1;
      let target,weight=s.strength??1;
      if(s.type==='link'){
        const k=timing({p:s.p,style:s.style,rest:s.rest,travel:s.travel,ids:s.ids},{p:s.to},period);
        target=blend(s.p,s.to,clamp((elapsed+f-k.rest)/Math.max(.001,k.travel),0,1),s.style,k.rest>0);
      }else if(s.type==='iso'){
        target=out.slice();
        isolate(T,target,s,unit,rotate,c.swing);
      }else if(s.type==='step'||s.type==='motion'){
        const clock=motionClock(s,elapsed);
        if(s.jump){
          const local={...s.jump,at:0,length:clock.period,flightPeriod:clock.period,reverse:s.reverse};
          if(clock.unit>=1){
            target=local.exit.p.slice();target[76]=0;target[78]+=jumpOffset(local,clock.period);
          }else target=body({duration:clock.period,routine:{blank:true,steps:[local],poses:[],isolations:[]}},clock.unit*clock.period,out,read);
          target[78]+=clock.turns*jumpOffset(local,clock.period);
        }else{
          const start=s.trimStart||0,progress=(start+clock.progress*((s.trimEnd??100)-start))/100;
          target=read(s.item,Math.min(s.item.duration-.000001,progress*s.item.duration));
          if(s.item.step===45||s.item.step===46){
            // Match the torso used by this mix, including partial arm isolations.
            const body=combine(out,target,s.ids);
            const pulse=.023*(s.item.waveAmount??.72)*Math.sin(tau*clock.progress*(s.item.step===45?1:2));
            body[79]=out[79];
            heart(T,body,s.item.step===45?'half':'kyun',.057,.012,.17,pulse);
            target=combine(target,body,armIds);
          }
          if(clock.turns&&(s.step===15||s.step===27))target[78]+=clock.turns*(s.reverse?-1:1)*(s.step===15?2:1)*Math.PI;
          if(s.sourceLane)c.applyGait?.(target);
        }
      }else target=s.p;
      if(!target)continue;
      if(s.mirror)target=reflect(target,s.mirror);
      if(s.mode==='delta'&&s.reference){
        const ref=s.reference,adjusted=out.slice();
        for(const j of s.ids)if(j<18){
          const i=j*4;
          q.fromArray(out,i).multiply(r.fromArray(ref,i).invert()).multiply(off.fromArray(target,i)).normalize().toArray(adjusted,i);
        }
        for(let i=72;i<79;i++)adjusted[i]+=target[i]-ref[i];
        adjusted[79]=target[79];target=adjusted;
      }
      const adjacent=o=>o!==s&&!o.insert&&!o.children&&o.type!=='travel'&&o.type!=='iso'&&!o.snap&&
        o.ids.length===s.ids.length&&s.ids.every(j=>o.ids.includes(j));
      const sequence=!outside&&!s.snap&&s.type!=='iso'&&s.type!=='link';
      const next=sequence&&s.leave&&elapsed>s.length-s.leave&&regions.find(o=>o.at===endOf(s)&&o.enter&&adjacent(o));
      const prior=sequence&&s.enter&&elapsed<s.enter&&regions.findLast(o=>endOf(o)===s.at&&o.leave&&adjacent(o));
      if(prior)out=applyRegions(c,prior.at+prior.length-.00001,out,read,[{...prior,enter:0,leave:0}]);
      const terminal=s.type==='pose'&&endOf(s)===c.duration;
      const edge=outside?Math.min(1,s.enter?1+elapsed/s.enter:1,s.leave?1+(s.length-elapsed)/s.leave:1):
        Math.min(1,s.enter?elapsed/s.enter:1,s.leave&&!next&&!terminal?(s.length-elapsed)/s.leave:1);
      if(s.nextPose&&elapsed>=s.length&&s.leave>0){
        target=blend(target,s.nextPose,clamp((elapsed-s.length)/s.leave,0,1),s.style,true);
      }else weight*=s.style==='sharp'?edge:edge*edge*(3-2*edge);
      if(weight<=0){out=edgePose(out,s,t,blend,c.duration);continue;}
      if(s.snap&&s.ids.includes(18)&&weight<1&&c.stagePosition&&!c.snapIds?.has(18)){
        const base=out.slice();base.ground=out.ground;stagePose(base,c.stagePosition);out=base;
      }
      const previous=out,ground=out.ground;
      if(weight<1){
        const mixed=out.slice();
        for(const j of s.ids)if(j<18){
          const i=j*4;
          q.fromArray(out,i).slerp(r.fromArray(target,i),weight).normalize().toArray(mixed,i);
        }
        for(let i=72;i<78;i++)mixed[i]+=weight*(target[i]-out[i]);
        const yaw=target[78]-out[78];
        mixed[78]+=weight*(s.type==='pose'?Math.atan2(Math.sin(yaw),Math.cos(yaw)):yaw);
        mixed[79]=easeHands(out[79],target[79],weight);
        target=mixed;
      }
      if(s.mixIds?.length&&s.ratio!=null){
        const peers=s.mixKey?regions.filter(v=>v.mixKey===s.mixKey&&v.orderInMix<s.orderInMix):[];
        const shared=s.ids.filter(j=>s.mixIds.includes(j)&&(!peers.length||peers.some(o=>inside(o,t)&&o.ids.includes(j))));
        target=combine(target,blend(previous,target,s.ratio,'sharp'),shared);
      }
      out=edgePose(combine(previous,target,s.ids),s,t,blend,c.duration);
      if(s.snap){
        // Preserve only the captured channels through stage travel and floor fitting.
        if(c.snapIds===null)c.snapIds=new Set();
        if(c.snapIds)for(const id of s.ids)c.snapIds.add(id);
        if(s.snapMic&&s.ids.includes(19)&&s.ids.includes(20))out.mic=s.snapMic.slice();
      }
      if(ground||s.ground)out.ground=s.ids.includes(18)&&s.ground||ground;
    }
    return out;
  }
  function body(c,t,base,read){
    const data=c.routine;
    if(!data)return base;
    let out=base;
    for(const hole of data.muted||[])if(inside(hole,t))out=hole.p.slice();
    const active=data.steps.find(s=>inside(s,t));
    const list=markers(data);
    let a,b;
    for(const k of list){
      if(k.at<=t){
        if(!a||a.at<k.at||k.key)a=k;
      }else if(!b||b.at===k.at&&k.key)b=k;
      else break;
    }
    // A shared endpoint is stored relative to each jump, but displayed once.
    if(active?.jump){
      if(a?.at===active.at)a={at:active.at,key:active.entry,step:active,slot:'entry'};
      if(b?.at===endOf(active))b={at:b.at,key:active.exit,step:active,slot:'exit'};
    }else{
      if(a?.step?.jump)a={...a,key:shifted(a.key,jumpOffset(a.step,a.at))};
      if(b?.step?.jump)b={...b,key:shifted(b.key,jumpOffset(b.step,b.at))};
    }
    const exact=a?.at===t&&a.key;
    const move=active;
    let angle=0,height=0;
    if(move){
      const s=move,u=(t-s.at)/s.length;
      if(s.jump){
        const length=s.flightPeriod||s.length;
        const fraction=clamp((t-s.at)/length,0,1),peak=(peakTime(s)-s.at)/length;
        const f=fraction<peak?fraction/peak:1+(fraction-peak)/(1-peak);
        const air=clamp((f-.20)/1.60,0,1);
        height=s.cm/100*4*air*(1-air);
        angle=jumpOffset(s,t);
        if(a?.key&&b?.key){
          const landing=s.flightPeriod&&b.at===endOf(s)&&a.at<s.at+length?{...b,at:s.at+length}:b;
          out=interpolate(a,landing,Math.min(t,landing.at));
        }
        else out=s.base.slice();
        const dip=Math.sin(Math.PI*clamp(Math.min(f,2-f)/.26,0,1))**2;
        if(dip>0){
          out[74]-=.028*dip;
          for(const j of [12,15]){rotate(out,j,-15*dip);rotate(out,j+1,30*dip);rotate(out,j+2,-15*dip);}
        }
        out[76]=height;
        out[78]+=angle;
      }else{
        const unitDuration=s.item.duration*(s.item.beats===1&&[3,25].includes(s.item.step)?2:1);
        const phase=((s.offset||0)+(t-s.at)*(s.rate||1))/unitDuration;
        const unit=s.once?Math.min(.999999,phase):phase%1;
        const f=s.reverse?1-unit:unit;
        const native=read(s.item,f*s.item.duration);
        let layer=native;
        if(s.base&&s.amp!==1){
          layer=blend(s.base,native,s.amp,'sharp');
          if(s.item.step===37)layer[78]=native[78];
        }
        const ids=s.ids||lower;
        out=combine(data.blank&&s.base?s.base:base,layer,ids);
        if(s.item.step===40||s.item.step===16)out[78]+=Math.floor(phase)*Math.PI;
        // A custom boundary affects only the entrance/exit of the pattern.
        const edge=Math.min(.18,s.length*.25);
        if(a?.at===s.at&&a.key){
          const {rest}=timing(a.key,b?.key,(b?.at??endOf(s))-s.at);
          const fade=Math.min(edge,Math.max(.001,(b?.at??endOf(s))-s.at-rest));
          if(t-s.at<rest+fade)out=combine(out,blend(a.key.p,out,(t-s.at-rest)/fade,a.key.style),a.key.ids);
        }
        if(b?.at===endOf(s)&&b.key&&endOf(s)-t<edge)
          out=combine(out,blend(out,b.key.p,1-(endOf(s)-t)/edge,b.key.style),b.key.ids);
      }
    }
    if(!move?.jump){
      const prev=a?.key,after=b?.key;
      if(prev&&after&&!(a.step&&a.step===b.step)&&(!move||!a.step||!b.step)){
        const ids=move&&a.step||prev.ids.length===all.length&&after.ids.length<all.length?after.ids:prev.ids;
        out=combine(out,interpolate(a,b,t),ids);
      }else if(prev&&(!a.step||!move&&a.slot==='exit')){
        const stop=b?.at??c.duration;
        const stepEnd=b?.step&&(!b.key||move===b.step);
        const limit=stepEnd?Math.min(.15,(stop-a.at)*.4):0;
        const rest=prev.rest==='auto'?stop-a.at:prev.rest;
        const hold=data.blank||move?stop:Math.min(stop,a.at+Math.max(.14,rest+.12));
        if(t<hold){
          const fade=limit||(!move&&!data.blank ? .12:0);
          const v=fade?clamp(1-(hold-t)/fade,0,1):0;
          out=combine(out,blend(prev.p,out,v,prev.style),prev.ids);
        }
      }else if(move&&after&&!b.step&&a?.step===move&&!prev){
        const u=(t-a.at)/(b.at-a.at);
        out=combine(out,blend(move.base,after.p,u,after.style),after.ids);
      }
      if(exact)out=combine(out,exact.p,exact.ids);
    }
    if(a?.key?.mic&&(out!==base||exact))out.mic=a.key.mic.slice();
    if(out!==base&&c.floorMode){
      out.ground=a?.key?.ground||'contact';
      if(a&&b?.key?.ground&&['back','crawl','pivot'].includes(b.key.ground)&&t>a.at&&out.ground!=='off')out.ground='pivot';
    }
    if(data.edits)carry(out,data.edits,t);
    for(const s of data.isolations){
      if(!inside(s,t))continue;
      const applied=out.slice();
      isolate(T,applied,s,(t-s.at)/s.length,rotate,c.swing);
      const ground=out.ground;out=combine(out,applied,s.ids);if(c.floorMode)out.ground=ground||'contact';
    }
    return applyRegions(c,t,out,read);
  }
  return body;
}

export function rangeTimes(data){
  const times=s=>s.children?[s.at,endOf(s),...s.children.flatMap(times)]:s.insert?[ms(s.at-s.lead),s.at,endOf(s)]:s.outerFade?[Math.max(0,ms(s.at-(s.enter||0))),s.at,endOf(s)]:[s.at,endOf(s)];
  const edits=data.edits?Object.values(data.edits).flatMap(row=>row.flatMap(v=>[v.at,v.end??v.until??v.at])):[];
  return [...new Set([...edits,...(data.connections||[]).flatMap(times),...markers(data).map(k=>k.at),...[...data.isolations,...(data.regions||[]),...(data.muted||[])].flatMap(times)])].sort((a,b)=>a-b);
}
// In the editing copy replace migrated records, never layer them under their replacements.
export function migrate(c,sample,jumpAt,legPoints,blank=false){
  const data=newRoutine();data.blank=blank;
  const layers=c.layers||{};
  const rows=layers.pose||[];
  for(const p of rows){
    if(!p.point||!p.body)continue;
    const key=keyOf(p.item.sequence[0],p.label,p.ids);
    key.at=p.at;key.thumb=p.item.thumb;key.ground=p.ground;
    if(p.connect===false||p.connect==null&&c.curve==='hold')key.rest='auto';
    data.poses.push(key);
  }
  const drop=new Set();
  for(const h of c.heightKeys||[]){
    if(!h.legs)continue;
    const j=jumpAt(c,h.at);
    if(!j)continue;
    const at=h.at,length=ms(j.end.at-at);
    const s={at,length,name:'ジャンプ',jump:true,cm:Math.round(j.peak.value*100),peakAt:(j.peak.at-at)/length,turn:0};
    for(const [slot,x] of [['entry',at],['peak',j.peak.at],['exit',j.end.at]]){
      const p=sample(x);p[76]=0;s[slot]=keyOf(p);
    }
    for(const m of legPoints(c))if(m.jump.start===h){
      const p=sample(m.at);p[76]=0;
      if(m.at===j.peak.at)s.peak=keyOf(p);
      else writeKey(data,m.at,keyOf(p));
    }
    for(const [slot,x] of [['entry',at],['peak',j.peak.at],['exit',j.end.at]]){
      const key=data.poses.find(v=>v.at===x);
      if(key){s[slot]={...key};delete s[slot].at;data.poses.splice(data.poses.indexOf(key),1);}
    }
    s.base=s.entry.p.slice();data.steps.push(s);drop.add(h);drop.add(j.peak);drop.add(j.end);
  }
  for(const s of layers.step||[]){
    if(!s.item||s.length<.04||s.at<0||endOf(s)>c.duration||data.steps.some(v=>v.at<endOf(s)&&endOf(v)>s.at))continue;
    const p={at:s.at,length:s.length,name:s.label,item:s.item,ids:s.ids,count:s.count||1,amp:1,base:sample(s.at),offset:s.in||0,rate:s.rate||1};
    if(s.length>=.12&&isJump(s.item.step)&&!s.item.stack?.length&&p.count===1){
      const at=ms(s.at+s.length/2),top=sample(at);
      Object.assign(p,{jump:true,cm:Math.round(top[76]*100)||30,turn:s.item.step===40||s.item.step===16?180:0});
      for(const [slot,x] of [['entry',s.at],['peak',at],['exit',endOf(s)]]){
        const value=sample(x);value[76]=0;value[78]=p.base[78];p[slot]=keyOf(value);
      }
    }
    placeStep(data,p,null,c.duration);
  }
  if(layers.step)layers.step=layers.step.filter(s=>!data.steps.some(v=>v.at===s.at&&v.length===s.length&&v.item===s.item));
  if(layers.pose)layers.pose=rows.filter(p=>!(p.point&&p.body));
  if(c.heightKeys)for(let i=c.heightKeys.length-1;i>=0;i--)if(drop.has(c.heightKeys[i]))c.heightKeys.splice(i,1);
  return data;
}
