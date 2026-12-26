import {collect,pasteMotion,removeMotion} from './motion-copy.js';
import {partAt,foundationUI,stanceGrid} from './foundation-ui.js';
import {placeKnots} from './timeline.js';
import {defaults} from './foundation.js';
import {changedParts,zones} from './studio-adjust.js';
import {all,bodyPicker,combine} from './parts.js';
import {hands} from './hands.js';
import {id,joints,clamp} from './animation.js';
import {ms,endOf} from './routine.js';
import {activePoseIds,planHolds,bakeMotion,syncEnds,affected,applyEdits,blankEdits,blocked,connect,freeze,inSpan,intersects,movePoint,point,put,rebuild,selection,seams} from './edit-points.js';

const clone=structuredClone;
const starKey='town:studio:favoritePoses';
const label=ids=>all.every(j=>ids.includes(j))?'全身':zones.filter(([,g])=>intersects(ids,g)).map(([n])=>n).join('・');
const row=(...parts)=>'<div class="ecRow">'+parts.join('')+'</div>';
const btn=(key,text,cls='')=>'<button type="button" class="'+cls+'" data-ec="'+key+'">'+text+'</button>';
const pct=x=>Math.round(x*1000)/10+'%';
const fmt=x=>Number(x.toFixed(3))+'秒';
const empty=blankEdits();
const same=(x,y)=>Math.abs(x-y)<.0005;
const nearest=(list,x)=>list.reduce((a,b)=>Math.abs(a-x)<Math.abs(b-x)?a:b,x+10000);

