import {isoLanes} from './flow.js';
import {placeKnots} from './timeline.js';
import {markers,inside,endOf,ms,peakTime,byTime,placeStep} from './routine.js';

export function trackHTML(data,a,span,width,esc,asset){
  const pct=x=>100*(x-a)/span;
  const show=t=>t>=a-.0005&&t<=a+span+.0005;
  const band=(l,h,cls,label,attrs='')=>{
    if(h<=a||l>=a+span)return '';
    const x=Math.max(0,pct(l)),w=Math.min(100,pct(h))-x;
    return '<span class="'+cls+'" style="left:'+x+'%;width:'+w+'%" '+attrs+'>'+esc(label)+'</span>';
  };
  const steps=data.steps,isos=data.isolations,marks=markers(data),rows=[];
  let html='<span class="poseBed">'+(!marks.length?'ポーズ':'')+'</span><span class="stepBed">'+(!steps.length?'ステップ':'')+'</span>';
  const names={entry:'入',exit:'出',peak:'頂'};
  for(const [i,m] of marks.entries()){
    const next=marks[i+1],k=m.key;
    if(next&&k)html+=band(m.at,next.at,'pointSpan '+(k.rest==='auto'?'rest':'motion'),
      (next.at-m.at)*width/span>112?(k.rest==='auto'?'直前まで':k.style==='sharp'?'キレ':'ソフト'):'');
    if(!show(m.at)||rows.some(e=>e.at===m.at&&e.key))continue;
    const same=rows.findIndex(e=>e.at===m.at);
    if(same>=0)rows.splice(same,1);
    rows.push({...m,i,x:(m.at-a)*width/span});
  }
  for(const [i,s] of steps.entries()){
    html+=band(s.at,endOf(s),'stepSpan act'+(s.jump?' flight':''),s.name,'data-point="stepBar" data-index="'+i+'" data-at="'+s.at+'"');
  }
  const lanes=isoLanes(data);
  for(const [i,s] of isos.entries()){
    const count=lanes[i];
    html+=band(s.at,endOf(s),'isoBar'+(count?' overlapping':''),(count?'×'+(1+count)+' ':'')+s.name,'data-lane="'+count+'" data-point="isoBar" data-index="'+i+'" data-at="'+s.at+'"');
  }
  for(const {at,x,left,step,slot,key,i} of placeKnots(rows,width)){
    const thumb=key?.thumb;
    const thumbUrl=typeof thumb==='string'&&/^data:image\/(webp|png);base64,[a-zA-Z0-9+/=]+$/.test(thumb);
    const sprite=Number.isInteger(thumb)&&thumb>=0&&thumb<215;
    const n=thumb>=100?thumb-100:thumb;
    const image=thumbUrl?'background-image:url('+thumb+');background-size:cover;background-position:center;':sprite?
      'background-image:url('+esc(asset(thumb>=100?'idol-gallery.webp':'gallery.webp').href)+');background-size:1000% '+(thumb>=100?1200:1000)+'%;background-position:'+n%10*100/9+'% '+Math.floor(n/10)*100/(thumb>=100?11:9)+'%;':'';
    const badge=slot==='peak'?step.cm:names[slot];
    const label=(names[slot]||'ポーズ')+' '+(key?.name||'自動')+' '+at+'秒';
    html+='<i class="knotTick" style="left:'+100*x/width+'%"></i>'+
      '<button data-point="pose" data-index="'+i+'" data-at="'+at+'" aria-label="'+esc(label)+'" class="knot authored '+(slot||'')+'" style="left:'+100*left/width+'%;'+image+'">'+
      (image?'':badge||'◆')+(badge&&image?'<small>'+badge+'</small>':'')+'</button>';
  }
  return html;
}

export function movedTime(data,info,x,duration){
  const i=+info.index,at=+info.at;
  const fit=(min,max)=>ms(Math.max(min,Math.min(max,x)));
  if(info.point==='isoBar')return fit(0,duration-data.isolations[i].length);
  if(info.point==='stepBar'){
    const row=data.steps;return fit(i?endOf(row[i-1]):0,(row[i+1]?.at??duration)-row[i].length);
  }
  const list=markers(data),m=list[i];
  if(!m||m.at!==at)return at;
  const min=(list[i-1]?.at??-.001)+.001,max=(list[i+1]?.at??duration+.001)-.001;
  if(m.step){
    if(m.slot==='entry')return fit(min,Math.min(max,endOf(m.step)-(m.step.jump ? .12:.04)));
    if(m.slot==='exit')return fit(Math.max(min,m.step.at+(m.step.jump ? .12:.04)),max);
    return fit(Math.max(min,m.step.at+.04),Math.min(max,endOf(m.step)-.04));
  }
  return fit(min,max);
}
export function moveMark(data,info,to,duration){
  const i=+info.index;
  if(info.point==='isoBar'){data.isolations[i].at=to;data.isolations.sort(byTime);return;}
  if(info.point==='stepBar'){
    const step=data.steps[i];
    placeStep(data,{...step,at:to},step,duration);return;
  }
  const m=markers(data)[i];
  if(!m.step){m.key.at=to;data.poses.sort(byTime);return;}
  const s=m.step;
  if(m.slot==='peak'){s.peakAt=(to-s.at)/s.length;return;}
  const start=m.slot==='entry'?to:s.at,end=m.slot==='exit'?to:endOf(s);
  placeStep(data,{...s,at:start,length:ms(end-start)},s,duration);
}
