import {hands,encode} from './hands.js';
export const groups=[
 ['首・頭',[4,5]],['胴',[1,2,3]],['腰',[0,18]],['右腕',[6,7]],['左腕',[9,10]],
 ['右手',[8,20]],['左手',[11,19]],['右脚',[12,13,14]],['左脚',[15,16,17]]
];
export const all=groups.flatMap(g=>g[1]),lower=[0,18,12,13,14,15,16,17];
export const subsets={全身:all,上半身:all.filter(i=>!lower.includes(i)),下半身:lower,両腕:[6,7,8,9,10,11,19,20],両脚:[12,13,14,15,16,17],両手:[8,11,19,20],右手:[8,20],左手:[11,19],胴体:[1,2,3],頭:[5],手のみ:[8,11,19,20],首:[4,5],腰:[0,18],右腕:[6,7,8,20],左腕:[9,10,11,19],右脚:[12,13,14],左脚:[15,16,17]};
export function combine(base,layer,ids){
  const p=base.slice();
  const sway=ids.includes(0)?layer.sway:base.sway;
  if(sway)p.sway={...sway};
  for(const i of ids){
    if(i>=19)continue;
    const k=i*4;
    for(let j=k;j<k+(i===18?7:4);j++)p[j]=layer[j];
  }
  const l=ids.includes(19),r=ids.includes(20);
  if(l&&r)p[79]=layer[79];
  else if(l||r){
    const old=hands(p[79]),add=hands(layer[79]);
    if(l)old.l=add.l;
    if(r)old.r=add.r;
    p[79]=encode(old);
  }
  if(l&&r&&layer.mic)p.mic=layer.mic;
  else if(base.mic)p.mic=base.mic;
  return p;
}
export function bodyPicker(box,state,changed){
  let lock=false;
  const draw=()=>{
    const active=lock?state.lock:state.ids;
    box.innerHTML='<div class="bodyGrid"><svg viewBox="0 0 150 206" aria-label="正面から見た部位">'+
      ['M75 19h.1','M75 57v18','M65 99h20','M49 48L28 87','M101 48L122 87','M21 103l-5 10','M129 103l5 10','M60 120l-10 68','M90 120l10 68'].map((d,i)=>{
        const [name,list]=groups[i],locked=list.some(k=>state.lock.includes(k));
        return '<path role="button" tabindex="0" aria-label="'+name+'" data-part="'+i+'" d="'+d+'" stroke-width="'+[34,42,28,21,21,21,21,25,25][i]+'" stroke="'+(locked?'#ffbb83':list.some(k=>state.ids.includes(k))?'#70eed6':'#565776')+'"/>';
      }).join('')+'</svg><div><div class="row"><button data-tab="pick" class="'+(!lock?'on':'')+'">適用部位</button><button data-tab="lock" class="'+(lock?'locked':'')+'">固定 '+(state.lock.length?'●':'')+'</button></div><div class="partBtns">'+
      Object.entries(subsets).filter(([n])=>n!=='手のみ').map(([n,ids])=>'<button data-group="'+n+'" class="'+(ids.length===active.length&&ids.every(k=>active.includes(k))?'on':'')+'">'+n+'</button>').join('')+
      '<button data-none>解除</button><button data-done>完了</button></div><small>人型をタップで複数選択。橙は固定</small></div></div>';
  };
  box.onclick=e=>{
    const el=e.target.closest('button,path');if(!el)return;
    const d=el.dataset,key=lock?'lock':'ids';
    if(d.done!=null){box.hidden=true;return;}
    if(d.tab)lock=d.tab==='lock';
    if(d.group)state[key]=[...subsets[d.group]];
    if(d.none!=null)state[key]=lock?[]:[...all];
    if(d.part!=null){
      const list=groups[d.part][1],a=state[key];
      state[key]=list.every(i=>a.includes(i))?a.filter(i=>!list.includes(i)):[...new Set([...a,...list])];
    }
    draw();changed();
  };
  box.onkeydown=e=>{if(e.target.tagName==='path'&&['Enter',' '].includes(e.key))e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));};
  draw();
}
