import {clamp,round} from './animation.js';
import {end,snapTime} from './arrange.js';
import {center,limits,location} from './stage.js';

export function board(node,list,api){
  const scale=api.live?49:59;
  let secondsWidth=api.secondsWidth,playhead=0,pinch;
  const fingers=new Map();
  const tiles=[],starts=[];
  let width=0,selected=-1,drag,timer,auto;
  const rail=document.createElement('div');
  rail.className='rail';
  const railAt=time=>{
    const k=list.findIndex(p=>end(p)>time),i=k<0?list.length-1:k,p=list[i];
    return starts[i]+tiles[i].w*clamp((time-p.at)/p.length,0,1);
  };
  list.forEach((p,i)=>{
    const dom=document.createElement('div'),w=Math.max(80,Math.min(250,Math.round(p.length*scale)));
    dom.className='tile '+(p.gap?'empty':p.base?'initial':p.preset!=null?'assigned':'manual');
    dom.dataset.i=i;
    dom.innerHTML='<small></small><strong></strong><i data-edge="left"></i><i data-edge="right"></i>';
    dom.querySelector('strong').textContent=p.label||'区間';
    dom.querySelector('small').textContent=api.live?p.at.toFixed(2)+'s':p.length.toFixed(2)+'秒';
    dom.style.width=w+'px';
    if(!i&&!api.live)dom.querySelector('[data-edge=left]').remove();
    if(!api.live&&i===list.length-1)dom.querySelector('[data-edge=right]').remove();
    starts.push(width);width+=w;
    tiles.push({dom,w});rail.append(dom);
  });
  rail.style.width=width+'px';
  const cursor=document.createElement('b');rail.append(cursor);node.replaceChildren(rail);
  function resizeRail(pps){
    secondsWidth=pps;
    width=0;
    tiles.forEach(({dom},i)=>{
      const w=pps*list[i].length;
      starts[i]=width;width+=w;tiles[i].w=w;
      dom.style.width=w+'px';
      dom.style.minWidth='0';
      dom.style.paddingInline=Math.max(0,Math.min(10,(w-2)/3))+'px';
      dom.style.borderInlineWidth=w<3?'0':'1px';
    });
    rail.style.width=width+'px';
    cursor.style.left=railAt(playhead)+'px';
  }
  if(secondsWidth&&list.length)resizeRail(secondsWidth);
  const show=(t,scroll=true)=>{
    playhead=t;
    if(!list.length||drag||pinch)return;
    let i=list.findIndex(p=>t<end(p));if(i<0)i=list.length-1;
    if(i!==selected){
      tiles[selected]?.dom.classList.remove('chosen');selected=i;
      tiles[i].dom.classList.add('chosen');
    }
    const x=railAt(t);cursor.style.left=x+'px';
    if(scroll&&(x<node.scrollLeft+1||x>node.scrollLeft+node.clientWidth-5))node.scrollLeft=x-node.clientWidth*.33;
  };
  const hit=x=>{
    const u=clamp(x-rail.getBoundingClientRect().left,0,width);
    let i=starts.findLastIndex(v=>v<=u);i=Math.max(i,0);
    const fraction=(u-starts[i])/tiles[i].w;
    return {i,fraction,time:round(list[i].at+fraction*list[i].length)};
  };
  const clear=()=>{
    clearTimeout(timer);cancelAnimationFrame(auto);
    rail.querySelectorAll('.over,.before,.after').forEach(el=>el.classList.remove('over','before','after'));
    if(drag){tiles[drag.i].dom.classList.remove('lift');drag.ghost?.remove();}
    drag=null;
  };
  function update(){
    const d=drag,{i,fraction,time}=hit(d.x);
    const el=tiles[i].dom;
    rail.querySelectorAll('.over,.before,.after').forEach(n=>n.classList.remove('over','before','after'));
    const rect=node.getBoundingClientRect();
    if(d.edge){
      const at=api.snap?snapTime(api.edges,time):time;
      const p=list[d.i];
      d.at=round(d.side==='left'?clamp(at,0,end(p)-.08):clamp(at,p.at+.08,end(list.at(-1))));
      cursor.style.left=railAt(d.at)+'px';
      d.ghost.textContent=d.at.toFixed(2)+'秒';
    }else{
      const swap=fraction>.24&&fraction<.76;
      d.swap=swap;d.to=swap?i:i+(fraction>.5?1:0);
      el.classList.add(swap?'over':fraction>.5?'after':'before');
      d.ghost.textContent=swap?'交換 ・ '+list[i].label:'ここに移動';
    }
    d.ghost.style.left=clamp(d.x-66,5,innerWidth-143)+'px';
    d.ghost.style.top=Math.max(5,rect.top-42)+'px';
  }
  function scroll(){
    if(!drag?.moved||!node.isConnected){clear();return;}
    const r=node.getBoundingClientRect();
    const speed=drag.x<r.left+20?-6:drag.x>r.right-20?6:0;
    if(speed){node.scrollLeft+=speed;update();}
    auto=requestAnimationFrame(scroll);
  }
  const pair=()=>{
    const [x,y]=fingers.values();
    return {x:(x+y)/2,gap:Math.max(12,Math.abs(x-y))};
  };
  node.style.touchAction='none';
  node.onpointerdown=e=>{
    if(e.button||!list.length||api.locked())return;
    const tile=e.target.closest('.tile');
    e.preventDefault();api.pause();node.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e.clientX);
    if(fingers.size===2){
      clear();
      const {x,gap}=pair(),anchor=hit(x);
      pinch={gap,at:anchor.time,scale:secondsWidth||width/end(list.at(-1))};
      return;
    }
    if(!tile||fingers.size!==1||pinch)return;
    const i=+tile.dataset.i,side=e.target.dataset.edge;
    drag={i,x:e.clientX,initial:e.clientX,y:e.clientY,id:e.pointerId,edge:!!side,side,left:node.scrollLeft};
    timer=setTimeout(()=>{if(drag&&!drag.moved){
      drag.held=true;tile.classList.add('lift');
    }},370);
  };
  node.onpointermove=e=>{
    if(!fingers.has(e.pointerId))return;
    fingers.set(e.pointerId,e.clientX);
    if(pinch){
      if(fingers.size!==2)return;
      const {x,gap}=pair(),w=node.clientWidth;
      const pps=clamp(pinch.scale*gap/pinch.gap,w/end(list.at(-1)),w/.1);
      resizeRail(pps);
      node.scrollLeft=railAt(pinch.at)-(x-node.getBoundingClientRect().left);
      api.scale?.(pps,pinch.at,(x-node.getBoundingClientRect().left)/w);
      return;
    }
    if(!drag||drag.id!==e.pointerId)return;
    drag.x=e.clientX;
    if(!drag.moved&&Math.abs(drag.x-drag.initial)<6)return;
    if(!drag.held&&!drag.edge){
      drag.moved=true;clearTimeout(timer);
      node.scrollLeft=drag.left+drag.initial-drag.x;return;
    }
    if(!drag.moved){
      clearTimeout(timer);drag.moved=true;
      const ghost=document.createElement('div');ghost.className='dragLabel';
      drag.ghost=ghost;node.getRootNode().getElementById('app').append(ghost);
      tiles[drag.i].dom.classList.add('lift');scroll();
    }
    update();
  };
  node.onpointerup=e=>{
    if(!fingers.delete(e.pointerId))return;
    if(pinch){if(!fingers.size)pinch=null;return;}
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;
    clear();
    if(!d.moved){if(d.held)api.menu(d.i);else api.select(d.i);}
    else if(!d.held&&!d.edge)return;
    else if(Math.abs(e.clientY-d.y)>108)api.cancel();
    else if(d.edge)api.resize(d.i,d.side,d.at);
    else api.move(d.i,d.to,d.swap);
  };
  node.onlostpointercapture=node.onpointercancel=e=>{
    if(!fingers.delete(e.pointerId))return;
    if(!fingers.size)pinch=null;
    if(drag){clear();api.cancel();}
  };
  return {show,clear};
}

