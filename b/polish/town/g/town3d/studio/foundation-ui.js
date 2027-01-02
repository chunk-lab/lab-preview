import {stances,contacts,defaults,modes} from './foundation.js';
import {hands,encode,labels} from './hands.js';
const names=['腰','背中','胸','上胸','首','頭','右上腕','右前腕','右手','左上腕','左前腕','左手','右もも','右すね','右足','左もも','左すね','左足'];
const views=['正面','右側面','左側面','真上'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function node(parent,tag,cls='',text=''){
  const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
}
function btn(parent,name,fn,on=false){
  const b=node(parent,'button',on?'on':'',name);b.onclick=fn;return b;
}
const row=p=>node(p,'div','fbRow');
const heading=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y)*180/Math.PI;
const sideOf=j=>j>=15||j>=9&&j<=11?1:0;
const start=j=>6+3*Math.floor((j-6)/3);
const opposite=j=>j+(sideOf(j)?-3:3);
function copy(p){return Object.assign(p.slice(),{toes:p.toes,free:p.free?.slice()});}
function segments(rig){
  const b=rig.bodyScreen(),out=[];
  for(let i=0;i<18;i++){
    const a=b[i];let end=b[i+1],width=24;
    if(i===0){end=b[1];width=52;}
    if(i>0&&i<4)width=41;
    if(i===5){end={...a,y:a.y-Math.max(22,.13/a.unit)};width=65;}
    if(i===4)width=17;
    if(i===8||i===11||i===14||i===17)end=b[i+10];
    if(i>=12)width=30;
    out.push({i,a,end,width:clamp(width*.0032/a.unit,15,94)});
  }
  return out;
}
export function partAt(rig,x,y,j=-1){
  let best,dist=Infinity;
  for(const seg of segments(rig)){
    const {i,a,end,width}=seg,dx=end.x-a.x,dy=end.y-a.y;
    const u=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    const d=Math.hypot(x-a.x-u*dx,y-a.y-u*dy);
    if(d>Math.max(19,width*.7))continue;
    const score=d-(i===j?2:0)+(a.z-.992)*370-(i===8||i===11||i===14||i===17?3:0);
    if(score<dist){best={...seg,u};dist=score;}
  }
  return best;
}
export function foundationUI({app,view,rig,male,initial,range,existing,kind,locks,finish,touch,adjusting=false,sequence}){
  const body=rig.profile().body(),restore=rig.frameView();
  const head=node(app,'div','fbHead'),dock=node(app,'div','fbDock');
  const hit=node(view,'div','fbHit'),camera=node(view,'div','fbCamera'),note=node(view,'div','fbNote');
  const undo=[],redo=[];
  let s=existing?structuredClone(existing.base):defaults(kind),p=existing?copy(initial):body.build(s,initial);
  if(existing){p.toes=existing.base.toes;p.free=existing.base.free?.slice();p[76]=s.kind===2?s.height/100:0;}
  if(existing&&s.kind<2&&s.feet.every(k=>k===5)){
    // Recover the original unsnapped altitude for poses created by older builds.
    p=body.classify(p,s);
  }
  if(sequence&&!existing)body.floorAfterMix(p,true,s);
  const opened=copy(p);
  let cam=s.kind>=3?3:0,scale=1,j=0,page='土台',mirror=false,bothFeet=false,solo=false,axis='move',dead=false;
  const resetView=i=>({azimuth:[0,-Math.PI/2,Math.PI/2,0][i],altitude:i===3?Math.PI/2:0,panX:0,panY:0});
  let orbit=resetView(cam);
  if(touch){
    const [right,up]=touch.plane;
    orbit.azimuth=Math.atan2(-right.z,right.x)-initial[78];
    orbit.altitude=Math.asin(clamp(-up.z*Math.cos(orbit.azimuth+initial[78])-up.x*Math.sin(orbit.azimuth+initial[78]),-1,1));
    if(Math.abs(orbit.azimuth)+Math.abs(orbit.altitude)>.001)cam=-1;
  }
  function preset(i){cam=i;orbit=resetView(i);scale=1;}
  // The floor solver may correct an unrelated foot in a moving source.
  // Only author the limb the user touched, including its mirrored side.
  const motionBar=sequence?.snap?node(view,'div','fbMotion'):null;
  let limbs=[],pasted=[],until=sequence?.until,keep=!!sequence?.keep;
  const snap=()=>({s:structuredClone(s),p:copy(p),j,page,axis,limbs,pasted,until,keep});
  function remember(state=snap(),part=-1){
    undo.push(state);if(undo.length>120)undo.shift();redo.length=0;
    if(part<4)limbs=null;
    else if(limbs){
      const side=i=>i<6?[4,5]:[start(i),start(i)+1,start(i)+2,...(i<12?[i<9?20:19]:[0,18])];
      limbs=[...new Set([...limbs,...side(part),...(mirror&&part>=6?side(opposite(part)):[])])];
    }
  }
  function back(a,b){
    if(!a.length)return;
    b.push(snap());({s,p,j,page,axis,limbs,pasted,until,keep}=a.pop());draw();
  }
  const prev=btn(head,'↶',()=>undo.length?back(undo,redo):sequence?.undoLast?.()),next=btn(head,'↷',()=>back(redo,undo));
  prev.setAttribute('aria-label','一手戻す');next.setAttribute('aria-label','やり直す');
  btn(head,'取消',()=>finish());
  const title=node(head,'strong','','基本姿勢');
  function commit(advance){
    if(s.kind<2)p=body.classify(p,s);
    finish({p:copy(p),pasted,until,keep,limbs:limbs?.length?limbs:null,base:{...s,toes:p.toes,free:p.free,legLength:body.length},name:stances[s.kind]},opened,advance?{cam,scale,orbit,page,j,axis,mirror,solo,bothFeet}:null);
  }
  if(sequence?.save)btn(head,'保存',()=>sequence.save(copy(p),structuredClone(s)));
  btn(head,'決定',()=>commit(false)).className='accent';
  if(sequence?.next)btn(head,'決定して次へ',()=>commit(true)).className='fbNext';
  if(sequence?.camera)({cam,scale,orbit,page,j,axis,mirror,solo,bothFeet}=sequence.camera);
  app.classList.add('fbOpen');rig.pins(false);
  function stage(){
    title.textContent=sequence?range:adjusting?range+' ・ '+stances[s.kind]:stances[s.kind];
    const a=copy(p);
    for(const k of locks){
      if(k<18)a.splice(4*k,4,...initial.slice(4*k,4*k+4));
      if(k===18)a.splice(72,3,...initial.slice(72,75));
    }
    a[75]=a[77]=a[78]=0;
    a.mic=initial.mic;a.equipment=initial.equipment;
    rig.apply(a,true,male,true);
    rig.frameBody({...orbit,lying:s.kind>=3,jump:s.kind===2&&!s.autoAir?s.height/100:0,scale});
    mark();
    prev.disabled=!undo.length&&!sequence?.undoLast;next.disabled=!redo.length;
  }
  function mark(){
    hit.replaceChildren();
    for(const {i,a,end,width} of segments(rig)){
      if(i!==j&&!((page==='接地'?bothFeet:mirror)&&j>=6&&opposite(j)===i))continue;
      const glow=node(hit,'i','fbGlow');
      glow.style.cssText='left:'+a.x+'px;top:'+a.y+'px;width:'+width+'px;height:'+(Math.hypot(end.y-a.y,end.x-a.x)+width)+'px;transform:translate(-50%,-'+width/2+'px) rotate('+(180+heading(a,end))+'deg);transform-origin:50% '+width/2+'px';
    }
    showArrow();
    note.textContent=names[j]+'　'+(s.kind<2?'右 '+contacts[modes(s)[0]]+'　左 '+contacts[modes(s)[1]]:s.kind===2?'ジャンプ　'+s.height+' cm':stances[s.kind]);
  }
  function cameraTools(){
    camera.replaceChildren();
    views.forEach((label,i)=>btn(camera,label,()=>{preset(i);cameraTools();stage();},cam===i));
    btn(camera,scale===1?'拡大':'全身',()=>{scale=scale===1?1.32:1;orbit.panX=orbit.panY=0;cameraTools();stage();});
  }
  function choose(k){j=k;axis=k<4?'move':'angle';page='部位';draw();}
  function syncLimb(a){
    if(!mirror||j<6)return a;
    rig.apply(a,true,male,true);
    const result=rig.mirror(a),dest=start(opposite(j));
    a.splice(4*dest,12,...result.slice(4*dest,4*dest+12));
    if(j>=12&&a.toes)a.toes=a.toes.map((t,i)=>i===sideOf(j)?t:null);
    body.mirrorPlane(a,start(j),rig.bodyPlane());
    body.floorAfterMix(a,s.kind>=3);
    return a;
  }
  function rememberSole(i){
    if(s.feet[i]===5)return;
    (s.last??=[null,null])[i]={mode:s.feet[i],roll:s.roll[i]};
  }
  function plant(which,mode){
    remember();
    if(mode!=null)for(const i of which){s.feet[i]=mode;s.roll[i]=0;}
    p=body.land(copy(p),s,which,mode===4||mode===6);
    draw();
  }
  function quickLand(){
    const chosen=page==='接地'||j>=12;
    const points=chosen&&!(page==='接地'?bothFeet:mirror)?[sideOf(j)]:[0,1];
    plant(points,6);
  }
  function freeLeg(){
    if(j<12||s.kind>=3)return;
    p.free=p.free?.slice()||[false,false];
    for(const i of mirror?[0,1]:[sideOf(j)]){
      rememberSole(i);s.feet[i]=5;s.roll[i]=0;p.free[i]=true;
      if(p.toes)p.toes=p.toes.map((t,k)=>i===k?null:t);
    }
    p=body.classify(p,s);
  }
  function gesture(el,init,move,end){
    let drag;
    el.onpointerdown=e=>{
      e.stopPropagation();e.preventDefault();
      if(drag)return;
      const r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      const g=init(x,y,r);
      if(!g)return;
      drag={...g,x,y,r,id:e.pointerId,old:snap()};el.setPointerCapture(e.pointerId);
      if(g.tap)el.onpointermove(e);
    };
    el.onpointermove=e=>{
      e.stopPropagation();
      if(!drag||drag.id!==e.pointerId)return;
      const x=e.clientX-drag.r.left,y=e.clientY-drag.r.top;
      if(!drag.tap&&!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<4)return;
      if(!drag.moved){remember(drag.old,page==='部位'?j:-1);drag.moved=true;}
      move(drag,x,y);
    };
    el.onlostpointercapture=e=>{
      e.stopPropagation();if(!drag||drag.id!==e.pointerId)return;
      const g=drag;drag=null;end(g);
    };
  }
  // A separate hit target outside the finger/toe. The character's own
  // pointer handlers (including the first drag from the timeline) stay intact.
  const arrow=node(view,'div','fbArrow'),grip=node(arrow,'button','','↑');
  let snapAngle=true,refreshDial;
  const terminal=()=>[8,11,14,17].includes(j);
  const wrap=x=>((x+540)%360)-180;
  function projection(){
    const b=rig.bodyScreen(j),a=b[j],end=a.palm||b[terminal()?j+10:j+1],plane=rig.bodyPlane();
    const ray=end.xyz.map((v,k)=>v-a.xyz[k]),d=plane[0].clone().fromArray(ray);
    const angle=Math.atan2(d.dot(plane[0]),d.dot(plane[1]))*180/Math.PI;
    return {a,end,plane,ray,angle,b};
  }
  function showArrow(){
    const visible=page==='部位'&&terminal()&&!locks.includes(j);
    arrow.hidden=!visible;
    if(visible){
      const {a,end,angle,b}=projection(),r=angle*Math.PI/180;
      const dx=Math.sin(r),dy=-Math.cos(r);
      const len=Math.max(62,Math.hypot(end.x-a.x,end.y-a.y)+34);
      const w=hit.clientWidth,h=hit.clientHeight;
      const x=clamp(a.x+dx*len,24,w-24),y=clamp(a.y+dy*len,68,h-52);
      let bx=x,by=y;
      // Never cover a wrist, fingertip, ankle or toe with the grab handle.
      const clear=(u,v)=>[8,11,14,17,18,21,24,27].every(i=>Math.hypot(u-b[i].x,v-b[i].y)>=31);
      if(!clear(x,y)){
        for(const k of [1,-1,2,-2,3,-3,4]){
          const t=r+k*Math.PI/4,u=clamp(a.x+Math.sin(t)*len,24,w-24),v=clamp(a.y-Math.cos(t)*len,64,h-44);
          if(clear(u,v)){bx=u;by=v;break;}
        }
      }
      arrow.style.cssText='left:'+a.x+'px;top:'+a.y+'px;--direction:'+angle+'deg;--reach:'+Math.max(12,Math.min(len-18,Math.hypot(x-a.x,y-a.y)))+'px';
      grip.style.left=bx-a.x+'px';grip.style.top=by-a.y+'px';
      grip.setAttribute('aria-label',names[j]+'の向き');
    }
    refreshDial?.();
  }
  function steer(g,angle){
    if(!Number.isFinite(angle)||locks.includes(j))return;
    const target=snapAngle?Math.round(angle/22.5)*22.5:angle;
    const diff=wrap(target-g.angle);
    const delta=g.last==null?diff:clamp(g.last+wrap(diff-g.last),-179.9,179.9);
    if(g.last===delta)return;
    g.last=delta;s=structuredClone(g.old.s);
    p=syncLimb(body.steer(g.old.p,s,j,g.plane,g.ray,delta));
    if(j===14||j===17){
      s.ankle??=[null,null];
      for(const i of mirror?[0,1]:[sideOf(j)]){
        const k=4*(14+i*3);s.ankle[i]=p.slice(k,k+4);
      }
    }
    if(j>=12)freeLeg();
    stage();
  }
  gesture(grip,(x,y,r)=>{
    const box=hit.getBoundingClientRect(),g=projection();
    const dx=r.left+x-box.left-g.a.x,dy=box.top+g.a.y-r.top-y;
    return {...g,dx,dy,bias:g.angle-Math.atan2(dx,dy)*180/Math.PI};
  },(g,x,y)=>steer(g,g.bias+Math.atan2(g.dx+x-g.x,g.dy-y+g.y)*180/Math.PI),()=>{
    axis='direction';draw();
  });
  function resetJoint(){
    if(locks.includes(j))return;
    remember(snap(),j);
    for(const k of mirror&&j>=6?[j,opposite(j)]:[j]){
      if(locks.includes(k))continue;
      p=body.neutral(p,k);
      if(k===14||k===17){
        s.ankle??=[null,null];s.ankle[sideOf(k)]=p.slice(k*4,k*4+4);
      }
      if(k>=12&&s.nearest)s.nearest[sideOf(k)]=null;
    }
    if(j>=12&&s.kind<2){
      p.free=body.probe(p).map(foot=>foot.gap>.005);
      for(const [i,free] of p.free.entries())if(free)s.feet[i]=5;
      p=body.classify(p,s);
    }
    draw();
  }
  function stretchFoot(){
    if(locks.includes(j))return;
    remember(snap(),j);
    if(s.ankle)for(const i of mirror?[0,1]:[sideOf(j)])s.ankle[i]=null;
    p=syncLimb(body.pointFoot(copy(p),s,j));freeLeg();draw();
  }
  function bendLabel(){
    const [x,y]=body.jointAngles(p,j);
    return '曲げ '+Math.round(Math.hypot(x,y))+'°';
  }
  function directionDial(dial,options){
    const info=node(options,'strong');
    btn(options,'16方向吸着 '+(snapAngle?'ON':'OFF'),()=>{snapAngle=!snapAngle;draw();},snapAngle);
    const resets=row(options);
    btn(resets,'まっすぐ',resetJoint);
    if(j===14||j===17)btn(resets,'足先を伸ばす',stretchFoot);
    const dots=Array.from({length:16},(_,i)=>'<circle cx="70" cy="14" r="'+(i%2?3:i%4?4:6)+'" transform="rotate('+i*22.5+' 70 70)" fill="#abb6d6"/>').join('');
    dial.innerHTML='<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="56" stroke="#707e9f" fill="#1b2139"/>'+dots+'<path d="M70 70V15 M59 27L70 15 81 27" stroke="#70ffde" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="70" cy="70" r="7" fill="#70ffde"/></svg>';
    refreshDial=()=>{
      const {angle}=projection();
      dial.querySelector('path').setAttribute('transform','rotate('+angle+' 70 70)');
      info.textContent='画面 '+Math.round(wrap(angle))+'° ／ '+bendLabel();
    };
    refreshDial();
    gesture(dial,()=>({...projection(),tap:true}),(g,x,y)=>{
      const dx=x-g.r.width/2,dy=g.r.height/2-y;
      if(Math.hypot(dx,dy)>8)steer(g,Math.atan2(dx,dy)*180/Math.PI);
    },()=>{});
  }
  function dragPart(g,x,y){
    j=g.i;const base=g.old.p;s=structuredClone(g.old.s);
    const [right,up]=g.plane;
    const delta=right.clone().multiplyScalar((x-g.x)*g.a.unit).addScaledVector(up,(g.y-y)*g.a.unit);
    if(j<4){
      p=body.move(base,s,j,delta.toArray(),solo);
    }else{
      // Dragging a planted ankle into the ground keeps the sole down.
      if((j===14||j===17)&&s.kind<3&&g.old.s.feet[sideOf(j)]!==5&&delta.y<=0){
        if(adjusting&&!mirror){
          p=body.slide(base,j,delta);stage();return;
        }
        s.feet=g.old.s.feet.slice();
        for(const i of mirror?[0,1]:[sideOf(j)]){
          const linked=i!==sideOf(j),side=Math.abs(right.z)>Math.abs(right.x);
          s.x[i]=clamp(g.old.s.x[i]+delta.x*(linked&&!side?-1:1),-.22,.22);
          s.z[i]=clamp(g.old.s.z[i]+delta.z*(linked&&side?-1:1),-.22,.22);
        }
        p=body.build(s,initial,base);stage();return;
      }
      const handle=j===8||j===11||j===14||j===17?g.end.xyz.map((x,i)=>(x-g.a.xyz[i])*g.u):null;
      const moved=body.move(base,s,j,delta.toArray(),solo,handle);
      if(moved===base)return;
      p=syncLimb(moved);freeLeg();
    }
    stage();
  }
  // A one-finger drag that began on the backdrop controls only the camera.
  // A second touch always switches to pan/zoom, even over the character.
  const touches=new Map();
  let motion=null;
  function pair(){
    const [a,b]=touches.values();
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function point(e){
    const r=hit.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function restoreGesture(g){
    if(!g?.old||!g.moved)return;
    ({s,p,j,page,axis,limbs,pasted,until,keep}=g.old);stage();
  }
  hit.onpointerdown=e=>{
    e.stopPropagation();e.preventDefault();
    if(touches.size>=2)return;
    const pos=point(e);
    touches.set(e.pointerId,pos);hit.setPointerCapture(e.pointerId);
    if(touches.size===2){
      restoreGesture(motion);
      motion={pinch:pair(),scale,orbit:{...orbit},unit:rig.bodyScreen()[0].unit};return;
    }
    const seg=touch?.event===e?{...segments(rig)[touch.i],u:touch.u}:partAt(rig,pos.x,pos.y,j);
    motion=seg?{...pos,...seg,old:snap(),plane:rig.bodyPlane()}:{...pos,orbit:{...orbit}};
  };
  hit.onpointermove=e=>{
    e.stopPropagation();
    const g=motion;if(!g||!touches.has(e.pointerId))return;
    const pos=point(e);touches.set(e.pointerId,pos);
    if(g.pinch){
      if(touches.size!==2)return;
      const now=pair();
      scale=clamp(g.scale*now.d/g.pinch.d,.65,3.6);
      orbit.panX=clamp(g.orbit.panX+(g.pinch.x-now.x)*g.unit,-1.5,1.5);
      orbit.panY=clamp(g.orbit.panY+(now.y-g.pinch.y)*g.unit,-1.5,1.5);
      stage();return;
    }
    const dx=pos.x-g.x,dy=pos.y-g.y;
    if(!g.moved&&Math.hypot(dx,dy)<4)return;
    g.moved=true;
    if(g.old){dragPart(g,pos.x,pos.y);return;}
    cam=-1;
    orbit.azimuth=g.orbit.azimuth-dx*.012;
    orbit.altitude=clamp(g.orbit.altitude+dy*.011,-1.46,Math.PI/2);
    for(const b of camera.children)b.classList.remove('on');
    stage();
  };
  hit.onpointercancel=e=>{if(motion)motion.cancelled=true;};
  hit.onlostpointercapture=e=>{
    e.stopPropagation();
    if(!touches.delete(e.pointerId)||touches.size||!motion)return;
    const g=motion;motion=null;
    if(g.cancelled){restoreGesture(g);return;}
    if(g.old){if(g.moved)remember(g.old,g.i);choose(g.i);}
    else cameraTools();
  };
  hit.onwheel=e=>{
    e.preventDefault();e.stopPropagation();scale=clamp(scale*Math.exp(-e.deltaY*.001),.65,3.6);
    cameraTools();stage();
  };
  function change(fn,reset=false){
    remember();fn();
    p=body.build(s,initial,reset?null:p);
    if(s.kind<2)p=body.classify(p,s);
    draw();
  }
  function slider(parent,label,low,high,step,read,write,heightOnly=false){
    const r=row(parent);node(r,'span','',label);
    const input=node(r,'input'),out=node(r,'output');
    input.type='range';input.min=low;input.max=high;input.step=step;input.value=read();out.value=input.value;
    input.setAttribute('aria-label',label);
    let origin;
    input.oninput=()=>{
      if(!origin){remember();origin=copy(p);}
      write(+input.value);out.value=input.value;
      if(heightOnly)p[76]=s.height/100;
      else p=body.build(s,initial,origin);
      stage();
    };
    input.onchange=()=>{origin=null;draw();};
  }
  function basePanel(box){
    const top=row(box);
    const list=node(top,'select');list.setAttribute('aria-label','基本姿勢');
    stances.forEach((name,k)=>list.add(new Option(name,k)));list.value=s.kind;
    list.onchange=()=>change(()=>{s=defaults(+list.value);axis='move';preset(s.kind>=3?3:0);j=0;},true);
    node(top,'small','',range);btn(top,'選び直す',()=>{page='姿勢';draw();});
    if(s.kind>=3){
      if(s.kind===3){
        const sides=row(box);
        for(const n of [-1,1])btn(sides,n===1?'右を下に':'左を下に',()=>change(()=>s.side=n,true),s.side===n);
      }
      node(box,'small','','体をタップして向きや手足の角度を調整');
      return;
    }
    if(s.kind===2)slider(box,'跳ぶ高さ cm',1,180,1,()=>s.height,x=>s.height=x,true);
    const layout=node(box,'div','fbBase');
    const arc=node(layout,'div','fbArc');
    const graph=node(arc,'div','fbFan');
    const right=node(layout,'div','fbWeight');
    function fan(){
      const angle=s.spread*7.5;
      const line=(a,r)=>'M75 8 L'+(75+Math.sin(a*Math.PI/180)*r)+' '+(8+Math.cos(a*Math.PI/180)*r);
      graph.innerHTML='<svg viewBox="0 0 150 87">'+[-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6].map(v=>'<path d="'+line(v*7.5,75)+'" stroke="#545b78"/>').join('')+'<path d="'+line(-angle,75)+' '+line(angle,75)+'" stroke="#7af1dc" stroke-width="6" stroke-linecap="round"/></svg>';
    }
    fan();
    const caption=node(arc,'small','','脚の開き　'+Math.round(15*s.spread)+'°');
    gesture(graph,()=>({tap:true}),(g,x,y)=>{
      s.x=[0,0];s.z=[0,0];
      s.spread=clamp(Math.round(Math.abs(Math.atan2(x-g.r.width/2,Math.max(1,y-g.r.height*.09)))*24/Math.PI),0,6);
      caption.textContent='脚の開き　'+Math.round(15*s.spread)+'°';fan();p=body.build(s,initial,g.old.p);stage();
    },()=>draw());
    for(const [key,title,items] of [['shift','重心',['右','中央','左']],['front','前後',['後','中央','前']]]){
      const r=row(right);node(r,'span','',title);
      items.forEach((item,k)=>btn(r,item,()=>change(()=>{s[key]=k-1;if(s.offset)s.offset[key==='shift'?0:1]=0;}),Math.round(s[key])===k-1));
    }
    slider(right,s.kind===1?'深さ':'腰下げ',0,s.kind===1?100:35,1,()=>Math.round(s.drop),x=>s.drop=x);
    node(box,'small','','背景をなぞると視点回転　・　2本指で拡大・移動');
  }
  function feetPanel(box){
    if(s.kind>=3){node(box,'p','','床に寝ている間は体の一番低いところを接地します。');return;}
    const i=sideOf(j),r=row(box);
    for(const k of [0,1])btn(r,k?'左足':'右足',()=>{j=k?17:14;bothFeet=false;draw();},!bothFeet&&i===k);
    btn(r,'両足',()=>{bothFeet=true;draw();},bothFeet);
    const area=node(box,'div','fbFoot');
    const art=node(area,'div','fbSole');
    const mixed=bothFeet&&modes(s)[0]!==modes(s)[1];
    const selected=mixed?-1:s.feet[i];
    function contact(k){
      const which=bothFeet?[0,1]:[i];
      if(k!==5)return plant(which,k);
      change(()=>{
        for(const a of which){
          rememberSole(a);s.feet[a]=5;s.roll[a]=0;if(p.free)p.free[a]=false;
        }
      });
    }
    art.innerHTML='<svg viewBox="0 0 86 152"><path fill="#454b6b" d="M11 59 Q6 41 18 34 Q70 8 76 50 C81 70 56 82 68 115 Q78 148 44 150 Q18 149 20 117 Z"/>'+
      ['M22 125 Q18 94 63 108 Q79 145 44 146 Q24 146 22 125','M12 52 Q29 29 69 38 L72 65 Q31 79 14 66Z','M8 39 Q6 12 18 20 Q26 8 33 15 Q37 4 47 11 Q54 0 62 10 Q84 -4 78 30Z'].map((d,k)=>'<path data-contact="'+(k+2)+'" fill="'+(!mixed&&(modes(s)[i]===k+2||modes(s)[i]===1)?'#7af1dc':'#a5abc4')+'" d="'+d+'"/>').join('')+'</svg>';
    if(i)art.style.transform='scaleX(-1)';
    art.onclick=e=>contact(+(e.target.dataset.contact||1));
    const opts=node(area,'div','fbFeetOpts');
    contacts.forEach((name,k)=>btn(opts,name,()=>contact(k),k===selected));
    const mode=modes(s)[i];
    if(!mixed&&[2,3,4].includes(mode))slider(box,'傾き °',...({2:[-9,9],3:[-6,9],4:[-8,11]}[mode]),1,()=>s.roll[i],x=>{s.roll[i]=x;if(bothFeet)s.roll[1-i]=x;});
    else node(box,'small','',s.kind===2?'接地する足と位置を選ぶと着地します':'足裏をタップして接地　・　両足を浮かせるとジャンプ');
  }
  function check(parent,text,v,set){
    const label=node(parent,'label'),input=node(label,'input');input.type='checkbox';input.checked=v;
    label.append(text);input.onchange=()=>{set(input.checked);draw();};
  }
  function parts(box){
    const r=row(box),select=node(r,'select');select.setAttribute('aria-label','体のパーツ');
    names.forEach((name,k)=>select.add(new Option(name,k)));select.value=j;select.onchange=()=>choose(+select.value);
    if(j>=6)check(r,'左右対称',mirror,v=>mirror=v);
    else for(const on of [false,true])btn(r,on?'アイソレ':'追従',()=>{solo=on;draw();},solo===on);
    if(j>=6)btn(r,'反対側',()=>choose(opposite(j)));
    const a=start(j),mid=j>=6&&j===a+1;
    const lower=row(box);
    for(const k of j<6?[0,1,2,3,4,5]:[a,a+1,a+2])btn(lower,names[k],()=>choose(k),axis!=='hand'&&j===k);
    if(j>=6&&j<12)btn(lower,'手の形',()=>{j=a+2;axis='hand';draw();},axis==='hand');
    if(j>=12)btn(lower,'接地',()=>{j=a+2;bothFeet=mirror;page='接地';draw();});
    if(axis==='hand'){
      const list=node(box,'div','fbHands'),which=sideOf(j)?'l':'r';
      const h=hands(p[79]);
      labels.forEach((name,i)=>{
        const b=btn(list,'',()=>{remember(snap(),j);h[which]=i;if(mirror)h.l=h.r=i;p[79]=encode(h);draw();},h[which]===i);
        const canvas=node(b,'canvas');canvas.width=canvas.height=96;rig.handTile(canvas,which,i);node(b,'small','',name);
      });
      return;
    }
    const group=node(box,'div','fbAdjust'),dial=node(group,'div','fbDial'),options=node(group,'div','fbSides');
    const line=row(options);
    if(j<4)btn(line,'位置',()=>{axis='move';draw();},axis==='move');
    if(j>=6)btn(line,'方向',()=>{axis='direction';draw();},axis==='direction');
    btn(line,mid?'曲げ':j<6?'傾き':'角度',()=>{axis='angle';draw();},axis==='angle');
    btn(line,j===8||j===11?'前腕回旋':'ひねり',()=>{axis='twist';draw();},axis==='twist');
    if(j>=6&&axis==='direction')return directionDial(dial,options);
    if(j<4&&axis==='move'){
      node(options,'strong','',names[j]+'を移動');
      node(options,'small','','体をドラッグ、または左のパッドで微調整');
      node(options,'small','','奥行きは側面・真上から');
      btn(options,'まっすぐ',resetJoint);
      const grid=Array.from({length:11},(_,i)=>'<path d="M'+(10+i*12)+' 10v120 M10 '+(10+i*12)+'h120" stroke="'+(i===5?'#b2b9cf':'#454b68')+'"/>').join('');
      dial.innerHTML='<svg viewBox="0 0 140 140"><rect x="5" y="5" width="130" height="130" rx="9" fill="#1e243b"/>'+grid+'<circle cx="70" cy="70" r="7" fill="#7af1dc"/></svg>';
      const dot=dial.querySelector('circle');
      gesture(dial,()=>({tap:true,plane:rig.bodyPlane()}),(g,x,y)=>{
        const dx=clamp(Math.round((x/g.r.width-.5)*140/12),-5,5);
        const dy=clamp(Math.round((.5-y/g.r.height)*140/12),-5,5);
        dot.setAttribute('cx',70+12*dx);dot.setAttribute('cy',70-12*dy);
        const [right,up]=g.plane,step=body.length*.04;
        const d=right.clone().multiplyScalar(dx*step).addScaledVector(up,dy*step);
        s=structuredClone(g.old.s);
        p=dx||dy?body.move(g.old.p,s,j,d.toArray(),solo):copy(g.old.p);
        stage();
      },()=>{dot.setAttribute('cx',70);dot.setAttribute('cy',70);});
      return;
    }
    const absolute=j>=6&&j===a&&axis==='angle',bend=mid&&axis==='angle';
    const msg=node(options,'small','',absolute?'見ている面で方向を選択':bend?'上から時計回りに曲げる':'上を基準に左右に回す');
    const readout=node(options,'strong');
    const rollHand=axis==='twist'&&(j===8||j===11);
    const label=()=>axis==='twist'?'回旋 '+Math.round(body.jointAngles(p,rollHand?j-1:j)[2])+'°':bendLabel();
    readout.textContent=label();
    const ankle=j===14||j===17;
    const resets=row(options);
    btn(resets,'まっすぐ',resetJoint);
    if(ankle)btn(resets,'足先を伸ばす',stretchFoot);
    if(rollHand)btn(resets,'回旋を戻す',()=>{
      if(locks.includes(j-1))return;
      remember(snap(),j-1);
      for(const k of mirror?[j-1,opposite(j)-1]:[j-1]){
        if(!locks.includes(k))p=body.turn(p,s,k,rig.bodyPlane(),'twist',-body.jointAngles(p,k)[2],false);
      }
      draw();
    });
    const max=bend?6:absolute?8:axis==='twist'?3:j<6?2:3;
    function ring(n){
      const dots=Array.from({length:16},(_,i)=>{
        const x=70+55*Math.sin(i*Math.PI/8),y=70-55*Math.cos(i*Math.PI/8);
        const active=bend?i<=max:Math.min(i,16-i)<=max;
        return '<circle cx="'+x+'" cy="'+y+'" r="'+(i%2?3.6:i%4?5:7)+'" fill="'+(i===n?'#7af1dc':active?'#cdd2ed':'#464963')+'"/>';
      });
      dial.innerHTML='<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="55" fill="#1e243b" stroke="#62698f"/>'+dots.join('')+(n==null?'':'<path d="M70 70 V21" transform="rotate('+n*22.5+' 70 70)" stroke="#7af1dc" stroke-width="4"/>')+'<circle cx="70" cy="70" r="8" fill="#7af1dc"/></svg>';
    }
    ring();
    gesture(dial,()=>({tap:true}),(g,x,y)=>{
      const n=Math.round(Math.atan2(x-g.r.width/2,g.r.height/2-y)*8/Math.PI);
      const k=bend?clamp(n< -6?8:n,0,max):clamp(n,-max,max);
      const degrees=22.5*k;
      if(g.k===k)return;g.k=k;
      s=structuredClone(g.old.s);
      const moved=body.turn(g.old.p,s,j,rig.bodyPlane(),axis,degrees,solo);
      if(moved===g.old.p){msg.textContent='床・可動域の限界';return;}
      p=syncLimb(moved);
      if(ankle){
        s.ankle??=[null,null];
        for(const i of mirror?[0,1]:[sideOf(j)]){
          const n=4*(14+i*3);s.ankle[i]=p.slice(n,n+4);
        }
      }
      freeLeg();stage();
      ring((k+16)%16);readout.textContent=label();
    },()=>{});
  }
  function motionTools(){
    if(!motionBar)return;
    motionBar.replaceChildren();
    const [name,part]=sequence.target(page==='部位'?j:-1,mirror);
    if(sequence.duration){
      const b=btn(motionBar,sequence.durationLabel(until),()=>sequence.duration(until,end=>{
        undo.push(snap());redo.length=0;until=end;draw();
      }));
      b.className='fbLength';b.setAttribute('aria-label','ポーズの持続時間');
    }
    check(motionBar,'元の動きを残す',keep,v=>{
      remember(snap(),j);
      keep=v;
    });
    btn(motionBar,name+'をスナップ',()=>{
      const value=sequence.snap(p,part);
      if(!value)return;
      remember();keep=false;
      pasted=[...new Set([...pasted,...value.ids])];
      p=copy(value.p);
      if(value.ids.includes(18)){
        if(p[76]>.001){s.kind=2;s.height=p[76]*100;}
        else if(s.kind===2)s.kind=0;
      }
      for(const [i,k] of [14,17].entries())if(value.ids.includes(k)){
        if(s.nearest)s.nearest[i]=null;
        s.ankle??=[null,null];s.ankle[i]=p.slice(4*k,4*k+4);
      }
      draw();
    }).title='元の動きから今の時刻の姿勢を取得';
  }
  function draw(){
    if(dead)return;
    motionTools();
    refreshDial=null;cameraTools();dock.replaceChildren();const bar=row(dock);
    for(const label of ['姿勢','土台','接地','部位'])btn(bar,label,()=>{
      if(label==='接地'&&page!=='接地'){
        bothFeet=j<12||mirror;
        if(j<12)j=sideOf(j)?17:14;
      }
      if(label==='部位'&&j<4&&page!==label)axis='move';
      page=label;draw();
    },page===label);
    if(s.kind<3)btn(bar,'一発接地',quickLand).className='accent fbLand';
    if(sequence?.edge){
      const line=row(dock),tools=sequence.edge;
      line.classList.add('fbEdge');
      const take=op=>tools.take(op,p,value=>{
        remember();
        pasted=[...new Set([...pasted,...value.ids])];
        p=copy(value.p);
        if(value.base)s=structuredClone(value.base);
        if(p[76]>.001){s.kind=2;s.height=p[76]*100;}
        else if(s.kind===2)s.kind=0;
        s.toes=p.toes;
        draw();
      });
      btn(line,tools.same,()=>take('same'));
      btn(line,'コピー',()=>{tools.copy(copy(p),structuredClone(s));draw();});
      btn(line,'貼り付け',()=>take('paste')).disabled=!tools.ready();
      btn(line,'保存から',()=>take('saved'));
    }
    const box=node(dock,'div','fbPanel');
    if(page==='姿勢')stanceGrid(box,k=>change(()=>{s=defaults(k);j=0;axis='move';page='土台';preset(k>=3?3:0);},true));
    if(page==='土台')basePanel(box);
    if(page==='部位')parts(box);
    if(page==='接地')feetPanel(box);
    stage();
  }
  const observer=new ResizeObserver(()=>{if(!dead)mark();});observer.observe(view);
  draw();
  // A touch on the live figure starts the same gesture, with the original
  // finger/foot handle even though the timeline has just collapsed.
  if(touch){
    // Match the previous projection at the exact point being held. Switching
    // panels changes the viewport height and would otherwise move the hand.
    const point=(seg,k)=>seg.a[k]+touch.u*(seg.end[k]-seg.a[k]);
    const first=segments(rig)[touch.i];
    scale=clamp(first.a.unit/touch.a.unit,.65,3.6);stage();
    const now=segments(rig)[touch.i],rect=hit.getBoundingClientRect();
    orbit.panX=(point(now,'x')+rect.left-point(touch,'x')-touch.left)*now.a.unit;
    orbit.panY=(point(touch,'y')+touch.top-point(now,'y')-rect.top)*now.a.unit;
    stage();hit.onpointerdown(touch.event);
  }
  return ()=>{
    dead=true;observer.disconnect();
    motionBar?.remove();
    for(const el of [head,dock,hit,camera,note,arrow])el.remove();
    app.classList.remove('fbOpen');rig.frameBody(null);restore();
  };
}
export function stanceGrid(parent,fn){
  const grid=node(parent,'div','fbGrid');
  const limbs=['M40 21V42 M27 39L31 23H49L53 39 M33 64L36 42H44L47 64',
    'M40 32V47 M25 44L32 33H48L55 44 M26 64L22 47H58L54 64',
    'M40 15V34 M29 29L33 17H47L51 29 M35 52L37 34H43L45 52 M40 61V65',
    'M24 48H43L55 42L69 50 M26 48L38 58H50',
    'M24 49H69 M28 49L39 42H53 M13 38V34',
    'M24 48H69 M26 48L34 56H45 M13 52V55'];
  stances.forEach((name,i)=>{
    const b=btn(grid,'',()=>fn(i)),cx=i<3?40:14,cy=[12,23,8,48,46,46][i];
    b.innerHTML='<svg viewBox="0 0 80 70" fill="none"><path d="M6 '+(i<3?67:59)+'h68" stroke="#727b99" stroke-width="2"/><path d="'+limbs[i]+'" stroke="#83e6d9" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><circle cx="'+cx+'" cy="'+cy+'" r="7" fill="#ecf2ff"/><path stroke="#3c5167" stroke-width="3" stroke-linecap="round" d="M'+(cx-2)+' '+(cy+(i===4?-4:i===5?4:0))+'h4"/></svg><span>'+name+'</span>';
  });
}
