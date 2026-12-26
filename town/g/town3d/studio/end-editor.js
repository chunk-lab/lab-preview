import {all,bodyPicker,combine} from './parts.js';
import {edgeWindow,posePad} from './ends.js';
import {compass,bindCompass} from './heading.js';
import {previewGrid} from './preview-grid.js';
import {minimumSpan,transfer} from './pace.js';
const ms=x=>Math.round(x*1000)/1000;
const names={entry:'入り',peak:'頂点',exit:'終わり'};
const slots=v=>v.jump?['entry','peak','exit']:['entry','exit'];
const moment=(v,k,duration)=>Math.max(0,Math.min(v.length-.00001,
  edgeWindow(v,k).at+(k==='exit'?-1:1)*posePad(v,k,duration)));
export function cards(v,attr='data-edge'){
  return '<div class="endCards">'+slots(v).map(k=>'<button '+attr+'="'+(attr==='data-pick'?'edge:':'')+k+'"><canvas width="112" height="112"></canvas><span>'+names[k]+'<small></small></span></button>').join('')+'</div>';
}
export function drawCards(box,v,frame,paint,selected,duration=Infinity,stamp=null){
  const buttons=box.querySelectorAll('.endCards button');
  slots(v).forEach((k,i)=>{
    const b=buttons[i];if(!b)return;
    const e=v.ends?.[k];
    b.classList.toggle('on',selected===k);
    b.querySelector('small').textContent=[e?.name||'自動',e?.yaw!=null?e.yaw+'°':k==='exit'&&v.landing!=null?v.landing+'°':''].filter(Boolean).join(' ');
    paint(b.querySelector('canvas'),frame(stamp?stamp(v,k)-v.at:moment(v,k,duration)));
  });
}
export function editEnds(api,source,preview,save,cancel,initial){
  const {$,esc,run,live,paint,sample,relative,poses,rig,control}=api;
  const v=structuredClone(source);
  if(v.jump&&v.landing!=null){
    v.ends??={};v.ends.exit??={ids:all.slice(),style:'soft'};
    v.ends.exit.yaw??=v.landing;
  }
  v.ends??={};
  let slot=initial==='direct'?'entry':initial||'entry',page=initial==='direct'?'direct':initial?'gallery':'pose',grid,dirty=true;
  const key=()=>v.ends[slot]??={ids:(v.type==='travel'||v.type==='step'&&!v.isolation&&!(tools&&v.pickedParts)?all:v.ids||all).slice(),style:'soft'};
  const tools=api.poseTools;
  let cached;
  const scene=()=>cached??=preview(v);
  const duration=scene().duration;
  const local=k=>tools?tools.stamp(v,k)-v.at:moment(v,k,duration);
  const at=()=>local(slot);
  function mark(e){
    if(!tools||!e.p)return;
    e.poseId??=tools.id();e.pendingPose=true;
    cached=null;
  }
  const clock=live(v.name+' ・ 入りと終わり',()=>({c:scene(),at:v.at,length:v.length}),
    '<div id="edgeHead">'+cards(v)+'</div><div id="edgeNav"></div><div id="edgePanel"></div><div class="workActions fixedActions"><button data-edge="reset">この指定を解除</button><button class="on" data-edge="save">決定</button></div>',false);
  const box=$('#work'),panel=$('#edgePanel'),stage=$('#liveStage');
  const frame=x=>sample(scene(),v.at+x);
  const seek=()=>{cached=null;clock.seek(at());};
  const msg=s=>$('#alert').textContent=s;
  const btn=(op,label,on=false)=>'<button type="button" data-edge="'+op+'" class="'+(on?'on':'')+'">'+label+'</button>';
  const row=html=>'<div class="workActions">'+html+'</div>';
  const input=(k,label,n,max)=>'<label class="miniField">'+label+'<input type="number" min="0" max="'+max+'" step=".01" inputmode="decimal" data-end-field="'+k+'" value="'+ms(n)+'"></label>';
  function redraw(){drawCards(box,v,frame,paint,slot,duration,tools?.stamp);dirty=false;}
  let release;
  function clean(){
    release?.();release=null;
    grid?.dispose();grid=null;clock.before=null;
    control(null);stage.classList.remove('editPins');rig.pins(false);
  }
  clock.dispose=clean;
  if(api.editBody)clock.adjust=(k,p)=>{
    const e=key();
    e.name='直接調整';e.ids=[...new Set([...(e.p?e.ids:[]),...k.ids])];
    e.p=p.slice();e.toes=p.toes;e.keep=k.keep;mark(e);delete e.dictId;delete e.dictVersion;
    page='pose';show();
  };
  if(cancel){
    const back=$('#sheet [data-a=dismiss]');
    back.removeAttribute('data-a');back.textContent='‹ 戻る';back.onclick=cancel;
  }
  function snapshot(){
    const e=key();
    if(!e.p){e.p=relative(frame(at()).slice());e.name='現在の姿勢';}
    return e;
  }

  const other=()=>slot==='entry'?'exit':'entry';
  const editButtons=()=>row(btn('direct','関節を動かす')+btn('register','新規ポーズ保存'))+
    (tools?row(btn('same',other()==='exit'?'終→入り':'入り→'+(slot==='exit'?'終':'頂点'))+btn('copyPose','コピー')+btn('pastePose','貼り付け')+btn('saved','保存から')):'');
  function readSlot(k){
    const value=v.ends[k],p=frame(local(k));
    if(!value?.p||value.poseId)return p;
    const base=relative(p.slice());
    const result=combine(base,value.p,value.ids);
    for(let i=72;i<75;i++)result[i]+=p[i]-base[i];
    return result;
  }
  function savePose(){
    const e=key(),name=$('#edgeName').value.trim();
    const current=relative(frame(at()).slice());
    const p=e.p?combine(current,e.p,e.ids):current;
    // Keep the body and fingers independent of stage travel, jump and direction.
    p.fill(0,75,79);
    e.dictId=api.addEdgePose(name,p,e.ground);e.dictVersion=0;
    e.p=p.slice();e.name=name;mark(e);page='pose';show();
    msg('「'+name+'」をポーズの「自作」に保存しました');
  }
  function gallery(){
    const list=poses().filter(v=>page!=='saved'||v.dictId.startsWith('pose/own/'));
    if(!list.length){panel.innerHTML=editButtons()+'<p>自作のポーズがありません</p>'+row(btn('gallery','一覧へ'));return;}
    panel.innerHTML=editButtons()+'<div id="edgeGrid">'+list.map((p,i)=>'<button data-end-pose="'+i+'" data-slot="'+i+'"><canvas width="112" height="112"></canvas><small>'+esc(p.name)+'</small></button>').join('')+'</div>';
    const node=$('#edgeGrid');
    grid=previewGrid(node,(item,f,canvas)=>paint(canvas,item.make()),e=>msg(e.message));
    grid.reset(list);
    clock.before=now=>grid?.tick(now);
    node.onclick=event=>{
      const b=event.target.closest('[data-end-pose]');if(!b)return;
      const item=list[+b.dataset.endPose],e=key(),p=item.make();
      if(item.poseIds?.length){
        const ids=tools&&(e.chosenParts||v.pickedParts||v.isolation)?item.poseIds.filter(j=>e.ids.includes(j)):item.poseIds.slice();
        if(!ids.length)return msg('選択部位を含む姿勢を選んでください');
        e.ids=ids;
      }
      if(!tools&&e.fade==null)e.fade=ms(Math.min(v.length/2,transfer(frame(at()),p,e.ids)));
      e.p=p.slice();e.toes=item.toes;mark(e);e.dictId=item.dictId;e.dictVersion=item.dictVersion;e.name=item.name;e.ground=item.ground;page='pose';show();
    };
  }
  function direct(){
    const e=snapshot();
    if(!e.ids.length){page='parts';show();msg('調整する部位を選んでください');return;}
    panel.innerHTML=row(btn('parts','部位を選択')+btn('register','新規ポーズ保存')+btn('pose','調整完了',true));
    // Sample the environment once. Slider changes drive the model immediately,
    // without a second pass through the song, IK contact or bridge interpolation.
    const x=at(),base=frame(x),offset=e.bodyOffset?.slice()||[0,0,0];
    const render=()=>clock.edit(x,base,p=>{
      for(const j of e.ids)if(j<18)for(let k=4*j;k<4*j+4;k++)p[k]=e.p[k];
      if(e.ids.includes(19)||e.ids.includes(20))p[79]=combine(p,e.p,e.ids)[79];
      if(e.bodyOffset)for(let i=0;i<3;i++)p[75+i]+=e.bodyOffset[i]-offset[i];
      if(e.yaw!=null)p[78]=e.yaw*Math.PI/180;
    });
    render();
    stage.classList.add('editPins');
    panel.insertAdjacentHTML('afterbegin','<div class="poseControls"></div>');
    release=api.poseControls(panel.querySelector('.poseControls'),e,()=>{
      e.name='直接調整';dirty=true;render();
    },v);
  }
  function show(){
    clean();seek();msg('');box.scrollTop=0;panel.scrollTop=0;
    const e=key(),travel=v.type==='travel',arrival=travel&&slot==='exit';
    if(slot==='exit'&&v.jump&&e.yaw!=null)v.landing=e.yaw;
    redraw();
    $('#edgeNav').innerHTML=row([['pose','ポーズ'],['face','向き'],['parts','部位'],['time','時間']].map(([k,n])=>btn(k,n,page===k||k==='pose'&&['direct','gallery','register'].includes(page))).join(''));
    if(page==='gallery'||page==='saved')return gallery();
    if(page==='direct')return api.editBody?api.editBody():direct();
    if(page==='register'){
      panel.innerHTML='<input id="edgeName" aria-label="ポーズ名" placeholder="新しいポーズ名" maxlength="64">'+
        row(btn('pose','戻る')+btn('storePose','自作に保存',true))+
        '<small>全身の姿勢をこの端末に保存します。試作を破棄しても残ります。</small>';
      $('#edgeName').focus();
    }
    if(page==='pose'){
      panel.innerHTML=editButtons()+row(btn('gallery','画像から選ぶ',true)+btn('capture','今の姿勢を使う')+btn('autoPose','自動',!e.p));
    }
    if(page==='parts'){
      const state={ids:e.ids,lock:[]};
      panel.innerHTML='<div id="edgeParts"></div>';
      bodyPicker($('#edgeParts'),state,()=>{e.ids=state.ids;e.chosenParts=true;mark(e);seek();redraw();});
    }
    if(page==='face'){
      panel.innerHTML='<div class="directionBox">'+compass(e.yaw)+'<div>↓ 客席　<output id="edgeDegrees">'+(e.yaw==null?'自動':e.yaw+'°')+'</output>'+
        row(btn('autoYaw','自動',e.yaw==null)+btn('front','正面',e.yaw===0))+
        (slot==='exit'?row(btn('startYaw','入りと同じ')):'')+'</div></div>'+
        (arrival?row(btn('beforeTurn','移動中に向く',!e.after)+btn('afterTurn','到着後に向く',e.after))+
        input('fade','方向転換 秒',e.fade??.24,v.length):'');
      bindCompass(panel,(d,done)=>{
        if(d!=null){e.yaw=d;if(v.jump&&slot==='exit')v.landing=d;delete e.same;$('#edgeDegrees').textContent=d+'°';seek();}
        if(done)show();
      });
    }
    if(page==='time'){
      if(tools&&!v.jump&&!travel){
        panel.innerHTML=row(btn('keep','元の動きを残す',e.keep)+btn('snap','元の姿勢をスナップ'))+
          '<small>つなぎはタイムラインで編集点を選んで指定します。</small>';
        return;
      }
      panel.innerHTML=row(input('hold','静止 秒',e.hold||0,v.length)+input('fade','補間 秒',e.fade??.24,v.length))+
        row(btn('soft','ソフト',e.style!=='sharp')+btn('sharp','キレ',e.style==='sharp'))+
        '<small>持続 '+ms(v.length)+'秒 ・ 静止と補間は帯の中に収めます。</small>';
    }
  }
  function validate(){
    if(v.at+v.length>preview(v).duration+.00001)throw Error('曲の終わりを越えています。静止時間を短くしてください');
    const n=minimumSpan(v);
    if(v.type==='travel'&&(v.ends.entry?.hold||0)+Math.max(v.hold||0,(v.ends.exit?.hold||0)+(v.ends.exit?.after&&v.ends.exit.yaw!=null?v.ends.exit.fade??.24:0))>=v.length)
      throw Error('移動の時間が残るように静止・方向転換の秒数を短くしてください');
    if(n>v.length+.0001)throw Error('静止時間を含めるには、先に持続時間を'+n+'秒以上にしてください');
    for(const k of slots(v)){
      const e=v.ends[k];if(!e)continue;
      if(e.p&&!e.ids.length)throw Error(names[k]+'の部位を選択してください');
      if(e.after&&e.yaw!=null&&(e.fade??.24)>=v.length)throw Error('方向転換の秒数を持続時間より短くしてください');
    }
  }
  panel.oninput=event=>{
    const el=event.target,k=el.dataset.endField;if(!k||!Number.isFinite(el.valueAsNumber))return;
    const e=key();e[k]=ms(Math.max(0,Math.min(v.length,el.valueAsNumber)));
    if(k==='hold'&&e.hold&&!e.p)snapshot();
    if(v.jump&&k==='hold'){
      v.length=Math.max(source.length,minimumSpan(v));
      const text=panel.querySelector('small');if(text)text.textContent='静止を含む持続 '+ms(v.length)+'秒';
    }
    msg('');seek();dirty=true;
  };
  panel.onchange=event=>{
    const k=event.target.dataset.endField;
    if(k)event.target.value=key()[k]??0;
    if(dirty)redraw();
  };
  box.onclick=event=>{
    const action=event.target.closest('[data-edge]')?.dataset.edge;if(!action)return;
    run(()=>{
      const e=key();
      if(action in names){slot=action;page='gallery';}
      else if(action==='keep'){
        snapshot();e.keep=!e.keep;mark(e);
      }else if(action==='snap'){
        const raw=tools.source(scene(),v.at+at());
        e.p=relative(raw.slice());e.toes=raw.toes;e.keep=false;e.name='元の姿勢';
        delete e.dictId;delete e.dictVersion;mark(e);page='pose';
      }else if(action==='copyPose'){
        tools.copyPose(ms(v.at+at()),{p:readSlot(slot),ids:e.ids});
        seek();return msg(names[slot]+'の姿勢をコピーしました');
      }else if(action==='same'||action==='pastePose'){
        const src=action==='same'?{p:readSlot(other()),ids:e.ids}:tools.pasted();
        if(!src)return msg('先に姿勢をコピーしてください');
        const ids=e.ids.filter(j=>src.ids.includes(j));
        if(!ids.length)return msg('貼り付ける部位を選んでください');
        const dest=relative(readSlot(slot).slice());
        if(!e.p)e.ids=ids.slice();
        e.p=combine(dest,relative(src.p.slice()),ids);e.toes=src.p.toes;mark(e);
        e.name=action==='same'?names[other()]+'と同じ':'貼り付け';
        delete e.dictId;delete e.dictVersion;delete e.ground;page='pose';
      }else if(action==='storePose')return savePose();
      else if(action==='reset'){delete v.ends[slot];if(slot==='exit')delete v.landing;page='pose';}
      else if(action==='save'){
        validate();
        for(const [k,o] of Object.entries(v.ends))if(!o.p&&o.yaw==null&&!o.hold)delete v.ends[k];
        if(v.jump){
          if(v.ends.exit?.yaw==null)delete v.landing;
          else v.landing=v.ends.exit.yaw;
        }
        if(!Object.keys(v.ends).length)delete v.ends;
        return save(v);
      }else if(action==='capture'){
        const raw=frame(clock.time());e.p=relative(raw.slice());e.toes=raw.toes;mark(e);e.name='現在の姿勢';delete e.ground;delete e.dictId;delete e.dictVersion;
      }else if(action==='autoPose'){delete e.poseId;delete e.pendingPose;delete e.keep;delete e.bodyOffset;delete e.p;delete e.dictId;delete e.dictVersion;delete e.name;delete e.ground;e.hold=0;}
      else if(action==='autoYaw'){delete e.yaw;delete e.after;delete e.same;if(slot==='exit')delete v.landing;}
      else if(action==='front'){e.yaw=0;delete e.same;}
      else if(action==='startYaw'){e.yaw=Math.round((frame(0)[78]*180/Math.PI+3600)%360);e.same=true;}
      else if(action==='beforeTurn'||action==='afterTurn')e.after=action==='afterTurn';
      else if(action==='soft'||action==='sharp')e.style=action;
      else page=action;
      if(v.ends.exit?.same)v.ends.exit.yaw=Math.round((frame(0)[78]*180/Math.PI+3600)%360);
      show();
    });
  };
  show();
}
