import {adjustParts} from './part-pad.js';
import {headset} from './equipment.js';
import {floorRig} from './floor.js';
import {orientMic,defaultMic} from './performance.js';
import {handRig,encode,hands} from './hands.js';
import {clamp,joints} from './animation.js';
const chains={8:[6,7],11:[9,10],14:[12,13],17:[15,16]};

export function makeRig(api,box,callbacks){
  const {T,GLTFLoader,score,stand,base}=api;
  const vec=()=>new T.Vector3(),quat=()=>new T.Quaternion(),pos=b=>b.getWorldPosition(vec()),rot=b=>b.getWorldQuaternion(quat());
  const scene=new T.Scene(),stage=new T.Group(),cam=new T.PerspectiveCamera(31,1,.01,40);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));box.prepend(renderer.domElement);
  const sun=new T.DirectionalLight(0xfff3de,2.14),rim=new T.DirectionalLight(0xbddfff,1.83);
  sun.position.set(3,5,4);rim.position.set(-3,3,-4);
  const mat=new T.MeshBasicMaterial({color:0x515384,transparent:true,opacity:.19});
  const floor=new T.Mesh(new T.CircleGeometry(.446,64),mat);floor.rotation.x=-Math.PI/2;
  scene.add(stage,sun,rim,floor,new T.HemisphereLight(0xfffaff,0xd5d8ff,2.14));
  const micTip=()=>mic.localToWorld(vec().set(0,.125,0));
  const pins=[...joints,'マイク'].map((label,i)=>{
    let b=document.createElement('button');b.className='pin'+(chains[i]?' end':'');b.dataset.j=i===18?20:i;if(i===18)b.classList.add('micPin');b.setAttribute('aria-label',label);b.title=label;
    box.append(b);return b;
  });
  const tips=[8,11].map(j=>{
    const pin=document.createElement('button');
    pin.className='pin fingerTip';pin.dataset.tip=j;
    pin.title=(j===8?'右':'左')+'指先を引いて手首を回す';
    pin.setAttribute('aria-label',pin.title);
    pin.innerHTML='<i></i>';box.append(pin);
    return {pin,j};
  });
  let framing=null,yaw=-.13,pitch=.078,zoom=1,dx=0,dy=0,dz=0,w=1,h=1,model,bones,mic,earset,selected=-1,visible=true,ik=true,dead=false,serial=0,micro=false,displayEquipment=true;
  let moving,pose,wide=false,concert=false,venue,frame={time:0};
  let actor,faceZoom=false,faceStatus='';
  function cue(song,time){
    actor?.facePose?.(callbacks.expression?.(song,time)||0);
    if(!concert||!api.preview||!score[song])return;
    const [start,n]=score[song],data=api.preview;
    const tick=data[start+Math.min(n-1,Math.max(0,Math.floor(time*60)))],light=score.lightOffset+tick*8;
    const phrase=api.bars[song].phrases.findLastIndex(v=>v[0]<=time);
    frame={time,move:score.moves[Math.floor(tick/128)],levels:data.subarray(light+3,light+7),
      hook:song==='long'?(phrase>=21&&phrase<29||phrase>=47&&phrase<55||phrase>=68&&phrase<76):phrase>=15&&phrase<19};
  }
  // 全景の位置確認用。床の中心はヒカリの基準点より0.2m後ろ。
  const deck=new T.Mesh(new T.CircleGeometry(1,4,Math.PI/4),new T.MeshBasicMaterial({color:0x8272bb,transparent:true,opacity:.55}));
  deck.rotation.x=-Math.PI/2;deck.scale.set(3.5/Math.SQRT2,1.8/Math.SQRT2,1);
  deck.position.set(0,-.005,-.1);deck.visible=false;scene.add(deck);

  // The middle fingertip is the handle. Extend its projection on small screens.
  function placeTips(){
    let first;
    for(const {j,pin,tip} of tips){
      pin.hidden=!!callbacks.partDrag?.()||!visible||!bones||!tip||(!callbacks.tips?.()&&callbacks.marked?.(0)!=null);
      if(pin.hidden)continue;
      const a=pos(bones[j]).project(cam),b=pos(tip).project(cam);
      const x=(a.x+1)*w/2,y=(1-a.y)*h/2;
      let u=(b.x-a.x)*w/2,v=(a.y-b.y)*h/2;
      if(Math.hypot(u,v)<2){u=j===8?-1:1;v=.2;}
      const angle=Math.atan2(v,u),min=Math.max(32,Math.hypot(u,v));
      let px,py,r;
      // Preserve the pointing direction. Extend the line before offsetting it.
      outer:for(const offset of [0,.38,-.38,.74,-.74,1.2,-1.2]){
        for(const extra of [0,15,30]){
          r=min+extra;px=x+r*Math.cos(angle+offset);py=y+r*Math.sin(angle+offset);
          if(first&&Math.hypot(px-first.x,py-first.y)<23)continue;
          if(px<11||px>w-11||py<11||py>h-11)continue;
          if(!pins.some(p=>!p.hidden&&Math.hypot(p.px-px,p.py-py)<19))break outer;
        }
      }
      first={x:px,y:py};
      pin.style.left=px+'px';pin.style.top=py+'px';
      pin.firstChild.style.width=Math.max(0,r-9)+'px';
      pin.firstChild.style.transform='rotate('+Math.atan2(y-py,x-px)+'rad)';
    }
  }
  function showPins(){
    for(let i=0;i<pins.length;i++){
      const pin=pins[i],isMic=i===18,key=isMic?20:i;pin.hidden=!visible||!bones||isMic&&(callbacks.partDrag?.()||!micro||callbacks.marked?.(0)!=null);
      if(pin.hidden)continue;
      const point=(isMic?micTip():pos(bones[i])).project(cam);
      pin.px=(point.x+1)*w/2;pin.py=(1-point.y)*h/2;
      pin.style.left=pin.px+'px';pin.style.top=pin.py+'px';
      pin.classList.toggle('chosen',callbacks.marked?.(key)??(key===selected));
      pin.classList.toggle('linked',!!(ik&&chains[selected]?.includes(i)));
    }
    placeTips();
  }
  function draw(){
    if(dead)return;
    const showStage=(wide||concert)&&api.studioStage;
    if(showStage&&!venue)venue=api.studioStage(scene);
    if(venue)venue.root.visible=!!showStage;
    deck.visible=wide&&!venue;floor.visible=!showStage;
    const fov=concert?(cam.aspect<.75?62:55):31;
    if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix();}
    scene.updateMatrixWorld(true);
    if(showStage&&model)venue.update(renderer,model,cam,frame,concert);
    renderer.render(scene,cam);
    showPins();
  }
  function camera(){
    if(faceZoom&&bones){
      const target=pos(bones[5]);
      target.y+=.096;
      const r=Math.max(.98,.95/cam.aspect)/zoom;
      cam.position.set(r*Math.sin(yaw)*Math.cos(pitch),r*Math.sin(pitch),r*Math.cos(yaw)*Math.cos(pitch)).add(target);
      cam.up.set(0,1,0);cam.lookAt(target);cam.updateMatrixWorld();draw();return;
    }
    if(framing){
      const {azimuth,altitude,panX,panY,lying,jump,scale}=framing;
      const r=Math.max(2.5+jump,2.18/cam.aspect)*(lying?1.11:1)/scale;
      const y=lying?.24:.52+jump*.19;
      // Use a continuous camera basis, also at the exact overhead view.
      const sx=Math.sin(azimuth),cx=Math.cos(azimuth),sy=Math.sin(altitude),cy=Math.cos(altitude);
      const right=vec().set(cx,0,-sx);
      cam.up.set(-sx*sy,cy,-cx*sy);
      const center=vec().set(0,y,0).addScaledVector(right,panX).addScaledVector(cam.up,panY);
      cam.position.set(r*sx*cy,r*sy,r*cx*cy).add(center);
      cam.lookAt(center);cam.updateMatrixWorld();draw();return;
    }
    cam.up.set(0,1,0);
    const headroom=wide?0:callbacks.headroom?.()||0;
    const r=(wide?Math.max(4.55,7.15/cam.aspect):Math.max(2.29+headroom*1.85,1.98/cam.aspect))/zoom;
    const x=dx+(wide?0:(pose?.[75]||0)*.5),z=dz+(wide?0:(pose?.[77]||0)*.5);
    const center=.506+dy+(wide?0:headroom?headroom*.25:(pose?.[76]||0)*.44);
    cam.position.set(x+r*Math.sin(yaw)*Math.cos(pitch),center+r*Math.sin(pitch),z+r*Math.cos(yaw)*Math.cos(pitch));
    cam.lookAt(x,center,z);cam.updateMatrixWorld();draw();
  }
  function resize(){w=Math.max(1,box.clientWidth);h=Math.max(1,box.clientHeight);cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);camera();}
  const ro=new ResizeObserver(resize);ro.observe(box);resize();
  function release(group){
    const seen=new Set();
    group?.traverse(o=>{
      if(!o.isMesh)return;
      o.geometry.dispose();o.skeleton?.dispose();
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;
        seen.add(m);for(const t of Object.values(m))if(t?.isTexture){t.dispose();t.source?.data?.close?.();}
        m.dispose();
      }
    });
    group?.removeFromParent();
  }
  const profiles=new WeakMap(),tiles=new WeakMap();
  let activeProfile;
  function calibrate(spec,fresh,list){
    if(!profiles.has(spec))profiles.set(spec,floorRig(T,fresh,list,stand[spec.sex]));
    return profiles.get(spec);
  }
  async function reference(spec){
    if(profiles.has(spec))return profiles.get(spec);
    const fresh=(await new GLTFLoader().loadAsync(new URL('../'+spec.path,base).href)).scene;
    try{
      fresh.scale.multiplyScalar(spec.scale);
      const list=score.bones.map(n=>fresh.getObjectByName('mixamorig'+n));
      return calibrate(spec,fresh,list);
    }finally{release(fresh);}
  }
  async function load(spec){
    const n=++serial;
    const g=await new GLTFLoader().loadAsync(new URL('../'+spec.path,base).href);
    const fresh=g.scene;
    if(dead||serial!==n){release(fresh);return false;}
    const by=name=>fresh.getObjectByName('mixamorig'+name);
    const list=score.bones.map(by);
    if(list.some(b=>!b)){release(fresh);throw Error('この衣装は骨の構成が異なります');}
    actor?.releaseFace?.();
    release(model);model=fresh;bones=list;stage.add(fresh);
    model.scale.multiplyScalar(spec.scale);
    actor={root:model};
    const key=spec.path.split('/').pop().split('.')[0];
    api.bindFace?.(actor,model,key,p=>new URL('../'+p,base).href,{
      playing:()=>callbacks.playing?.(),
      ready(ok){
        faceStatus=ok?'':'表情の読み込みに失敗しました';
        callbacks.faceStatus?.(faceStatus);draw();
      }
    });
    faceStatus=actor.facePose?'表情を読み込み中…':'表情未対応の衣装です。通常キャラかアイドルのヒカリで確認できます';
    callbacks.faceStatus?.(faceStatus);
    for(const [key,q] of Object.entries(stand[spec.sex]))model.getObjectByName(key)?.quaternion.fromArray(q);
    toes=['RightToeBase','LeftToeBase'].map(name=>{
      const b=by(name);return b&&{b,rest:b.quaternion.toArray()};
    });
    activeProfile=calibrate(spec,fresh,bones);
    fingers=handRig(score,by);
    for(const entry of tips){
      const prefix=entry.j===8?'RightHand':'LeftHand';
      entry.knuckle=by(prefix+'Middle1');
      entry.tip=by(prefix+'Middle4')||by(prefix+'Middle3')||by(prefix+'Middle1');
      // Build a fixed palm frame from knuckles, independent of finger curls.
      const local=name=>bones[entry.j].worldToLocal(pos(by(prefix+name)));
      const index=local('Index1'),little=local('Pinky1');
      const y=index.clone().add(little).normalize();
      const x=index.sub(little).multiplyScalar(entry.j===8?-1:1);
      const z=vec().crossVectors(x,y).normalize();
      x.crossVectors(y,z).normalize();
      entry.frame=quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
    }
    mic=api.microphone(bones[8],score.mount);earset=headset(T,bones[5]);
    return true;
  }
  let toes=[],fingers,sex='w';
  function apply(p,m,isMale,defer=false){
    if(!bones||dead)return;
    pose=p;displayEquipment=m;micro=!!m&&(!p.equipment||p.equipment==='hand');sex=isMale?'m':'w';
    if(earset)earset.visible=!!m&&p.equipment==='headset';
    bones.forEach((b,i)=>b.quaternion.fromArray(p,i*4));
    bones[0].position.fromArray(p,72);
    toes.forEach((t,i)=>{if(t)t.b.quaternion.fromArray(p.toes?.[i]||t.rest);});
    const swap=fingers.apply(p[79],micro,p.mic?.[4]),mount=bones[swap?11:8];
    if(mic.parent!==mount)mount.add(mic);
    if(micro)orientMic(T,mic,score.mount,p.mic);
    mic.visible=micro;floor.position.set(p[75]*.5,0,p[77]*.5);stage.position.set(p[75]*.5,p[76]*.5,p[77]*.5);stage.rotation.y=p[78];if(!defer)camera();
  }
  function put(b,q){b.quaternion.copy(rot(b.parent).invert().multiply(q)).normalize();}
  function aim(b,c,v){const old=pos(c).sub(pos(b)).normalize();put(b,quat().setFromUnitVectors(old,v.normalize()).multiply(rot(b)));}
  // 2リンクIK。最初の曲げ方向を保存し、伸び切った瞬間の肘・膝の反転を防ぐ。
  function chainState(j){
    const [i,k]=chains[j],a=bones[i],b=bones[k],c=bones[j],A=pos(a),B=pos(b),C=pos(c);
    const dir=C.clone().sub(A).normalize(),pole=B.clone().sub(A);
    pole.addScaledVector(dir,-dir.dot(pole));
    if(pole.lengthSq()<.000015)pole.set(i<12?(i===6?-1:1)*.5:.04,i<12?-1:0,i<12?-.3:1).applyQuaternion(stage.quaternion);
    return {a,b,c,A,B,C,pole,l:B.distanceTo(A),m:C.distanceTo(B),end:rot(c),indexes:[i,k,j]};
  }
  function solve(s,target){
    const {a,b,c,A,l,m,pole,end}=s;
    const dir=target.sub(A),d=clamp(dir.length(),Math.abs(l-m)+.002,l+m-.00015);
    if(dir.lengthSq()<1e-9)return;
    dir.normalize();
    const u=(d*d+l*l-m*m)/(2*d),v=Math.sqrt(Math.max(0,l*l-u*u));
    const bend=pole.clone().addScaledVector(dir,-pole.dot(dir));
    if(bend.lengthSq()<1e-9)return;
    const elbow=dir.clone().multiplyScalar(u).addScaledVector(bend.normalize(),v);
    aim(a,b,elbow.clone());aim(b,c,dir.multiplyScalar(d).sub(elbow));
    // Keep feet planted. A wrist retains its bend relative to the forearm.
    if(s.indexes[2]>=12)put(c,end.clone());
  }
  function plane(x,y,origin){
    const rect=box.getBoundingClientRect();
    return vec().set((x-rect.left)*2/w-1,1-2*(y-rect.top)/h,origin.clone().project(cam).z).unproject(cam);
  }
  // Opening the joint panel resizes the camera mid-gesture. Project both
  // endpoints with the same viewport so a layout change never moves a limb.
  const displacement=(a,x,y,origin)=>plane(x,y,origin).sub(plane(a.x,a.y,origin));
  const points=new Map();
  const gap=()=>{let [a,b]=points.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));};
  const midpoint=()=>{const [a,b]=points.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};};
  box.onpointerdown=e=>{
    if(!bones||e.target.closest('select,button:not(.pin)'))return;
    callbacks.stop();e.preventDefault();box.setPointerCapture(e.pointerId);
    const x=e.clientX,y=e.clientY;
    points.set(e.pointerId,{x,y});
    if(points.size>1){callbacks.commit();moving={pinch:gap(),zoom,dx,dy,dz,...midpoint(),camera:cam.quaternion.clone()};return;}
    let p=e.target.closest('.pin');
    const direct=callbacks.partDrag?.();
    // On small screens hit areas overlap. Prefer the nearest projected joint
    // over the last button in DOM order. Keep the selected joint on ties.
    if(visible&&(direct||p&&!p.dataset.tip&&p.dataset.j!=='20')){
      const rect=box.getBoundingClientRect();
      let best=direct?22:18;
      for(const pin of pins.slice(0,18)){
        if(pin.hidden)continue;
        const d=Math.hypot(x-rect.left-pin.px,y-rect.top-pin.py)-(pin.classList.contains('chosen')?2:0);
        if(d<best){best=d;p=pin;}
      }
    }
    if(direct&&p){
      const j=Number(p.dataset.j);
      const drag=direct(j);
      if(drag){
        const org=pos(bones[j]);
        moving={x,y,partMove:drag,org,inv:rot(stage).invert()};
      }else moving=null;
      return;
    }
    if(!p){moving={view:true,x,y,yaw,pitch};return;}
    selected=Number(p.dataset.tip??p.dataset.j);if(callbacks.select(selected)){showPins();return;}showPins();
    if(p.dataset.tip){
      const j=selected,b=bones[j],tip=pos(tips.find(v=>v.j===j).tip);
      const origin=pos(b),from=tip.clone().sub(origin);
      if(from.lengthSq()<1e-10)return;
      // Scale the gesture to the visible handle, even when zoomed out.
      const wrist=origin.clone().project(cam);
      const reach=Math.hypot(parseFloat(p.style.left)-(1+wrist.x)*w/2,parseFloat(p.style.top)-(1-wrist.y)*h/2);
      const pixel=plane(x+1,y,tip).distanceTo(plane(x,y,tip));
      const projected=tip.clone().project(cam);
      const projectedLength=Math.hypot((projected.x-wrist.x)*w/2,(projected.y-wrist.y)*h/2);
      const scale=Math.min(1,Math.max(projectedLength,from.length()/pixel*.35)/Math.max(1,reach));
      moving={x,y,j,finger:true,scale,from:from.normalize(),tip,
        initial:rot(b),parentInv:rot(b.parent).invert(),origin};
      return;
    }
    if(selected===20){
      const origin=pos(mic),tip=micTip(),parent=rot(mic.parent),before=rot(mic);
      const settings=pose.mic||defaultMic;
      orientMic(T,mic,score.mount,[settings[0],0,0,0]);
      const base=parent.multiply(mic.quaternion).invert();
      orientMic(T,mic,score.mount,settings);
      moving={x,y,mic:true,origin,tip,before,base,settings};
      return;
    }
    const s=ik&&chains[selected]?chainState(selected):null;
    const b=bones[selected],org=pos(b);
    moving={x,y,s,b,org,q:rot(b),j:selected};
  };
  box.onpointermove=e=>{
    if(!moving||!points.has(e.pointerId))return;
    const a=moving,x=e.clientX,y=e.clientY;
    points.set(e.pointerId,{x,y});
    if(a.pinch){if(points.size===2){zoom=clamp(a.zoom*gap()/a.pinch,.5,3.2);
      const mid=midpoint(),pan=vec().set(a.x-mid.x,mid.y-a.y,0).multiplyScalar((wide?3:1.3)/(h*a.zoom)).applyQuaternion(a.camera);
      dx=clamp(a.dx+pan.x,-2,2);dy=clamp(a.dy+pan.y,-1,1);dz=clamp(a.dz+pan.z,-2,2);camera();}return;}
    if(a.view){if(!a.drag&&Math.hypot(a.x-x,a.y-y)<6)return;a.drag=true;yaw=a.yaw+(a.x-x)*.012;pitch=clamp(a.pitch+(y-a.y)*.011,-1.44,1.44);camera();callbacks.viewChanged?.();return;}
    if(!a.live&&Math.hypot(x-a.x,y-a.y)<3)return;
    if(a.partMove){
      a.moved=true;
      if(callbacks.partDrag?.())a.partMove(displacement(a,x,y,a.org).applyQuaternion(a.inv).toArray(),x-a.x,y-a.y);
      return;
    }
    if(!a.live){callbacks.begin();a.live=true;}
    if(a.finger){
      const to=displacement(a,x,y,a.tip).multiplyScalar(a.scale).add(a.tip).sub(a.origin);
      if(to.lengthSq()<1e-9)return;
      const q=quat().setFromUnitVectors(a.from,to.normalize()).multiply(a.initial);
      callbacks.patch({[a.j]:q.premultiply(a.parentInv).normalize().toArray()});
      return;
    }
    if(a.mic){
      // Rotate around the grip in the camera plane, then store the wrist-local X-Z-Y angles.
      const from=a.tip.clone().sub(a.origin).normalize();
      const to=displacement(a,x,y,a.tip).add(a.tip).sub(a.origin);
      if(to.lengthSq()<1e-8)return;
      const local=a.base.clone().multiply(quat().setFromUnitVectors(from,to.normalize())).multiply(a.before);
      const X=vec().set(1,0,0).applyQuaternion(local),Y=vec().set(0,1,0).applyQuaternion(local),Z=vec().set(0,0,1).applyQuaternion(local);
      const d=180/Math.PI;
      callbacks.mic([a.settings[0],d*Math.atan2(Y.z,Y.y),d*Math.atan2(Z.x,X.x),d*Math.asin(clamp(-Y.x,-1,1)),0]);
      return;
    }
    let patch={};
    if(a.s){
      solve(a.s,displacement(a,x,y,a.org).add(a.org));
      for(const i of a.s.indexes)patch[i]=bones[i].quaternion.toArray();
    }else{
      const axis=vec().set(y-a.y,x-a.x,0).applyQuaternion(cam.quaternion);
      const angle=axis.length()*.012;
      put(a.b,quat().setFromAxisAngle(axis.normalize(),angle).multiply(a.q));
      patch[a.j]=a.b.quaternion.toArray();
    }
    callbacks.patch(patch);
  };
  box.onlostpointercapture=e=>{
    points.delete(e.pointerId);
    if(moving?.view&&!moving.drag&&e.type!=='pointercancel')callbacks.background?.();
    if(moving?.partMove&&!moving.moved&&callbacks.partDrag?.())moving.partMove.tap?.();
    if(moving?.live)callbacks.commit();
    const finger=moving?.finger;moving=null;if(finger)showPins();
  };
  box.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3.2);camera();};
  // Express each fixed axis in the parent frame. Character follows the hips,
  // except when turning the hips themselves, where the stage supplies facing.
  function basis(j,space){
    const frame=space==='screen'?cam.quaternion:space==='character'?
      (j===0?rot(stage):rot(bones[0]).multiply(quat().fromArray(stand[sex][bones[0].name]).invert())):quat();
    return rot(bones[j].parent).invert().multiply(frame).normalize();
  }
  function fixedAngle(j,from,v){
    const q=quat().fromArray(from).multiply(quat().fromArray(stand[sex][bones[j].name]).invert());
    const projection=q.x*v.x+q.y*v.y+q.z*v.z;
    if(Math.hypot(projection,q.w)<1e-8)return 0;
    const a=2*Math.atan2(projection,q.w);
    return Math.atan2(Math.sin(a),Math.cos(a));
  }
  // XZY separates the two bends from rotation along the limb. The middle
  // angle has a unique representation only between -90 and +90 degrees.
  function jointAngles(j,from){
    const frame=tips.find(e=>e.j===j)?.frame||quat();
    const q=quat().fromArray(stand[sex][bones[j].name]).invert().multiply(quat().fromArray(from));
    q.premultiply(frame.clone().invert()).multiply(frame).normalize();
    if(j===8||j===11){
      // Separate roll around the palm's length from the two components of
      // bending. Pointing the hand sideways no longer swaps bend and roll.
      const twist=quat().set(0,q.y,0,q.w).normalize();
      if(twist.w<0)twist.set(0,-twist.y,0,-twist.w);
      const roll=2*Math.atan2(twist.y,twist.w);
      q.multiply(twist.invert());
      const len=Math.hypot(q.x,q.z),sign=q.w<0?-1:1;
      const factor=len<1e-8?0:sign*2*Math.atan2(len,Math.abs(q.w))/len;
      return [q.x*factor,q.z*factor,roll];
    }
    const e=new T.Euler().setFromQuaternion(q,'XZY');
    return [e.x,e.z,e.y];
  }
  function adjustJoint(j,from,i,value){
    const angles=jointAngles(j,from);angles[i]=value;
    const [x,z,y]=angles,frame=tips.find(e=>e.j===j)?.frame||quat();
    let delta;
    if(j===8||j===11){
      const bend=vec().set(x,0,z),length=bend.length();
      delta=quat().setFromAxisAngle(bend.normalize(),Math.min(Math.PI-1e-6,length))
        .multiply(quat().setFromAxisAngle(vec().set(0,1,0),y));
    }else delta=quat().setFromEuler(new T.Euler(x,y,z,'XZY'));
    return quat().fromArray(stand[sex][bones[j].name]).multiply(frame)
      .multiply(delta).multiply(frame.clone().invert()).normalize().toArray();
  }
  return {load,apply,reference,profile:()=>activeProfile,
    faceStatus:()=>faceStatus,
    faceZoom(on){faceZoom=on;zoom=1;yaw=pitch=dx=dy=dz=0;camera();},
    frameBody(state){
      framing=state;
      if(state)wide=concert=false;
      resize();
    },
    bodyPlane(){
      return [vec().set(1,0,0),vec().set(0,1,0)].map(a=>a.applyQuaternion(cam.quaternion));
    },
    bodyScreen(steering=-1){
      const project=a=>{
        const p=a.clone().project(cam);
        return {x:(p.x+1)*w/2,y:(1-p.y)*h/2,z:p.z,xyz:a.toArray(),
          unit:plane(0,0,a).distanceTo(plane(100,0,a))/100};
      };
      const coords=bones.map(b=>project(pos(b)));
      for(const {j,tip,knuckle} of tips){
        // Keep the fingertip hit target even if the hand is holding a mic.
        coords[j+10]=project(pos(tip||bones[j]));
        if(j===steering&&knuckle)coords[j].palm=project(pos(knuckle));
      }
      toes.forEach((t,i)=>{const j=14+3*i;coords[j+10]=project(pos(t?.b||bones[j]));});
      return coords;
    },
    // Directions are in the performer's frame. Aim both links independently
    // so a preset still works after a turn or a change of costume.
    poseLimb(p,j,upper,lower,bend){
      const a=bones[j],b=bones[j+1],c=bones[j+2];
      const dir=v=>vec().fromArray(v).applyQuaternion(stage.quaternion);
      if(upper){
        [a,b].forEach(v=>v.quaternion.fromArray(stand[sex][v.name]));
        aim(a,b,dir(upper));
        aim(b,c,dir(lower||upper));
      }else{
        const u=pos(b).sub(pos(a)).normalize();
        const v=dir([0,0,j<12?1:-1]);
        if(Math.abs(u.dot(v))>.95)v.copy(dir([0,1,0]));
        v.addScaledVector(u,-v.dot(u)).normalize();
        const angle=bend*Math.PI/180;
        aim(b,c,u.multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle)));
      }
      a.quaternion.toArray(p,j*4);b.quaternion.toArray(p,j*4+4);
    },
    partMove(p,...args){
      const result=adjustParts({T,bones,stage,chainState,solve},...args);
      bones.forEach((b,i)=>b.quaternion.toArray(p,4*i));
      bones[0].position.toArray(p,72);
      return result;
    },
    floorThumb(kind){
      if(!activeProfile||!pose||!w||!h)return '';
      let cache=tiles.get(activeProfile);
      if(!cache)tiles.set(activeProfile,cache={});
      if(cache[kind])return cache[kind];
      const before=pose,wasMic=displayEquipment;
      const p=activeProfile.preset(kind,pose);p[75]=p[77]=p[78]=0;
      const lens=new T.PerspectiveCamera(31,1,.01,10),n=Math.min(w,h,144);
      const back=kind==='back';
      lens.position.set(back?1.38:1.04,back?1.24:.86,back?1.16:.85);
      lens.lookAt(0,back ? .16 : .27,0);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
      try{
        apply(p,false,sex==='m',true);
        renderer.setViewport(0,0,n,n);renderer.setScissor(0,0,n,n);renderer.setScissorTest(true);
        renderer.render(scene,lens);
        const r=Math.floor(n*renderer.getPixelRatio());
        canvas.getContext('2d').drawImage(renderer.domElement,0,renderer.domElement.height-r,r,r,0,0,128,128);
        return cache[kind]=canvas.toDataURL('image/webp',.8);
      }finally{
        renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
        apply(before,wasMic,sex==='m');
      }
    },
    floorView(){if(!wide){yaw=1.06;pitch=.34;dy=-.18;zoom=1;camera();}},
    select(j){selected=j;showPins();},setIK(on){ik=on;showPins();},pins(v){visible=v;showPins();},
    frameView(){
      const state=[yaw,pitch,zoom,dx,dy,dz,wide,concert];concert=false;
      yaw=pitch=dx=dy=dz=0;zoom=1;wide=deck.visible=false;resize();
      return ()=>{[yaw,pitch,zoom,dx,dy,dz,wide,concert]=state;deck.visible=wide;resize();};
    },
    neck(j,[x,y,z],male){
      const r=Math.PI/180*(j===4?.57:.43);
      const ref=quat().fromArray(stand[male?'m':'w'][bones[j].name]);
      const orient=rot(bones[j].parent).invert().multiply(rot(stage));
      const turn=quat().setFromAxisAngle(vec().set(0,1,0),x*r)
        .multiply(quat().setFromAxisAngle(vec().set(1,0,0),y*r))
        .multiply(quat().setFromAxisAngle(vec().set(0,0,1),z*r));
      return orient.clone().multiply(turn).multiply(orient.invert()).multiply(ref).normalize().toArray();
    },
    closeup(canvas,which,tile=false){
      const face=which==='neck',bone=bones[face?5:which==='r'?8:11];
      const a=pos(bone),q=face?rot(stage):rot(bone);
      const id=!face&&hands(pose[79])[which],special=id===19||id===20||id===21;
      const distance=face?.82:id===21?.376:.34;
      if(special){
        const side=which==='l'?1:0,sign=side?1:-1;
        const data=fingers.frames[side][['kyun','half','ok'][id-19]];
        q.multiply(quat().fromArray(data.frame).invert());
        const center=id===20?vec().set(-sign*.05,.022,-.016):
          id===21?vec().set(-sign*.026,.079,-.01):vec().set(-sign*.014,.064,.002);
        a.add(center.applyQuaternion(q));
      }else a.add(vec().set(0,face?.096:.058,0).applyQuaternion(q));
      const lens=new T.PerspectiveCamera(30,1,face?.36:.225,face?1.3:id===21?.50:.45);
      lens.position.copy(a).add(vec().set(0,0,face||special?distance:-distance).applyQuaternion(q));
      lens.up.set(0,1,0).applyQuaternion(q);lens.lookAt(a);
      const n=Math.min(w,h,canvas.width);
      renderer.setViewport(0,0,n,n);renderer.setScissor(0,0,n,n);renderer.setScissorTest(true);
      renderer.render(scene,lens);
      const ctx=canvas.getContext('2d'),r=Math.floor(n*renderer.getPixelRatio());
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(renderer.domElement,0,renderer.domElement.height-r,r,r,0,0,canvas.width,canvas.height);
      renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
      if(!tile)draw();
    },
    handTile(canvas,which,id){
      // 作業中の衣装・顔で手が隠れないよう、一覧だけは基準姿勢で撮影する。
      const before=pose,wasMic=displayEquipment,base=before.slice();
      bones.forEach((b,i)=>base.splice(4*i,4,...stand[sex][b.name]));
      const hand=hands(before[79]);hand[which]=id;
      base[79]=encode(hand);apply(base,id<19&&wasMic&&which===(hand.swap?'l':'r'),sex==='m',true);
      if(id>=19){
        // Only the thumbnail uses an outstretched arm and an unobstructed hand.
        const a=which==='l'?9:6,dir=vec().set(a===9?1:-1,0,0);
        aim(bones[a],bones[a+1],dir);aim(bones[a+1],bones[a+2],dir);
        put(bones[a+2],quat().setFromUnitVectors(vec().set(0,1,0),dir));
      }
      this.closeup(canvas,which,true);
      apply(before,wasMic,sex==='m');
    },
    cue,wide(on,show=false){concert=show;wide=deck.visible=on;yaw=dx=dy=dz=0;pitch=wide?.45:0;zoom=1;camera();},
    view(cmd){
      if(cmd==='reset'){yaw=pitch=dx=dy=dz=0;zoom=1;}
      if(cmd==='side')yaw=1.571;
      if(cmd==='back')yaw=3.142;
      if(cmd==='focus'&&bones){const a=selected===20&&mic?micTip():pos(bones[selected]||bones[5]);dx=a.x*.56;dy=a.y-.51;zoom=1.88;}
      if(cmd==='in'||cmd==='out')zoom=clamp(zoom*(cmd==='in'?1.24:.8),.5,3.2);
      camera();callbacks.viewChanged?.();
    },
    // Precompute the local mapping once. Playback and exports need no GL scene.
    reflection(){
      const original=bones.map(b=>b.quaternion.clone()),yaw=stage.rotation.y;
      stage.rotation.y=0;
      const rest=bones.map(b=>stand[sex][b.name].slice());
      bones.forEach((b,i)=>b.quaternion.fromArray(rest[i]));
      const bind=bones.map(b=>rot(b)),map=[0,1,2,3,4,5,9,10,11,6,7,8,15,16,17,12,13,14];
      const transforms=map.map((k,j)=>{
        const src=bind[k],f=quat().set(src.x,-src.y,-src.z,src.w);
        return bind[j].clone().invert().multiply(f).normalize().toArray();
      });
      bones.forEach((b,i)=>b.quaternion.copy(original[i]));stage.rotation.y=yaw;
      return {map,transforms,rest};
    },
    neutral(j){return stand[sex][bones[j].name].slice();},
    rotate(j,from,axis,rad,space='joint'){
      if(space==='joint')return adjustJoint(j,from,axis,rad);
      const v=vec().setComponent(axis,1).applyQuaternion(basis(j,space)).normalize();
      const delta=rad-fixedAngle(j,from,v);
      return quat().setFromAxisAngle(v,delta).multiply(quat().fromArray(from)).normalize().toArray();
    },
    angles(j,from,space='joint'){
      if(space==='joint')return jointAngles(j,from).map(v=>v*180/Math.PI);
      const frame=basis(j,space);
      return [0,1,2].map(i=>fixedAngle(j,from,vec().setComponent(i,1).applyQuaternion(frame))*180/Math.PI);
    },
    mirror(p,limb){
      const out=p.slice();
      const local=bones.map(b=>rot(b));
      const flip=q=>quat().set(q.x,-q.y,-q.z,q.w);
      const map=[0,1,2,3,4,5,9,10,11,6,7,8,15,16,17,12,13,14];
      const original=bones.map(b=>b.quaternion.clone());
      bones.forEach(b=>b.quaternion.fromArray(stand[sex][b.name]));
      const bind=bones.map(b=>rot(b));
      bones.forEach((b,i)=>{
        const k=map[i];
        const diff=local[k].clone().multiply(bind[k].clone().invert());
        const target=flip(diff).multiply(bind[i]);
        put(b,target);b.quaternion.toArray(out,4*i);
      });
      bones.forEach((b,i)=>b.quaternion.copy(original[i]));
      if(limb!=null){
        const dest=map[limb];if(dest===limb)return {};
        return {[dest]:out.slice(4*dest,4*dest+4)};
      }
      const hand=hands(p[79]);out[79]=encode({l:hand.r,r:hand.l,swap:!hand.swap});
      out[73]*=-1;out[75]*=-1;out[78]*=-1;return out;
    },
    // Render thumbnails on the editor's WebGL context. The caller redraws the
    // large live preview after each batch. No extra GL contexts or model copies.
    card(canvas,p,m,male,close=false){
      const n=Math.min(w,h,canvas.width),before=pose,wasMic=displayEquipment,wasMale=sex==='m';
      const shown=venue?.root.visible;if(shown)venue.root.visible=false;
      const lens=new T.PerspectiveCamera(31,1,.01,12);
      try{
        apply(p,m,male,true);
        const x=p[75]*.5,z=p[77]*.5;
        const height=close?.715:.52+Math.max(0,p[76])*.22;
        const distance=close?1.35:2.25+Math.max(0,p[76])*.72;
        lens.position.set(x-.29,height+.14,z+distance);lens.lookAt(x,height,z);
        renderer.setViewport(0,0,n,n);renderer.setScissor(0,0,n,n);renderer.setScissorTest(true);
        renderer.render(scene,lens);
        const size=Math.round(n*renderer.getPixelRatio());
        const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(renderer.domElement,0,renderer.domElement.height-size,size,size,0,0,canvas.width,canvas.height);
      }finally{
        renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
        if(shown)venue.root.visible=true;apply(before,wasMic,wasMale,true);
      }
    },
    snapshot(crop=false){
      draw();
      const c=document.createElement('canvas');c.width=108;c.height=120;
      const z=crop?Math.max(c.width/w,c.height/h):Math.min(c.width/w,c.height/h);
      c.getContext('2d').drawImage(renderer.domElement,(108-w*z)/2,(120-h*z)/2,w*z,h*z);
      return c.toDataURL('image/webp',.78);
    },
    dispose(){dead=true;serial++;ro.disconnect();venue?.dispose();release(venue?.root);actor?.releaseFace?.();release(model);release(deck);mat.dispose();floor.geometry.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
  };
}
