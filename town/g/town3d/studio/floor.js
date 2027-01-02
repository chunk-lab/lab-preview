import {foundation} from './foundation.js';
import {orientMic} from './performance.js';
// Stage-local contact rig. Only the 18 animated bones and a small set of
// surface samples survive calibration. No mesh or texture is held for export.
export function floorRig(T,model,source,stand){
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),q=()=>new T.Quaternion();
  const pos=b=>v().setFromMatrixPosition(b.matrixWorld);
  const rot=b=>q().setFromRotationMatrix(new T.Matrix4().extractRotation(b.matrixWorld));
  const indices=new Map(source.map((b,i)=>[b,i]));
  function owner(b){
    while(b&&!indices.has(b))b=b.parent;
    return indices.get(b);
  }
  const root=new T.Object3D(),copies=new Map();
  function copy(b){
    if(!b||b===model.parent)return root;
    if(copies.has(b))return copies.get(b);
    const n=new T.Object3D();
    copy(b.parent).add(n);n.position.copy(b.position);n.scale.copy(b.scale);
    n.quaternion.copy(b.quaternion);
    if(stand[b.name])n.quaternion.fromArray(stand[b.name]);
    copies.set(b,n);return n;
  }
  const bones=source.map(copy),hip=bones[0],names=source.map(b=>b.name);
  const tips=source.map(b=>Object.fromEntries(b.children.filter(o=>o.isBone).map(o=>[o.name,copy(o)])));
  const tip=(j,name)=>Object.entries(tips[j]).find(([n])=>n.includes(name))?.[1];
  root.updateMatrixWorld(true);
  const toes=[14,17].map(i=>tip(i,'Toe'));
  const toeRest=toes.map(b=>b?.quaternion.clone());
  const upright=hip.quaternion.clone(),basis=rot(hip.parent);
  const up=v(0,1,0).applyQuaternion(basis.clone().invert());
  up.divideScalar(v().setFromMatrixScale(hip.parent.matrixWorld).y);
  const rel=bones.map(b=>b.matrixWorld.clone().invert());
  const directions=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
    if(x||y||z)directions.push(v(x,y,z));
  const bins=new Map(),samples=bones.map(()=>[]);
  const minPoint=v(),tmp=v();
  // Separate toe, arch and heel samples, even if the arch isn't on the convex hull.
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.skeleton)return;
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    if(!skinIndex||!skinWeight)return;
    const links=mesh.skeleton.bones.map((b,i)=>{
      const j=owner(b);
      if(j==null)return null;
      const part=copy(b),toe=toes.includes(part)?part:null;
      return {j,toe,inv:toe?.matrixWorld.clone().invert(),map:new T.Matrix4()};
    });
    root.updateMatrixWorld(true);
    links.forEach((link,i)=>{
      if(link)link.map.copy(copy(mesh.skeleton.bones[i]).matrixWorld).multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix);
    });
    const base=v(),a=v(),point=v();
    for(let i=0;i<position.count;i++){
      base.fromBufferAttribute(position,i);point.set(0,0,0);
      let largest=0,id,total=0;
      for(let n=0;n<4;n++){
        const w=skinWeight.getComponent(i,n),link=links[skinIndex.getComponent(i,n)];
        if(!w||!link)continue;
        point.addScaledVector(a.copy(base).applyMatrix4(link.map),w);total+=w;
        if(w>largest){largest=w;id=link.j;}
      }
      if(!total)continue;
      point.divideScalar(total);
      let tag=id+':'+Math.floor(point.y*15)+':'+Math.floor(point.z*12);
      if(id===14||id===17){
        const z=point.z-bones[id].matrixWorld.elements[14];
        tag+=':'+(z<.012?'heel':z<.069?'arch':'toe')+':'+Math.floor(z*80);
      }
      let bin=bins.get(tag);
      if(!bin){bin={id,extremes:directions.map(()=>({max:-Infinity}))};bins.set(tag,bin);}
      let candidate;
      for(let d=0;d<directions.length;d++){
        const value=point.dot(directions[d]),slot=bin.extremes[d];
        if(value<=slot.max)continue;
        slot.max=value;
        if(!candidate){
          candidate=[];
          for(let n=0;n<4;n++){
            const w=skinWeight.getComponent(i,n),link=links[skinIndex.getComponent(i,n)];
            if(w&&link)candidate.push({id:link.j,toe:link.toe,w:w/total,p:base.clone().applyMatrix4(link.map).applyMatrix4(link.inv||rel[link.j])});
          }
        }
        slot.sample=candidate;
      }
    }
  });
  for(const bin of bins.values())samples[bin.id].push(...new Set(bin.extremes.map(x=>x.sample)));
  // The source mesh can now be disposed or replaced by another costume.
  copies.clear();indices.clear();bins.clear();model=source=null;
  function surface(id,out=minPoint){
    let low=Infinity;
    for(const sample of samples[id]){
      let y=0;
      for(const {id:j,w,p,toe} of sample){
        const m=(toe||bones[j]).matrixWorld.elements;
        y+=w*(m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13]);
      }
      if(y>=low)continue;
      out.set(0,0,0);
      for(const {id:j,w,p,toe} of sample)out.addScaledVector(tmp.copy(p).applyMatrix4((toe||bones[j]).matrixWorld),w);
      low=y;
    }
    return low;
  }
  function apply(p){
    bones.forEach((b,i)=>b.quaternion.fromArray(p,i*4));
    hip.position.fromArray(p,72);
    toes.forEach((b,i)=>b?.quaternion.fromArray(p.toes?.[i]||toeRest[i].toArray()));
    root.updateMatrixWorld(true);
  }
  function save(p){
    bones.forEach((b,i)=>b.quaternion.toArray(p,i*4));
    hip.position.toArray(p,72);return p;
  }
  function put(b,r){
    b.quaternion.copy(rot(b.parent).invert().multiply(r)).normalize();
    b.updateMatrixWorld(true);
  }
  // Use the performer's own lateral axis, even with a raised or twisted arm.
  function swing(p,ids,degrees){
    if(!degrees)return;
    apply(p);
    const right=pos(bones[6]).sub(pos(bones[9])).normalize();
    for(const j of ids){
      const b=bones[j],tipBone=j===8||j===11?tip(j,'Middle1'):bones[j+1];
      if(!tipBone)continue;
      const direction=pos(tipBone).sub(pos(b)).normalize();
      const axis=direction.cross(right);
      // Fade at full lateral extension rather than flipping the rotation axis.
      const scale=Math.min(1,axis.length()/.25);
      if(!scale)continue;
      const turn=q().setFromAxisAngle(axis.normalize(),degrees*scale*Math.PI/180);
      put(b,turn.multiply(rot(b)));b.quaternion.toArray(p,j*4);
    }
  }
  function aim(i,dir){
    const b=bones[i],from=pos(bones[i+1]).sub(pos(b)).normalize();
    put(b,q().setFromUnitVectors(from,dir.normalize()).multiply(rot(b)));
  }
  // A two-link chain follows the support point. The end segment keeps its
  // orientation, so the foot can roll about whichever sole point touched first.
  function solve(i,target,pole){
    const a=pos(bones[i]),b=pos(bones[i+1]),c=pos(bones[i+2]),end=rot(bones[i+2]);
    const l=a.distanceTo(b),m=b.distanceTo(c),dir=target.clone().sub(a);
    const d=Math.min(l+m-.000001,Math.max(.0001,Math.abs(l-m)+.000001,dir.length()));
    dir.normalize();
    const side=pole||b.clone().sub(a);
    side.addScaledVector(dir,-side.dot(dir));
    if(side.lengthSq()<1e-10)return;
    const u=(d*d+l*l-m*m)/(2*d);
    const bend=dir.clone().multiplyScalar(u).addScaledVector(side.normalize(),Math.sqrt(Math.max(0,l*l-u*u)));
    aim(i,bend.clone());aim(i+1,dir.multiplyScalar(d).sub(bend));put(bones[i+2],end);
  }
  function baseRotation(p){
    return basis.clone().multiply(q().fromArray(p)).multiply(upright.clone().invert()).multiply(basis.clone().invert());
  }
  function angles(p){
    const e=new T.Euler().setFromQuaternion(baseRotation(p),'XYZ');
    return [e.x,p[78],e.z].map(x=>Math.round(Math.atan2(Math.sin(x),Math.cos(x))*180/Math.PI));
  }
  function turn(p,i,degrees){
    const result=p.slice(),r=degrees*Math.PI/180;
    if(i===1)result[78]=r;
    else{
      const e=new T.Euler().setFromQuaternion(baseRotation(p),'XYZ');
      if(i===0)e.x=r;else e.z=r;
      basis.clone().invert().multiply(q().setFromEuler(e)).multiply(basis).multiply(upright).normalize().toArray(result,0);
    }
    return result;
  }
  function crouch(){

    for(const s of [-1,1]){
      const i=s<0?12:15,j=s<0?6:9;
      aim(i,v(s*.12,-1,.12));aim(i+1,v(s*.08,.04,-1));
      const toe=tip(i+2,'Toe');
      if(toe){
        const foot=bones[i+2],from=pos(toe).sub(pos(foot)).normalize();
        put(foot,q().setFromUnitVectors(from,v(0,-.12,-1).normalize()).multiply(rot(foot)));
      }
      aim(j,v(s*.2,-1,.1));aim(j+1,v(-s*.08,-1,.28));
      const hand=bones[j+2],middle=tip(j+2,'Middle');
      if(middle){
        const from=pos(middle).sub(pos(hand)).normalize();
        put(hand,q().setFromUnitVectors(from,v(s*.04,-.04,1).normalize()).multiply(rot(hand)));
        const index=tip(j+2,'Index');
        const pinky=tip(j+2,'Pinky');
        if(index&&pinky){
          const a=pos(index).sub(pos(pinky));
          put(hand,q().setFromAxisAngle(v(0,0,1),Math.atan2(a.y*s,-a.x*s)).multiply(rot(hand)));
        }
      }
    }
    // Lift the face clear of the hands.
    put(bones[4],q().setFromAxisAngle(v(1,0,0),-.68).multiply(rot(bones[4])));
    put(bones[5],q().setFromAxisAngle(v(1,0,0),-.37).multiply(rot(bones[5])));
  }
  function preset(type,p){
    let out=p.slice();
    bones.forEach((b,i)=>out.splice(i*4,4,...stand[names[i]]));
    out[76]=0;out[79]=0;
    out=turn(out,0,type==='back'?-90:74);
    apply(out);
    if(type==='crawl')crouch();
    else for(const i of [6,9]){
      const s=i===6?-1:1;
      aim(i,v(s*.74,-.25,1));aim(i+1,v(s*.22,-.22,1));
    }
    if(type==='back'){
      // The back of a large head needs more clearance than the pelvis.
      const y=Math.min(surface(12),surface(15),surface(0));
      if(!Number.isFinite(y))return save(out);
      hip.position.addScaledVector(up,-y);hip.updateMatrixWorld(true);
      put(bones[4],q().setFromAxisAngle(X,-.33).multiply(rot(bones[4])));
      fitPitch(1,5);
      for(const i of [6,9])fitPitch(i,i+2);
      for(const i of [12,15])fitPitch(i,i+2);
    }else{
      const y=Math.min(surface(13),surface(16));
      if(!Number.isFinite(y))return save(out);
      hip.position.addScaledVector(up,-y);hip.updateMatrixWorld(true);
      for(const i of [12,15])fitPitch(i+1,i+2,.003);
    }
    return settle(save(out),true,type==='crawl');
  }
  const X=v(1,0,0);
  function fitPitch(j,id,height=.001){
    const b=bones[j];
    for(let i=0;i<6;i++){
      const dy=surface(id)-height;
      if(Math.abs(dy)<.0003||!Number.isFinite(dy))break;
      const z=minPoint.z-pos(b).z;
      if(Math.abs(z)<.018)break;
      const r=Math.max(-.32,Math.min(.32,dy/z));
      put(b,q().setFromAxisAngle(X,r).multiply(rot(b)));
    }
  }
  function settle(p,snap=false,crawl=false){
    apply(p);
    if(crawl){
      // Refit the lower legs for a different costume or character.
      const support=Math.min(surface(13),surface(16));
      if(Number.isFinite(support)){
        hip.position.addScaledVector(up,-support);hip.updateMatrixWorld(true);
        for(const i of [13,16])if(surface(i+1)<0)fitPitch(i,i+1,.003);
      }
    }

    // For a grounded rotation, place the pelvis relative to the support plane.
    // Independent hands and feet then close the remaining distance using IK.
    if(snap){
      const gap=samples.map((_,i)=>surface(i));
      const pivot=crawl?Math.min(...gap.filter((_,i)=>i<6||i>11)):Math.min(...gap);
      if(!Number.isFinite(pivot))return p;
      hip.position.addScaledVector(up,-pivot);
      hip.updateMatrixWorld(true);
    }
    for(const id of [14,17,8,11]){
      const dy=surface(id);
      if(!Number.isFinite(dy)||Math.abs(dy-.0006)<.00025||dy>(crawl&&id<12 ? .16 : .012))continue;
      const at=pos(bones[id]);at.y+=.0006-dy;
      if(id>=12&&(crawl||surface(id-1)<.015))continue;
      solve(id-2,at,crawl&&id<12?v(id===8?-.5:.5,0,-1):null);
    }
    return save(p);
  }
  function pivot(p,id,value){
    // Keep the horizontal location of the new lowest point, not the ankle.
    apply(p);
    const foot=bones[id],start=foot.matrixWorld.clone(),touch=surface(id);
    const out=p.slice();out.splice(id*4,4,...value);
    if(touch>.015||p[76]>.001)return out;
    apply(out);
    const hit=v(),dist=surface(id,hit);
    if(!Number.isFinite(dist))return out;
    const anchor=hit.clone().applyMatrix4(foot.matrixWorld.clone().invert()).applyMatrix4(start);
    anchor.y=.0006;
    solve(id-2,pos(foot).add(anchor.sub(hit)));
    return save(out);
  }
  let last,corrected,mode;
  function contact(p,kind){
    if(last&&kind===mode&&last.every((n,i)=>p[i]===n)){
      for(let i=0;i<75;i++)p[i]=corrected[i];
    }else{
      last=p.slice(0,75);mode=kind;
      settle(p,kind!=='contact',kind==='crawl');
      corrected=p.slice(0,75);
    }
    p[76]=Math.max(0,p[76]);
  }
  // Approximate the face with a head-local sphere. Resolve contact by small
  // rotations of the upper arm and forearm only, never by twisting the wrist.
  const faceOffset=v(0,.095,.035).applyQuaternion(rot(bones[5]).invert());
  const prop=new T.Object3D();
  function guardMic(p,mount,left){
    if(!mount||p.mic?.[4]>.05)return;
    apply(p);
    const j=left?9:6,hand=bones[j+2],head=bones[5];
    const face=pos(head).add(faceOffset.clone().applyQuaternion(rot(head)));
    if(prop.parent!==hand)hand.add(prop);
    const original=[bones[j].quaternion.clone(),bones[j+1].quaternion.clone()];
    function contactPoint(){
      orientMic(T,prop,mount,p.mic);
      prop.updateMatrixWorld(true);
      const grip=pos(prop),end=v(0,.109,0).applyMatrix4(prop.matrixWorld);
      const shaft=end.clone().sub(grip),u=Math.min(1,Math.max(-.7,face.clone().sub(grip).dot(shaft)/Math.max(1e-10,shaft.lengthSq())));
      const diff=grip.addScaledVector(shaft,u).sub(face);
      return {point:grip,diff,depth:.15+.022*Math.max(0,u)-diff.length()};
    }
    let hit=contactPoint();
    if(hit.depth<=0)return;
    for(let pass=0;pass<5&&hit.depth>.0005;pass++){
      let better=false;
      for(const i of [j,j+1]){
        const bone=bones[i],before=bone.quaternion.clone(),arm=hit.point.clone().sub(pos(bone));
        const axis=arm.clone().cross(hit.diff);
        if(axis.lengthSq()<1e-10)continue;
        const angle=Math.min(.14,hit.depth/Math.max(.05,arm.length()));
        put(bone,q().setFromAxisAngle(axis.normalize(),angle).multiply(rot(bone)));
        bone.quaternion.copy(original[i-j].clone().rotateTowards(bone.quaternion,i===j?.45:.32));
        bone.updateMatrixWorld(true);
        const next=contactPoint();
        if(next.depth<hit.depth){hit=next;better=true;}
        else{bone.quaternion.copy(before);bone.updateMatrixWorld(true);}
        if(hit.depth<=0)break;
      }
      if(!better)break;
    }
    bones[j].quaternion.toArray(p,4*j);bones[j+1].quaternion.toArray(p,4*j+4);
  }
  function pinParts(p,base,ids,u){
    const ends=[8,11,14,17].filter(i=>ids.includes(i));
    apply(base);
    const targets=ends.map(i=>pos(bones[i]));
    apply(p);
    ends.forEach((i,k)=>{
      const local=bones[i].quaternion.clone();
      solve(i-2,pos(bones[i]).lerp(targets[k],u));
      if(i<12){bones[i].quaternion.copy(local);bones[i].updateMatrixWorld(true);}
    });
    save(p);
  }
  const origin=hip.position.clone();
  let controller;
  const body=()=>controller??=foundation({T,bones,origin,stand,names,pos,rot,put,apply,save,aim,solve,tip,surface,up});
  // Save the moving reference and wrist/ankle in stage coordinates. Shoulders
  // use their parent frame, so the arm cannot be its own rotation reference.
  function anchor(p,{ids,ref,rotate}){
    apply(p);
    const yaw=q().setFromAxisAngle(v(0,1,0),p[78]);
    const at=j=>pos(bones[j]).applyQuaternion(yaw).add(v(p[75]/2,p[76]/2,p[77]/2));
    const own=ref>=0&&ids.includes(ref);
    const r=ref>=0&&rotate?yaw.clone().multiply(rot(own?bones[ref].parent:bones[ref])):q();
    const center=ref>=0?at(ref):v();
    const result={center:center.toArray(),r:r.toArray(),ends:{},angles:{}};
    for(let j=0;j<6;j++)if(ids.includes(j)&&!ids.includes(j-1)){
      result.angles[j]=r.clone().invert().multiply(yaw).multiply(rot(bones[j])).toArray();
    }
    for(const j of [8,11,14,17])if(ids.includes(j))
      result.ends[j]=at(j).sub(center).applyQuaternion(r.clone().invert()).toArray();
    return result;
  }
  function follow(p,rule,source,current){
    apply(p);
    const inverse=q().setFromAxisAngle(v(0,1,0),-p[78]);
    for(const [key,angle] of Object.entries(source.angles||{})){
      const target=inverse.clone().multiply(q().fromArray(current.r)).multiply(q().fromArray(angle));
      if(Math.abs(rot(bones[+key]).dot(target))<1-1e-12)put(bones[+key],target);
    }
    for(const [key,offset] of Object.entries(source.ends)){
      const j=+key;
      const target=v().fromArray(offset).applyQuaternion(q().fromArray(current.r))
        .add(v().fromArray(current.center)).sub(v(p[75]/2,p[76]/2,p[77]/2)).applyQuaternion(inverse);
      if(pos(bones[j]).distanceToSquared(target)<1e-12)continue;
      const hand=bones[j].quaternion.clone();
      solve(j-2,target);
      if(j<12)bones[j].quaternion.copy(hand);
    }
    save(p);
  }
  return {body,toeDefaults:toeRest.map(t=>t?.toArray()),anchor,follow,pinParts,guardMic,swing,angles,turn,preset,settle,pivot,contact,measure(p){apply(p);return samples.map((_,i)=>surface(i));}};
}
