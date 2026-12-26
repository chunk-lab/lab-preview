import {spanOf,clamp,presets} from './bridges.js';
import {all} from './parts.js';
import {previewGrid} from './preview-grid.js';
import {transfer} from './pace.js';
const ms=n=>Math.round(n*1000)/1000;
export function bridgeEditor(api,source,preview,save,initial,editing=false){
  const {$,esc,run,live,control,rig,paint,sample}=api;
  const v=structuredClone(source),seam=ms(v.at+v.length);
  const duration=preview(v).duration,limit=ms(Math.min(2*v.length,2*(duration-seam),4));
  if(limit<.04)throw Error('曲の途中の境目を選んでください');
  const rows=api.rows('bridge');
  let d=structuredClone(initial||v.bridge||api.defaultBridge()||presets[0]);
  let tab='list',grid,point;
  const ids=v.type==='travel'?all:v.ids||all;
  function scene(b=d){
    const value={...v,bridge:b},c=preview(value),w=spanOf(v,b,duration);
    const at=Math.max(0,w.start-.35);
    return {c,at,length:Math.min(duration,w.end+.35)-at,...w};
  }
  const btn=(k,n,on=false)=>'<button data-bridge="'+k+'" class="'+(on?'on':'')+'">'+esc(n)+'</button>';
  const row=h=>'<div class="workActions">'+h+'</div>';
  const clock=live('つなぎ ・ '+seam+'秒',()=>scene(),'<div id="bridgeTabs"></div><div id="bridgePanel"></div><div class="workActions fixedActions">'+
    (editing?btn('cancel','戻る'):btn('clear','解除')+btn('store','☆ 保存'))+btn('apply',editing?'編集完了':'決定',true)+'</div>',false);
  const panel=$('#bridgePanel'),stage=$('#liveStage');
  const sampleAt=(s,u)=>sample(s.c,s.start+u*s.span);
  function clean(){grid?.dispose();grid=null;clock.before=null;control(null);stage.classList.remove('editPins');rig.pins(false);}
  clock.dispose=clean;
  const val=k=>k==='move'?d.span*(1-d.wait-d.stop):d[k];
  const field=(k,n,min,max,unit='',ratio=1)=>'<label class="workSlider">'+n+'<input type="range" data-ease="'+k+'" min="'+min+'" max="'+max+'" step=".01" value="'+ms(val(k)*ratio)+'"><output>'+ms(val(k)*ratio)+unit+'</output></label>';
  function info(auto=false){
    const s=scene(),a=sample(s.c,s.start),b=sample(s.c,s.end);
    const points=[{u:0,p:a},...d.points,{u:1,p:b}];
    const minimum=Math.max(...points.slice(1).map((v,i)=>transfer(points[i].p,v.p,ids)/(v.u-points[i].u)));
    if(auto&&!d.manualSpan&&s.span<limit&&minimum>s.span*(1-d.wait-d.stop)){
      d.span=Math.min(limit,ms(minimum/(1-d.wait-d.stop)));
      return info(false);
    }
    const n=ms(s.span*(1-d.wait-d.stop));
    $('#bridgeInfo').textContent=ms(s.span)+'秒中、動作 '+n+'秒'+(n<minimum?' ・ 緩急を抑えます。推奨 '+ms(minimum/(1-d.wait-d.stop))+'秒以上':'');
  }
  function play(){if($('#livePause').textContent==='▶')$('#livePause').click();}
  function at(u){const s=scene();clock.seek(s.start-s.at+u*s.span);}
  function render(){
    clean();d.span=clamp(d.span,.04,limit);$('#alert').textContent='';
    $('#bridgeTabs').innerHTML=row([['list','見本'],['pace','緩急'],['chain','連動'],['points','通過姿勢']].map(([k,n])=>btn(k,n,tab===k)).join(''))+'<small id="bridgeInfo"></small>';
    info(tab==='list'&&!editing);
    if(tab==='list'){
      panel.innerHTML='<div class="motionCards">'+rows.map((o,i)=>'<button data-slot="'+i+'" data-bridge="pick:'+i+'" class="'+((d.dictId||'bridge/'+d.key)===o.id?'on':'')+'"><canvas width="112" height="112"></canvas><small>'+esc(o.name)+'</small></button>').join('')+'</div>';
      const list=rows.map(o=>({...scene(o.make()),length:1.4}));
      grid=previewGrid(panel.firstChild,(s,u,canvas)=>paint(canvas,sampleAt(s,u)),e=>$('#alert').textContent=e.message);
      grid.reset(list);clock.before=x=>grid?.tick(x);
    }else if(tab==='pace'){
      panel.innerHTML=field('span','全体 秒',.04,limit)+field('move','動作 秒',.02,limit)+field('wait','タメ 秒',0,ms(d.span*.85),'',d.span)+field('stop','止め 秒',0,ms(d.span*.85),'',d.span)+
        field('bias','加減速',-.85,.85)+field('curve','滑らかさ',0,1)+field('tail','余韻',0,.4)+field('prep','予備動作',0,.4);
    }else if(tab==='chain'){
      panel.innerHTML='<div class="workActions wrap">'+[['sync','同時'],['hips','骨盤から'],['chest','胸から'],['arms','肩 → 肘 → 手首'],['tip','末端から']].map(([k,n])=>btn('order:'+k,n,d.order===k)).join('')+'</div>'+field('lag','時間差 秒',0,ms(d.span*.6),'',d.span);
    }else if(tab==='points'){
      panel.innerHTML='<label class="workSlider">位置<input id="waySeek" type="range" min="1" max="99" value="'+Math.round((point?.u??.5)*100)+'"><output></output></label>'+
        row(btn('add','＋ この位置で関節編集',true))+'<div class="workActions wrap">'+d.points.map((p,i)=>btn('edit:'+i,ms(p.u*100)+'%')).join('')+'</div>';
      const input=$('#waySeek');
      input.oninput=()=>{input.nextElementSibling.textContent=input.value+'%';at(+input.value/100);};
      input.oninput();
    }else if(tab==='direct'){
      panel.innerHTML=row(btn('remove','点を削除')+btn('points','調整完了',true));
      at(point.u);stage.classList.add('editPins');
      control({active:()=>true,marked:j=>ids.includes(j),select:j=>!ids.includes(j),
        patch:values=>{for(const [j,q] of Object.entries(values))if(+j<18&&ids.includes(+j))point.p.splice(4*j,4,...q);at(point.u);}});
      rig.pins(true);
    }else if(tab==='store'){
      panel.innerHTML='<input id="bridgeName" placeholder="つなぎの名前" maxlength="48">'+row(btn('register','新規保存')+btn('default','初期設定にする',true))+row(btn('unset','初期設定を解除'));
    }
  }
  panel.oninput=e=>{
    const el=e.target,k=el.dataset.ease;if(!k)return;
    let n=+el.value;
    if(['wait','stop','lag'].includes(k)){
      const room=.88-['wait','stop','lag'].filter(x=>x!==k).reduce((a,b)=>a+d[b],0);
      n=clamp(n/d.span,0,Math.max(0,room));el.value=n*d.span;
    }
    if(['span','move'].includes(k))d.manualSpan=true;
    if(k==='move'){
      const pad=d.span*(d.wait+d.stop),span=clamp(n+pad,.04,limit);
      const factor=Math.min(.86,pad/span)/Math.max(.00001,d.wait+d.stop);
      d.wait*=factor;d.stop*=factor;d.span=span;
    }else d[k]=n;
    for(const field of panel.querySelectorAll('[data-ease]')){
      const prop=field.dataset.ease,sec=['lag','wait','stop'].includes(prop);
      if(sec)field.max=ms(d.span*(prop==='lag'?.6:.85));
      field.value=ms(val(prop)*(sec?d.span:1));field.nextElementSibling.textContent=field.value;
    }
    info();play();
  };
  panel.onchange=e=>{if(e.target.dataset.ease)info();};
  $('#work').onclick=e=>{
    const op=e.target.closest('[data-bridge]')?.dataset.bridge;if(!op)return;
    run(()=>{
      const [k,n]=op.split(':');
      if(k==='apply'){if(!editing)info(true);return save(d);}
      if(k==='clear')return save(null);
      if(k==='cancel')return save();
      if(k==='pick'){d=structuredClone(rows[n].make());play();}
      else if(k==='order'){d.order=n;d.lag=n==='sync'?0:d.lag||Math.max(0,Math.min(.18,.88-d.wait-d.stop));play();}
      else if(k==='add'||k==='edit'){
        if(k==='add'){
          const u=+$('#waySeek').value/100;
          point=d.points.find(x=>x.u===u);
          if(!point){point={u,p:Array.from(sampleAt(scene(),u))};d.points.push(point);d.points.sort((a,b)=>a.u-b.u);}
        }else point=d.points[n];
        tab='direct';
      }else if(k==='remove'){d.points.splice(d.points.indexOf(point),1);point=null;tab='points';}
      else if(k==='register'||k==='default'||k==='unset'){
        if(k==='register'){
          const name=$('#bridgeName').value.trim();if(!name)throw Error('名前を入力してください');
          const item=api.registerBridge(name,d);rows.unshift(item);d=item.make();
        }else api.setDefault(k==='default'?structuredClone(d):null);
        tab='list';render();$('#alert').textContent=k==='register'?'辞書に追加しました':k==='default'?'今後の帯の初期設定にしました':'初期設定を解除しました';return;
      }else{tab=k;if(tab!=='points')play();}
      render();
    });
  };
  render();
}
