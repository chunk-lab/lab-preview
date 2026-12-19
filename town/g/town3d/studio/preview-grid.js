// Build only visible frames; keep a bounded cache while the chooser is open.
export function previewGrid(box,draw,report){
  let cards=[],visible=[],dirty=true,cursor=0;
  const cache=new Map(),max=160;
  const invalidate=()=>{dirty=true;};
  box.addEventListener('scroll',invalidate,{passive:true});
  const observer=new ResizeObserver(invalidate);observer.observe(box);
  function reset(list){
    cache.clear();visible=[];cursor=0;
    cards=list.map((item,i)=>({item,el:box.querySelector('[data-slot="'+i+'"] canvas'),i,shown:-1}));
    dirty=true;box.scrollTop=0;
  }
  function tick(now){
    if(box.hidden||!cards.length)return;
    if(dirty){
      const rect=box.getBoundingClientRect();
      visible=cards.filter(v=>{
        if(!v.el)return false;
        const b=v.el.getBoundingClientRect();return b.bottom>rect.top&&b.top<rect.bottom;
      });
      dirty=false;
    }
    if(!visible.length)return;
    const work=[];
    for(const c of visible){
      if(c.failed)continue;
      const frames=c.item.still?1:12;
      const i=frames===1?0:Math.floor(now/Math.max(70,1000*c.item.length/frames))%frames;
      const key=c.i+'-'+i,canvas=cache.get(key);
      if(!canvas){work.push({c,i,key,frames});continue;}
      if(c.shown!==i)paint(c,i,canvas);
    }
    // Missing first frames take precedence over filling out a loop.
    for(let n=0;n<Math.min(2,work.length);n++){
      const first=work.findIndex(v=>v.c.shown<0);
      const {c,i,key,frames}=work.splice(first>=0?first:cursor++%work.length,1)[0];
      const tile=document.createElement('canvas');tile.width=tile.height=112;
      try{
        draw(c.item,frames===1?0:i/frames,tile);
        if(cache.size>=max)cache.delete(cache.keys().next().value);
        cache.set(key,tile);paint(c,i,tile);
      }catch(e){c.failed=true;report(e);}
      if(!work.length)break;
    }
  }
  function paint(c,i,canvas){
    const ctx=c.el.getContext('2d');
    ctx.clearRect(0,0,112,112);ctx.drawImage(canvas,0,0);
    c.shown=i;c.el.dataset.frame=i;
  }
  return {reset,tick,invalidate,dispose(){observer.disconnect();box.removeEventListener('scroll',invalidate);cache.clear();cards=visible=[];}};
}
