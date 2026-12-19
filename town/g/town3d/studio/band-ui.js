import {checkSpan,minimumSpan,paced,cycleSeconds,multiplier,loops} from './pace.js';
import {bounds,bundle,dragBounds,fitBand,members,protectedBand,replaceAt,separate,splitBand,transform,withFingers} from './bands.js';
import {all} from './parts.js';
import {partsTitle} from './flow.js';
import {endOf,ms} from './routine.js';

import {joints as jointNames} from './animation.js';
const title=v=>v.type==='travel'?v.name:v.children?'▣ '+v.name+' ×'+v.children.length:v.ids?.length===all.length?v.name:
  (v.ids?.filter(i=>i<18).length===1?jointNames[v.ids.find(i=>i<18)]:v.ids?partsTitle(v.ids):'')+' '+(v.name||v.label||'');
const key=i=>'region:'+i;
const index=k=>+k.split(':')[1];
const split=k=>k.split(':')[0];
const pos=(x,y)=>({x,y});
export function bandUI(el,api){
  const {$,esc,change,run,sheet,hide,locate,now,clip,refresh}=api;
  const data=()=>clip().routine,root=()=>data()?.regions||[];
  let path=[],selected=[],multi=false,owner,gesture,timer;
  const views=[];
  const pointers=new Map(),background=new Set();
  const tools=document.createElement('div');
  tools.id='bandTools';$('#nudge').append(tools);
  const clear=()=>{selected=[];multi=false;};
  function list(){
    let items=root();
    for(const i of path){
      if(!items[i]||!members(items[i]).length){path=[];clear();return root();}
      items=members(items[i]);
    }
    return items;
  }
  function get(k){
    const i=index(k);
    switch(split(k)){
      case 'region':return list()[i];
      case 'baseStep':return api.source().steps[i];
      case 'baseBlock':return clip().parts[i];
      case 'stepBar':return data().steps[i];
      case 'isoBar':return data().isolations[i];
    }
  }
  function value(k){
    const v=get(k);
    if(split(k)==='region')return v;
    if(split(k)==='stepBar'&&v.jump)return {type:'step',jump:structuredClone(v),speed:v.speed||1,period:v.length,at:v.at,length:v.length,ids:all.slice(),name:v.name,reverse:v.reverse};
    if(split(k)==='stepBar'&&v.item)return {...v,type:'step',period:v.item.duration,speed:v.rate||1,repeatMotion:!v.once};
    if(split(k)==='isoBar')return {...v,type:'iso',period:v.length,isolation:true};
    return api.capture(v,split(k));
  }
  function button(action,label){return '<button type="button" data-band-action="'+action+'">'+esc(label)+'</button>';}
  function paint(){
    selected=selected.filter(k=>get(k));
    for(const node of el.querySelectorAll('[data-band]')){
      const on=selected.includes(node.dataset.band);
      node.classList.toggle('bandOn',on);node.setAttribute('aria-pressed',on);
    }
    const deep=path.length,active=deep||selected.length||multi;
    const single=selected.length===1&&!multi?get(selected[0]):null;
    const expandable=single&&split(selected[0])==='region'&&(single.children||members(single).length>1);
    $('#nudge').classList.toggle('withBands',!!active);
    tools.innerHTML=(deep?button('up','‹ 上へ'):'')+
      (multi?button('done','選択終了 '+selected.length):selected.length?button('clear','解除'):'')+
      (single?button('edges','入り・終わり')+(endOf(single)<clip().duration-.02?button('connect','◇ つなぎ'):'')+button('duration','持続時間')+button('adjust',single.snap?'部位':expandable?'中を開く':'調整'):'')+
      (single?.type==='pose'&&!single.shapeSide&&!single.manual?button('plan','＋ 追加'):'')+
      (multi?button('join','まとめる'):'')+
      (selected.length?button('menu','•••'):'')+
      (deep&&!selected.length?'<small>'+deep+'階層目 ・ 長押しで複数選択</small>':'');
  }
  function render(session){
    if(owner!==session){owner=session;path=[];views.length=0;clear();}
    el.classList.remove('deepBands');
    if(!session){clear();paint();return;}
    const items=list();
    if(path.length){
      el.classList.add('deepBands');
      const a=+el.dataset.a,span=+el.dataset.span,scroll=el.querySelector('.isoScroll');
      scroll.innerHTML='';
      items.forEach((v,i)=>{
        if(v.at>=a+span||endOf(v)<=a)return;
        const left=Math.max(0,(v.at-a)/span),right=Math.min(1,(endOf(v)-a)/span);
        const node=document.createElement('span');
        node.className='section iso';node.dataset.point='region';node.dataset.ref=i;node.dataset.at=v.at;
        node.style.cssText='--lane:'+i+';left:'+left*100+'%;width:'+(right-left)*100+'%';
        node.innerHTML='<small>'+esc(title(v))+'</small>';node.setAttribute('aria-label',title(v));
        scroll.append(node);
      });
      scroll.style.setProperty('--count',items.length);
      scroll.scrollTop=api.scrollTop();scroll.onscroll?.();
    }
    for(const node of el.querySelectorAll(path.length?'.isoScroll .section':'.section,.sourceStep,.isoBar,.stepSpan.act')){
      if(node.dataset.point)node.dataset.band=node.dataset.point+':'+(node.dataset.ref??node.dataset.index);
      node.querySelector('.seamTap')?.remove();
      const v=node.dataset.band&&get(node.dataset.band);
      if(v&&endOf(v)<clip().duration-.02&&endOf(v)<=+el.dataset.a+ +el.dataset.span+.001&&node.offsetWidth>=64){
        const mark=document.createElement('button');
        mark.type='button';mark.className='seamTap';mark.textContent=v.bridge||data().connections?.some(o=>endOf(v)===endOf(o))?'◆':'◇';
        mark.setAttribute('aria-label','つなぎを編集');node.append(mark);
        mark.ontouchstart=e=>e.stopPropagation();mark.onpointerdown=e=>e.stopPropagation();
        mark.onclick=e=>{e.stopPropagation();run(()=>{api.stop();connect(node.dataset.band);});};
      }
    }
    paint();
  }
  const nodes=()=>[...el.querySelectorAll('[data-band]')];
  function select(k){
    if(multi){
      selected=selected.includes(k)?selected.filter(x=>x!==k):selected.concat(k);
    }else selected=[k];
    paint();
  }
  function enter(k,expand=false){
    const v=get(k);
    if(v.snap&&!expand)return adjust(k);
    if(split(k)!=='region'||!v.children&&members(v).length<2)return adjust(k);
    views.push(api.view());path.push(index(k));clear();api.focus(v);refresh();
    el.querySelector('.isoScroll').scrollTop=0;
  }
  function up(){
    const i=path.pop();api.restore(views.pop());clear();selected=[key(i)];refresh();
  }
  function cutDialog(k){
    const v=get(k),a=v.at,b=endOf(v),min=ms(a+.04),max=ms(b-.04);
    const cursor=ms(now()),inside=cursor>=min&&cursor<=max,mid=ms((a+b)/2);
    function apply(){
      const cut=ms(field.valueAsNumber);
      if(!Number.isFinite(cut)||cut<min||cut>max)throw Error(min+'〜'+max+'秒の間で指定してください');
      const parts=splitBand(value(k),cut);
      if(parts.length!==2)throw Error('前後に動きが残る位置を選んでください');
      update([k],parts,false,cut);
    }
    dialog('時間で分割 ・ '+title(v),[['applyCut','✂ ここで分割',apply],['cancelCut','戻る',menu]]);
    $('#regionMenu').insertAdjacentHTML('beforebegin',
      '<div id="durationForm"><small>帯 '+a+' 〜 '+b+' 秒</small>'+
      '<div class="row"><label>曲の先頭から <input id="bandCut" type="number" inputmode="decimal" min="'+min+'" max="'+max+'" step=".001"> 秒</label></div>'+
      '<input id="cutSlider" type="range" aria-label="分割位置" min="'+min+'" max="'+max+'" step=".001">'+
      '<output id="cutLengths"></output><div class="row"><button id="cutNow" '+(inside?'':'disabled')+'>再生位置 '+cursor+'秒</button><button id="cutMid">帯の中央</button></div></div>');
    const field=$('#bandCut'),slider=$('#cutSlider');
    function sync(x){
      const valid=Number.isFinite(x)&&x>=min&&x<=max;
      if(valid)slider.value=x;
      $('#cutLengths').textContent=valid?'前 '+ms(x-a)+'秒　／　後 '+ms(b-x)+'秒':min+'〜'+max+'秒で指定';
    }
    function set(x){field.value=x;sync(x);}
    field.oninput=()=>sync(field.valueAsNumber);
    slider.oninput=()=>set(slider.valueAsNumber);
    $('#cutNow').onclick=()=>set(cursor);
    $('#cutMid').onclick=()=>set(mid);
    set(inside?cursor:mid);
  }
  function durationDialog(k){
    const v=get(k),end=clip().duration,anchor=!!v.finishHold,initialMax=anchor?end:ms(end-v.at);
    let pin=anchor,max=initialMax;
    const tempo=paced(v)||split(k)==='stepBar'||split(k)==='baseStep';
    const clamp=n=>ms(Math.max(.001,Math.min(max,n)));
    function apply(){
      const length=field.valueAsNumber;
      if(!Number.isFinite(length)||length<.001||length>max)throw Error('0.001〜'+max+'秒の範囲で指定してください');
      if(ms(length)===v.length&&!tempo&&pin===anchor)return hide();
      const item=fitBand(value(k),pin?ms(end-length):v.at,ms(length));
      if(tempo){
        item.speed=+$('#bandSpeed').value;item.repeatMotion=$('#bandCycle').value==='loop';
        item.period=cycleSeconds(item);
      }
      if(item.type==='pose'){
        item.finishHold=pin||endOf(item)===end;
        if(item.finishHold)item.leave=0;
        else if(anchor)item.leave=.2;
      }
      checkSpan(item);
      item.customLength=true;item.timed=true;
      update([k],[item],true);
    }
    dialog('持続時間 ・ '+title(v),[['applyDuration','変更を確定',apply]]);
    $('#regionMenu').insertAdjacentHTML('beforebegin',
      '<div id="durationForm"><div class="row"><button id="shorter">−0.1秒</button>'+
      '<label><input id="bandDuration" aria-label="持続時間（秒）" type="number" inputmode="decimal" min=".001" step=".001" max="'+max+'" value="'+v.length+'"> 秒</label>'+
      '<button id="longer">＋0.1秒</button></div>'+
      '<input id="bandRange" aria-label="持続時間を調整" type="range" min="0" max="'+Math.min(max,Math.max(5,Math.ceil(v.length)))+'" step=".001">'+
      '<output id="bandEnd"></output></div>');
    const field=$('#bandDuration'),range=$('#bandRange');
    if(tempo){
      const model=split(k)==='region'?v:split(k)==='stepBar'?value(k):{length:v.length,type:'step',step:v.step};
      $('#durationForm').insertAdjacentHTML('beforeend','<div class="row"><select id="bandCycle" aria-label="再生方式"><option value="loop">繰り返す</option><option value="once">１回</option></select><label class="grow">倍率 <input type="range" id="bandSpeed" min=".25" max="3" step=".05"><output id="speedLabel"></output></label></div>');
      $('#bandCycle').value=loops(model)?'loop':'once';
      const speed=$('#bandSpeed');speed.value=multiplier(model);
      speed.oninput=()=>{
        $('#speedLabel').textContent=speed.value+'倍';
        const min=minimumSpan({...model,speed:+speed.value});
        if(min>+field.value&&min<=max)set(min);
      };
      $('#speedLabel').textContent=speed.value+'倍';
    }
    if(v.type==='pose'&&!v.manual&&!v.shapeSide){
      $('#durationForm').insertAdjacentHTML('beforeend','<div class="row"><button id="pinEnd" class="grow">曲の最後まで</button><button id="planPose" class="grow">途中に追加</button></div>');
      $('#pinEnd').onclick=()=>{pin=true;max=end;field.max=end;range.max=end;set(end-v.at);};
      $('#planPose').onclick=()=>run(()=>{
        const length=field.valueAsNumber;
        if(!Number.isFinite(length)||length<=0||length>max)throw Error('持続時間を確認してください');
        api.plan(v,path.slice(),index(k),{...v,length:ms(length),at:pin?ms(end-length):v.at,finishHold:pin});
      });
    }
    function show(n){
      if(!Number.isFinite(n)||n<=0||n>max){$('#bandEnd').textContent='最長 '+max+'秒';return;}
      if(n>+range.max)range.max=Math.min(max,Math.ceil(n));
      range.value=n;$('#bandEnd').textContent=(pin?ms(end-n):v.at)+'秒  →  '+(pin?end:ms(v.at+n))+'秒';
    }
    function set(n){field.value=clamp(n);show(+field.value);}
    field.oninput=()=>show(field.valueAsNumber);
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();run(apply);}};
    range.oninput=()=>set(+range.value);
    $('#shorter').onclick=()=>set(+field.value-.1);
    $('#longer').onclick=()=>set(+field.value+.1);
    show(v.length);
  }
  function adjust(k){
    const v=get(k);
    if(split(k)==='region'){
      if(v.mixSet&&v.children?.length)return api.mix(v,path.slice(),index(k),false);
      if(v.type==='travel')return api.travel(v,path.slice(),index(k));
      if(v.shapeSide)return api.shape(v.shapeSide,v.at);
      if(v.children){
        const setStyle=(o,style)=>({...o,...(style?{style}:{}),
          ...(o.children?{children:o.children.map(c=>setStyle(c,style))}:{}),
          ...(o.overrides?{overrides:o.overrides.map(c=>setStyle(c,style))}:{})});
        const apply=style=>{
          const seconds=$('#bandDuration').valueAsNumber;
          if(!Number.isFinite(seconds)||seconds<.04||seconds>clip().duration-v.at)throw Error('曲の範囲内で長さを指定してください');
          update([k],[setStyle(fitBand(v,v.at,seconds),style)],true);
        };
        dialog('グループ全体を調整',[
          ['soft','ソフト',()=>apply('soft')],['sharp','キレ',()=>apply('sharp')],
          ['time','長さだけ変更',()=>apply(null)]]);
        $('#regionMenu').insertAdjacentHTML('beforebegin','<label class="row">持続時間（秒）<input type="number" min=".04" step=".001" id="bandDuration" value="'+v.length+'"></label>');
        return;
      }
      api.adjust(v,path.slice(),index(k));
    }else api.editSource(split(k),index(k),v);
  }
  function splice(items,keys,values){
    const indices=keys.filter(k=>split(k)==='region').map(index);
    const at=indices.length?Math.min(...indices):items.length;
    const next=items.filter((_,i)=>!indices.includes(i));
    next.splice(at,0,...values);
    return next;
  }
  function detachSources(keys){
    const r=data();
    for(const k of keys){
      const kind=split(k),v=get(k);
      if(kind==='baseStep'||kind==='baseBlock'){
        (r.muted??=[]).push({at:v.at,length:v.length,kind,p:api.still(v.at)});
      }
    }
    for(const [kind,field] of [['stepBar','steps'],['isoBar','isolations']]){
      const ids=keys.filter(k=>split(k)===kind).map(index);
      if(ids.length)r[field]=r[field].filter((_,i)=>!ids.includes(i));
    }
  }
  function update(keys,values,keep=false,cursor){
    values.forEach(checkSpan);
    change(()=>{
      detachSources(keys);
      const before=list(),next=splice(before,keys,values);
      data().regions=replaceAt(root(),path,()=>next);
      clear();
      if(keep){selected=values.map(v=>key(next.indexOf(v)));multi=selected.length>1;}
      if(values.length)api.time(cursor??values[0].at);
    });
  }
  function dialog(name,actions,extra=''){
    sheet(esc(name),'<div id="regionMenu" class="bandMenu">'+actions.map(([k,label])=>button(k,label)).join('')+'</div>'+extra);
    $('#regionMenu').onclick=e=>{
      const k=e.target.closest('button')?.dataset.bandAction;
      if(k)run(()=>actions.find(a=>a[0]===k)[2]());
    };
  }
  let auto=false;
  try{auto=localStorage.getItem('studio.alignBands')==='yes';}catch{}
  function join(keys=selected){
    keys=[...new Set(keys)];
    if(keys.length<2){hide();multi=true;paint();api.note('まとめる帯を続けてタップしてください');return;}
    const rows=nodes(),rank=k=>rows.find(n=>n.dataset.band===k)?.getBoundingClientRect().top??Infinity;
    const ordered=keys.slice().sort((a,b)=>rank(a)-rank(b));
    const anchor=ordered[0],sorted=keys.slice().sort((a,b)=>index(a)-index(b)),items=sorted.map(value);
    const upper=items[sorted.indexOf(anchor)];
    const apply=align=>{
      if($('#alignFuture')){
        auto=$('#alignFuture').checked;
        try{localStorage.setItem('studio.alignBands',auto?'yes':'no');}catch{}
      }
      update(keys,[bundle(items,align,upper)],true);
    };
    if(auto&&!items.some(protectedBand))return apply(true);
    dialog('まとめる ・ '+items.length+'本',[
      ['align','上段に合わせる　'+upper.length+'秒',()=>apply(true)],
      ['keep','個別の開始・長さを保持',()=>apply(false)]
    ],'<label class="alignFuture"><input type="checkbox" id="alignFuture" '+(auto?'checked':'')+'>次回から自動で上段に合わせる</label>');
  }
  function extract(keys){
    if(!path.length)return;
    const lifted=keys.map(value).map(o=>({...o,separated:true}));
    change(()=>{
      const rest=splice(list(),keys,[]),i=path.pop();api.restore(views.pop());
      data().regions=replaceAt(root(),path,items=>{
        const next=items.slice();
        next.splice(i,1,...(rest.length===1?[{...rest[0],separated:true}]:rest.length?[bundle(rest,false,rest[0],{name:items[i].name,isolation:true,separated:true})]:[]),...lifted);
        return next;
      });
      clear();selected=lifted.map((_,j)=>key(i+(rest.length?1:0)+j));multi=selected.length>1;
    });
  }
  function connect(k){
    if(split(k)!=='region')return api.connectSource(get(k));
    const v=get(k);
    const preview=value=>{
      const c=clip();
      return {...c,routine:{...c.routine,regions:replaceAt(root(),path,items=>splice(items,[k],[value]))}};
    };
    api.connectBand(v,preview,value=>update([k],[value],true));
  }
  function endpoints(k){
    const source=value(k);
    const preview=v=>{
      const c=clip();
      return {...c,routine:{...c.routine,regions:replaceAt(root(),path,items=>splice(items,[k],[v]))}};
    };
    api.ends(source,preview,v=>update([k],[v],true));
  }
  function menu(){
    if(!selected.length)return;
    const keys=selected.slice(),k=keys[0],v=get(k),one=keys.length===1,deep=path.length;
    const group=one&&split(k)==='region'&&(v.children||members(v).length>1);
    const choices=[];
    if(deep)choices.push(['multi',multi?'✓ 選択終了':'☷ 複数選択',()=>{hide();multi=!multi;if(!multi)selected=[k];paint();}]);
    else if(group)choices.push(['edit','✎ 編集',()=>{hide();enter(k,true);}]);
    if(one&&v.type==='pose'&&!v.manual&&!v.shapeSide)choices.push(['plan','静止時間・途中に追加',()=>api.plan(v,path.slice(),index(k))]);
    if(one&&endOf(v)<clip().duration-.02)choices.push(['connect','◇ つなぎ',()=>connect(k)]);
    if(one&&['step','iso','travel','pose'].includes(v.type)&&!v.children&&!v.shapeSide&&!v.snap)choices.push(['catalogue','運営辞書に追加',()=>api.manageBand(v)]);
    if(one)choices.push(['edges','入り・終わり',()=>endpoints(k)]);
    if(one)choices.push(['duration','持続時間 ・ '+v.length+'秒',()=>durationDialog(k)]);
    if(one&&v.length>.08)choices.push(['cut','✂ 時間で分割',()=>cutDialog(k)]);
    if(one&&v.mixSet&&v.children?.length)choices.push(['mix','混合を調整',()=>api.mix(v,path.slice(),index(k),false)]);
    if(one&&!v.children&&!v.snap&&!v.shapeSide&&v.type!=='travel'&&v.type!=='link')
      choices.push(['mix','＋ 混ぜる',()=>api.mix(value(k),path.slice(),index(k),split(k)!=='region')]);
    if(one&&split(k)==='region'&&!v.insert)choices.push(['transition','入り・抜け',()=>api.transition(v,item=>update(keys,[item],true))]);
    if(group)choices.push(['divide','グループ解除',()=>update(keys,separate(v))]);
    if(!group||deep||nodes().length>1)choices.push(['join','⊞ まとめる',()=>join(keys)]);
    if(deep)choices.push(['extract','↗ 外に分離',()=>extract(keys)]);
    if(one)choices.push(['adjust',v.snap?'スナップの部位':v.children?'時間・仕上げ':'調整・差し替え',()=>{hide();adjust(k);}]);
    const save=register=>{
      if(register&&one&&v.type==='travel')return api.savePath(v);
      dialog(register?'登録':'コピー',[
        ['motion','▶ 動き',()=>{const item=one?value(k):bundle(keys.map(value));hide();api.motion(item,register);}],
        ['pose','▧ ポーズ',()=>{hide();if(now()<v.at||now()>=endOf(v))locate(v.at);api.pose(register);}]
      ]);
    };
    choices.push(['copy','⧉ コピー',()=>save(false)],['save','☆ 登録',()=>save(true)]);
    if(auto)choices.push(['auto','✓ 自動で合わせるを解除',()=>{auto=false;try{localStorage.removeItem('studio.alignBands');}catch{}hide();}]);
    choices.push(['delete','削除',()=>update(keys,[])]);
    dialog(one?title(v):keys.length+'本を選択',choices);
  }
  tools.onclick=e=>{
    const k=e.target.closest('button')?.dataset.bandAction;
    if(!k)return;
    e.stopPropagation();run(()=>{
      if(k==='up')up();
      if(k==='done'||k==='clear'){clear();paint();}
      if(k==='join')join();
      if(k==='menu')menu();
      if(k==='plan')api.plan(get(selected[0]),path.slice(),index(selected[0]));
      if(k==='connect')connect(selected[0]);
      if(k==='edges')endpoints(selected[0]);
      if(k==='duration')durationDialog(selected[0]);
      if(k==='adjust')enter(selected[0]);
    });
  };
  // Capture only band gestures. The existing ruler and blank-space gestures stay intact.
  const scroll=()=>el.querySelector('.isoScroll');
  const hit=(x,y)=>nodes().find(n=>{
    const b=n.getBoundingClientRect();return x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom;
  });
  
  const pair=()=>{
    const [a,b]=pointers.values();
    return {mid:(a.x+b.x)/2,dx:Math.abs(a.x-b.x),dy:Math.abs(a.y-b.y),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};
  };
  function down(e){
    if(!owner||e.button||!api.ready())return;
    if(e.target.closest('.seamTap'))return;
    const n=e.target.closest('[data-band]');
    if(gesture?.held)return;
    if(!gesture&&(!n||background.size)){background.add(e.pointerId);if(!multi){clear();paint();}return;}
    e.preventDefault();e.stopImmediatePropagation();
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,pos(e.clientX,e.clientY));
    clearTimeout(timer);
    if(pointers.size===2){
      const g=gesture;
      g.start=pair();g.moved=false;g.mode=null;g.out=null;
      const p=g.start;
      if(p.dy>24&&p.dy>p.dx*.65){
        const between=nodes().filter(n=>{
          const b=n.getBoundingClientRect();
          return b.bottom>=p.top&&b.top<=p.bottom&&b.left<=p.mid+p.dx/2+6&&b.right>=p.mid-p.dx/2-6;
        }).map(n=>n.dataset.band);
        g.range=multi&&selected.length>1?selected.slice():[...new Set([g.k,...between])];
      }
      return;
    }
    if(pointers.size!==1)return;
    api.stop();
    const k=n.dataset.band,b=n.getBoundingClientRect(),r=el.getBoundingClientRect();
    const pad=Math.min(14,b.width*.24),x=e.clientX;
    const edge=x-b.left<pad&&get(k).at>=+el.dataset.a-.001?'left':
      b.right-x<pad&&endOf(get(k))<=+el.dataset.a+ +el.dataset.span+.001?'right':'move';
    const keys=selected.includes(k)&&multi?selected.slice():[k];
    gesture={k,n,x,y:e.clientY,keys,edge,was:selected.includes(k),scale:+el.dataset.span/r.width,
      box:bounds(keys.map(get)),scroller:n.closest(".travelLane")||scroll(),top:(n.closest(".travelLane")||scroll()).scrollTop};
    timer=setTimeout(()=>{
      if(!gesture||gesture.moved||gesture.start)return;
      gesture.held=true;
      if(!selected.includes(k))selected=[k];
      paint();run(menu);
    },470);
  }
  function markDrop(g,x,y){
    const r=el.getBoundingClientRect();
    const target=hit(x,y);
    g.outside=path.length&&(y<r.top+16||y>r.bottom);
    g.drop=target&&!g.keys.includes(target.dataset.band)&&!g.outside?target.dataset.band:null;
    for(const node of nodes())node.classList.toggle('dropBand',node.dataset.band===g.drop);
    el.classList.toggle('liftBand',!!g.outside);
    tools.classList.toggle('liftBand',!!g.outside);
    g.n.style.transform='translateY('+(y-g.y)+'px)';
    g.n.style.pointerEvents='none';
  }
  function move(e){
    if(!pointers.has(e.pointerId))return;
    e.stopImmediatePropagation();pointers.set(e.pointerId,pos(e.clientX,e.clientY));
    const g=gesture;
    if(!g||g.held||g.finished)return;
    let dx=e.clientX-g.x,dy=e.clientY-g.y,ratio=1;
    if(g.start){
      if(pointers.size!==2)return;
      const a=g.start,p=pair();
      dx=p.mid-a.mid;
      if(!g.moved&&Math.max(Math.abs(dx),Math.abs(a.dx-p.dx),Math.abs(a.dy-p.dy))<7)return;
      if(!g.mode&&g.range?.length>1&&a.dy-p.dy>7&&a.dy-p.dy>Math.abs(dx))g.mode='join';
      if(g.mode==='join'){
        g.close=a.dy-p.dy>Math.min(18,a.dy*.32);
        for(const n of nodes())n.classList.toggle('dropBand',g.close&&g.range.includes(n.dataset.band));
        g.moved=true;return;
      }
      if(g.range&&Math.abs(dx)<8&&Math.abs(a.dx-p.dx)<8)return;
      g.mode='pair';
      if(a.dx>=15&&Math.abs(a.dx-p.dx)>5)ratio=p.dx/a.dx;
      if(ratio!==1&&Math.abs(dx)<Math.abs(a.dx-p.dx)*.65)dx=0;
    }else{
      if(!g.moved&&Math.hypot(dx,dy)<6)return;
      if(!g.mode)g.mode=Math.abs(dy)>Math.abs(dx)?g.was?'drop':'scroll':'drag';
    }
    clearTimeout(timer);g.moved=true;
    if(g.mode==='scroll'){g.scroller.scrollTop=g.top-dy;return;}
    if(g.mode==='drop'){markDrop(g,e.clientX,e.clientY);return;}
    const edge=g.start?'move':g.edge;
    const next=dragBounds(g.box,edge,dx*g.scale,ratio,clip().duration);
    const min=Math.min(g.box.length,Math.max(...g.keys.map(k=>minimumSpan(get(k))*g.box.length/get(k).length)));
    if(next.length<min){
      next.length=ms(min);
      next.at=ms(Math.max(0,Math.min(clip().duration-next.length,edge==='left'?endOf(g.box)-next.length:next.at)));
    }
    g.out=next;
    el.dataset.measure=next.at+'秒 〜 '+endOf(next)+'秒　'+next.length+'秒間';
    const preview=transform(g.keys.map(get),g.box,next);
    const a=+el.dataset.a,span=+el.dataset.span;
    nodes().forEach(n=>{
      const i=g.keys.indexOf(n.dataset.band);
      if(i<0)return;
      const v=preview[i],x=Math.max(0,(v.at-a)/span);
      n.style.left=x*100+'%';n.style.width=Math.max(0,Math.min(1,(endOf(v)-a)/span)-x)*100+'%';
      n.classList.add('bandOn');
    });
    api.preview(g.keys,preview,next,g.edge==='right'&&!g.start,path);
  }
  function end(e){
    background.delete(e.pointerId);
    if(!pointers.delete(e.pointerId))return;
    e.stopImmediatePropagation();clearTimeout(timer);
    const g=gesture;
    if(!pointers.size)gesture=null;
    if(!g||g.finished||g.held)return;
    g.finished=true;delete el.dataset.measure;
    el.classList.remove('liftBand');tools.classList.remove('liftBand');
    if(e.type!=='pointerup'){refresh();return;}
    if(!g.moved){if(!g.start)select(g.k);else refresh();return;}
    if(g.mode==='scroll')return;
    run(()=>{
      if(g.mode==='join'||g.mode==='drop'){
        refresh();
        if(g.close)return join(g.range);
        if(g.outside)return extract(g.keys);
        if(g.drop)return join([g.drop,...g.keys]);
        return;
      }
      if(!g.out||g.out.at===g.box.at&&g.out.length===g.box.length)return refresh();
      const items=transform(g.keys.map(value),g.box,g.out);
      for(const item of items)if(item.type==='pose'&&item.finishHold&&endOf(item)!==clip().duration){item.finishHold=false;item.leave=.2;}
      if(g.keys.every(k=>split(k)==='region')){
        change(()=>{
          data().regions=replaceAt(root(),path,list=>list.map((v,i)=>items[g.keys.indexOf(key(i))]||v));
          selected=g.keys;api.time(g.out.at);
        });
      }else update(g.keys,items,true);
    });
  }
  for(const [type,fn] of Object.entries({pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end}))
    el.addEventListener(type,fn,true);
  function fingers(shape){
    const keys=selected.slice();
    const native=keys.filter(k=>split(k)!=='region').map(get);
    const rows=list().map((v,i)=>keys.includes(key(i))?withFingers(v,shape):v);
    for(const v of native)rows.push({...shape,at:v.at,length:v.length});
    if(!keys.length){
      const i=rows.findLastIndex(v=>v.shapeSide===shape.shapeSide&&v.at===shape.at);
      if(i>=0)rows[i]=withFingers(rows[i],shape);
      else rows.push(shape);
    }
    data().regions=replaceAt(root(),path,()=>rows);
    if(keys.length){const v=get(keys[0]);if(now()<v.at||now()>=endOf(v))api.time(v.at);}
  }
  return {render,clear,fingers,enter:i=>enter(key(i)),path:()=>path.slice(),reset(){views.length=0;clearTimeout(timer);gesture=null;pointers.clear();background.clear();path=[];clear();}};
}
