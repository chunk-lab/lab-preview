// The viewport is in song seconds. Only horizontal coordinates affect the time scale.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function scaleView(view,duration,from,to,ratio){
  const span=clamp(view.span/ratio,Math.min(.1,duration),duration);
  return {span,a:clamp(view.a+from*view.span-to*span,0,duration-span)};
}
// Keep simultaneous edits individually grabbable. Only the buttons move,
// the tick and the time used for dragging stay at the true position.
export function placeKnots(row,width){
  const knots=row.slice().sort((a,b)=>a.x-b.x);
  const groups=[];
  function group(first,last,sum){
    const n=last-first+1;
    // Limit the spread of a tight cluster in the full-song overview.
    const span=Math.min(34*(n-1),knots[last].x-knots[first].x+68,width-32);
    const left=clamp(sum/n-span/2,16,width-16-span);
    return {first,last,sum,left,right:left+span,gap:span/Math.max(1,n-1)};
  }
  for(let i=0;i<knots.length;i++){
    let g=group(i,i,knots[i].x);
    while(groups.length&&groups.at(-1).right+34>g.left){
      const prev=groups.pop();
      g=group(prev.first,i,prev.sum+g.sum);
    }
    groups.push(g);
  }
  for(const g of groups)for(let i=g.first;i<=g.last;i++){
    knots[i]={...knots[i],left:g.left+(i-g.first)*g.gap};
  }
  return knots;
}
export function bindTimeline(el,api){
  let drag,pinch,lastTap,pending,raf=0;
  const fingers=new Map();
  const view=()=>({a:+el.dataset.a,span:+el.dataset.span});
  const frame=()=>{
    raf=0;
    if(pending){api.viewport(pending);pending=null;}
  };
  const queue=v=>{
    pending=v;
    if(!raf)raf=requestAnimationFrame(frame);
  };
  const flush=()=>{if(raf)cancelAnimationFrame(raf);frame();};
  const pair=()=>{
    const [x,y]=fingers.values(),r=el.getBoundingClientRect();
    return {mid:((x+y)/2-r.left)/r.width,gap:Math.max(12,Math.abs(x-y))};
  };
  // A tap can replace its target before touchend. Block the synthetic click
  // before a newly exposed control can receive it.
  el.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  el.onpointerdown=e=>{
    if(e.button||!api.ready()||fingers.has(e.pointerId))return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e.clientX);
    if(fingers.size===2){
      flush();
      if(drag?.handle&&drag.moved)api.cancel();
      drag=lastTap=null;
      pinch={...pair(),view:view()};
      return;
    }
    if(fingers.size!==1)return;
    api.stop();
    const handle=e.target.closest('[data-point]'),r=el.getBoundingClientRect();
    const y=e.clientY-r.top,v=view(),f=clamp((e.clientX-r.left)/r.width,0,1);
    drag={time:e.timeStamp,id:e.pointerId,x:e.clientX,y:e.clientY,handle,view:v,width:r.width,
      ruler:y<17,step:el.classList.contains('paired')&&y>=54,at:v.a+f*v.span};
    const iso=el.querySelector('.isoScroll');
    if(iso&&iso.scrollHeight>iso.clientHeight){drag.scroller=iso;drag.initialTop=iso.scrollTop;}
    if(handle){
      drag.point={...handle.dataset};drag.at=+handle.dataset.at;
      const box=handle.getBoundingClientRect();
      drag.center=box.left+box.width/2-r.left;
    }
  };
  el.onpointermove=e=>{
    if(!fingers.has(e.pointerId))return;
    fingers.set(e.pointerId,e.clientX);
    if(pinch){
      if(fingers.size!==2)return;
      const p=pair();
      queue(scaleView(pinch.view,api.duration(),pinch.mid,p.mid,p.gap/pinch.gap));
      return;
    }
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
    if(!d.moved&&d.scroller)d.vertical=Math.abs(e.clientY-d.y)>Math.abs(e.clientX-d.x);
    d.moved=true;lastTap=null;
    if(d.vertical){d.scroller.scrollTop=d.initialTop+d.y-e.clientY;return;}
    const dx=(e.clientX-d.x)/d.width;
    if(d.handle&&d.point.point!=='clip'&&!d.point.point.startsWith('base')){
      d.to=api.target(d.point,d.at+dx*d.view.span,d.view.span/d.width);
      const offset=(d.to-d.at)*d.width/d.view.span;
      if(d.handle.matches('span'))d.handle.style.transform='translateX('+offset+'px)';
      else d.handle.style.left=clamp(d.center+offset,16,d.width-16)+'px';
      d.handle.classList.add('moving');
      api.preview(d.to,d.point);
    }else if(!d.ruler&&d.view.span<api.duration()){
      queue(scaleView(d.view,api.duration(),0,dx,1));
    }else api.scrub(clamp(d.at+dx*d.view.span,0,api.duration()));
  };
  function end(e){
    if(!fingers.delete(e.pointerId))return;
    if(pinch){
      flush();
      if(fingers.size===2)pinch={...pair(),view:view()};
      if(!fingers.size)pinch=null;
      return;
    }
    const d=drag;drag=null;
    if(!d)return;
    flush();
    if(e.type!=='pointerup')return api.cancel();
    if(d.vertical)return;
    if(d.moved){
      if(d.to!=null&&d.to!==d.at)return api.move(d.point,d.to);
      if(d.handle)return api.cancel();
      return;
    }
    if(d.handle){lastTap=null;return api.open(d.point,e.timeStamp-d.time>460);}
    if(lastTap&&e.timeStamp-lastTap.at<320&&Math.hypot(d.x-lastTap.x,d.y-lastTap.y)<20){
      lastTap=null;
      return api.viewport({a:0,span:api.duration()});
    }
    lastTap={at:e.timeStamp,x:d.x,y:d.y};
    api.scrub(d.at);
    if(d.step)api.stepAt(d.at);
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=end;
}
