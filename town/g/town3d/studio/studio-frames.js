// Key times are fractions of their layer. Resizing a step preserves its phrasing.
export const tick=x=>Math.round(Math.max(0,Math.min(1,x))*1e6)/1e6;
export const keyAt=(keys,x)=>keys.find(k=>Math.abs(k.at-x)<.00001);
export function putKey(keys,x,value){
  const out=keys.filter(k=>Math.abs(k.at-x)>=.00001);
  if(value)out.push({...value,at:tick(x)});
  return out.sort((a,b)=>a.at-b.at);
}
export function segment(keys,x){
  let i=0;
  while(i+1<keys.length&&keys[i+1].at<=x)i++;
  const left=keys[i],right=keys[i+1]||left;
  const t=Math.max(0,Math.min(1,(x-left.at)/(right.at-left.at||1)));
  return {left,right,t};
}
export function positions(keys,length,step){
  const points=keys.map(k=>k.at);
  // Clip durations are rounded to milliseconds. Keep the grid stable at
  // tempos where a beat isn't an integer number of milliseconds.
  const slots=Math.round(length/step);
  if(slots&&Math.abs(slots*step-length)<.0011)step=length/slots;
  for(let i=0;i*step<length-.001&&i<512;i++){
    const n=tick(i*step/length);
    if(!keyAt(keys,n))points.push(n);
  }
  if(!keyAt(keys,1))points.push(1);
  return points.sort((a,b)=>a-b);
}
export function retime(rows,ratio){
  return rows.map(v=>{
    const out={...v};
    for(const k of ['at','length','enter','leave','period'])if(Number.isFinite(v[k]))out[k]=v[k]*ratio;
    if(v.cuts)out.cuts=v.cuts.map(t=>t*ratio);
    return out;
  });
}
