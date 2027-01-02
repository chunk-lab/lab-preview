import {jointFrames} from './joint-frame.js';
// All distances here are in performer space, independent of camera and stage travel.
import {hands,encode} from './hands.js';
export const stances=['立つ','しゃがむ','ジャンプ','横向き','仰向け','うつ伏せ'];
export const contacts=['自動','足裏全体','かかと','指の付け根','つま先','浮かせる','一番近い部分'];
export function defaults(kind=0){
  return {kind,spread:kind===1?2:0,shift:0,front:0,drop:kind===1?60:0,
    height:30,side:1,feet:[0,0],roll:[0,0],x:[0,0],z:[0,0]};
}
export function modes(s){
  return [0,1].map(i=>s.feet[i]||(s.shift*(i?1:-1)<-.38?4:1));
}
export function foundation({T,bones,origin,stand,names,pos,rot,put,apply,save,aim,solve,tip,surface,up}){
  const vec=(...x)=>new T.Vector3(...x),q=()=>new T.Quaternion(),rad=Math.PI/180;
  const X=vec(1,0,0),Y=vec(0,1,0),Z=vec(0,0,1);
  const at=i=>pos(bones[i]),world=i=>rot(bones[i]),set=(i,r)=>put(bones[i],r);
  const spin=(axis,degrees)=>q().setFromAxisAngle(axis,degrees*rad);
  const axis=i=>at(i+1).sub(at(i)).normalize(),root=bones[0];
  const feet=[14,17],blank=Array(80).fill(0);
  names.forEach((n,j)=>blank.splice(j*4,4,...stand[n]));
  origin.toArray(blank,72);apply(blank);
  const base=bones.map((_,i)=>at(i)),rest=bones.map((_,i)=>world(i));
  const lengths=bones.map((_,i)=>i<17?at(i).distanceTo(at(i+1)):0);
  const length=lengths[12]+lengths[13],floor=.00045;
  const toes=feet.map(j=>tip(j,'Toe'));
  const toeRest=toes.map(t=>t?.quaternion.clone());
  const straight=[8,11].map(j=>{
    const middle=tip(j,'Middle');
    if(!middle)return q().fromArray(blank,j*4);
    const ray=pos(middle).sub(at(j)).normalize();
    return world(j-1).invert().multiply(q().setFromUnitVectors(ray,axis(j-1))).multiply(world(j)).normalize();
  });
  const local=(j,r)=>{bones[j].quaternion.copy(r);bones[j].updateMatrixWorld(true);};
  // Bake the joint frames once in the unedited skeleton, then restore it.
  const frames=jointFrames({T,bones,world,at,local,aim,set,tip,pos,rest,straight});
  // Full toe extension is calibrated in the same neutral frame as ankle
  // edits. Keep the shin's roll even when the default stance turns out.
  const pointed=feet.map((j,i)=>{
    if(!toes[i])return frames.zero(j);
    const ray=pos(toes[i]).sub(at(j)).normalize();
    return world(j-1).invert().multiply(q().setFromUnitVectors(ray,axis(j-1))).multiply(world(j)).normalize();
  });
  apply(blank);
  function neutral(p,j){
    apply(p);local(j,frames.zero(j));
    const low=minimum();
    if(low<0)lift(floor-low);
    return saveBody(Object.assign(p.slice(),{free:p.free?.slice()}));
  }
  function jointAngles(p,j){
    return frames.read(j,q().fromArray(p,4*j));
  }
  function jointBounds(p,j){
    return frames.bounded(j,jointAngles(p,j));
  }
  const translate=d=>{
    root.position.add(d.applyQuaternion(rot(root.parent).invert()).divide(vec().setFromMatrixScale(root.parent.matrixWorld)));
    root.updateMatrixWorld(true);
  };
  const lift=y=>{root.position.addScaledVector(up,y);root.updateMatrixWorld(true);};
  function minimum(){let y=Infinity;for(let j=0;j<18;j++)y=Math.min(y,surface(j));return y;}
  function saveBody(p){
    p.toes=toes.map(b=>b?.quaternion.toArray()||null);
    return save(p);
  }
  // Keep the weight-bearing part of the sole in place as the heel rises.
  function shoe(i,mode,amount,yaw,near){
    const j=feet[i],toe=toes[i],pitch=[0,0,-18,19,47,0,0][mode]+amount;
    const flat=spin(Y,yaw).multiply(rest[j]);
    if(near&&(mode===4||mode===6)){
      const tilt=spin(X,amount).multiply(q().fromArray(near.tilt));
      set(j,tilt);
      if(toe&&near.toe){toe.quaternion.fromArray(near.toe);toe.updateMatrixWorld(true);}
      const point=vec();surface(j,point);
      const offset=point.sub(at(j));
      return {tilt,pivot:offset.clone(),offset};
    }
    const tilt=flat.clone().multiply(rest[j].clone().invert()).multiply(spin(X,pitch)).multiply(rest[j]);
    set(j,tilt);
    if(toe&&mode===3){
      const ground=spin(Y,yaw).multiply(spin(X,-pitch-8)).multiply(spin(Y,-yaw));
      put(toe,ground.multiply(rot(toe)));
    }
    const point=vec();surface(j,point);
    const offset=point.sub(at(j));
    const pivot=offset.clone().applyQuaternion(tilt.clone().invert()).applyQuaternion(flat);
    return {tilt,pivot,offset};
  }
  function support(s,preserve){
    const active=modes(s),goals=[];
    const distance=length*Math.sin(s.spread*7.5*rad);
    const spread=Math.max(0,distance);
    const mid=base[12].clone().lerp(base[15],.5);
    const width=(base[15].x-base[12].x)*.5+spread;
    const shift=s.shift*(width*.83),drop=s.drop/100;
    const hip=base[0].clone();
    hip.x+=shift+(s.offset?.[0]||0)*length;
    hip.z+=length*(s.front*.18-drop*.32+(s.offset?.[1]||0));
    let height=Infinity;
    for(const [i,j] of feet.entries()){
      const sign=i?1:-1,mode=active[i];
      if(mode===5&&preserve?.[i])continue;
      const {tilt,pivot,offset}=shoe(i,mode,s.roll[i],0,s.nearest?.[i]);
      const goal=vec(mid.x+sign*width+s.x[i],0,mid.z+s.z[i]).add(pivot).sub(offset);
      goal.y=floor-offset.y+(mode===5?.07:0);
      const top=at(j-2).sub(at(0)),L=lengths[j-2]+lengths[j-1];
      // Reduce the stride if the far leg cannot reach after a weight transfer.
      const dx=goal.x-hip.x-top.x,dz=goal.z-hip.z-top.z;
      const k=Math.min(1,L*.86/Math.max(1e-6,Math.hypot(dx,dz)));
      goal.x=hip.x+top.x+dx*k;goal.z=hip.z+top.z+dz*k;
      height=Math.min(height,goal.y-top.y+Math.sqrt(Math.max(0,L*L-(dx*dx+dz*dz)*k*k-.00003)));
      goals.push({j,goal,tilt,sign});
    }
    if(!goals.length)return;
    if(active.includes(2))height-=.014;
    hip.y=height-Math.min(length*.56*drop,Math.max(0,height-length*.52));
    translate(hip.sub(at(0)));
    for(const {j,goal,tilt,sign} of goals){
      const pole=vec(sign*(.035+s.spread*.075+drop*.29),0,1);
      set(j,tilt);solve(j-2,goal,pole);
      // Some footwear blends weights across the shin and shoe.
      for(let n=0;n<6;n++){
        const dy=floor-surface(j);
        if(!Number.isFinite(dy)||Math.abs(dy)<.00015||active[feet.indexOf(j)]===5)break;
        goal.y+=dy;solve(j-2,goal,pole.clone());
      }
    }
  }
  function build(s,seed,prev){
    const p=blank.slice();
    p[79]=prev?.[79]??encode({l:0,r:0,swap:hands(seed[79]).swap});
    if(prev)p.splice(4,44,...prev.slice(4,48));
    apply(p);
    if(!prev)for(const i of [6,9]){
      const d=vec(i===6?-.16:.16,-1,.045);
      aim(i,d.clone());aim(i+1,d.clone());local(i+2,straight[+(i===9)]);
    }
    if(s.kind<3){
      if(prev){
        local(0,q().fromArray(prev,0));
        for(const [i,j] of feet.entries())if(modes(s)[i]===5&&prev.free?.[i])
          for(let k=j-2;k<=j;k++)local(k,q().fromArray(prev,k*4));
      }
      if(s.kind===1&&!prev)set(1,spin(X,18).multiply(world(1)));
      if(prev&&prev.free?.every(Boolean)&&s.feet.every(k=>k===5))root.position.fromArray(prev,72);
      support(s,prev?.free);
      for(const [i,j] of feet.entries()){
        if(prev?.free?.[i]||s.kind!==2&&s.feet[i]!==5)continue;
        if(toes[i])localToe(i);
        local(j,pointed[i]);
        if(s.kind===2)continue;
        // The float command specifies clearance under the shoe, not ankle height.
        for(let n=0;n<5;n++){
          const extra=.07-surface(j);
          if(extra<=.0001)break;
          elbow(j-2,at(j).addScaledVector(Y,extra));local(j,pointed[i]);
        }
      }
      p.free=prev?.free?.slice()||[false,false];
    }else{
      for(const i of [12,15]){
        aim(i,vec(0,-1,0));aim(i+1,vec(0,-1,0));set(i+2,rest[i+2]);
      }
      set(0,spin(s.kind===3?Z:X,s.kind===3?90*s.side:s.kind===4?-90:90).multiply(rest[0]));
      if(s.kind===3){
        for(const j of [6,9]){aim(j,vec(-s.side,.08,1));aim(j+1,vec(-s.side,.1,.32));}
      }
      // Balance the head and the feet on the same ground plane.
      for(let n=0;n<4;n++){
        const f=surface(14)<surface(17)?14:17,dy=surface(f)-surface(5);
        const span=at(f).sub(at(5)),lateral=s.kind===3;
        const width=lateral?span.x:-span.z;
        if(Math.abs(width)<.1||Math.abs(dy)<.0005)break;
        set(0,spin(lateral?Z:X,-dy/width/rad).multiply(world(0)));
      }
      // A skirt can support the pelvis above the head and heels.
      // Let each end settle without pushing the torso through the floor.
      for(let step=0;step<4;step++){
        const support=minimum();
        for(const [a,b] of [[1,5],[12,14],[15,17]]){
          if(s.kind===3&&((a===15&&s.side>0)||(a===12&&s.side<0)))continue;
          const gap=surface(b)-support;if(gap<.002)continue;
          const span=at(b).sub(at(a)),width=s.kind===3?span.x:-span.z;
          if(Math.abs(width)<.1)continue;
          let axis=s.kind===3?Z:X;
          set(a,spin(axis,Math.max(-5,Math.min(5,-gap/width/rad))).multiply(world(a)));
        }
      }
      // Centre the lying body over its place on stage.
      const center=at(5).lerp(at(14),.5);translate(vec(-center.x,0,-center.z));
      lift(floor-minimum());
    }
    if(s.kind<3)clearHands();
    const low=minimum();if(low<0||s.kind===2)lift(floor-low);
    p[76]=s.kind===2?s.height/100:0;
    return saveBody(p);
  }
  function elbow(j,target){
    const a=at(j),b=at(j+1),c=at(j+2),arm=j<12,sign=j===6||j===12?-1:1;
    const distance=target.distanceTo(a),line=target.clone().sub(a).normalize();
    if(distance<.0001)return;
    const min=Math.sqrt(lengths[j]**2+lengths[j+1]**2+2*lengths[j]*lengths[j+1]*Math.cos((arm?148:145)*rad));
    const pole=b.clone().sub(a),neutral=vec(sign*.24,arm?-.45:0,arm?-1:1).applyQuaternion(world(0).multiply(rest[0].clone().invert()));
    if(!arm||b.distanceTo(a.clone().lerp(c,lengths[j]/(lengths[j]+lengths[j+1])))<.018)pole.copy(neutral);
    pole.addScaledVector(line,-pole.dot(line));
    if(pole.lengthSq()<.00001)pole.copy(X).multiplyScalar(sign);
    const wrist=bones[j+2].quaternion.clone();
    solve(j,a.addScaledVector(line,Math.max(min,distance)),pole);
    if(arm)local(j+2,wrist);
  }
  // Point a released foot along the shin. At low clearance only extend as
  // far as the skinned shoe allows, without lifting the opposite foot.
  function extend(j,s,flat){
    const i=feet.indexOf(j);
    if(toes[i])localToe(i);
    const target=s.ankle?.[i]?q().fromArray(s.ankle[i]):pointed[i];
    set(j,flat);
    const clearance=Math.max(floor,Math.min(.033,surface(j)*.47));
    local(j,target);
    if(surface(j)>=clearance||s.kind===2)return;
    const end=world(j);
    set(j,flat);
    if(surface(j)<0)set(j,rest[j]);
    const start=world(j);
    let lo=0,hi=1;
    for(let n=0;n<10;n++){
      const t=(lo+hi)/2;
      set(j,start.clone().slerp(end,t));
      if(surface(j)<clearance)hi=t;else lo=t;
    }
    set(j,start.slerp(end,lo));
  }
  function localToe(i){
    toes[i].quaternion.copy(toeRest[i]);toes[i].updateMatrixWorld(true);
  }
  // A grab near the toe adds that part of the shoe to the lower link.
  function reachFoot(a,d,handle,s){
    const j=a+2,i=feet.indexOf(j),flat=world(j);
    const target=at(j).add(d);
    const extra=handle?vec().fromArray(handle):vec();
    if(extra.length()>.001&&!s.ankle?.[i]){
      const l=lengths[a],m=lengths[a+1]+extra.length();
      const ray=target.add(extra).sub(at(a)),r=Math.min(l+m-.000001,Math.max(
        Math.sqrt(l*l+m*m+2*l*m*Math.cos(145*rad)),ray.length()));
      ray.normalize();
      const pole=vec(i?.24:-.24,0,1).applyQuaternion(world(0).multiply(rest[0].clone().invert()));
      pole.addScaledVector(ray,-ray.dot(pole));
      if(pole.lengthSq()<1e-8)pole.crossVectors(ray,Y);
      const u=(l*l+r*r-m*m)/(2*r);
      const knee=ray.clone().multiplyScalar(u).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,l*l-u*u)));
      aim(a,knee.clone());aim(a+1,ray.multiplyScalar(r).sub(knee));
    }else elbow(a,target);
    extend(j,s,flat);
  }
  // A sampled step has no stance sliders to rebuild it from. Slide only
  // the foot being dragged, keeping its orientation and the other leg.
  function slide(p,j,delta){
    apply(p);
    const target=at(j),hip=at(j-2);
    target.x+=delta.x;target.z+=delta.z;
    target.y+=floor-surface(j);
    const reach=Math.sqrt(Math.max(0,(lengths[j-2]+lengths[j-1]-.000001)**2-(target.y-hip.y)**2));
    const d=vec(target.x-hip.x,0,target.z-hip.z).clampLength(0,reach);
    target.x=hip.x+d.x;target.z=hip.z+d.z;
    for(let i=0;i<4;i++){
      elbow(j-2,target);
      const error=floor-surface(j);
      if(Math.abs(error)<.00005)break;
      target.y+=error;
    }
    return saveBody(Object.assign(p.slice(),{free:p.free?.slice()}));
  }
  function clearHands(){
    // A deep squat can bring a relaxed hand below its feet. Bend the arm
    // before moving the pelvis, so planted legs stay on the ground.
    for(const k of [8,11])for(let n=0;n<6&&surface(k)<0;n++)
      elbow(k-2,at(k).addScaledVector(Y,.003-surface(k)).addScaledVector(Z,.012));
  }
  function keepFloor(p,s){
    const low=minimum();
    if(s.kind>=3)lift(floor-low);
    else if(low<0){
      for(const j of [8,11,14,17]){
        const gap=surface(j);if(gap>=0)continue;
        for(let n=0;n<3&&surface(j)<0;n++)elbow(j-2,at(j).addScaledVector(Y,floor-surface(j)));
      }
      // Reject a gesture that would push the torso or knee through the stage.
      if(minimum()<-.0003){apply(p);return p;}
    }
    return saveBody(Object.assign(p.slice(),{free:p.free?.slice()}));
  }
  // Translate a torso section by bending the links below it and countering
  // their rotation at the selected section. No stretch or extra bone channels.
  function shiftSpine(k,delta){
    const from=at(1),span=at(k).sub(from),before=span.clone();
    const target=span.clone().add(delta);
    if(target.lengthSq()<1e-8)return vec();
    const turn=q().setFromUnitVectors(span.normalize(),target.normalize());
    const saved=world(k);
    set(1,turn.multiply(world(1)));
    frames.limit(1);
    set(k,saved);
    frames.limit(k);
    return at(k).sub(from).sub(before);
  }
  function position(p,s,j,delta,isolated=false,retry=true){
    apply(p);
    const d=vec().fromArray(delta),out=Object.assign(p.slice(),{free:p.free?.slice()});
    const oldHip=at(0);
    if(j>=2){
      const amount=shiftSpine(j,vec(d.x,0,d.z));
      d.x-=amount.x;d.z-=amount.z;
      if(isolated)d.x=d.z=0;
    }
    if(s.kind>=2){
      if(s.kind===2||!j)translate(vec(d.x,0,d.z));
    }else{
      const offset=s.offset?.slice()||[0,0];
      const limit=v=>Math.max(-.42,Math.min(.42,v));
      d.x=length*(limit(offset[0]+d.x/length)-offset[0]);
      d.z=length*(limit(offset[1]+d.z/length)-offset[1]);
      const drop=s.drop,range=length*.56;
      // The slider can be stale after replanting, switching poses, or
      // sampling a step. Actual hip-to-ankle reach determines vertical travel.
      const requested=d.y;
      d.y=Math.max(Math.min(0,length*.52-oldHip.y),Math.min(range*1.5,d.y));
      // Anchor the actual footprints (including a hand-placed landing).
      // Limit travel at full extension instead of sliding the planted shoe.
      const anchors=[];
      for(const [i,k] of feet.entries())if(s.feet[i]!==5){
        const target=at(k),a=at(k-2),span=a.clone().sub(target);
        const L=lengths[k-2]+lengths[k-1]-.000001;
        const pole=at(k-1).sub(a);
        // Preserve the bend plane, not the old thigh vector. Otherwise a
        // lateral shift of a straight leg makes the knee buckle sideways.
        pole.addScaledVector(span,-pole.dot(span)/Math.max(1e-8,span.lengthSq()));
        if(pole.length()<.014)pole.set(i?.12:-.12,0,1).applyQuaternion(world(0).multiply(rest[0].clone().invert()));
        anchors.push({k,target,pole,span,L});
        const max=Math.max(Math.hypot(span.x,span.z),L*.86);
        if(Math.hypot(span.x+d.x,span.z+d.z)>max){
          let lo=0,hi=1;
          for(let n=0;n<12;n++){
            const t=(lo+hi)/2;
            if(Math.hypot(span.x+d.x*t,span.z+d.z*t)>max)hi=t;else lo=t;
          }
          d.x*=lo;d.z*=lo;
        }
      }
      if(anchors.length&&requested>0&&Math.hypot(d.x,d.z)<requested*.25){
        // Unfold from a deep squat by bringing the hips over the supports
        // once the current line reaches extension. Feet stay anchored.
        const slack=Math.min(...anchors.map(({span,L})=>
          Math.sqrt(Math.max(0,L*L-span.x**2-span.z**2))-span.y));
        if(requested>slack){
          const center=anchors.reduce((v,a)=>v.add(a.span),vec()).multiplyScalar(-1/anchors.length);
          center.y=0;center.clampLength(0,Math.max(0,requested-slack));
          const fits=anchors.every(({span,L})=>span.clone().add(center).length()<=L+.0001);
          if(fits){d.x=center.x;d.z=center.z;}
        }
      }
      for(const {span,L} of anchors){
        const h=Math.sqrt(Math.max(0,L*L-(span.x+d.x)**2-(span.z+d.z)**2));
        d.y=Math.min(d.y,h-span.y);
      }
      if(d.lengthSq()>1e-10){
        translate(d);
        for(const {k,target,pole} of anchors){
          for(let n=0;n<5;n++){
            solve(k-2,target,pole.clone());
            const gap=surface(k)-floor;
            if(Math.abs(gap)<.00015)break;
            target.y-=gap;
          }
        }
        // Keep a free foot from forcing both supports up when lowering the hips.
        for(const [i,k] of feet.entries())if(s.feet[i]===5&&surface(k)<0){
          const flat=world(k);
          elbow(k-2,at(k).addScaledVector(Y,.005-surface(k)));
          extend(k,s,flat);
        }
        clearHands();
        if(minimum()<-.0003||anchors.some(({k})=>surface(k)>.005)){
          if(!retry)return p;
          let lo=0,hi=1,result=p,best;
          for(let n=0;n<7;n++){
            const f=(lo+hi)/2,attempt=structuredClone(s);
            const current=position(p,attempt,j,delta.map(x=>x*f),isolated,false);
            if(current===p)hi=f;else{result=current;best=attempt;lo=f;}
          }
          if(best)Object.assign(s,best);
          return result;
        }
        const remaining=anchors.length?Math.min(...anchors.map(({span,L})=>
          Math.sqrt(Math.max(0,L*L-(span.x+d.x)**2-(span.z+d.z)**2))-span.y-d.y)):0;
        const next=Math.max(0,Math.min(100,remaining*100/range));
        if(next<.8&&requested>0)s.kind=0;
        else if(next>35)s.kind=1;
        s.drop=next;
        s.offset=[offset[0]+d.x/length,offset[1]+d.z/length+.0032*(next-drop)];
      }
    }
    if(j<2&&isolated){
      const undo=oldHip.sub(at(0));undo.y=0;shiftSpine(j===1?2:3,undo);
    }
    if(s.kind===2){
      s.height=Math.max(1,Math.min(180,Math.round(s.height+200*delta[1])));
      out[76]=s.height/100;
    }
    clearHands();
    if(s.kind>=2||minimum()<0)lift(floor-minimum());
    return saveBody(out);
  }
  function move(p,s,j,delta,isolated=false,handle=false){
    if(j<4)return position(p,s,j,delta,isolated);
    apply(p);
    const d=vec().fromArray(delta),arm=j<12;
    if(j>=6){
      const a=j-(j-6)%3,tip=a+2;
      let dragLine;
      if(j===tip||j===a+1){
        const target=at(tip).add(d);
        if(arm)dragLine=target.clone().sub(at(a));
        if(handle&&arm){
          // The virtual lower link ends exactly where the finger touched the hand.
          // Rotate the forearm with the hand as a unit, preserving wrist flexion.
          const A=at(a),B=at(a+1),C=at(tip).add(vec().fromArray(handle));
          const l=A.distanceTo(B),m=B.distanceTo(C),dir=C.clone().add(d).sub(A);
          const min=Math.sqrt(l*l+m*m+2*l*m*Math.cos(147*rad));
          const reach=Math.max(min,Math.min(l+m-1e-6,dir.length()));
          dir.normalize();
          const pole=B.clone().sub(A);
          if(B.distanceTo(A.clone().lerp(at(tip),l/(l+lengths[a+1])))<.012)
            pole.set(a===6?-.3:.3,-.45,-1);
          pole.addScaledVector(dir,-pole.dot(dir));
          if(pole.lengthSq()<1e-8)pole.crossVectors(dir,Y);
          const along=(l*l+reach*reach-m*m)/(2*reach);
          const elbowDir=dir.clone().multiplyScalar(along).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,l*l-along*along)));
          dragLine=dir.clone();
          const correction=q().setFromUnitVectors(C.sub(B).normalize(),dir.multiplyScalar(reach).sub(elbowDir).normalize());
          const end=correction.multiply(world(a+1));
          aim(a,elbowDir);set(a+1,end);
        }else if(!arm&&s.kind<3)reachFoot(a,d,j===tip?handle:null,s);
        else elbow(a,target);
      }else{
        const ray=at(j+1).add(d).sub(at(a));
        if(ray.lengthSq()<1e-8)return p;
        const flat=arm?null:world(a+2);
        aim(a,ray);
        frames.limit(a);
        if(!arm&&s.kind<3)extend(a+2,s,flat);
      }
      if(j!==a)frames.hinge(a,dragLine);
    }else{
      const a=4;
      const goal=at(a+1).add(d).sub(at(a));
      if(goal.lengthSq()>.00001)aim(a,goal);
      frames.limit(a);
    }
    return keepFloor(p,s);
  }
  const planes=[[X,Y],[Z,Y],[vec(0,0,-1),Y],[X,vec(0,0,-1)]];
  function turn(p,s,j,cam,mode,degrees,isolated){
    apply(p);
    const [right,vertical]=Array.isArray(cam)?cam:planes[cam],normal=right.clone().cross(vertical).normalize();
    const a=j>=6?6+3*Math.floor((j-6)/3):0,segment=j-a;
    const ref=k=>q().fromArray(blank,k*4),sign=a===6||a===12?-1:1;
    const flat=a>=12?world(a+2):null;
    if(j<6){
      const child=j===0?1:j+1,old=child<6?world(child):null;
      const ankles=j===0?feet.map(k=>[at(k),world(k)]):[];
      const r=mode==='twist'?Y:normal;
      set(j,spin(r,degrees).multiply(world(j)));
      frames.limit(j);
      if(j===0&&s.kind<3){
        // Rotation is around the pelvis. Keep the original planted ankles.
        for(const [i,k] of feet.entries())if(modes(s)[i]!==5){
          const [target,oldFoot]=ankles[i];
          set(k,oldFoot);solve(k-2,target,vec(i?.15:-.15,0,1));
        }
      }
      if(isolated&&old){
        set(child,old);frames.limit(child);
      }
      if(j===0&&s.kind<3&&feet.some((k,i)=>modes(s)[i]!==5&&surface(k)>.005)){
        // Weight transfer takes precedence over an impossible pelvis angle.
        support(s,p.free);
      }
    }else if(mode==='twist'){
      // Pronation/supination belongs to the forearm, not the wrist.
      const target=segment===2&&a<12?j-1:j;
      const angles=jointAngles(p,target);
      angles[2]+=degrees;
      local(target,frames.compose(target,frames.bounded(target,angles)));
      if(target!==j)frames.limit(j);
    }else if(segment===0){
      const d=right.clone().multiplyScalar(Math.sin(degrees*rad)).addScaledVector(vertical,Math.cos(degrees*rad));
      // Work from a neutral chain to avoid accumulating axial flips on a complete turn.
      const bend=axis(a).angleTo(axis(a+1));
      local(a,ref(a));local(a+1,ref(a+1));
      aim(a,d.clone());aim(a+1,d.clone());
      frames.limit(a);
      const line=axis(a);
      const pole=normal.clone().multiplyScalar(a<12?1:-1);
      if(Math.abs(pole.dot(line))>.94)pole.copy(right).multiplyScalar(sign);
      pole.addScaledVector(line,-pole.dot(line)).normalize();
      aim(a+1,line.multiplyScalar(Math.cos(bend)).addScaledVector(pole,Math.sin(bend)));
      frames.hinge(a);
    }else if(segment===1){
      const angles=jointAngles(p,j);
      local(j,frames.compose(j,frames.bounded(j,[degrees,0,angles[2]])));
    }else{
      set(j,spin(normal,degrees).multiply(world(j)));
      frames.limit(j);
    }
    if(a>=12&&segment<2&&s.kind<3)extend(a+2,s,flat);
    return keepFloor(p,s);
  }
  // A direction edit starts from the held pose. Rotate its projection in the
  // camera plane, retaining the depth component and the previous axial roll.
  function steer(p,s,j,[right,up],ray,degrees){
    apply(p);
    const normal=right.clone().cross(up).normalize(),segment=(j-6)%3;
    const from=vec().fromArray(ray).normalize();
    if(from.lengthSq()<.9)return p;
    const start=world(j);
    const depth=from.dot(normal),flat=Math.sqrt(Math.max(0,1-depth*depth));
    const heading=Math.atan2(from.dot(right),from.dot(up));
    function direction(u){
      const a=heading+degrees*rad*u;
      // When looking end-on, bring the tip into view instead of spinning it.
      const r=flat<.08?flat+(.6-flat)*u:flat;
      return right.clone().multiplyScalar(Math.sin(a)*r).addScaledVector(up,Math.cos(a)*r)
        .addScaledVector(normal,Math.sign(depth)*Math.sqrt(Math.max(0,1-r*r))).normalize();
    }
    if(segment===1){
      // Set the bend plane with the upper limb. The elbow/knee remains a hinge.
      const line=axis(j-1),target=direction(1),project=d=>d.addScaledVector(line,-d.dot(line));
      const oldPole=project(axis(j)),pole=project(target.clone());
      if(oldPole.lengthSq()>.0001&&pole.lengthSq()>.0001){
        const swing=Math.atan2(line.dot(oldPole.clone().cross(pole)),oldPole.dot(pole));
        set(j-1,spin(line,Math.max(-85,Math.min(85,swing/rad))).multiply(world(j-1)));
        frames.limit(j-1);
      }
      const bend=project(axis(j));
      if(bend.lengthSq()<.0001)bend.copy(pole);
      const theta=Math.min(line.angleTo(target),(j<12?148:145)*rad);
      if(bend.lengthSq()>.000001)aim(j,line.multiplyScalar(Math.cos(theta)).addScaledVector(bend.normalize(),Math.sin(theta)));
      frames.hinge(j-1);
      if(j>=12&&s.kind<3)extend(j+1,s,q().fromArray(p,4*(j+1)).premultiply(start));
      return keepFloor(p,s);
    }
    // Stop at the first limit, never wrap around to the opposite wrist pose.
    const low=segment===2?Math.min(0,surface(j)):0;
    const attempt=u=>{
      const target=direction(u);
      const turn=from.dot(target)<-.999999?spin(normal,-degrees*u):q().setFromUnitVectors(from,target);
      set(j,turn.multiply(start));
      frames.limit(j);
      return segment!==2||s.kind===2||surface(j)>=low-1e-6;
    };
    const steps=Math.max(1,Math.ceil(Math.abs(degrees)/12));
    let previous=bones[j].quaternion.clone();
    for(let n=1;n<=steps;n++){
      if(attempt(n/steps)){
        const next=bones[j].quaternion.clone();
        if(n>1&&previous.angleTo(next)>45*rad){local(j,previous);break;}
        previous=next;
        continue;
      }
      let lo=(n-1)/steps,hi=n/steps;
      for(let i=0;i<9;i++){const m=(lo+hi)/2;if(attempt(m))lo=m;else hi=m;}
      attempt(lo);break;
    }
    if(segment===2)return saveBody(Object.assign(p.slice(),{free:p.free?.slice()}));
    if(j>=12&&s.kind<3)extend(j+2,s,rot(bones[j+2]));
    return keepFloor(p,s);
  }
  function alignTip(p,s,j){
    if(j>=12)return pointFoot(p,s,j);
    return neutral(p,j);
  }
  function pointFoot(p,s,j){
    apply(p);extend(j,s,world(j));
    return keepFloor(p,s);
  }
  // Older motion frames store the ankle but have no toe joint channel.
  // Fit the rigid shoe to the same floor before serialising those frames.
  function portable(p){
    if(!p.toes)return p;
    apply(p);
    const ground=feet.map(j=>surface(j));
    delete p.toes;apply(p);
    for(const [i,j] of feet.entries()){
      const target=at(j),pole=at(j-1).sub(at(j-2));
      for(let k=0;k<4;k++){
        const dy=ground[i]-surface(j);
        if(!Number.isFinite(dy)||Math.abs(dy)<.00015)break;
        target.y+=dy;
        solve(j-2,target,pole.clone());
      }
    }
    const gap=minimum();if(gap<0)lift(floor-gap);
    return save(p);
  }
  function mirrorPlane(p,j,cam){
    const right=Array.isArray(cam)?cam[0]:planes[cam][0];
    if(Math.abs(right.z)<.00001)return p;
    apply(p);
    // In profile the horizontal axis is depth. Mirror it in the view plane.
    const other=j+(j===6||j===12?3:-3);
    for(let n=0;n<2;n++){
      const d=axis(j+n);d.addScaledVector(right,-2*d.dot(right));aim(other+n,d);
    }
    return saveBody(p);
  }
  // The height channel is in stage units (twice the rig's world distance).
  // Keep the apex exactly where the user put the feet. Only the trajectory
  // goes into the height channel, so the root translation isn't counted twice.
  function classify(p,s){
    if(s.kind>=3)return p;
    apply(p);
    const gaps=feet.map(j=>surface(j)),lowest=Math.min(...gaps);
    if(s.kind<2&&lowest>.006){
      s.landKind=s.kind;s.kind=2;s.autoAir=true;
      for(let i=0;i<2;i++)if(s.feet[i]!==5)
        (s.last??=[null,null])[i]={mode:s.feet[i],roll:s.roll[i]};
      s.feet=[5,5];p.free=[true,true];
      s.height=Math.max(1,Math.min(180,Math.round((minimum()-floor)*200)));
    }
    if(s.kind===2){
      if(s.autoAir&&p[76]>0)s.height=Math.max(1,Math.min(180,Math.round(s.height+(minimum()-floor)*200)));
      if(s.autoAir||s.feet.every(k=>k===5))lift(floor-minimum());
      p[76]=s.height/100;
    }else{
      p[76]=0;
      // With both feet marked free, an actual resting sole still counts.
      const i=gaps[0]<=gaps[1]?0:1;
      if(s.feet.every(k=>k===5)){
        s.feet[i]=s.last?.[i]?.mode??1;
        if(p.free)p.free[i]=false;
      }
      if(lowest>floor+.0001||minimum()<0)lift(floor-minimum());
    }
    return saveBody(p);
  }

  // "One tap" keeps the pose. Only if the two shoe heights disagree
  // solve the difference, using the user's knee plane, never a stance preset.
  function touchDown(p,s,which){
    apply(p);
    const jumping=s.kind===2;
    const saved=Object.assign(p.slice(),{toes:p.toes?.slice(),free:p.free?.slice()});
    const active=feet.filter((j,i)=>which.includes(i)||!jumping&&modes(s)[i]!==5);
    const anchors=active.map(j=>{
      const hip=at(j-2),ankle=at(j),line=ankle.clone().sub(hip).normalize();
      const pole=at(j-1).sub(hip);
      pole.addScaledVector(line,-pole.dot(line));
      if(pole.length()<.0005){
        const toe=toes[feet.indexOf(j)];
        pole.copy(toe?pos(toe).sub(ankle):Z);
        pole.addScaledVector(line,-pole.dot(line));
        if(pole.length()<.0001)pole.copy(Z);
      }
      return {j,ankle,pole:pole.normalize(),tilt:world(j),gap:surface(j)};
    });
    const lowest=Math.min(...anchors.map(a=>a.gap));
    lift(floor-lowest);
    if(anchors.some(a=>a.gap-lowest>.00025)){
      for(let n=0;n<6;n++){
        for(const {j,pole,tilt,ankle} of anchors){
          const dy=floor-surface(j);
          if(Math.abs(dy)<.00008)continue;
          const goal=ankle.clone();goal.y=at(j).y+dy;
          solve(j-2,goal,pole.clone());
          set(j,tilt);
        }
        const gap=Math.max(...active.map(j=>surface(j)));
        if(gap<floor+.00012)break;
        lift(floor-gap);
      }
    }
    // Impossible contact (e.g. a hand below both shoes): do not splay
    // the legs, move the unmodified pose to its first surface instead.
    if(minimum()<-.0002||anchors.some(({j,ankle})=>{
      const b=at(j);return Math.hypot(b.x-ankle.x,b.z-ankle.z)>.0004;
    })){
      apply(saved);
    }
    lift(floor-minimum());
    p[76]=0;p.free=[false,false];
    s.nearest=[null,null];s.ankle=[null,null];
    for(const [i,j] of feet.entries()){
      const grounded=surface(j)<.004;
      s.feet[i]=grounded?6:5;s.roll[i]=0;p.free[i]=!grounded;
      s.ankle[i]=bones[j].quaternion.toArray();
      if(grounded)s.nearest[i]={tilt:world(j).toArray(),toe:toes[i]?.quaternion.toArray()};
    }
    s.kind=s.landKind===1||s.kind===1?1:0;
    delete s.autoAir;delete s.landKind;
    saveBody(p);
    return p.free.every(Boolean)?classify(p,s):p;
  }
  // Explicit landing preserves the upper body and the lifted leg. First try
  // the current footprint. When unreachable, lower the pelvis or fit the stance.
  function land(p,s,which,nearest=false){
    if(s.kind>=3)return floorAfterMix(p,true);
    if(nearest)return touchDown(p,s,which);
    const fromJump=s.kind===2;
    if(fromJump)s.kind=s.landKind===1?1:0;
    delete s.autoAir;delete s.landKind;
    const free=p.free?.slice()||[false,false];
    p[76]=0;
    for(const i of [0,1]){
      if(which.includes(i)){
        if(s.feet[i]===5){
          s.feet[i]=s.last?.[i]?.mode??1;
          s.roll[i]=s.last?.[i]?.roll??0;
        }
        free[i]=false;
        if(s.ankle)s.ankle[i]=null;
      }else if(fromJump){
        if(s.feet[i]!==5)(s.last??=[null,null])[i]={mode:s.feet[i],roll:s.roll[i]};
        s.feet[i]=5;free[i]=true;
      }
    }
    p.free=free;
    const active=modes(s);
    if(active.every(k=>k===5))return classify(p,s);
    // Measure the deformed shoe in its current orientation. Translate to
    // the lowest contact without imposing a preset ankle or toe angle.
    apply(p);
    s.nearest=s.nearest?.slice()||[null,null];
    for(const i of which){
      s.nearest[i]=nearest||active[i]===6?{tilt:world(feet[i]).toArray(),toe:toes[i]?.quaternion.toArray()}:null;
      if(!s.nearest[i]&&toes[i])localToe(i);
    }
    const planted=[];
    for(const [i,j] of feet.entries()){
      if(active[i]===5)continue;
      if(which.includes(i))shoe(i,active[i],s.roll[i],0,s.nearest[i]);
      planted.push(j);
    }
    const low=Math.min(...planted.map(k=>surface(k)));
    // Use the available slack in the knees first.
    if(low<floor)lift(floor-low);
    for(let pass=0;pass<5;pass++){
      for(const k of planted){
        const dy=floor-surface(k);
        if(Math.abs(dy)>.00012)elbow(k-2,at(k).addScaledVector(Y,dy));
      }
      const gap=Math.max(...planted.map(k=>surface(k)));
      if(gap<.0008)break;
      lift(floor-gap);
    }
    for(const [i,k] of feet.entries())if(active[i]===5){
      const gap=surface(k);
      if(gap<.003)elbow(k-2,at(k).addScaledVector(Y,.025-gap));
    }
    clearHands();
    lift(floor-minimum());
    if(planted.some(k=>surface(k)>.005)){
      // Keep free limb rotations when falling back to the two-link solver.
      return build(s,p,p);
    }
    return saveBody(p);
  }
  // Preserve the support ankle in stage space. Only a foot that changes
  // footprint needs a clearance arc between two grounded poses.
  function connectFeet(p,from,to,u,a,b){
    if(a?.kind>=2||b?.kind>=2||from[76]>.001||to[76]>.001)return;
    const anchors=frame=>{
      apply(frame);
      return feet.map(j=>({point:at(j),gap:surface(j),tilt:world(j)}));
    };
    const first=anchors(from),last=anchors(to);
    apply(p);
    const goals=[];
    let lower=0;
    for(const [i,j] of feet.entries()){
      const x=first[i],y=last[i];
      if(x.gap>.006||y.gap>.006)continue;
      const point=x.point.clone().lerp(y.point,u);
      const distance=Math.hypot(x.point.x-y.point.x,x.point.z-y.point.z);
      const liftBy=distance>.018?Math.min(length*.17,distance*.42)*4*u*(1-u):0;
      const tilt=x.tilt.clone().slerp(y.tilt,u);
      set(j,tilt);
      const offset=surface(j)-at(j).y;
      point.y=floor+liftBy-offset;
      const span=at(j-2).sub(point),l=lengths[j-2]+lengths[j-1]-.000001;
      lower=Math.max(lower,span.y-Math.sqrt(Math.max(0,l*l-span.x**2-span.z**2)));
      const pole=at(j-1).sub(at(j-2)),axis=at(j).sub(at(j-2)).normalize();
      pole.addScaledVector(axis,-axis.dot(pole));
      if(pole.length()<.01)pole.set(i?.12:-.12,0,1);
      goals.push({j,point,pole,liftBy});
    }
    if(lower>0)lift(-lower);
    for(const {j,point,pole,liftBy} of goals){
      for(let n=0;n<3;n++){
        solve(j-2,point,pole.clone());
        const d=floor+liftBy-surface(j);
        if(Math.abs(d)<.00015)break;
        point.y+=d;
      }
    }
    if(minimum()<0)lift(floor-minimum());
    saveBody(p);
  }
  function floorAfterMix(p,snap,stance){
    apply(p);
    const gap=minimum();
    if(Number.isFinite(gap)&&(snap||gap<0))lift(floor-gap);
    // A later layer can displace the supporting leg. Restore the nearest
    // sole without mutating the original pose or its saved contact choices.
    if(stance?.kind<2){
      const a=surface(14),b=surface(17);
      if(Math.min(a,b)>.006){
        const state={...stance,feet:[...stance.feet],roll:[...stance.roll]};
        const landed=land(save(p),state,[a<b?0:1]);
        if(landed!==p)Object.assign(p,landed);
        return p;
      }
    }
    return save(p);
  }
  function probe(p){
    apply(p);
    return feet.map(j=>{
      const point=vec(),gap=surface(j,point),toe=toes[feet.indexOf(j)];
      return {gap,hip:at(j-2).toArray(),shin:at(j-1).toArray(),toe:toe&&pos(toe).toArray(),
        point:point.toArray(),ankle:at(j).toArray(),local:point.clone().sub(at(j)).applyQuaternion(world(j).invert()).applyQuaternion(rest[j]).toArray()};
    });
  }
  return {build,move,slide,turn,steer,neutral,jointAngles,jointBounds,alignTip,pointFoot,connectFeet,probe,portable,mirrorPlane,land,classify,floorAfterMix,planes,length};
}
