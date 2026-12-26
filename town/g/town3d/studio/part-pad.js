// Work in the performer's axes. Only the pelvis may translate in the skeleton.
const chains={8:[6,7],11:[9,10],14:[12,13],17:[15,16]};
const parents={1:[0],2:[1],3:[2,1],4:[3,2],5:[4,3],6:[3,2],9:[3,2],7:[6],10:[9],12:[0],15:[0],13:[12],16:[15]};
const rad=Math.PI/180;
export function adjustParts({T,bones,stage,solve,chainState},j,offset,angles,linked,fixed,locks){
  const v=()=>new T.Vector3(),q=()=>new T.Quaternion();
  const pos=i=>bones[i].getWorldPosition(v()),rot=i=>bones[i].getWorldQuaternion(q());
  const frame=stage.getWorldQuaternion(q()),inv=frame.clone().invert();
  const starts=bones.map((_,i)=>pos(i)),turns=bones.map((_,i)=>rot(i));
  const local=bones.map(b=>b.quaternion.clone());
  const put=(i,r)=>{
    if(!locks.includes(i))bones[i].quaternion.copy(bones[i].parent.getWorldQuaternion(q()).invert().multiply(r)).normalize();
  };
  const size=starts[12].distanceTo(starts[13])+starts[13].distanceTo(starts[14]);
  const step=size*([8,11,14,17].includes(j)?.085:j>=6?.042:.023);
  const goal=starts[j].clone().add(v().fromArray(offset).multiplyScalar(step).applyQuaternion(frame));
  const turn=frame.clone().multiply(q().setFromEuler(new T.Euler(angles[1]*rad,angles[0]*rad,angles[2]*rad,'YXZ'))).multiply(inv).multiply(turns[j]);
  const pins=new Set(fixed);
  if(!linked){
    if(j<=3)pins.add(5);
    if(j===0||j===1||j===12||j===15){pins.add(3);pins.add(14);pins.add(17);}
    if(j===6||j===7)pins.add(8);
    if(j===9||j===10)pins.add(11);
    if(j===13)pins.add(14);
    if(j===16)pins.add(17);
  }
  pins.delete(j);
  // Keep the original elbow/knee plane, including when an upstream joint moves.
  const states={};
  for(const n of [j,...pins])if(chains[n])states[n]=chainState(n);
  function reach(n,target){
    if(pos(n).distanceToSquared(target)<1e-12)return;
    if(n===0){
      if(!locks.includes(18))bones[0].position.copy(bones[0].parent.worldToLocal(target.clone()));
    }else if(states[n]&&!chains[n].some(k=>locks.includes(k)||fixed.has(k)||k===j)){
      const s=states[n];s.A=pos(chains[n][0]);solve(s,target.clone());
    }else{
      // Short CCD chain. Limit compensation at the trunk and clavicles.
      const links=chains[n]?[...chains[n]].reverse():parents[n]||[];
      for(let pass=0;pass<5;pass++){
        for(const k of links){
          if(locks.includes(k)||fixed.has(k)||k===j)continue;
          // An automatic end pin must not undo a dragged elbow or knee.
          if(!fixed.has(n)&&chains[n]?.[1]===j&&chains[n][0]===k)continue;
          const pivot=pos(k),a=pos(n).sub(pivot),b=target.clone().sub(pivot);
          if(a.lengthSq()<1e-10||b.lengthSq()<1e-10)continue;
          put(k,q().setFromUnitVectors(a.normalize(),b.normalize()).multiply(rot(k)));
          const limit=k<4?.48:k===4?.8:1.45;
          bones[k].quaternion.copy(local[k].clone().rotateTowards(bones[k].quaternion,limit));
        }
        if(pos(n).distanceToSquared(target)<1e-9)break;
      }
    }
  }
  if(!fixed.has(j)&&!locks.includes(j)){
    reach(j,goal);put(j,turn);
  }
  for(const n of [...pins].sort((a,b)=>a-b)){
    reach(n,starts[n]);put(n,turns[n]);
  }
  const missed=pos(j).distanceTo(goal)>step*.5||rot(j).angleTo(turn)>.02||
    [...pins].some(n=>pos(n).distanceTo(starts[n])>size*.015||rot(n).angleTo(turns[n])>.02);
  return {missed,step};
}

export function neckPad(pad,read,write){
  let ring=false;
  function move(e){
    if(!pad.hasPointerCapture(e.pointerId))return;
    const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    const limit=(x,m)=>Math.round(Math.max(-m,Math.min(m,x)));
    const a=read().slice();
    if(ring)a[2]=limit(Math.atan2(x,-y)/rad,40);
    else if(Math.hypot(x,y)<5)a.fill(0);
    else{a[0]=limit(x*1.65,55);a[1]=limit(y,32);}
    write(a);
  }
  pad.onpointerdown=e=>{
    const r=pad.getBoundingClientRect();
    ring=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)>r.width*.39;
    pad.setPointerCapture(e.pointerId);move(e);
  };
  pad.onpointermove=move;
}

