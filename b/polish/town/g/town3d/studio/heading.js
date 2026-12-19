import {motionClock} from './pace.js';
const rad=Math.PI/180;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function landingYaw(regions,t,base){
  let latest=null,after=Infinity;
  function visit(list){
    for(const v of list||[]){
      if(v.at>t)continue;
      if(v.children){visit(v.children);continue;}
      if(v.jump&&v.landing!=null&&v.ids?.includes(18)&&(!latest||latest.at<=v.at))latest=v;
    }
  }
  visit(regions);
  if(!latest)return base;
  const s=latest;
  function takeover(list){
    for(const v of list||[]){
      if(v.children)takeover(v.children);
      else if(v.at>s.at&&v.ids?.includes(18)&&v.type!=='iso')after=Math.min(after,v.at);
    }
  }
  takeover(regions);
  if(t>=after+.28)return base;
  const clock=motionClock(s,t-s.at);
  const from=(s.ends?.entry?.yaw??s.takeoff??(s.jump.entry?.p[78]||0)/rad)*rad;
  const target=s.landing*rad;
  const sign=s.spinSign||0;
  let turn=wrap(target-from);
  if(sign&&sign*turn<-.00001)turn+=sign*2*Math.PI;
  const extra=(s.spins||0)*Math.PI*2*(sign||Math.sign(turn)||1);
  const u=Math.max(0,Math.min(1,(clock.unit-.1)/.8));
  const angle=clock.turns?target+extra*u*u*(3-2*u):from+(turn+extra)*u*u*(3-2*u);
  const fade=Math.max(0,Math.min(1,(t-after)/.28));
  return angle+wrap(base-angle)*fade*fade*(3-2*fade);
}
const arrows=['↓','↘','→','↗','↑','↖','←','↙'];
export function compass(deg){
  return '<div class="bearing" role="group" aria-label="方向・下が客席">'+arrows.map((a,i)=>{
    const d=i*45;
    return '<button type="button" aria-label="方向 '+a+'" data-bearing="'+d+'" class="'+(deg!=null&&Math.abs(wrap((deg-d)*rad))<.001?'on':'')+'" style="left:'+(50+37*Math.sin(d*rad))+'%;top:'+(50+37*Math.cos(d*rad))+'%">'+'<span style="display:block;transform:rotate('+(-d)+'deg)">↓</span></button>';
  }).join('')+'<i style="transform:rotate('+(-(deg||0))+'deg)">'+(deg==null?'·':'↓')+'</i></div>';
}
export function bindCompass(box,change){
  const el=box.querySelector('.bearing');
  if(!el)return;
  const point=e=>{
    const r=el.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    if(Math.hypot(x,y)<12)return;
    const d=(Math.round(Math.atan2(x,y)/rad)+360)%360;
    el.querySelector('i').style.transform='rotate('+(-d)+'deg)';change(d,false);
  };
  let drag=false,start;
  el.onpointerdown=e=>{start=[e.clientX,e.clientY];drag=false;el.setPointerCapture(e.pointerId);};
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId)&&(drag||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)){drag=true;point(e);}};
  el.onpointerup=e=>{
    if(drag){point(e);change(null,true);return;}
    const r=el.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    if(Math.hypot(x,y)>12)change((Math.round(Math.atan2(x,y)/rad/45)*45+360)%360,true);
  };
  el.onclick=e=>{if(!e.detail&&e.target.closest("button")?.dataset.bearing!=null)change(+e.target.closest("button").dataset.bearing,true);};
}
