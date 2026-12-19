import {travelWindow} from './ends.js';
// Stage units are in the same coordinate system as stage.js.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const tau=Math.PI*2,rad=Math.PI/180;
const ease=u=>u*u*(3-2*u);
export const routes=[
 ['circle','一周','○'],['line','直線','↗'],['right','右に走る','→'],['left','左に走る','←'],
 ['center','センターに戻る','◎'],['point','指定位置','⌖'],['arc','半円','◠'],['ellipse','楕円','⬭'],
 ['eight','８の字','∞'],['zig','ジグザグ','↯'],['side','左右往復','↔'],['back','進んで戻る','↕'],
 ['turn','その場で回転','↻'],['draw','自由に描く','✎']
];
export function travel(kind,at,remaining){
  const run=['left','right'].includes(kind);
  return {type:'travel',name:routes.find(r=>r[0]===kind)[1],kind,at,length:Math.min(remaining,run?1.5:kind==='center'?2:3),
    ids:[18],dx:kind==='left'?-1.3:kind==='back'?0:kind==='zig'?1.75:1.3,dz:['back','zig','line'].includes(kind)?.7:0,
    radius:.45,depth:.3,count:1,turn:360,yaw:0,face:kind==='turn'?'spin':'path',frontLock:false,pace:'ease',hold:0,
    gait:run?'run':'dance',basis:kind==='point'?'stage':'relative',points:[[0,0],[.45,.45],[1,0]],enter:.15,leave:.15};
}
const lerp=(a,b,u)=>a+(b-a)*u;
export function offset(v,u){
  u=clamp(u,0,1);
  const a=tau*u*v.count,side=v.reverse?-1:1,r=v.radius;
  switch(v.kind){
    case 'circle':case 'ellipse':case 'arc':{
      const angle=v.kind==='arc'?Math.PI*u:a;
      return [side*r*Math.sin(angle),(v.kind==='ellipse'?v.depth:r)*(Math.cos(angle)-1)];
    }
    case 'eight':return [side*r*Math.sin(a),v.depth*Math.sin(2*a)];
    case 'side':return [side*r*Math.sin(a),0];
    case 'back':return [v.dx*(1-Math.cos(a))/2,v.dz*(1-Math.cos(a))/2];
    case 'zig':return [v.dx*u,v.dz*u+side*r*2*Math.asin(Math.sin(a))/Math.PI];
    case 'turn':return [0,0];
    case 'draw':{
      const x=u*(v.points.length-1),i=Math.min(v.points.length-2,Math.floor(x));
      return v.points[i].map((a,j)=>lerp(a,v.points[i+1][j],x-i));
    }
    default:return [v.dx*u,v.dz*u];
  }
}
export function pathPoint(v,start,time){
  const {delay,duration:len,arrival}=travelWindow(v);
  const elapsed=time;time=Math.max(0,time-delay);
  const f=clamp(time/len,0,1);
  const u=v.pace==='ease'?ease(f):v.pace==='in'?f*f:v.pace==='out'?1-(1-f)**2:f;
  const theta=v.basis==='stage'?0:start.yaw*rad;
  function point(x){
    if(v.kind==='center')return [start.x*(1-x),start.z*(1-x)];
    if(v.kind==='point')return [lerp(start.x,v.dx,x),lerp(start.z,v.dz,x)];
    const [dx,dz]=offset(v,x);
    return [start.x+dx*Math.cos(theta)+dz*Math.sin(theta),start.z+dz*Math.cos(theta)-dx*Math.sin(theta)];
  }
  const [x,z]=point(u),[ax,az]=point(Math.max(0,u-.001)),[bx,bz]=point(Math.min(1,u+.001));
  let yaw=start.yaw;
  const delta=(from,to)=>Math.atan2(Math.sin((to-from)*rad),Math.cos((to-from)*rad))/rad;
  const lock=!!v.frontLock;
  const directed=v.frontLock!=null||v.headings?.length||v.ends?.entry?.yaw!=null||v.ends?.exit?.yaw!=null;
  const blend=(a,b,r)=>a+delta(a,b)*ease(clamp(r,0,1));
  const facing=(face,angle)=>{
    if(face==='front')return 0;
    if(face==='spin')return start.yaw+v.turn*u;
    if(face==='fixed')return angle;
    if(face==='inward'||face==='outward'){
      const [cx,cz]=['circle','ellipse','arc'].includes(v.kind)?
        [start.x-(v.kind==='ellipse'?v.depth:v.radius)*Math.sin(theta),start.z-(v.kind==='ellipse'?v.depth:v.radius)*Math.cos(theta)]:[0,0];
      return Math.atan2(cx-x,cz-z)/rad+(face==='outward'?180:0);
    }
    if(face==='path'||face==='backward'){
      const tangent=r=>{
        const a=point(Math.max(0,r-.001)),b=point(Math.min(1,r+.001));
        return Math.hypot(b[0]-a[0],b[1]-a[1])<1e-8?start.yaw:Math.atan2(b[0]-a[0],b[1]-a[1])/rad;
      };
      const width=Math.min(.09,.13/len,.13/(v.count||1));
      let heading=tangent(u);
      if(['side','back','zig','draw'].includes(v.kind)){
        let unwrapped=tangent(Math.max(0,u-width)),sum=unwrapped;
        for(let i=1;i<=12;i++){
          unwrapped+=delta(unwrapped,tangent(clamp(u-width+i*width/6,0,1)));
          sum+=unwrapped;
        }
        heading=sum/13;
      }
      return heading+(face==='backward'?180:0);
    }
    return start.yaw;
  };
  if(directed){
    const desired=facing(lock?'front':v.face,v.yaw);
    yaw=v.face==='spin'&&!lock?desired:blend(start.yaw,desired,time/Math.min(len,Math.max(.12,v.enter||0,Math.abs(delta(start.yaw,desired))/400)));
    for(const key of v.headings||[]){
      if(key.f>f)break;
      const when=key.f*len;
      yaw=blend(yaw,facing(key.face,key.yaw), (time-when)/Math.max(.01,Math.min(.36,len-when)));
    }
  }else{
  if(v.kind==='turn')yaw+=v.turn*u;
  else if(v.face==='path'&&Math.hypot(ax-bx,az-bz)>1e-8)yaw=Math.atan2(bx-ax,bz-az)/rad;
  else if(v.face==='fixed'||v.face==='front')yaw=lerp(start.yaw,v.face==='front'?0:v.yaw,u);
  if(v.face==='path'&&v.enter>0&&time<v.enter){
    const angle=(yaw-start.yaw)*rad;
    yaw=start.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))/rad*ease(time/v.enter);
  }
  }
  const first=v.ends?.entry,last=v.ends?.exit;
  if(first?.yaw!=null)yaw=blend(first.yaw,yaw,time/Math.max(.001,first.fade??.24));
  if(last?.yaw!=null){
    const span=Math.max(.001,Math.min(last.fade??.24,last.after?(v.period||v.length)-arrival:len));
    const u=clamp((elapsed-arrival+(last.after?0:span))/span,0,1);
    yaw+=delta(yaw,last.yaw)*(last.style==='sharp'?u:ease(u));
  }
  const edge=Math.min(1,v.enter?time/v.enter:1,v.leave?(len-time)/v.leave:1);
  return {directed:!!directed,center:v.kind==='center'?ease(f):0,x:clamp(x,-2.65,2.65),z:clamp(z,-1.05,.95),yaw,walk:0,weight:f>=1?0:v.style==='sharp'?clamp(edge,0,1):ease(clamp(edge,0,1)),
    gait:v.gait,stride:(time*(v.gait==='run'?1.65:1.1))%1};
}
export function travelList(regions,out=[]){
  for(const v of regions||[]){
    if(v.children)travelList(v.children,out);
    else if(v.type==='travel')out.push(v);
  }
  return out;
}
export function travelAt(regions,t,base){
  const list=travelList(regions).filter(v=>v.at<=t).sort((a,b)=>a.at-b.at);
  let p=null;
  for(const [i,v] of list.entries()){
    const start=p||base(v.at);
    const dt=Math.min(t,list[i+1]?.at??t,v.at+v.length)-v.at;
    const point=pathPoint(v,start,dt+(v.offset||0));
    if(v.offset){
      const zero=pathPoint(v,start,v.offset);
      point.x+=start.x-zero.x;point.z+=start.z-zero.z;point.yaw+=start.yaw-zero.yaw;
    }
    if(dt>=v.length)point.weight=0;
    point.at=v.at;
    if(point.directed)point.facingWeight=1-ease(clamp((t-v.at-v.length)/.35,0,1));
    if(point.center)point.center*=1-ease(clamp((t-v.at-v.length)/.35,0,1));
    p=point;
  }
  return p;
}
