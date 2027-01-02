// Editor-only, parent-relative joint frames. Orientations and axes are
// measured once from the rig's stand pose, never from a gesture or key.
// Directional envelopes use the 2022 JOA/JARM reference ROM as a starting
// point, with animation allowances (degrees), not clinical measurements.
const rad=Math.PI/180;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const capacity=(minus,plus,pad=5)=>[-minus-pad,plus+pad];
const wrist=[capacity(70,90),capacity(55,25),[0,0]];
// Full toe extension on these rigs needs 61–63 degrees.
const foot=[[-25,65],capacity(10,20),capacity(15,30)];
const elbow=[[-5,150],[0,0],capacity(90,90)];
const knee=[[0,145],[0,0],[-12,12]];
const thigh=[capacity(15,125,15),capacity(20,45,12),capacity(45,45,10)];
const trunk=[
  [40,40,45],[20,15,20],[25,20,25],[25,20,25],[35,25,40],[35,25,40]
];
export function jointFrames({T,bones,world,at,local,aim,set,tip,pos,rest,straight}){
  const v=(...a)=>new T.Vector3(...a),q=()=>new T.Quaternion();
  const X=v(1,0,0),Y=v(0,1,0),Z=v(0,0,1);
  const info=[];
  function frame(j,f,flex,side,limits){
    const inv=world(j).invert();
    const axis=x=>f.clone().cross(x).normalize().applyQuaternion(inv);
    info[j]={zero:bones[j].quaternion.clone().normalize(),a:axis(flex),b:axis(side),
      f:f.clone().applyQuaternion(inv).normalize(),limits};
  }
  for(let j=0;j<6;j++)frame(j,Y,Z,X,trunk[j].map(n=>[-n,n]));
  for(const [i,a] of [6,9,12,15].entries()){
    const arm=a<12,sign=i%2?1:-1,side=X.clone().multiplyScalar(sign);
    const f=v(arm?sign*.16:0,-1,arm?.045:0).normalize();
    aim(a,f.clone());aim(a+1,f.clone());
    const forward=Z.clone().addScaledVector(f,-f.z).normalize();
    const outward=forward.clone().cross(f).normalize().multiplyScalar(sign);
    const roll=sign<0?capacity(80,60,10):capacity(60,80,10);
    frame(a,f,forward,outward,arm?[[-55,179],[-45,179],roll]:thigh);
    frame(a+1,f,arm?forward:forward.clone().negate(),outward,arm?elbow:knee);
    const j=a+2;
    if(arm){
      local(j,straight[i]);
      const index=tip(j,'Index'),little=tip(j,'Pinky');
      const thumb=index&&little?pos(index).sub(pos(little)):forward.clone();
      thumb.addScaledVector(f,-thumb.dot(f)).normalize();
      const palm=f.clone().cross(thumb).multiplyScalar(sign);
      frame(j,f,palm,thumb,wrist);
    }else{
      const toe=tip(j,'Toe');
      set(j,rest[j]);
      if(toe){
        const d=pos(toe).sub(at(j));
        set(j,q().setFromAxisAngle(Y,-Math.atan2(d.x,d.z)).multiply(rest[j]));
      }
      const medial=side.negate();
      frame(j,Z,v(0,-1,0),medial,sign<0?foot:[foot[0],foot[1],[-foot[2][1],-foot[2][0]]]);
    }
  }
  const zero=j=>info[j].zero.clone();
  function read(j,rotation=bones[j].quaternion){
    const {zero,a,b,f}=info[j],d=zero.clone().invert().multiply(rotation).normalize();
    if(d.w<0)d.set(-d.x,-d.y,-d.z,-d.w);
    const k=d.x*f.x+d.y*f.y+d.z*f.z;
    const w=d.w,twist=q().set(f.x*k,f.y*k,f.z*k,d.w).normalize();
    const swing=d.multiply(twist.clone().invert()),vec=v(swing.x,swing.y,swing.z);
    const n=vec.length(),scale=n>1e-9?2*Math.atan2(n,Math.max(0,swing.w))/(n*rad):0;
    return [vec.dot(a)*scale,vec.dot(b)*scale,2*Math.atan2(k,w)/rad];
  }
  function compose(j,[x,y,z]){
    const {zero,a,b,f}=info[j];
    const swing=a.clone().multiplyScalar(x).addScaledVector(b,y);
    const angle=swing.length()*rad;
    return zero.clone().multiply(q().setFromAxisAngle(swing.normalize(),angle))
      .multiply(q().setFromAxisAngle(f,z*rad)).normalize();
  }
  function bounded(j,angles){
    const limits=info[j].limits;
    const out=angles.map((v,i)=>clamp(v,...limits[i]));
    const radius=Math.hypot(...out.slice(0,2).map((x,i)=>x/(limits[i][+(x>0)]||1)));
    if(radius>1){out[0]/=radius;out[1]/=radius;}
    return out;
  }
  function limit(j){
    const angles=read(j),result=bounded(j,angles);
    if(result.some((v,i)=>Math.abs(v-angles[i])>1e-6))local(j,compose(j,result));
  }
  // Preserve the solved link directions by putting the bend plane into the
  // upper bone's roll. Only the remaining twist belongs to the lower link.
  function hinge(a,reach){
    const j=a+1,[x,y]=read(j),angle=Math.hypot(x,y);
    if(angle>.01){
      const {f,b}=info[j],sign=info[j].a.clone().cross(b).dot(f);
      const turn=Math.atan2(y*sign,x);
      const saved=world(j);
      local(a,bones[a].quaternion.clone().multiply(q().setFromAxisAngle(info[a].f,turn)));
      set(j,saved);
    }
    const twist=read(j)[2];
    local(j,compose(j,bounded(j,[angle,0,twist])));
    // If the shoulder hits its limit, swivel the elbow around the line to
    // the grabbed point. This keeps the fingertip under the same finger.
    if(reach&&a<12){
      const start=bones[a].quaternion.clone();
      const fits=r=>{
        const values=read(a,r);
        return bounded(a,values).every((x,i)=>Math.abs(x-values[i])<1e-6);
      };
      if(!fits(start)){
        const line=reach.clone().normalize().applyQuaternion(world(a).invert());
        const swivel=d=>start.clone().multiply(q().setFromAxisAngle(line,d*rad));
        const target=line.clone().applyQuaternion(start);
        let best=start,error=Infinity;
        // For a target beyond reach, stop at the closest legal position.
        function consider(r){
          const raw=read(a,r),result=bounded(a,raw);
          if(result.every((x,i)=>Math.abs(x-raw[i])<1e-6))return true;
          const candidate=compose(a,result);
          const cost=target.distanceToSquared(line.clone().applyQuaternion(candidate));
          if(cost<error){best=candidate;error=cost;}
        }
        consider(start);
        for(let step=5;step<=120;step+=5){
          const d=consider(swivel(step))?step:consider(swivel(-step))?-step:0;
          if(!d)continue;
          let lo=d-Math.sign(d)*5,hi=d;
          for(let k=0;k<7;k++){
            const m=(lo+hi)/2;
            if(fits(swivel(m)))hi=m;else lo=m;
          }
          best=swivel(hi);break;
        }
        local(a,best);
      }
      return;
    }
    limit(a);
  }
  return {zero,read,bounded,compose,limit,hinge};
}