export function mapView(root,route,time,existing){
  const $=s=>root.querySelector(s),map=$('#floorPlan'),arrow=$('#direction'),pos=$('#destination');
  let cue={...center,...location(route,time),mode:'dance',duration:1,at:time,...existing};
  const x=v=>(.5+v/7)*100+'%',z=v=>(.5+(v+.2)/3.6)*100+'%';
  const before=route.filter(p=>p.at<time).at(-1)||center;
  const max=round(time-before.at);
  $('#travel').value=cue.mode;
  $('#travelTime').max=max;
  $('#travelTime').value=round(Math.min(cue.duration,max));
  $('#travelTime').disabled=$('#travel').disabled=!max;
  function refresh(){
    cue.yaw=Math.round(cue.yaw);cue.x=round(cue.x);cue.z=round(cue.z);
    pos.style.left=x(cue.x);pos.style.top=z(cue.z);
    pos.style.transform=arrow.style.transform='rotate('+(-cue.yaw)+'deg)';
    $('#xyText').textContent=(cue.x===0?'中央':(cue.x>0?'右 ':'左 ')+Math.abs(cue.x).toFixed(2)+'m')+' ／ '+(cue.z===0?'基準線':(cue.z>0?'前 ':'奥 ')+Math.abs(cue.z).toFixed(2)+'m');
    $('#yawText').textContent=cue.yaw+'°';
    const line=$('#pathLine');
    line.setAttribute('x1',x(before.x));line.setAttribute('y1',z(before.z));
    line.setAttribute('x2',x(cue.x));line.setAttribute('y2',z(cue.z));
    $('#previous').style.left=x(before.x);$('#previous').style.top=z(before.z);
    const duration=+$('#travelTime').value;
    $('#travelNote').textContent=max===0?'曲の開始位置':(time-duration).toFixed(2)+'秒から '+duration.toFixed(2)+'秒で到着';
  }
  function touch(el,fn){
    const move=e=>{
      const r=el.getBoundingClientRect();
      fn((e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5);refresh();
    };
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);move(e);};
    el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))move(e);};
  }
  touch(map,(u,v)=>{cue.x=clamp(u*7,-limits.x,limits.x);cue.z=clamp(v*3.6-.2,limits.minZ,limits.maxZ);});
  touch($('#compass'),(u,v)=>{if(Math.hypot(u,v)>.05)cue.yaw=Math.atan2(u,v)*180/Math.PI;});
  root.querySelectorAll('[data-face]').forEach(el=>el.onclick=()=>{cue.yaw=+el.dataset.face;refresh();});
  $('#toCenter').onclick=()=>{cue={...cue,x:0,z:0,yaw:0};refresh();};
  $('#travelTime').oninput=refresh;refresh();
  return ()=>{
    const duration=round(clamp(Number($('#travelTime').value),0,max));
    if(max>0&&duration<Math.min(max,.05))throw Error('移動時間を指定してください');
    return {at:time,x:cue.x,z:cue.z,yaw:cue.yaw,duration,mode:$('#travel').value};
  };
}
