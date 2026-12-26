import {partsTitle,isoLanes} from './flow.js';
import {inside,endOf,ms,markers} from './routine.js';

// Native cues are references to the song clock. Never bake them into editable keys.
export function sourceCues(song,bars,catalog,duration){
  const poses=[],steps=[];
  bars.phrases.forEach(([at],i)=>{
    const act=catalog.acts[catalog.schedule[song][i]];
    if(!act||at>=duration)return;
    const end=Math.min(duration,bars.phrases[i+1]?.[0]??duration);
    steps.push({at,length:ms(end-at),name:act.name,step:act.step,label:catalog.steps[act.step]||act.name});
    act.sequence.forEach((id,k)=>{
      const beat=i*8+k*act.spacing,start=bars.edges[beat]??end;
      if(start<end)poses.push({at:start,length:ms(Math.min(end,bars.edges[beat+act.spacing]??end)-start),
        id,name:catalog.poses[id],step:i});
    });
  });
  return {poses,steps};
}
export function splitCues(source,cuts){
  if(!cuts?.length)return source;
  const divide=(items,kind)=>items.flatMap(p=>{
    const points=[p.at,...new Set(cuts.filter(k=>k.kind===kind&&k.at>p.at&&k.at<endOf(p)).map(k=>k.at)),endOf(p)].sort((a,b)=>a-b);
    return points.slice(1).map((end,i)=>({...p,at:points[i],length:ms(end-points[i])}));
  });
  return {poses:divide(source.poses,'pose'),steps:divide(source.steps,'step')};
}
export function nextTime(data,source,t,duration){
  return Math.min(duration,...[...source.poses,...markers(data),...(data.regions||[]).filter(r=>r.type==='pose')].filter(p=>p.at>t+.0005).map(p=>p.at));
}
export function resizeRegion(v,edge,x,duration){
  const end=endOf(v),min=Math.min(.04,v.length);
  if(edge==='left'){v.at=ms(Math.min(end-min,Math.max(0,x)));v.length=ms(end-v.at);}
  else if(edge==='right')v.length=ms(Math.max(min,Math.min(duration,x)-v.at));
  else v.at=ms(Math.min(duration-v.length,Math.max(0,x)));
  if(v.type==='link')v.period=v.length;
  for(const k of ['enter','leave'])if(v[k])v[k]=Math.min(v[k],v.length/2);
  return v;
}
export function scoreHTML(source,data,a,span,width,esc,asset,parts){
  const visible=p=>p.at<a+span&&endOf(p)>a;
  const pct=x=>100*(x-a)/span;
  const pos=p=>'left:'+Math.max(0,pct(p.at))+'%;width:'+(Math.min(100,pct(endOf(p)))-Math.max(0,pct(p.at)))+'%';
  const sprite=id=>'background-image:url('+esc(asset('gallery.webp').href)+');background-size:1000% 1000%;background-position:'+id%10*100/9+'% '+Math.floor(id/10)*100/9+'%';
  let html='';
  const attr=(point,at,n)=>'data-point="'+point+'" data-at="'+at+'" data-ref="'+n+'"';
  for(const [i,p] of source.poses.entries()){
    if(!visible(p)||parts.some(s=>inside(s,p.at)))continue;
    const title=esc(p.name+' ・ '+p.at+'秒');
    html+='<button class="sourcePose" '+attr('basePose',p.at,i)+' title="'+title+'" aria-label="'+title+'" style="'+pos(p)+'">'+
      (p.length*width/span>11?'<i style="'+sprite(p.id)+'"></i>':'')+'</button>';
  }
  const muted=(p,kind)=>data.muted?.some(h=>h.kind===kind&&inside(h,p.at));
  for(const [i,p] of source.steps.entries()){
    if(muted(p,"baseStep"))continue;
    if(!visible(p))continue;
    html+='<button class="sourceStep" '+attr('baseStep',p.at,i)+' style="'+pos(p)+'" aria-label="'+esc(p.name+' '+p.label)+'">'+esc(p.label)+'</button>';
  }
  for(const [i,p] of parts.entries())if(visible(p)&&!muted(p,"baseBlock"))html+='<button class="sourceStep customBlock" '+attr('baseBlock',p.at,i)+' style="'+pos(p)+'">'+esc(p.label||'配置済み')+'</button>';
  const travelRows=[],lanes=[],rows={step:[],pose:[]};
  isoLanes(data).forEach((row,i)=>(lanes[row]??=[]).push(data.isolations[i]));
  const overlaps=(v,p)=>endOf(v)>p.at&&v.at<endOf(p);
  for(const [i,p] of (data.regions||[]).entries()){
    if(!visible(p))continue;
    if(p.insert){
      if(p.at<a||p.at>a+span)continue;
      const id=p.thumb;
      let image='';
      if(Number.isInteger(id))image=id<100?sprite(id):'background-image:url('+esc(asset('idol-gallery.webp').href)+');background-size:1000% 1200%;background-position:'+(id-100)%10*100/9+'% '+Math.floor((id-100)/10)*100/11+'%';
      else if(typeof id==='string'&&/^data:image\/(webp|png);base64,[a-zA-Z0-9+/=]+$/.test(id))image='background-image:url('+id+');background-size:cover';
      html+='<button class="knot insertKey" '+attr('region',p.at,i)+' style="left:clamp(16px,'+pct(p.at)+'%,calc(100% - 16px));'+image+'" aria-label="差し込み '+esc(p.name)+'">'+(image?'':'◆')+'</button>';
      continue;
    }
    let row=p.type==='travel'?'travel':p.children&&!p.isolation?'step':p.isolation?'iso':p.type==='link'?'link':p.type==='step'||p.type==='motion'?'step':p.type==='pose'&&p.ids.length===21?'pose':'iso';
    if(rows[row]){
      if(rows[row].some(v=>overlaps(v,p))||row==='step'&&data.steps.some(v=>overlaps(v,p)))row='iso';
      else rows[row].push(p);
    }
    const label=esc(p.children?'▣ '+p.name+' ×'+p.children.length:row==='iso'?partsTitle(p.ids)+' ・ '+(p.name||'調整'):p.name||'調整');
    let track=0;
    if(row==='travel'){
      while(travelRows[track]?.some(v=>overlaps(v,p)))track++;
      (travelRows[track]??=[]).push(p);
    }
    if(row==='iso'||row==='link'){
      while(lanes[track]?.some(v=>endOf(v)>p.at&&v.at<endOf(p)))track++;
      (lanes[track]??=[]).push(p);
    }
    const w=p.length*width/span;
    html+='<span class="section '+row+'" '+attr('region',p.at,i)+' style="'+pos(p)+';--lane:'+track+'" role="button" aria-label="'+label+'">'+
      (p.at>=a&&w>47?'<i class="edge left" '+attr('edgeL',p.at,i)+'></i>':'')+
      (row==='pose'&&typeof p.thumb==='string'&&p.thumb.startsWith('data:image/')?'<img src="'+esc(p.thumb)+'" alt="">':'')+
      (row==='pose'&&Number.isInteger(p.thumb)?'<i class="posePhoto" style="'+(p.thumb<100?sprite(p.thumb):'background-image:url('+esc(asset('idol-gallery.webp').href)+');background-size:1000% 1200%;background-position:'+(p.thumb-100)%10*100/9+'% '+Math.floor((p.thumb-100)/10)*100/11+'%')+'"></i>':'')+
      '<small>'+label+'</small>'+(endOf(p)<=a+span&&w>47?'<i class="edge right" '+attr('edgeR',endOf(p),i)+'></i>':'')+'</span>';
  }
  return {html,travelRows:travelRows.length,rows:Math.max(1,lanes.length)};
}
