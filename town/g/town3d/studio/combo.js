// エディターと事前書き出しで同じ補間を使う。町本体では実行しない。
import {gesture,gestureStep,heartPose} from './gestures.js';
import {isSkip,skipLegs,skipArms} from './skip.js';
import {cycle} from './live.js';
import {hands,easeHands} from './hands.js';
export function mixer(T,poses,steps){
  const qa=new T.Quaternion(),qb=new T.Quaternion();
  const ease=u=>u*u*(3-2*u);
  const pose=i=>{
    if(typeof i!=='number')return i.slice();
    const p=Array.from(poses.subarray(i*80,i*80+80));
    return i===22||i===87?heartPose(T,p,i===22?'エアハート':'半分ハート'):p;
  };
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  function blend(a,b,t){
    const out=a.slice();
    for(let j=0;j<72;j+=4)qa.fromArray(a,j).slerp(qb.fromArray(b,j),t).normalize().toArray(out,j);
    for(let j=72;j<78;j++)out[j]+=t*(b[j]-a[j]);
    out[78]+=wrap(b[78]-a[78])*t;out[79]=easeHands(a[79],b[79],t);
    return out;
  }
  function join(a,b,t,hand=true){
    if(t>=1)return b.slice();
    if(hand&&hands(a[79]).swap!==hands(b[79]).swap){
      const mid=pose(90),lower=blend(a,b,t);
      for(let i=48;i<79;i++)mid[i]=lower[i];
      mid[79]=t<.5?a[79]:b[79];
      return t<.5?blend(a,mid,ease(t*2)):blend(mid,b,ease(2*t-1));
    }
    return blend(a,b,ease(t));
  }
  function sample(c,beat,hand=true){
    const {sequence,step}=c,spacing=c.spacing||2;
    const i=Math.min(sequence.length-1,Math.floor(beat/spacing));
    const a=pose(sequence[i]),next=sequence[i+1]??(c.loopPoses&&sequence.length>1?sequence[0]:null);
    const transition=Math.min(.94,spacing*.83),u=1-((i+1)*spacing-beat)/transition;
    let out=next==null||u<=0?a:join(a,pose(next),Math.min(u,1),hand);
    if(step<0)return out;
    if(gestureStep(step)){
      const base=sample({...c,step:[1,2,10,5,1,2][step-41]},beat,hand);
      return gesture(T,base,step,beat/(step===41||step===45?4:2),c.waveAmount??c.swayAmount??.72);
    }
    if(isSkip(step)){
      const base=sample({...c,step:6},beat%2,hand);
      skipLegs(T,base,beat,c,steps);
      if(c.sequence.length===1&&c.sequence[0]===92)skipArms(T,base,beat,c.armSwing??.66);
      return base;
    }
    const phase=((beat+(c.lead||0))%8)*12,k=Math.floor(phase);
    const frame=n=>Array.from(steps.subarray((96*step+n)*80,(96*step+n+1)*80));
    let lower=blend(frame(k),frame((k+1)%96),phase-k);
    if(step===36||step===37){
      const yaw=lower[78];
      lower=blend(frame(0),lower,Math.min(1,Math.max(0,c.swayAmount??.5)));
      lower[78]=yaw; // Back-facing sway still performs its complete turn.
    }
    for(let j=0;j<72;j++)if(j<4||j>=48)out[j]=lower[j];
    for(let j=72;j<=77;j++)out[j]=lower[j];
    out[78]+=lower[78];
    if(step===36||step===37){
      out.sway={x:out[73]-frame(0)[73],ref:frame(0).slice(0,4)};
      return out;
    }
    // 肩と首が同時に固定されないよう、踏み込みの半拍後に上体を返す。
    const phaseRad=Math.PI*beat;
    qa.set(Math.sin(2*phaseRad-.6)*.019,Math.sin(phaseRad)*.046,Math.cos(phaseRad/2)*.035,1).normalize();
    qb.fromArray(out,8).multiply(qa).normalize().toArray(out,8);
    qa.set(Math.cos(2*phaseRad)*.021,0,Math.sin(phaseRad/2)*.028,1).normalize();
    qb.fromArray(out,20).multiply(qa).normalize().toArray(out,20);
    return out;
  }
  // Hikari's armature uses local Y across the stage and Z vertically.
  // Counter the pelvis on the lower spine and restore the chest orientation.
  function stabilize(out){
    const sway=out.sway;
    if(!sway)return;
    delete out.sway;
    const q=k=>new T.Quaternion().fromArray(out,k);
    const neutral=new T.Quaternion().fromArray(sway.ref);
    const chest=neutral.clone().multiply(q(4)).multiply(q(8)).multiply(q(12));
    const angle=Math.asin(Math.max(-.86,Math.min(.86,sway.x/.101)));
    const bend=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),angle);
    const middle=bend.multiply(neutral).multiply(q(4));
    q(0).invert().multiply(middle).normalize().toArray(out,4);
    middle.multiply(q(8)).invert().multiply(chest).normalize().toArray(out,12);
  }
  function decorate(out,c,u,read,hand=true){
    // A turn owns the heading. The other step supplies the feet in either order.
    const turnBase=c.step===15||c.step===27;
    const replaceFeet=turnBase&&c.stack?.some(v=>v.kind==='step'&&v.step!==15&&v.step!==27);
    if(replaceFeet){
      out[75]=out[76]=out[77]=0;
      out[78]=ease(u)*(c.step===15?2:1)*Math.PI;
    }
    let feet=!replaceFeet;

    for(const effect of c.stack||[]){
      if(u<effect.start)continue;
      const x=Math.min(1,(u-effect.start)*effect.speed/(1-effect.start));
      const phase=x*effect.repeat;
      const sign=effect.reverse?-1:1;
      const hipEffect=effect.kind==='sway'||effect.kind==='step'&&[36,37].includes(effect.step);
      const amount=hipEffect&&!effect.swayScale?effect.amount*.5:effect.amount;
      const wave=Math.sin(2*Math.PI*phase),lift=Math.sin(Math.PI*phase)**2;
      switch(effect.kind){
        case 'step':{
          const k=effect.step;
          if(k===15||k===27){
            out[78]+=sign*amount*(k===15?2:1)*Math.PI*(Math.floor(phase)+ease(phase%1));
            break;
          }
          const unit=c.single?cycle(k):{beats:c.beats||8,lead:0};
          const progress=c.single?(phase>=effect.repeat?1:phase%1):phase;
          const beat=unit.lead+(effect.reverse?1-progress%1:progress)*unit.beats;
          const elapsed=c.single&&effect.clip?progress*effect.clip.duration:phase*c.duration;
          const src=effect.clip?read(effect.clip,c.single?(effect.reverse?effect.clip.duration-elapsed:elapsed):effect.reverse?effect.clip.duration-elapsed%effect.clip.duration:elapsed%effect.clip.duration):
            sample({step:k,sequence:[92],swayAmount:1},beat);
          const hip=k===36||k===37;
          const weight=Math.min(1,amount*(!feet||c.step===0?1:hip ? .78 : .5));
          const factor=weight*(effect.start?ease(Math.min(1,x*10)):1);
          const mix=factor===1?src:blend(out,src,factor);
          for(let i=0;i<75;i++)if(i<4||i>=48)out[i]=mix[i];
          if(gestureStep(k)){
            const arms=gesture(T,out.slice(),k,beat/(k===41||k===45?4:2),amount);
            const add=effect.start?blend(out,arms,ease(Math.min(1,x*10))):arms;
            out.splice(24,24,...add.slice(24,48));out[79]=add[79];
          }
          for(let i=75;i<=78;i++)out[i]+=src[i]*amount*(i===75||i===78?sign:1);
          if(src.sway)out.sway={...src.sway,x:src.sway.x*factor};
          else if(out.sway)out.sway.x*=1-factor;
          feet=true;
          break;
        }
        case 'spin':case 'half':
          out[78]+=sign*amount*(effect.kind==='spin'?2:1)*Math.PI*(Math.floor(phase)+ease(phase%1));break;
        case 'sway':case 'circle':{
          const k=effect.kind==='sway'?36:38;
          const z=(phase%1)*(k===36?2:4);
          const src=sample({sequence:[92],step:k,swayAmount:1},z);
          const ref=sample({sequence:[92],step:k,swayAmount:1},0);
          const diff=new T.Quaternion().fromArray(ref).invert().multiply(new T.Quaternion().fromArray(src));
          if(sign<0)diff.invert();
          qa.fromArray(out).multiply(qb.identity().slerp(diff,amount)).normalize().toArray(out);
          out[73]+=sign*amount*(src[73]-ref[73]);
          if(k===36)out.sway={x:sign*amount*(src[73]-ref[73]),ref:ref.slice(0,4)};
          if(k===38)out[77]+=amount*(src[77]-ref[77]);
          break;
        }
        case 'hop':out[76]+=.32*lift*amount;break;
        case 'side':out[75]+=sign*.68*wave*amount;break;
        case 'forward':out[77]+=sign*.48*lift*amount;break;
        case 'orbit':out[75]+=sign*.6*wave*amount;out[77]+=.55*lift*amount;break;
        case 'bend':{
          const crouch=sample({sequence:[92],step:33},2);
          const p=blend(out,crouch,Math.min(1,lift*amount));
          for(let i=48;i<75;i++)out[i]=p[i];
          break;
        }
      }
    }
    const marks=c.marks;
    if(marks?.length){
      const i=marks.findLastIndex(m=>m.at<=u);
      if(i>=0){
        const a=marks[i],b=marks[i+1];
        const progress=b?(u-a.at)/(b.at-a.at):0;
        const upper=b&&progress>0?join(pose(a.p),pose(b.p),progress,hand):pose(a.p);
        for(let j=4;j<48;j++)out[j]=upper[j];
        out[79]=upper[79];
      }
    }
    return out;
  }
  return {sample,pose,join,blend,decorate,stabilize};
}