export function easyControls(api){
  const {app,view,rig,anim,now,seek,current,stop,change,render,message,esc,run,trial,book}=api;
  const $=s=>app.querySelector(s);
  const r=()=>current().routine;
  const data=()=>r()?.edits||empty;
  const edit=()=>r().edits??=blankEdits();
  const time=()=>ms(now());
  const state=()=>trial().pointState??={keys:[],ids:all.slice(),snap:true};
  const beats=()=>trial().grid??=(api.beats());
  const next=(t=time())=>beats().find(x=>x>t+.001)??current().duration;
  const prev=(t=time())=>beats().findLast(x=>x<t-.001)??0;
  const atBeat=(t=time())=>beats().findLast(x=>x<=t+.001)??0;
  const title=t=>{const b=beats(),i=Math.max(0,b.findLastIndex(x=>x<=t+.001));return (i+1)+'拍'+(same(t,b[i]||0)?'':'・'+fmt(t));};
  const times=()=>selection(data(),state().keys,state().range);
  const span=()=>{const list=times();return list.length>1?[list[0],list.at(-1)]:[time(),time()];};
  const pointHere=()=>data().points.findLast(k=>same(time(),k.at));
  const frame=t=>anim.sample(current(),t);
  const neutral=p=>Object.assign(anim.relative(p.slice()),{toes:p.toes});
  function env(c=current()){
    const profile=rig.profile(),raw={...c,routine:{...c.routine,edits:{...c.routine.edits,locks:[],mic:[]}}};
    return {T:api.T,profile,mount:api.mount,offset:anim.offset,neutral,body:profile.body(),
      sample:t=>anim.sample(c,t),raw:t=>anim.sample(raw,t)};
  }
  function edgeStamp(v,slot){
    if(slot==='entry')return v.at;
    if(slot==='peak')return ms(v.at+v.length/2);
    const end=endOf(v),a=Math.max(v.at,atBeat(end-.003));
    return Math.min(end-.001,ms(a+.75*(end-a)));
  }
  // Original motion is the mix of steps and pasted clips without authored
  // holds, links, guards or locks. Never sample a previous playback frame.
  function sourceOf(c){
    const edits={...blankEdits(),clips:c.routine?.edits?.clips};
    const base={...c,routine:{...c.routine,edits}};
    return t=>anim.sample(base,t);
  }
  function prepare(c=current(),commit=false){
    if(!c.routine)return c;
    const d=c.routine.edits??=blankEdits();
    syncEnds(d,c.routine.regions,edgeStamp,commit,c.routine.poseOrder);
    planHolds(c.routine);
    let source;
    for(const k of d.points){
      if(!k.keep){delete k.motion;continue;}
      let end=Math.max(...k.ids.map(i=>Math.min(k.stops?.[i]??Infinity,k.until??Infinity,c.duration)));
      if(c.routine.blank){
        // The silent canvas has no moving backing beyond its last band.
        let last=k.at;
        for(const v of c.routine.regions||[])last=Math.max(last,endOf(v));
        for(const v of d.clips||[])last=Math.max(last,v.end);
        end=Math.min(end,last);
      }
      source??=sourceOf(c);
      k.motion=bakeMotion(api.T,k,Math.max(end,k.at),source,neutral);
    }
    if(d.locks.length||d.mic.some(m=>m.guard))rebuild(d,env(c));
    if(commit)for(const k of d.points)if(k.edgeId&&!k.thumb)k.thumb=poseThumb(anim.sample(c,k.at));
    return c;
  }
  function clear(){
    Object.assign(state(),{keys:[],range:null,multi:false,start:null,customParts:false,clipOnly:false});
  }
  function select(k){
    const s=state();
    if(s.multi){
      s.keys=s.keys.includes(k.id)?s.keys.filter(x=>x!==k.id):s.keys.concat(k.id);
      if(!s.customParts){
        const union=[...new Set(data().points.filter(v=>s.keys.includes(v.id)).flatMap(v=>v.ids))];
        s.ids=union.length?union:all.slice();
      }
    }else if(s.start==null){clear();s.keys=[k.id];s.ids=k.ids.slice();}
    seek(k.at);sync();
  }
  function range(){
    const s=state();
    if(s.start==null){
      clear();s.start=time();message('終点に移動し「終点」をタップ');
    }else{
      if(same(s.start,time()))return message('違う時刻を選んでください');
      s.range=[s.start,time()].sort((a,b)=>a-b);s.start=null;
    }
    sync();
  }
  let dispose,dialog,preview,restoreDialog,backDialog;
  function close(){
    dialog?.remove();dialog=null;backDialog=null;
    if(restoreDialog){const fn=restoreDialog;restoreDialog=null;fn();}
  }
  function panel(name,html,fn,back){
    close();stop();dialog=document.createElement('section');dialog.className='ecPanel';
    dialog.innerHTML=row(btn('back','‹ 戻る'),'<strong>'+esc(name)+'</strong>',btn('cancel','取消'))+html;
    app.append(dialog);backDialog=back;
    dialog.onclick=e=>{
      const el=e.target.closest('[data-ec]');if(!el)return;
      e.stopPropagation();const [key,n]=el.dataset.ec.split(':');
      if(key==='cancel'||key==='back'){const b=backDialog;close();if(key==='back')b?.();return;}
      run(()=>fn(key,n,el));
    };
    return dialog;
  }
  function parts(done,initial=state().ids,back){
    const s={ids:initial.slice(),lock:[]};
    const el=panel('部位を選択','<div class="ecBody"></div>'+row(btn('use','この部位を使う','accent')),()=>{
      if(!s.ids.length)return message('部位を選んでください');
      close();done(s.ids);
    },back);
    const box=el.querySelector('.ecBody');
    box.addEventListener('click',e=>{
      if(e.target.closest('[data-part]')&&s.ids.length===all.length)s.ids=[];
    },true);
    bodyPicker(box,s,()=>{});
  }
  function target(done,back){parts(ids=>{state().ids=ids;state().customParts=true;sync();done?.();},state().ids,back);}
  function save(p,base,name,ids=all){
    const el=panel('ポーズを保存','<input id="ecName" maxlength="60" placeholder="ポーズ名" value="'+esc(name||'')+'">'+
      row(btn('whole','全身',ids.length===all.length?'on':''),btn('part',ids.length===all.length?'部位を選ぶ':label(ids),ids.length===all.length?'':'on'))+row(btn('save','自作に保存','accent')),(key)=>{
      const name=$('#ecName').value.trim();
      if(key==='whole')return save(p,base,name,all);
      if(key==='part')return parts(mask=>save(p,base,name,mask),ids,()=>save(p,base,name,ids));
      if(!name)return message('ポーズ名を入れてください');
      const value=neutral(p),mask=ids.slice();
      value.fill(0,75,76);value.fill(0,77,79);
      const item={id:id(),version:id(),savedExplicitly:true,type:'ポーズ',name,clip:api.poseOf(value),poseIds:mask,
        storedPose:{p:value.slice(),base:clone({...base,toes:p.toes})},image:rig.snapshot(true)};
      close();api.add(item);message('自作に保存 ・ '+label(mask));
    });
    el.querySelector('input').select();
  }
  const lengths=[.25,.5,1,2,4,8];
  const beatLabel=n=>n===.25?'¼拍':n===.5?'½拍':n+'拍';
  // Work in beat coordinates so a changing tempo and a start between beats
  // both preserve the requested beat length.
  function beatEnd(at,n){
    const grid=beats(),i=grid.findLastIndex(t=>t<=at);
    const a=grid[i]??0,b=grid[i+1]??current().duration;
    const x=Math.max(0,i)+n+(at-a)/Math.max(.001,b-a),j=Math.floor(x);
    const l=grid[j]??current().duration,h=grid[j+1]??current().duration;
    return ms(Math.min(current().duration,l+(h-l)*(x-j)));
  }
  function lengthLabel(at,end){
    if(end==null)return '次まで';
    const n=lengths.find(n=>same(beatEnd(at,n),end));
    return n?beatLabel(n):fmt(ms(end-at));
  }
  function chooseLength(at,end,done,back){
    const max=ms(current().duration-at);
    if(max<=0)return message('曲の終わりより前を選んでください');
    const value=ms((end??beatEnd(at,1))-at);
    const el=panel('ポーズの持続時間',row(...lengths.map(n=>btn('beats:'+n,beatLabel(n),end!=null&&same(beatEnd(at,n),end)?'on':'')))+
      row('秒数','<input aria-label="持続秒数" type="number" inputmode="decimal" step=".001" min=".001" max="'+max+'" value="'+value+'">',btn('seconds','秒で指定','accent'))+
      row(btn('untilNext','次の指定まで',end==null?'on':''),btn('untilEnd','曲の最後まで')), (op,n)=>{
        const to=op==='untilNext'?undefined:op==='untilEnd'?current().duration:
          op==='beats'?beatEnd(at,+n):ms(at+Number(el.querySelector('input').value));
        if(to!=null&&(!Number.isFinite(to)||to<=at||to>current().duration+.0005))return message('0秒より長く、残り'+fmt(max)+'以内で指定してください');
        close();done(to);
      },back);
    el.classList.add('ecDuration');
  }
  function holdEnd(k){
    const end=k.until??current().duration;
    return k.stops?Math.max(...k.ids.map(i=>Math.min(k.stops[i]??end,end))):end;
  }
  function resizeHold(k,end){
    if(blocked(data(),k.at,k.ids))return message('先に固定を解除してください');
    change(()=>{
      k.until=end;k.authored=true;
      if(end==null)delete k.rangeOnly;
      clear();select(k);
    });
  }
  function buildKey(p,ids,base,at,name,thumb){
    return point(neutral(p),ids,{id:id(),at,authored:true,base:clone(base),name,thumb});
  }
  function record(k,d=edit()){
    // A deliberate edit takes priority from its instant. Leave earlier samples
    // of an existing curve alone, including every fixed boundary.
    k.poseOrder=r().poseOrder||0;k.rangeOnly??=false;put(d,k);
  }
  function direct({touch,initial,base,kind,mask,at=time(),name,sequence,context,edge}={}){
    stop();close();
    const range=!context&&!edge&&state().range;
    if(range&&!sequence){at=range[0];if(touch)initial??=frame(time());else seek(at);}
    const c=context?.clip||current(),d=c.routine?.edits||empty;
    const prior=d.points.findLast(k=>k.at<=at);
    const p=initial||anim.sample(c,at),locks=[...new Set(d.locks.filter(l=>inSpan(l,at)).flatMap(l=>l.ids))];
    const cfg=clone(base||(prior?.until==null||at<prior.until?prior?.base:null)||defaults());
    cfg.toes=p.toes;
    if(p[76]>.001){cfg.kind=2;cfg.height=p[76]*100;}
    else if(cfg.kind===2)cfg.kind=0;
    if(touch&&locks.includes(touch.i))return message('この部位は固定中です。鍵から解除できます');
    if(!context&&!edge&&!initial&&kind==null){
      const existing=d.points.findLast(k=>same(k.at,at)&&edgeNames.includes(k.name));
      if(existing)edge=existing.name;
    }
    const nextAt=next(at);
    const opts={camera:sequence,undoLast:!context&&api.canUndo()?()=>{dispose();dispose=null;api.undo();}:null,next:!context&&nextAt>at,save:(v,b)=>save(v,b,name||title(at))};
    const selected=state().customParts?state().ids:null;
    const existing=d.points.findLast(k=>same(k.at,at)&&(!selected||intersects(selected,k.ids)));
    opts.keep=!initial&&!!existing?.keep;
    const band=!!c.routine?.regions?.some(v=>v.at<=at&&at<endOf(v))||d.clips?.some(v=>v.at<=at&&at<v.end);
    const inserted=!sequence&&!edge&&(initial||kind!=null);
    const inside=d.points.findLast(k=>k.until>at&&k.at<=at&&k.authored&&
      (touch?activePoseIds(k,at).includes(touch.i):selected?intersects(activePoseIds(k,at),selected):true));
    opts.until=range?range[1]:inserted?(band||!c.routine?.blank?beatEnd(at,1):undefined):
      existing?existing.until:inside?.until;
    opts.durationLabel=end=>'持続 '+lengthLabel(at,end);
    opts.duration=(end,done)=>chooseLength(at,end,done);
    opts.target=(j,mirror)=>{
      const group=zones.findIndex(([,ids])=>ids.includes(j));
      if(group>=0){
        if(mirror&&group<4)return [group<2?'両腕':'両脚',zones[group][1].concat(zones[group^1][1])];
        return zones[group];
      }
      const ids=mask||selected||existing?.ids||context?.mask||all;
      return [ids.length===all.length?'全身':label(ids).includes('・')?'選択部位':label(ids),ids];
    };
    opts.snap=(into,ids)=>mergePose(into,{p:sourceOf(c)(at),ids},at);
    if(edgeNames.includes(edge))opts.edge=edgeTools(at,edge);
    if(context){context.pause(true);$('main').prepend(view);}
    dispose=foundationUI({app,view,rig,male:api.male(),initial:p,existing:kind==null?{base:cfg}:null,
      kind,range:edge||title(at),touch,locks,sequence:opts,adjusting:true,
      finish:(value,opened,camera)=>{
        const thumb=value&&rig.snapshot(true);
        dispose();dispose=null;
        if(context){context.home.prepend(view);context.pause(false);}
        close();if(!value){if(!context)render();return;}
        const changed=affected(opened,value.p,changedParts,rig.profile().toeDefaults)
          .filter(j=>!value.limbs||value.limbs.includes(j));
        const ids=[...new Set([...(mask||[]),...(value.pasted||[]),...changed])].filter(j=>!locks.includes(j));
        if(!ids.length)ids.push(...(selected||existing?.ids||context?.mask||all).filter(j=>!locks.includes(j)));
        if(!ids.length)return message('この位置は固定中です');
        const k=buildKey(value.p,ids,value.base,at,edge||name||label(ids),thumb,c);
        k.keep=value.keep;
        if(value.until>at)k.until=value.until;
        if(range&&k.until===range[1])k.rangeOnly=true;
        if(context){context.accept(k,neutral(value.p));return;}
        change(()=>{record(k);clear();state().keys=[k.id];state().ids=ids;seek(at);});
        if(camera&&nextAt>at){
          const nextPose=frame(nextAt);
          if(!data().points.some(p=>p.at===nextAt)){
            const carried=combine(nextPose,value.p,ids);
            if(!ids.includes(18))carried[76]=nextPose[76];
            carried[75]=nextPose[75];carried[77]=nextPose[77];carried[78]=nextPose[78];
            carried.toes=value.p.toes||nextPose.toes;carried.equipment=nextPose.equipment;
            seek(nextAt);direct({initial:carried,base:value.base,sequence:camera,mask:ids});
          }else{seek(nextAt);direct({sequence:camera});}
        }
      }});
  }
  function touch(e){
    if(!trial()||dispose||!e.isPrimary||e.target.closest('button:not(.pin),select,input')||api.busy())return;
    if(!$('#sheet').hidden&&!preview)return;
    const rect=view.getBoundingClientRect(),hit=partAt(rig,e.clientX-rect.left,e.clientY-rect.top);
    if(!hit)return;
    const context=preview?.();
    e.preventDefault();e.stopImmediatePropagation();
    direct({touch:{...hit,event:e,left:rect.left,top:rect.top,plane:rig.bodyPlane()},context,at:context?.at});
  }
  view.addEventListener('pointerdown',touch,true);
  function gallery(tab=0,edge,accept,back){
    const nav=row(...['基本姿勢','既存ポーズ','自作・★'].map((n,i)=>accept&&!i?'':btn('tab:'+i,n,tab===i?'on':'')),accept?'':btn('more','詳細'));
    let stars=new Set();
    try{stars=new Set(JSON.parse(localStorage.getItem(starKey)||'[]'));}catch{}
    const cards=api.catalog().filter(o=>o.group!==-3).filter(o=>tab===2?o.id.includes('/own/')||stars.has('builtin:'+o.id.split('/')[1]):!o.id.includes('/own/'));
    const own=o=>book().library.find(i=>'pose/own/'+i.id===o.id);
    const pane=panel(accept?edge+'に貼る':edge||'ポーズ',nav+'<div class="ecCards"></div>',(op,n)=>{
      if(op==='tab')return gallery(+n,edge,accept,back);
      if(op==='more'){close();return api.chooser('pose');}
      const o=cards[+n],v=o.make(),saved=own(o);
      if(op==='star'){
        const key='builtin:'+o.id.split('/')[1];
        if(stars.has(key))stars.delete(key);else stars.add(key);
        localStorage.setItem(starKey,JSON.stringify([...stars]));return gallery(tab,edge,accept,back);
      }
      const apply=mask=>{
        if(!accept&&!edge&&state().customParts)mask=mask.filter(j=>state().ids.includes(j));
        if(!mask.length)return message('選択した部位はこのポーズに含まれていません');
        const now=frame(!accept&&!edge&&state().range?state().range[0]:time()),p=(saved?.storedPose?.p||v.p).slice();
        for(let j=0;j<3;j++)p[72+j]+=anim.offset[j];
        if(accept){
          p.toes=saved?.storedPose?.base?.toes;
          close();return accept({p,ids:mask,base:saved?.storedPose?.base});
        }
        const initial=combine(now,p,mask);
        initial[75]=now[75];initial[77]=now[77];initial[78]=now[78];initial.equipment=now.equipment;
        initial.toes=[14,17].map((j,i)=>mask.includes(j)?saved?.storedPose?.base?.toes?.[i]||null:now.toes?.[i]||null);
        if(!mask.includes(18))initial[76]=now[76];
        direct({initial,base:saved?.storedPose?.base,mask,name:o.name,edge});
      };
      if(op==='part')return parts(apply,saved?.poseIds||all,()=>gallery(tab,edge,accept,back));
      apply(saved?.poseIds||all);
    },back);
    const box=pane.querySelector('.ecCards');
    if(!tab)return stanceGrid(box,kind=>direct({kind,mask:all,edge}));
    box.classList.add('ecList');
    box.innerHTML=cards.map((o,i)=>{
      const item=own(o),n=Number(o.id.split('/')[1]),k=n%100;
      const url=item?.image||api.asset(n>=100?'idol-gallery.webp':'gallery.webp').href;
      const bg=item?.image?'center/cover':k%10*100/9+'% '+Math.floor(k/10)*100/(n>=100?11:9)+'% /1000% '+(n>=100?'1200%':'1000%');
      return '<div>'+btn('pose:'+i,'<i style="background:url(&quot;'+esc(url)+'&quot;) '+bg+'"></i><span>'+esc(o.name)+'</span>','ecPic')+
        (item?'':btn('star:'+i,stars.has('builtin:'+n)?'★':'☆','ecStar'))+btn('part:'+i,item?.poseIds?label(item.poseIds):'部分','ecPart')+'</div>';
    }).join('')||'<p>既存ポーズの☆でお気に入りに登録できます</p>';
  }
  function join(){
    const list=times(),s=state();
    if(list.length<2)return panel('つなぎ',row(btn('range','範囲を選ぶ'),btn('multi','点を複数選ぶ'))+
      row(btn('old','従来のつなぎ・詳細')),op=>{close();if(op==='old')api.legacy('ezTiming');else action(op);});
    const a=list[0],b=list.at(-1);
    const cuts=s.range?seams(r().regions||[],a,b,s.ids):[];
    const onlySteps=!data().points.some(k=>inSpan({at:a,end:b},k.at)&&intersects(k.ids,s.ids));
    const el=panel((s.range?'範囲':s.keys.length+'点')+' ・ '+fmt(a)+' 〜 '+fmt(b),row(btn('part',label(s.ids)+' ▾','on'),
      '<select aria-label="つなぎ方"><option value="soft">ソフト</option><option value="sharp">キレ</option><option value="linear">一定</option><option value="wait">タメ</option></select>')+
      (cuts.length?row('<label><input type="checkbox" '+(onlySteps?'checked':'')+'> ステップの境目だけつなぐ</label>'):'')+
      ['始めの静止','終わりの静止'].map(n=>row(n,'<input type="range" min="0" max="80" value="0" aria-label="'+n+'"><output>0%</output>')).join('')+
      row(btn('test','試す'),btn('remove','つなぎを消す'),btn('join',data().links.some(v=>v.at<b&&v.end>a&&intersects(v.ids,s.ids))?'再適用':'つなぐ','accent')),op=>{
      if(op==='part')return target(join,join);
      const [start,stopAt]=el.querySelectorAll('input[type=range]');
      const edges=el.querySelector('input[type=checkbox]')?.checked;
      const options={keys:s.range?null:s.keys.slice(),style:el.querySelector('select').value,wait:start.value/100,rest:stopAt.value/100,remove:op==='remove'};
      if(options.wait+options.rest>=1)return message('動く時間を残してください');
      const apply=(d,c)=>{
        if(edges)connect(d,list,s.ids,env(c),{...options,cuts});
        else connect(d,list,s.ids,env(c),options);
      };
      if(op==='test'){
        const c=current(),d=clone(data());c.routine={...c.routine,edits:d};
        apply(d,c);prepare(c);return audition(c,a,b);
      }
      close();
      change(()=>{const d=edit();apply(d,current());});
      if(!options.remove)api.play(a,b);
    });
    el.oninput=e=>{if(e.target.type==='range')e.target.nextElementSibling.textContent=e.target.value+'%';};
  }
  function audition(c,a,b){
    restoreDialog?.();
    let raf;const start=performance.now();
    const tick=()=>{
      const x=a+((performance.now()-start)/1000)%(b-a);
      api.show(anim.sample(c,x));raf=requestAnimationFrame(tick);
    };
    restoreDialog=()=>{cancelAnimationFrame(raf);api.show(frame(time()));};tick();
  }
  function lock(){
    const s=state(),[a,b]=span(),d=data();
    const names=['腰','背中','胸','上胸','首','頭','右肩','右肘','右手','左肩','左肘','左手','右股','右膝','右足','左股','左膝','左足'];
    const ref=s.ids.includes(0)?0:s.ids.includes(6)?6:s.ids.includes(9)?9:0;
    const el=panel('固定 ・ '+fmt(a)+(a===b?' の点':' 〜 '+fmt(b)),row(btn('part',label(s.ids)+' ▾','on'),btn('space','空間固定'),btn('relative','相対位置固定','accent'))+
      row('相対基準','<select aria-label="固定の基準">'+names.map((n,i)=>'<option value="'+i+'" '+(i===ref?'selected':'')+'>'+n+'</option>').join('')+'</select>',
      '<label><input type="checkbox" checked> 回転にも追従</label>')+
      d.locks.map((l,i)=>row('<span>🔒 '+label(l.ids)+' '+(l.ref<0?'空間':names[l.ref])+' '+fmt(l.at)+(l.end===l.at?'':'〜'+fmt(l.end))+'</span>',btn('unlock:'+i,'解除'))).join(''),(op,n)=>{
        if(op==='part')return target(lock,lock);
        const ref=op==='space'?-1:Number(el.querySelector('select').value),rotate=el.querySelector('input').checked;
        close();change(()=>{
          if(op==='unlock'){edit().locks.splice(+n,1);return;}
          const ids=[...new Set(s.ids.flatMap(j=>j===8?[6,7,8]:j===11?[9,10,11]:j===14?[12,13,14]:j===17?[15,16,17]:[j]))];
          freeze(edit(),{at:a,end:b,ids,ref,rotate},env());
        });
      });
  }
  function microphone(){
    const [a,b]=span(),end=b===a?next(a):b,old=data().mic.findLast(v=>inSpan(v,a));
    const p=frame(a),mic=[...(old?.mic||p.mic||[0,0,0,0,0])];
    const el=panel('マイク ・ '+fmt(a)+' 〜 '+fmt(end),row(btn('normal','普通に持つ',mic[0]===2?'':'on'),btn('arm','前腕に沿わせる',mic[0]===2?'on':''))+
      ['前後','ひねり','左右'].map((n,i)=>row(n,'<input aria-label="'+n+'" type="range" min="-180" max="180" value="'+mic[1+i]+'"><output>'+mic[1+i]+'°</output>')).join('')+
      row('<label><input type="checkbox" '+(old?.guard?'checked':'')+'> 顔を避ける</label>',btn('equipment','装備変更'),btn('apply','決定','accent')),op=>{
      if(op==='equipment'){close();return api.equipment();}
      if(op==='apply'){
        const guard=el.querySelector('[type=checkbox]').checked;
        close();change(()=>{
          const d=edit();
          d.mic=d.mic.filter(v=>v.at!==a||v.end!==end);
          d.mic.push({at:a,end,mic,guard,ids:hands(p[79]).swap?[9,10]:[6,7]});
        });return;
      }
      mic[0]=op==='arm'?2:0;
      for(const key of ['arm','normal'])el.querySelector('[data-ec='+key+']').classList.toggle('on',key===op);
      show();
    });
    function show(){
      const out=p.slice();out.equipment=p.equipment;out.toes=p.toes;out.mic=mic;
      if(el.querySelector('[type=checkbox]').checked)rig.profile().guardMic(out,api.mount,hands(p[79]).swap);
      api.show(out);
    }
    el.oninput=e=>{
      if(e.target.type==='range'){
        const i=[...el.querySelectorAll('[type=range]')].indexOf(e.target);
        mic[i+1]=+e.target.value;e.target.nextElementSibling.textContent=e.target.value+'°';
      }
      show();
    };
    restoreDialog=()=>api.show(p);
  }
  function applied(){
    const d=data(),list=[];
    function layers(items,path=[]){
      (items||[]).forEach((v,i)=>{
        if(time()<v.at||time()>=endOf(v))return;
        if(v.children)layers(v.children,[...path,i]);
        else list.push({v,path,i,items});
      });
    }
    layers(r().regions);
    const t=time(),shown=new Set();
    for(let i=d.points.length-1;i>=0;i--){
      const v=d.points[i];
      if(!same(v.at,t)&&!v.authored)continue;
      const active=activePoseIds(v,t);
      if(active.some(j=>!shown.has(j)))list.push({type:'points',v,i,active});
      for(const j of active)shown.add(j);
    }
    for(const type of ['links','clips','mic','locks'])(d[type]||[]).forEach((v,i)=>{
      if(type==='clips'?v.at<=t&&t<v.end:inSpan(v,t))list.push({type,v,i});
    });
    const names={clips:'貼り付けた動き',points:'ポーズ',links:'つなぎ',locks:'🔒 固定',mic:'マイク'};
    panel('適用中 ・ '+title(time()),row(btn('add','＋ 混ぜる','accent'),btn('save','ポーズ保存'),btn('clip','区間保存'),btn('mic','マイク'))+
      list.map(({type,v,active},k)=>row('<span>'+esc(v.name||names[type]||v.type)+'<small>'+label(active||v.ids||all)+'</small></span>',
        type==='points'?btn('duration:'+k,'持続 '+lengthLabel(v.at,v.until)):'',
        btn('edit:'+k,'編集'),!type?btn('pick:'+k,'変更'):'',btn('del:'+k,type==='locks'?'解除':'削除','danger'))).join('')+
      row(btn('clear','選択解除'),btn('more','従来の操作')), (op,n)=>{
        close();
        if(n==null)return action(op);
        const {type,v,i,path,items}=list[+n];
        if(op==='duration')return chooseLength(v.at,v.until,end=>resizeHold(v,end),applied);
        if(op==='del'){
          if((type==='points'||type==='clips')&&blocked(d,v.at,v.ids))return message('固定を解除してください');
          change(()=>{
            if(type){edit()[type].splice(i,1);if(type==='points')unlink(v);return;}
            items.splice(i,1);
            for(let j=path.length-1;j>=0;j--){
              const parent=path.slice(0,j).reduce((a,b)=>a[b].children,r().regions),item=parent[path[j]];
              if(!item.children.length)parent.splice(path[j],1);
              else{item.name=item.children.map(c=>c.name).join(' ＋ ');item.ids=[...new Set(item.children.flatMap(c=>c.ids))];}
            }
          });return;
        }
        if(type==='points'||type==='clips')return direct();
        if(type==='locks')return lock();
        if(type==='mic')return microphone();
        if(type==='links'){clear();state().range=[v.at,v.end];state().ids=v.ids;return join();}
        if(v.type==='travel')return api.travel(v,path,i);
        api.chooser(v.type,{edit:v,path:path.length?path:null,slot:i,reselect:op==='pick'});
      });
  }
  function unlink(k){
    const d=edit();
    d.links=d.links.flatMap(l=>{
      if(!same(l.at,k.at)&&!same(l.end,k.at))return [l];
      const ids=l.ids.filter(j=>!k.ids.includes(j));return ids.length?[{...l,ids}]:[];
    });
  }
  function detail(k){
    panel(title(k.at)+' ・ '+label(k.ids),row(btn('duration','持続時間　'+lengthLabel(k.at,k.until),'on'))+row(btn('follow',k.keep?'✓ 元の動きを残す':'元の動きを残す',k.keep?'on':''),btn('snapPose','元の姿勢をスナップ'))+row(btn('edit','編集','on'),btn('copy','複製'),btn('save','保存'),btn('lock','固定'),btn('delete','削除','danger'))+
      row('時刻','<input type="number" step=".001" min="0" value="'+k.at+'">',btn('move','移動')),op=>{
        const at=Number(dialog.querySelector('input').value);close();
        if(op==='duration')return chooseLength(k.at,k.until,end=>resizeHold(k,end),()=>detail(k));
        if(op==='follow'||op==='snapPose')return change(()=>{
          if(blocked(data(),k.at,k.ids))throw Error('先に固定を解除してください');
          if(op==='follow'){k.keep=!k.keep;k.authored=true;}
          else{
            const p=sourceOf(current())(k.at);
            record(point(neutral(p),k.ids.slice(),{...k,base:undefined,thumb:poseThumb(p),keep:false,authored:true}));
          }
          seek(k.at);
        });
        if(op==='delete')return change(()=>{
          if(blocked(data(),k.at,k.ids))throw Error('先に固定を解除してください');
          const d=edit();d.points=d.points.filter(p=>p!==k);unlink(k);clear();
        });
        if(op==='move'||op==='copy')return change(()=>{
          if(!Number.isFinite(at)||at<0||at>current().duration)throw Error('時刻を確認してください');
          const to=op==='copy'&&at===k.at?next(at):ms(at);
          if(op==='copy'){
            if(to===k.at||data().points.some(v=>v.at===to&&intersects(k.ids,v.ids)))throw Error('空いている時刻を指定してください');
            record({...clone(k),edgeId:undefined,id:id(),at:to,until:k.until==null?undefined:ms(to+k.until-k.at)});
          }else{movePoint(edit(),k,to);unlink({...k,at:time()});}
          clear();seek(to);
        });
        action(op);
      });
  }
  // Both the beat cards and the open joint editor share a single-pose
  // clipboard. Never import the source clock, travel or locks.
  const edgeNames=['入り','抜き'];
  function edgeTimes(t){
    const a=atBeat(t),b=next(a);
    return [a,ms(a+(b-a)*.75),b];
  }
  function edgeSource(at,ids=all){
    const k=data().points.findLast(v=>same(at,v.at));
    return {p:frame(at),ids,base:k?.base};
  }
  function poseThumb(p){
    if(dispose)return rig.snapshot(true);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=112;
    rig.card(canvas,p,true,api.male());
    api.show(frame(time()));
    return canvas.toDataURL('image/webp',.78);
  }
  function copyPose(at,{p,ids,base}){
    const k=buildKey(p,ids.slice(),base,at,'コピー',poseThumb(p));
    delete k.until;
    clipboard=collect({...blankEdits(),points:[k]},{keys:[k.id],ids});
    moving=null;api.clearLegacy();sync();message(label(ids)+'の姿勢をコピーしました');
  }
  const hasPose=()=>clipboard?!clipboard.range&&clipboard.a===clipboard.b:!!api.legacyPose?.();
  function pasted(){
    if(!hasPose())return;
    if(!clipboard){
      const p=api.legacyPose().slice();
      for(let j=0;j<3;j++)p[72+j]+=anim.offset[j];
      return {p,ids:all};
    }
    const p=frame(time());
    applyEdits(p,{...blankEdits(),points:clipboard.points},clipboard.a,anim.offset);
    return {p,ids:clipboard.ids,base:clipboard.points.at(-1)?.base};
  }
  function mergePose(into,src,at,scope=all){
    const ids=src.ids.filter(i=>scope.includes(i)&&!blocked(data(),at,[i]));
    if(!ids.length){message('貼れる部位がありません。固定と部位の選択を確認してください');return;}
    const p=combine(into,src.p,ids);
    for(const i of [75,77,78])p[i]=into[i];
    p.toes=[14,17].map((j,i)=>(ids.includes(j)?src.p:into).toes?.[i]||null);
    p.equipment=into.equipment;
    return {p,ids,base:ids.length===all.length?src.base:null};
  }
  function edgeTools(at,edge){
    const i=edgeNames.indexOf(edge),other=edgeTimes(at)[1-i];
    return {same:edgeNames[1-i]+'と同じ',ready:hasPose,
      copy:(p,base)=>copyPose(at,{p,base,ids:all}),
      take:(op,into,done)=>{
        const apply=src=>{
          const value=src&&mergePose(into,src,at);
          if(value)done(value);
        };
        if(op==='saved')return gallery(2,edge,apply);
        apply(op==='same'?edgeSource(other):pasted());
      }};
  }
  function edges(at=time()){
    const times=edgeTimes(at),[a,out,b]=times;
    if(b<=a||out>=b)return message('編集する拍を選んでください');
    const ids=state().customParts?state().ids.slice():all.slice();
    const column=i=>'<div>'+btn(i?'out':'in','<canvas width="144" height="144"></canvas><b>'+edgeNames[i]+' ・ 編集</b><small>'+fmt(times[i])+'</small>','ecEdgePic')+
      row(btn('saved:'+i,'保存を貼る','on'),btn('record:'+i,'姿勢を記録'))+row(btn('take:'+i,'コピー'),btn('put:'+i,'貼り付け'))+'</div>';
    const pane=panel(title(a)+'　入り・抜き',row(btn('prev','‹ 前の拍'),btn('part',esc(label(ids))+' ▾','on'),btn('next','次の拍 ›'))+
      '<div class="ecEnds">'+column(0)+column(1)+'</div>'+
      row(btn('same:1','入り → 抜き','accent'),btn('same:0','抜き → 入り','accent'))+
      row(btn('here','今の位置で編集'),btn('pick','ポーズから選択'))+
      (b<current().duration?row(btn('join','抜きから次の入りまでつなぐ')):''),(op,n)=>{
      const i=+n,t=times[i];
      if(op==='prev'||op==='next'){
        const to=op==='prev'?prev(a):b;
        seek(to);return edges(to);
      }
      if(op==='part')return target(()=>edges(a),()=>edges(a));
      if(op==='take'){copyPose(t,edgeSource(t,ids));return edges(a);}
      if(op==='join'){
        close();clear();state().range=[out,b];state().ids=ids;
        seek(out);sync();return join();
      }
      if(op==='here')return direct();
      if(op==='pick')return gallery();
      if(op==='in'||op==='out'){
        const k=+(op==='out');
        seek(times[k]);return direct({edge:edgeNames[k],at:times[k]});
      }
      const place=src=>{
        const value=src&&mergePose(frame(t),src,t,ids);
        if(!value)return;
        const key=buildKey(value.p,value.ids,value.base,t,edgeNames[i],poseThumb(value.p));
        const bounds=state().range;
        if(bounds&&bounds[0]<=t&&t<bounds[1]){key.until=bounds[1];key.rangeOnly=true;}
        close();change(()=>{record(key);clear();state().ids=ids;state().customParts=ids.length!==all.length;seek(t);});
        message(edgeNames[i]+'に'+label(value.ids)+'を貼りました');
        edges(a);
      };
      if(op==='saved')return gallery(2,edgeNames[i],place,()=>edges(a));
      if(op==='record')return place(edgeSource(t));
      if(op==='same')return place(edgeSource(times[1-i]));
      if(op==='put')return place(pasted());
    });
    pane.querySelector('[data-ec=cancel]').textContent='閉じる';
    pane.querySelectorAll('canvas').forEach((canvas,i)=>{
      const p=frame(times[i]);rig.card(canvas,p,true,api.male());
    });
    api.show(frame(time()));
    for(const el of pane.querySelectorAll('[data-ec^="put:"]'))el.disabled=!hasPose();
    pane.querySelector('[data-ec=prev]').disabled=a<=0;
    pane.querySelector('[data-ec=next]').disabled=b>=current().duration;
  }
  let clipboard,moving;
  const picked=()=>!!state().range||data().points.some(k=>state().keys.includes(k.id));
  function capture(){
    const c=current(),d=data();
    return collect(d,state(),{neutral,backing:exclude=>{
      const edits={...d,links:[],points:d.points.filter(k=>!exclude.includes(k.id))};
      const clean={...c,routine:{...c.routine,edits}};
      return t=>anim.sample(clean,t);
    }});
  }
  function copySelection(move=false){
    stop();
    const source=capture();
    if(move)moving=source;
    else{moving=null;clipboard=source;api.clearLegacy();}
    clear();sync();
    message(label(source.ids)+' ・ '+(source.range?fmt(source.b-source.a):source.points.length+'点')+
      (move?'　移動先を選んで「ここへ」':'　貼り付け先を選んでください'));
  }
  function paste(source=clipboard,at=time(),move=false){
    if(!source)return;
    stop();
    if(move&&at===source.a)return message('移動先を選んでください');
    let nextAt;
    change(()=>{
      const d=edit();
      if(move)removeMotion(r(),source);
      const until=t=>!r().blank||r().regions?.some(v=>v.at<=t&&endOf(v)>t)||d.clips?.some(v=>inSpan(v,t))?next(t):undefined;
      const result=pasteMotion(d,source,at,current().duration,id,until,move);
      for(const k of result.points)k.poseOrder=r().poseOrder||0;
      nextAt=result.end===at?next(at):result.end;
      clear();
      if(move)moving=null;
      seek(move?at:nextAt);
    });
    message(label(source.ids)+(move?'を移動しました':'を貼り付けました'));
  }
  function removeSelection(){
    const source=capture();
    panel('選択を削除',row('<span>'+esc(label(source.ids))+'　'+(source.range?fmt(source.a)+' 〜 '+fmt(source.b):source.points.length+'点')+'</span>',btn('yes','削除','danger')),()=>{
      close();change(()=>{edit();removeMotion(r(),source);clear();});
    });
  }
  function selectionTools(){
    const box=$('#nudge'),bar=$('#ecTools');
    if(!bar)return;
    const active=picked();
    box.classList.toggle('ecPicked',active||!!moving);
    const mode=moving?'move':active?'selection':'';
    if(bar.dataset.mode!==mode){
      bar.dataset.mode=mode;
      bar.innerHTML=moving?btn('abort','取消')+btn('drop','ここへ','accent'):
        active?btn('clone','複製')+btn('move','移動')+btn('join','つなぐ','accent')+btn('lock','固定')+btn('delete','削除','danger'):'';
    }
    const put=$('[data-a=ezPaste]');
    put.disabled=!clipboard&&!api.hasLegacy();
    put.textContent=active?'貼付':clipboard?'貼付 '+(clipboard.range?fmt(ms(clipboard.b-clipboard.a)):clipboard.points.length+'点'):'貼り付け';
    box.classList.toggle('ecMoving',!!moving);
    box.classList.toggle('ecCanPaste',!put.disabled);
    if(moving)bar.querySelector('[data-ec=drop]').textContent=fmt(time())+' へ移動';
  }
  function action(op){
    stop();
    const s=state(),[a,b]=span();
    switch(op){
      case 'clone':{
        const source=capture();
        return paste(source,source.a===source.b?next(source.b):source.b);
      }
      case 'move':return copySelection(true);
      case 'abort':moving=null;clear();sync();return;
      case 'drop':return paste(moving,time(),true);
      case 'delete':return removeSelection();
      case 'pose':return gallery();
      case 'edit':return direct();
      case 'save':return save(frame(time()),pointHere()?.base||defaults(),pointHere()?.name||title(time()));
      case 'edges':return edges();
      case 'parts':return target();
      case 'lock':return lock();
      case 'mic':return microphone();
      case 'join':return join();
      case 'applied':return applied();
      case 'range':return range();
      case 'multi':{const enabled=!s.multi,custom=s.customParts;clear();s.multi=enabled;s.customParts=custom;sync();return;}
      case 'clear':clear();sync();return;
      case 'snap':s.snap=!s.snap;sync();return;
      case 'prev':if(!s.multi&&s.start==null)clear();seek(prev());return;
      case 'next':if(!s.multi&&s.start==null)clear();seek(next());return;
      case 'add':return api.chooser('step',{at:a,...(s.ids.length<all.length?{ids:s.ids.slice()}:{}),...(b>a?{length:ms(b-a)}:{}),parts:true,overlay:true});
      case 'step':return api.chooser('step',{at:a,...(b>a?{length:ms(b-a)}:{})});
      case 'clip':return api.register(a,b,s.ids.slice());
      case 'more':return panel('その他の操作',row(btn('save','ポーズ保存'),btn('clip','区間を辞書に保存'),btn('mic','マイク'))+row(btn('ezKey','姿勢を記録'),btn('ezParts','部位'),btn('ezRange','範囲'),btn('ezTiming','つなぎ'))+
        row(btn('pad','位置・向き'),btn('ezMore','調整'),btn('ezJump','ジャンプ'),btn('ezRemove','削除')),key=>{close();if(['clip','mic','save'].includes(key))return action(key);api.legacy(key);});
    }
  }
  function sync(){
    if(!trial()||dispose||!$('#ecLane'))return;
    const s=state(),d=data(),lane=$('#ecLane'),track=$('#track');
    const x=+track.dataset.a,len=+track.dataset.span;
    if(!len)return;
    s.keys=s.keys.filter(k=>d.points.some(v=>v.id===k&&(s.multi||same(time(),v.at))));
    selectionTools();
    const pos=u=>(u-x)/len;
    const marker=(v,cls)=>v.end<x||v.at>x+len?'':'<i class="'+cls+'" style="left:'+pct(pos(v.at))+';width:'+pct((v.end-v.at)/len)+'"></i>';
    const visible=d.points.filter(k=>k.at>=x&&k.at<=x+len);
    const width=lane.clientWidth||320;
    const knots=placeKnots(visible.map(k=>({k,x:pos(k.at)*width})),width);
    const strips=[],rows=[];
    for(const [i,v] of (d.clips||[]).entries()){
      if(v.end<=x||v.at>=x+len)continue;
      const a=Math.max(0,pos(v.at)),b=Math.min(1,pos(v.end));
      const name=label(v.ids);
      let row=rows.findIndex(end=>end<=a);
      if(row<0)row=rows.length;
      rows[row]=b;
      strips.push('<button class="ecRibbon" data-ribbon="'+i+'" style="top:'+(35+row*25)+'px;left:'+pct(a)+';width:'+pct(b-a)+'" aria-label="貼付 '+esc(name)+' '+title(v.at)+'">'+esc(name)+'</button>');
    }
    for(const k of d.points){
      if(!k.authored||k.at>=x+len)continue;
      const end=holdEnd(k);
      if(end<=x||end<=k.at||k.until==null&&end>=current().duration&&!s.keys.includes(k.id))continue;
      const a=Math.max(0,pos(k.at)),b=Math.min(1,pos(end));
      let row=rows.findIndex(last=>last<=a);
      if(row<0)row=rows.length;
      rows[row]=b;
      const txt=lengthLabel(k.at,end);
      strips.push('<button class="ecHold" data-hold="'+k.id+'" style="top:'+(35+row*25)+'px;left:'+pct(a)+';width:'+pct(b-a)+'" aria-label="'+esc(label(k.ids))+' 持続 '+txt+'">'+
        (a===pos(k.at)?'<span data-resize="start"></span>':'')+txt+
        (b===pos(end)?'<span data-resize="end"></span>':'')+'</button>');
    }
    lane.style.height=39+rows.length*25+'px';
    lane.innerHTML=(s.range?marker({at:s.range[0],end:s.range[1]},'ecSelected'):'')+strips.join('')+d.links.map(v=>marker(v,'ecLink')).join('')+
      d.locks.map(v=>marker(v,'ecLocked')).join('')+
      beats().map((t,i)=>t<x||t>x+len?'':'<small style="left:'+pct(pos(t))+'">'+(i+1)+'</small>').join('')+
      knots.map(({k,left})=>{
        const on=s.keys.includes(k.id)||!s.multi&&same(time(),k.at);
        return '<button data-k="'+k.id+'" style="left:'+(left-15)+'px" aria-label="'+esc(k.name)+' '+title(k.at)+'" class="'+(on?'on':'')+'"><img src="'+esc(k.thumb||'')+'">'+
          (blocked(d,k.at,k.ids)?'🔒':k.name==='抜き'?'抜':k.name==='入り'?'入':'')+'</button>';
      }).join('')+'<b></b>';
    const select=$('[data-ec="multi"]');
    if(select){
      select.classList.toggle('on',!!s.multi);select.textContent=s.multi?s.keys.length+'点':'複数';
      $('[data-ec="range"]').textContent=s.start!=null?'終点':s.range?'選択中':'範囲';
      $('[data-ec="parts"]').textContent=s.ids.length===all.length?'全身':label(s.ids).includes('・')?'部位 '+label(s.ids).split('・').length:label(s.ids);
      $('[data-ec="lock"]').textContent=d.locks.some(v=>inSpan(v,time()))?'🔒固定':'固定';
      $('[data-ec="snap"]').classList.toggle('on',s.snap);
      $('[data-ec="clear"]').hidden=!s.range&&s.start==null&&!s.multi&&!s.keys.length;
    }
    cursor();
  }
  function cursor(){
    const el=$('#ecLane b');if(!el||!trial())return;
    const tr=$('#track');
    el.style.left=pct((now()-Number(tr.dataset.a))/Number(tr.dataset.span));
    const tag=$('#ecBeat');if(tag&&!api.playing())tag.textContent=title(time()).split('・')[0];
  }
  function mount(){
    const lane=document.createElement('div');lane.id='ecLane';lane.className='easyOnly';
    $('#track').before(lane);
    const tools=document.createElement('div');tools.id='ecTools';$('#nudge').append(tools);
    let g;
    const x=e=>{
      const box=lane.getBoundingClientRect(),tr=$('#track'),len=+tr.dataset.span;
      const value=ms(clamp(+tr.dataset.a+(e.clientX-box.left)*len/box.width,0,current().duration));
      const near=nearest(beats(),value);
      return state().snap&&Math.abs(value-near)<Math.min(.1,len*11/box.width)?near:value;
    };
    lane.onpointerdown=e=>{
      if(!e.isPrimary)return;
      e.preventDefault();stop();
      const bar=e.target.closest('[data-hold]');
      if(bar){
        const k=data().points.find(v=>v.id===bar.dataset.hold);
        if(!k)return;
        const handle=e.target.dataset.resize;
        g={id:e.pointerId,k,x:e.clientX,bar,handle,at:k.at,end:holdEnd(k)};
        lane.setPointerCapture(g.id);return;
      }
      const ribbon=e.target.closest('[data-ribbon]');
      if(ribbon){
        const v=data().clips[+ribbon.dataset.ribbon];
        if(state().start!=null||moving)return seek(x(e));
        clear();Object.assign(state(),{range:[v.at,v.end],clipOnly:true,ids:v.ids.slice()});
        seek(v.at);sync();return;
      }
      const k=data().points.find(k=>k.id===e.target.closest('button')?.dataset.k);
      g={id:e.pointerId,k,x:e.clientX,start:performance.now(),at:k?.at};lane.setPointerCapture(g.id);
    };
    lane.onpointermove=e=>{
      if(!g||g.id!==e.pointerId||Math.abs(e.clientX-g.x)<5&&!g.drag)return;
      g.drag=true;
      if(g.bar){
        if(!g.handle)return;
        const tr=$('#track'),len=+tr.dataset.span;
        if(g.handle==='start')g.at=Math.min(x(e),ms(g.end-.001));
        else g.end=Math.max(x(e),ms(g.at+.001));
        g.bar.style.left=pct((g.at-tr.dataset.a)/len);
        g.bar.style.width=pct((g.end-g.at)/len);
        $('#ecBeat').textContent=fmt(ms(g.end-g.at));return;
      }
      g.at=x(e);
      if(!g.k)return seek(g.at);
      const el=lane.querySelector('[data-k="'+g.k.id+'"]');
      if(el)el.style.left=(e.clientX-lane.getBoundingClientRect().left-15)+'px';
      $('#ecBeat').textContent=fmt(g.at);
    };
    lane.onpointercancel=()=>{g=null;sync();};
    lane.onpointerup=e=>{
      if(!g||g.id!==e.pointerId)return;
      const {k,drag,at,start,bar,handle,end}=g;g=null;
      if(bar){
        if(!drag||!handle)return chooseLength(k.at,k.until,to=>resizeHold(k,to));
        if(handle==='end')return resizeHold(k,end);
        return run(()=>change(()=>{
          const old=clone(k);movePoint(edit(),k,at);k.until=end;unlink(old);clear();select(k);
        }));
      }
      if(!k){if(!drag){if(!state().multi&&state().start==null)clear();seek(x(e));}return;}
      if(drag&&k.at!==at)return run(()=>change(()=>{
        const old=clone(k);movePoint(edit(),k,at);unlink(old);select(k);
      }));
      const again=same(k.at,time())&&!state().multi&&state().start==null;
      select(k);
      if(again||performance.now()-start>450)detail(k);
    };
    app.addEventListener('click',e=>{
      if(!trial()||dialog?.contains(e.target))return;
      const b=e.target.closest('[data-ec]');
      if(b){e.stopPropagation();run(()=>action(b.dataset.ec));}
    });
  }
  function controls(){
    return '<div class="ecControls">'+row(btn('prev','‹'),'<strong id="ecBeat"></strong>',btn('next','›'),btn('edges','入り・抜き'),btn('edit','直接編集'),btn('applied','適用中'),btn('more','…'))+
      row(btn('parts','全身'),btn('range','範囲'),btn('multi','複数'),btn('join','つなぎ'),btn('lock','固定'),btn('snap','吸着'),btn('clear','解除'))+'</div>';
  }
  mount();
  return {sync,cursor,prepare,controls,action,picked,copySelection,paste,
    poseTools:{copyPose,hasPose,pasted,stamp:edgeStamp,source:(c,at)=>sourceOf(c)(at),id},hasClip:()=>!!clipboard,clearClip(){clipboard=moving=null;},setPreview:fn=>preview=fn,active:()=>!!dispose,
    direct(){const context=preview?.();if(context)direct({at:context.at,context});},
    reset(){moving=null;close();dispose?.();dispose=null;preview=null;},
    back(){if(!dialog)return false;close();return true;},
    clear,range:span};
}
