import {hands,encode,labels} from './hands.js';
import {partEditor} from './part-pad.js';

const tabs=['姿勢','腕','ひじ','手首','指','頭','胸','腰','脚','ひざ','足先','自作'];
const joint=[0,6,7,8,8,5,3,0,12,13,14,0];
const paired=t=>t>=1&&t<=4||t>=8&&t<=10;
const tilt=[['正面',0,0,0],['右を向く',-38,0,0],['左を向く',38,0,0],['上を向く',0,-22,0],['下を向く',0,24,0],['右に傾ける',0,0,22],['左に傾ける',0,0,-22],['あごを引く',0,10,0]];
const body=[['まっすぐ',0,0,0],['右ひねり',-25,0,0],['左ひねり',25,0,0],['前に倒す',0,18,0],['反らす',0,-15,0],['右に傾ける',0,0,14],['左に傾ける',0,0,-14]];
export const presets=[
  [['直立'],['足を開く',-1],['脚をクロス',93],['片膝上げ',23],['踏み込む',65],['腰を落とす',62],['片膝立ち',168],['膝立ち',111],['座る',139]],
  [['下ろす',[.14,-1,0]],['横に開く',[1,0,0]],['斜め上',[1,1,0]],['真上',[.1,1,.06]],['斜め下',[1,-1,0]],['前に出す',[0,0,1]],['腰に手',[.63,-1,-.2],[-.66,-.4,.32]],['胸の前',[.15,-1,.28],[-.6,.67,.48]],['顔の横',[.25,-1,.6],[-.22,1,-.2]],['ガッツ',[1,-.2,0],[0,1,.1]],['前ならえ',[0,-1,0],[0,0,1]],['後ろへ',[.16,-1,-.77]]],
  [['伸ばす',0],['軽く曲げる',35],['直角',90],['深く曲げる',130]],
  [['まっすぐ',0,0],['上に返す',0,-45],['下に返す',0,45],['内に回す',1,50],['外に回す',1,-50],['内に折る',2,40],['外に折る',2,-40]],
  [0,5,12,1,7,19,20,21,11,4,6,8,9,10,13,14,15,16,17,2,3,18].map(i=>[labels[i],i]),
  tilt,body,body,
  [['そろえる',[0,-1,0]],['少し開く',[.22,-1,0]],['大きく開く',[.55,-1,0]],['前に出す',[0,-1,.48]],['後ろに引く',[0,-1,-.5]],['横に上げる',[1,-.6,0]],['膝を上げる',[0,-.1,1],[0,-1,0]],['かかと上げ',[0,-1,0],[0,-.3,-1]]],
  [['伸ばす',0],['軽く曲げる',20],['半分曲げる',45],['直角',90],['深く曲げる',125]],
  [['正面',1,0],['外向き',1,-32],['内向き',1,24],['つま先立ち',0,32],['つま先上げ',0,-20]]
];
const button=(key,name,cls='')=>'<button class="'+cls+'" data-mk="'+key+'">'+name+'</button>';
const zero=[0,0,0];
export function poseMaker({app,initial,rig,male,mic,joints,locks,builtin,library,register,save,cancel,drag}){
  const head=document.createElement('div'),bodyBox=document.createElement('div'),tools=document.createElement('div');
  head.className='mkHead';bodyBox.className='mkBody';tools.className='mkView';
  head.innerHTML=button('cancel','取消')+button('undo','↶ 戻す')+button('redo','↷ 進む')+button('store','辞書保存','violet')+button('apply','反映','accent');
  tools.innerHTML=button('reset','正面')+button('side','横')+button('back','後ろ')+button('focus','拡大')+button('pins','操作点');
  bodyBox.innerHTML='<div class="mkTabs">'+tabs.map((t,i)=>button('t'+i,t)).join('')+'</div><div class="mkRow">'+
    button('r','右')+button('rl','両方')+button('l','左')+button('clear','部位解除')+button('flip','左右反転')+button('pad','微調整','on')+'</div><div class="mkList"></div><div class="mkNote"></div>';
  app.append(head,bodyBox);app.querySelector('#view').append(tools);app.classList.add('making');
  const find=k=>app.querySelector('[data-mk="'+k+'"]'),list=bodyBox.querySelector('.mkList'),note=bodyBox.lastChild;
  let tab=0,side='rl',frame,choices,points=true,pad,form;
  const undo=[],redo=[],copy=p=>Object.assign(p.slice(),{mic:initial.mic,equipment:initial.equipment});
  let state={p:copy(initial),base:copy(initial),picks:{}};
  const apply=(p,defer=true)=>rig.apply(p,mic,male,defer);
  const show=()=>apply(state.p,false);
  const sides=()=>paired(tab)?[...side]:[''];
  const selected=()=>joint[tab]+(side==='l'&&paired(tab)?3:0);
  const held=()=>mic&&(!initial.equipment||initial.equipment==='hand')?(hands(state.p[79]).swap?'l':'r'):'';
  const info=()=>note.textContent=tab===4&&held()?(held()==='r'?'右':'左')+'手はマイク使用中。指の形はマイクを外すと反映':'点をタップで部位選択 ・ 引っ張って移動';
  function refresh(){
    find('undo').disabled=!undo.length;find('redo').disabled=!redo.length;
    tabs.forEach((_,i)=>find('t'+i).classList.toggle('used',['','r','l'].some(s=>state.picks[i+s]!=null)));
    for(const [i,b] of [...list.querySelectorAll('button')].entries())
      b.classList.toggle('on',sides().every(s=>state.picks[tab+s]===i));
    show();
  }
  function change(next){
    undo.push(state);redo.length=0;state=next;refresh();
  }
  function result(i,source=state){
    const p=copy(source.p),base=source.base,clear=i<0;
    const [,a,b,c]=clear?[]:choices[i];
    const put=(j,q)=>p.splice(j*4,4,...q);
    const reset=(j,src)=>put(j,src?src.slice(j*4,j*4+4):rig.neutral(j));
    const limb=(j,s,u,v)=>{const dir=d=>d&&[s*d[0],d[1],d[2]];rig.poseLimb(p,j,dir(u),dir(v));};
    if(tab===0||tab===11){
      if(clear)return copy(initial);
      const src=tab===11?a:a>0?builtin(a):null;
      for(let j=0;j<18;j++)reset(j,src);
      if(src)p.splice(72,3,...src.slice(72,75));
      else{
        apply(p);
        for(const s of [-1,1]){
          limb(s<0?6:9,s,[.14,-1,0]);
          limb(s<0?12:15,s,[a===-1?.34:0,-1,0]);
        }
      }
      if(tab===11)p[79]=a[79];else rig.profile().settle(p,true);
    }else for(const key of sides()){
      const j=joint[tab]+(key==='l'?3:0),sign=key==='r'?-1:1;
      const anchor=source.anchors?.[tab+key]||base;
      if(tab===4){
        const h=hands(p[79]);h[key]=clear?hands(anchor[79])[key]:a;p[79]=encode(h);continue;
      }
      if(clear){
        reset(j,anchor);
        if(tab===1||tab===8)reset(j+1,anchor);
        if(tab===5)reset(4,anchor);
        if(tab===7)p.splice(72,3,...anchor.slice(72,75));
        continue;
      }
      apply(p);
      if(tab===1||tab===8)limb(j,sign,a,b);
      else if(tab===2||tab===9)rig.poseLimb(p,j-1,null,null,a);
      else if(tab===5){
        reset(4);reset(5);
        for(const k of [4,5]){apply(p);put(k,rig.neck(k,[a,b,c],male));}
      }else if(tab===6||tab===7){
        reset(j);apply(p);rig.partMove(p,j,zero,[a,b,c],true,new Set(),[]);
      }else put(j,rig.rotate(j,rig.neutral(j),a,b*(a===0?1:-sign)*Math.PI/180,'character'));
    }
    if(tab>=7&&tab<=10)rig.profile().settle(p,true);
    return respectLocks(p,source.p);
  }
  function respectLocks(p,prev){
    for(const j of locks){
      if(j<18)p.splice(j*4,4,...prev.slice(j*4,j*4+4));
      if(j===18)p.splice(72,3,...prev.slice(72,75));
      if(j===19||j===20){
        const h=hands(p[79]),k=j===19?'l':'r';h[k]=hands(prev[79])[k];p[79]=encode(h);
      }
    }
    return p;
  }
  function choose(i){
    const p=result(i),whole=tab===0||tab===11,picks=whole?{}:{...state.picks};
    const anchors=whole?{}:{...state.anchors};
    for(const s of sides()){
      if(!whole&&i>=0&&!anchors[tab+s])anchors[tab+s]=state.p;
      if(i<0)delete anchors[tab+s];
      if(i<0)delete picks[tab+s];else picks[tab+s]=i;
      if(tab===1||tab===8){
        delete picks[tab+1+s];delete anchors[tab+1+s];
      }
    }
    change({p,base:whole?copy(p):state.base,picks,anchors});
  }
  function gallery(){
    cancelAnimationFrame(frame);
    choices=presets[tab]||library();
    list.replaceChildren();list.scrollTop=0;
    tabs.forEach((_,i)=>find('t'+i).classList.toggle('on',i===tab));
    for(const k of ['r','rl','l']){
      find(k).disabled=!paired(tab);find(k).classList.toggle('on',paired(tab)&&k===side);
    }
    find('clear').textContent=tab===0||tab===11?'全て戻す':'部位解除';
    rig.select(selected());info();
    if(!choices.length)list.innerHTML='<p>「辞書保存」で登録したポーズをここから選べます。</p>';
    const source=state;
    const canvases=choices.map(([name],i)=>{
      const btn=document.createElement('button'),canvas=document.createElement('canvas'),label=document.createElement('span');
      label.textContent=name;btn.title=name;canvas.width=canvas.height=128;
      btn.append(canvas,label);list.append(btn);btn.onclick=()=>choose(i);return canvas;
    });
    refresh();
    let n=0;
    function batch(){
      const end=Math.min(n+3,choices.length);
      for(;n<end;n++){
        if(tab===4)rig.handTile(canvases[n],side==='l'?'l':'r',choices[n][1]);
        else{
          const p=result(n,source);p.fill(0,75,79);
          if(tab===5){apply(p);rig.closeup(canvases[n],'neck',true);}
          else rig.card(canvases[n],p,mic,male,[2,3,6].includes(tab));
        }
      }
      show();
      if(n<choices.length)frame=requestAnimationFrame(batch);
    }
    frame=requestAnimationFrame(batch);
  }
  function direct(j){
    if(locks.includes(j))return null;
    const before=state;
    rig.select(j);apply(before.p);
    const {step}=rig.partMove(copy(before.p),j,zero,zero,true,new Set(),locks);
    let started=false;
    const move=delta=>{
      const p=copy(before.p);apply(p);
      rig.partMove(p,j,delta.map(d=>d/step),zero,true,new Set(),locks);
      const picks={...before.picks};
      for(const [key] of Object.entries(picks)){
        const t=parseInt(key),n=joint[t]+(key.endsWith('l')?3:0);
        if(t===4||t===0||t===11)continue;
        const start=t===5?4:n,end=t===1||t===8?n+2:n+1;
        if(p.slice(start*4,end*4).some((x,k)=>Math.abs(x-before.p[start*4+k])>1e-6))delete picks[key];
      }
      const next={...before,p,picks};
      if(!started){started=true;change(next);}else{state=next;show();}
    };
    move.tap=()=>{
      tab=[7,7,6,6,5,5,1,2,3,1,2,3,8,9,10,8,9,10][j];
      if(paired(tab))side=j<9||j===12||j===13||j===14?'r':'l';
      gallery();rig.select(j);
    };
    return move;
  }
  function fine(){
    cancelAnimationFrame(frame);pad=document.createElement('div');
    app.append(pad);head.hidden=bodyBox.hidden=true;
    function finish(p){
      pad.remove();pad=null;head.hidden=bodyBox.hidden=false;drag(direct);
      if(p)change({...state,p:copy(p),picks:{}});
      gallery();rig.pins(points);
    }
    points=true;find('pins').classList.add('on');
    drag(partEditor(pad,{initial:state.p,joints,poses:[],locks,start:selected(),
      fit:p=>rig.profile().contact(p,'contact'),save:finish,cancel:()=>finish(),
      preview:(base,j,offset,angles,linked,fixed)=>{
        const p=copy(base);apply(p);rig.select(j);
        const status=rig.partMove(p,j,offset,angles,linked,fixed,locks);
        apply(p,false);return {...status,p};
      }}));
  }
  function store(){
    form=document.createElement('form');form.className='mkHead';
    form.innerHTML='<input placeholder="ポーズ名" aria-label="ポーズ名" required maxlength="36"><button type="button">取消</button><button class="accent">保存</button>';
    app.append(form);head.hidden=true;
    const input=form.firstChild;
    const close=()=>{form.remove();form=null;head.hidden=false;};
    form.querySelector('button').onclick=close;
    form.onsubmit=e=>{
      e.preventDefault();
      try{register(input.value.trim(),state.p);}
      catch(err){input.setCustomValidity(err.message);input.reportValidity();return;}
      close();if(tab===11)gallery();show();note.textContent='辞書の「自作」に保存しました';
    };
    input.oninput=()=>input.setCustomValidity('');input.focus();
  }
  head.onclick=bodyBox.onclick=tools.onclick=e=>{
    const k=e.target.dataset.mk;if(!k)return;
    if(k==='cancel')return cancel();
    if(k==='apply')return save(state.p);
    if(k==='store')return store();
    if(k==='pad'){if(!form)fine();return;}
    if(k==='pins'){points=!points;rig.pins(points);find(k).classList.toggle('on',points);return;}
    if(['reset','side','back','focus'].includes(k))return rig.view(k);
    if(k==='undo'||k==='redo'){
      const [src,dest]=k==='undo'?[undo,redo]:[redo,undo];
      if(!src.length)return;
      dest.push(state);state=src.pop();
    }else if(k==='clear')choose(-1);
    else if(k==='flip'){
      const q=copy(state.p);q[78]=0;apply(q);
      const p=copy(rig.mirror(q));p.splice(75,4,...state.p.slice(75,79));
      p[79]=encode({...hands(p[79]),swap:hands(q[79]).swap});
      change({...state,p:respectLocks(p,state.p),picks:{},anchors:{}});
    }else if(k.startsWith('t'))tab=Number(k.slice(1));
    else side=k;
    gallery();
  };
  drag(direct);find('pins').classList.add('on');gallery();
  return {dispose(){
    cancelAnimationFrame(frame);head.remove();tools.remove();bodyBox.remove();form?.remove();pad?.remove();
    app.classList.remove('making');
  }};
}