const planes=[[0,1],[2,1],[0,2]];
const names=['正面','側面','上面','回旋','前後傾','左右傾','首パッド'];
export function partEditor(box,{initial,joints,fit,poses,start,locks,preview,save,cancel}){
  box.className='partPad';box.hidden=false;box.scrollTop=0;
  box.innerHTML=`
    <div class="partBar"><select aria-label="基本姿勢"></select><button>一手戻す</button><button>取消</button><button class="accent">決定</button></div>
    <div class="partMain">
      <div class="partFace">
        <svg viewBox="-6 -6 12 12" role="img" aria-label="位置と向きの操作パッド"></svg>
        <div id="pad" hidden><i></i></div>
      </div>
      <div class="partSide">
        <select aria-label="調整部位"></select>
        <div class="partPair"><button>位置</button><button>向き</button></div>
        <select aria-label="調整方向"></select>
        <div class="partPair"><button>連動</button><button>固定</button></div>
        <output aria-live="polite"></output>
        <button>基準に戻す</button>
      </div>
    </div>`;
  const [preset,part,mode]=box.querySelectorAll('select');
  const [undo,back,ok,position,rotation,link,pin,reset]=box.querySelectorAll('button');
  const svg=box.querySelector('svg'),pad=box.querySelector('#pad'),out=box.querySelector('output');
  preset.add(new Option('現在の姿勢',''));
  poses.forEach((p,i)=>preset.add(new Option(p.name,i)));
  joints.forEach((name,i)=>part.add(new Option(name,i)));
  const fixed=new Set(),history=[];
  let j=start,m=0,linked=false,base=initial,result=initial,offset=[0,0,0],angles=[0,0,0],dirty=false;
  part.value=j;
  const head=()=>j===4||j===5;
  const locked=()=>fixed.has(j)||locks.includes(j);
  const snapshot=()=>({base,offset:offset.slice(),angles:angles.slice(),j,m,linked,dirty,preset:preset.value,fixed:[...fixed]});
  function remember(){
    history.push(snapshot());if(history.length>50)history.shift();
  }
  function rebase(){
    base=result;offset=[0,0,0];angles=[0,0,0];
  }
  function choices(){
    mode.replaceChildren();
    names.forEach((name,i)=>{
      if((m<3)===(i<3)&&(i!==6||head()))mode.add(new Option(name,i));
    });
    mode.value=m;
  }
  let step,gridStride;
  const scale=()=>gridStride||Math.max(1,Math.ceil(Math.max(...offset.map(Math.abs))/5));
  function paint(){
    const state=preview(base,j,offset,angles,linked,fixed);
    result=state.p;step=state.step;
    position.classList.toggle('on',m<3);rotation.classList.toggle('on',m>=3);
    link.textContent=linked?'連動 ON':'連動 OFF';link.classList.toggle('on',linked);
    pin.classList.toggle('on',locked());pin.disabled=locks.includes(j);
    pin.textContent=locked()?'固定中':'固定';
    undo.disabled=!history.length;ok.disabled=!dirty;reset.disabled=locked();
    svg.style.display=m===6?'none':'block';pad.hidden=m!==6;pad.style.display=m===6?'grid':'none';
    let html='',label='';
    if(m<3){
      const [a,b]=planes[m],x=offset[a]/scale(),y=-offset[b]/scale();
      for(let k=-5;k<=5;k++)html+='<path d="M'+k+' -5v10M-5 '+k+'h10" stroke="'+(k?'#59617f':'#c2b4ff')+'" stroke-width=".055"/>';
      html+='<path d="M'+x+' -5v10M-5 '+y+'h10" stroke="#64efd8" stroke-width=".09"/><circle cx="'+x+'" cy="'+y+'" r=".35" fill="#64efd8"/>';
      label=['左右','上下','前後'].map((n,i)=>n+Number(offset[i].toFixed(1))).join(' ');
      const axis=[['左','右'],['下','上'],['後','前']];
      for(const [x,y,n] of [[-5.6,0,axis[a][0]],[5.6,0,axis[a][1]],[0,5.6,axis[b][0]],[0,-5.6,axis[b][1]]])
        html+='<text x="'+x+'" y="'+y+'" dy=".32em">'+n+'</text>';
    }else if(m!==6){
      const a=angles[m-3];
      html='<circle r="4.6" fill="none" stroke="#707798" stroke-width=".08"/>';
      for(let k=0;k<16;k++)html+='<circle transform="rotate('+k*22.5+')" cy="-4.6" r="'+(k%2?.21:k%4?.32:.49)+'" fill="'+(k?'#bac2de':'#c699ff')+'"/>';
      html+='<g transform="rotate('+a+')"><path d="M0 -1.6V-4.6" stroke="#65efda" stroke-width=".13"/><circle cy="-4.6" r=".52" fill="#65efda"/></g><text y=".32">'+a+'°</text>';
      label=names[m]+' '+a+'°';
    }else{
      pad.firstChild.style.transform='translate('+angles[0]*.58+'px,'+angles[1]*.9+'px)';
      label='横 '+angles[0]+'° 縦 '+angles[1]+'° 傾 '+angles[2]+'°';
    }
    svg.innerHTML=html;
    out.textContent=locked()?'固定中':label+(state.missed?' ／ 可動域の限界':'');
    out.classList.toggle('limited',state.missed);
  }
  function update(){
    dirty=true;paint();
  }
  function move(e){
    if(locked()||!svg.hasPointerCapture(e.pointerId))return;
    const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*12-6,y=6-(e.clientY-r.top)/r.height*12;
    if(m<3){
      const [a,b]=planes[m],snap=n=>Math.max(-5,Math.min(5,Math.round(n)));
      const stride=scale();offset[a]=snap(x)*stride;offset[b]=snap(y)*stride;
    }else angles[m-3]=Math.hypot(x,y)<1?0:Math.round(Math.atan2(x,y)/rad/22.5)*22.5;
    update();
  }
  svg.onpointerdown=e=>{if(!locked()){remember();gridStride=scale();svg.setPointerCapture(e.pointerId);move(e);}};
  svg.onpointermove=move;
  svg.onlostpointercapture=()=>{gridStride=null;paint();};
  pad.addEventListener('pointerdown',()=>{if(!locked())remember();},true);
  neckPad(pad,()=>angles,a=>{if(!locked()){angles=a;update();}});
  part.onchange=()=>{
    rebase();j=+part.value;if(m===6&&!head())m=3;choices();paint();
  };
  preset.onchange=()=>{
    const n=preset.value;
    remember();
    history.at(-1).preset=preset.dataset.last||'';
    preset.dataset.last=n;
    const source=n===''?initial:poses[+n].original().p;
    const p=result.slice();
    for(let i=0;i<18;i++)if(!fixed.has(i)&&!locks.includes(i))p.splice(i*4,4,...source.slice(i*4,i*4+4));
    if(!fixed.size&&!locks.length){
      if(n==='')p.splice(72,3,...initial.slice(72,75));
      else fit(p);
    }
    result=p;rebase();update();
  };
  mode.onchange=()=>{m=+mode.value;paint();};
  position.onclick=()=>{if(m>=3){m=0;choices();paint();}};
  rotation.onclick=()=>{if(m<3){m=head()?6:3;choices();paint();}};
  link.onclick=()=>{remember();linked=!linked;paint();};
  pin.onclick=()=>{remember();rebase();if(!fixed.delete(j))fixed.add(j);paint();};
  reset.onclick=()=>{remember();if(m<3)offset.fill(0);else angles.fill(0);update();};
  undo.onclick=()=>{
    const s=history.pop();
    ({base,offset,angles,j,m,linked,dirty}=s);
    fixed.clear();s.fixed.forEach(n=>fixed.add(n));
    part.value=j;preset.value=preset.dataset.last=s.preset;choices();paint();
  };
  back.onclick=cancel;ok.onclick=()=>save(result);
  choices();paint();
  // One undo entry per continuous gesture. Use the same preview and the same
  // draft as the grid, so changing the camera or cancelling never writes a key.
  return index=>{
    if(index!==j){part.value=index;part.onchange();}
    if(locked())return null;
    const start=snapshot(),unit=step;
    let started=false;
    return (delta,dx,dy)=>{
      if(!started){remember();started=true;}
      const limit=(n,max)=>Math.max(-max,Math.min(max,n));
      if(m<3){
        // Let hands and feet cross the full reachable area in one stroke.
        // Expand the grid to include the target instead of clipping at its edge.
        const range=chains[j]?24:[7,10,13,16].includes(j)?16:5;
        offset=delta.map((d,k)=>limit(start.offset[k]+d/unit,range));
      }else if(m===6){
        angles[0]=limit(Math.round(start.angles[0]+dx),55);
        angles[1]=limit(Math.round(start.angles[1]+dy),32);
      }else{
        const ticks=Math.round((m===4?dy:dx)/18);
        const a=start.angles[m-3]+ticks*22.5;
        angles[m-3]=a-360*Math.floor((a+180)/360);
      }
      update();
    };
  };
}
