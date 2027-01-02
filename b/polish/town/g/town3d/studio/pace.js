// Wall-clock span and source-motion period are independent.
const round=n=>Math.round(n*1000)/1000;
const single=new Set([13,14,15,16,22,23,27,28,29,32,33,34,40]);
export const paced=v=>v?.type==='step'||v?.type==='motion';
export const loops=v=>v.repeatMotion??(!single.has(v.step??v.item?.step)&&(!v.jump||(v.step??v.item?.step)===21));
export const multiplier=v=>v.speed??(v.originalPeriod&&v.period?v.originalPeriod/v.period:1);
// Flight uses h = g t²/8. The surrounding 20% is takeoff and landing.
export const jumpSeconds=cm=>round(Math.sqrt(8*Math.max(1,cm)/981)/.8);
export function cycleSeconds(v){
  const half=v.item?.beats===1&&[3,25].includes(v.item.step);
  const normal=half?v.item.duration*2:v.jump?jumpSeconds(v.jump.cm):v.item?.duration||v.originalPeriod||v.period||v.length;
  return Math.max(.001,round(normal/multiplier(v)));
}
export function motionClock(v,elapsed){
  const period=cycleSeconds(v),begin=v.ends?.entry?.hold||0,finish=v.ends?.exit?.hold||0;
  const peak=v.jump?v.ends?.peak?.hold||0:0,span=period+peak;
  const time=Math.max(0,Math.min(elapsed,v.length-finish)-begin+(v.offset||0));
  const repeat=loops(v),cycles=Math.floor(time/span+1e-9);
  const count=v.jump?Math.max(1,Math.floor((v.length-begin-finish+(v.offset||0)+.0001)/span)):Infinity;
  const ended=(!repeat&&cycles>=1)||cycles>=count;
  const local=time-span*cycles;
  const unit=ended?1:Math.max(0,(local-Math.min(peak,Math.max(0,local-period/2)))/period);
  return {unit,period,progress:v.reverse?1-unit:unit,turns:repeat?Math.min(cycles,Math.max(0,count-1)):0};
}
export function minimumSpan(v){
  if(v.children)return Math.max(.001,...v.children.map(x=>minimumSpan(x)*v.length/Math.max(.001,x.length)));
  const holds=(v.ends?.entry?.hold||0)+(v.ends?.exit?.hold||0);
  if(v.jump&&paced(v)&&!v.offset&&!v.separated)return round(holds+cycleSeconds(v)+(v.ends?.peak?.hold||0));
  return round(holds+.001);
}
export function checkSpan(v){
  const min=Math.ceil(minimumSpan(v)*1000-1e-6)/1000;
  if(v.length+.00001<min)throw Error((v.jump?'着地まで':'静止を含めて')+'最低 '+min+'秒必要です。持続時間か倍率を調整してください');
}
// Heuristics for eased, shortest-arc transfers, in seconds. Do not count wraps as full turns.
export function transfer(a,b,ids,sharp=false){
  if(!a||!b)return .16;
  let seconds=.1;
  for(const j of ids){
    if(j>=18)continue;
    const i=4*j;
    let d=0,aa=0,bb=0;
    for(let k=i;k<i+4;k++){d+=a[k]*b[k];aa+=a[k]*a[k];bb+=b[k]*b[k];}
    if(!aa||!bb)continue;
    const arc=2*Math.acos(Math.min(1,Math.abs(d)/Math.sqrt(aa*bb)));
    const rate=j<4?3.6:j<6?4.2:j<12?6:4.6;
    seconds=Math.max(seconds,1.5*arc/rate);
  }
  if(ids.includes(18)){
    const dy=b[78]-a[78];
    seconds=Math.max(seconds,Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)))*.36,
      Math.abs(b[76]-a[76])*.78,Math.abs(b[74]-a[74])*1.6);
  }
  return round(Math.min(1.6,seconds*(sharp?.84:1)));
}
