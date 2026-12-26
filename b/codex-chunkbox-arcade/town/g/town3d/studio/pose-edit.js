import {ms,endOf,markers} from './routine.js';
import {all} from './parts.js';
import {replaceAt} from './bands.js';
import {transfer} from './pace.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export function asHold(v,at,length,duration,lock=false){
  const span=ms(clamp(length,.001,duration));
  v.at=lock?ms(duration-span):ms(clamp(at,0,duration-.001));
  v.length=ms(Math.min(span,duration-v.at));
  v.snap=true;v.outerFade=true;v.mode='hold';v.timed=true;
  v.finishHold=lock||endOf(v)===duration;
  if(v.finishHold)v.leave=0;
  delete v.insert;delete v.lead;delete v.nextPose;
  return v;
}
export function poseEditor(api,{old,replacement,slot,path=[],dictId,dictVersion,bridge,at,p,ids=all,name='ポーズ',thumb,length}){
  const {$,live,clip,now,run,change,source,time,choose,sample}=api;
  const c=clip(),duration=c.duration,root=c.routine.regions||[];
  const v=replacement?structuredClone(replacement):old?structuredClone(old):{type:'pose',dictId,dictVersion,bridge,at,p,ids:ids.slice(),name,thumb,length,style:'soft',strength:1};
  if(!old&&bridge&&!v.bridge)v.bridge=bridge;
  const base=old?replaceAt(root,path,rows=>rows.filter((_,i)=>i!==slot)):root;
  const clean={...c,routine:{...c.routine,regions:base}};
  const anchor=at>=duration||v.finishHold;
  let mode=anchor?'end':'seconds',exit=old?.nextPose?'next':'return',tab='time';
  let automatic=!old||old.insert||old.autoEase!==false;
  const cues=[...source().poses,...source().steps,...markers(c.routine),...base,...c.routine.isolations].map(k=>k.at).concat(duration).sort((a,b)=>a-b);
  const next=x=>cues.find(n=>n>x+.0005)??duration;
  const scenes=(value=v)=>replaceAt(root,path,rows=>{
    const a=rows.slice();if(old)a[slot]=value;else a.push(value);return a;
  });
  function set(a,n){
    if(mode==='next')n=next(a)-a;
    asHold(v,a,n,duration,mode==='end');
    if(automatic){
      v.enter=ms(Math.min(v.at,transfer(sample(clean,v.at),v.p,v.ids,v.style==='sharp')));
      v.leave=ms(Math.min(duration-endOf(v),transfer(v.p,sample(clean,endOf(v)),v.ids,v.style==='sharp')));
    }
    v.autoEase=automatic;
    if(exit==='next'&&!v.finishHold){
      const dest=next(endOf(v));
      const target=sample(clean,dest),gap=ms(dest-endOf(v));
      if(automatic&&gap<transfer(v.p,target,v.ids,v.style==='sharp')){
        // A very close cue would force a snap. Fade into the moving source instead.
        v.leave=Math.min(ms(duration-endOf(v)),Math.max(v.leave,transfer(v.p,target,v.ids,v.style==='sharp')));
      }else{v.nextPose=target;v.leave=gap;}
    }
    if(v.finishHold)v.leave=0;
  }
  set(at,length||v.length||1);
  let addAt=now()>=v.at&&now()<endOf(v)?now():v.at;
  function preview(){
    const start=Math.max(0,v.at-(v.enter||0)-.08);
    return {at:start,length:Math.min(duration,endOf(v)+(v.leave||0)+.1)-start,c:{...c,routine:{...c.routine,regions:scenes()}}};
  }
  const btn=(k,label,on=false)=>'<button data-hold="'+k+'" class="'+(on?'on':'')+'">'+label+'</button>';
  const row=(...a)=>'<div class="workActions">'+a.join('')+'</div>';
  const input=(k,title,value,lo,max)=>'<label class="miniField">'+title+'<input data-hold-field="'+k+'" aria-label="'+title+'" type="number" inputmode="decimal" min="'+lo+'" max="'+max+'" step=".001" value="'+ms(value)+'"></label>';
  const range=(k,title,value,lo,max)=>'<label class="workSlider">'+title+'<input type="range" data-hold-field="'+k+'" min="'+lo+'" max="'+max+'" step=".001" value="'+value+'"><output>'+value+'</output></label>';
  live(v.name||'ポーズ',preview,'<div id="holdTabs"></div><div id="holdBody"></div><div id="holdFoot" class="workActions fixedActions"></div>',false);
  function show(){
    $('#holdTabs').innerHTML=row(btn('time','持続時間',tab==='time'),btn('fade','つなぎ',tab==='fade'),btn('ends','入り・終わり'),btn('add','＋ 途中に追加',tab==='add'));
    if(tab==='time'){
      $('#holdBody').innerHTML=row(input('at','開始 秒',v.at,0,duration),input('length','静止 秒',v.length,.001,duration))+
        row(btn('seconds','秒数指定',mode==='seconds'),btn('next','次の動きまで',mode==='next'),btn('end','曲の最後まで',mode==='end'))+
        range('length','静止時間',v.length,.001,Math.min(duration,Math.max(5,v.length)))+
        '<small id="holdEnd"></small>';
    }else if(tab==='fade'){
      $('#holdBody').innerHTML=row(btn('auto','自動',automatic),btn('soft','ソフト',v.style!=='sharp'),btn('sharp','キレ',v.style==='sharp'))+
       range('enter','入り 秒',v.enter||0,0,Math.min(5,v.at))+
       (v.finishHold?'<small>最後の姿勢を維持します</small>':row(btn('return','元の振付へ',exit==='return'),btn('connect','次の姿勢へ',exit==='next'),btn('end','維持'))+
       range('leave','抜け 秒',v.leave||0,0,Math.min(duration-endOf(v),Math.max(5,v.leave||0))));
    }else{
      addAt=clamp(addAt,v.at,ms(endOf(v)-.001));
      $('#holdBody').innerHTML=input('addAt','追加位置 秒',addAt,v.at,endOf(v)-.001)+
        range('addAt','開始',addAt,v.at,ms(endOf(v)-.001))+
        row(btn('step','ステップ'),btn('iso','アイソレ'),btn('pose','ポーズ'))+
        '<small>追加する動きの部位・混合比率・秒数は次の画面で調整できます。</small>';
    }
    if(tab==='fade'&&exit==='next'&&!v.finishHold&&!v.nextPose)$('#holdBody').insertAdjacentHTML('beforeend','<small>次の点が近いため、動いている振付に滑らかに戻します。</small>');
    $('#holdFoot').innerHTML=btn('replace','ポーズを選び直す')+btn('save','決定',true);
    sync();
  }
  function sync(){
    if($('#holdEnd'))$('#holdEnd').textContent=v.at+'秒 → '+endOf(v)+'秒'+(v.finishHold?' ・ 終了後も維持':'');
    for(const el of $('#work').querySelectorAll('[data-hold-field]')){
      const k=el.dataset.holdField,n=k==='addAt'?addAt:v[k];
      if(el.type==='range'){if(n>+el.max)el.max=n;el.nextElementSibling.textContent=ms(n);}
      if(el!==el.getRootNode().activeElement||el.type==='range')el.value=ms(n);
    }
  }
  $('#work').oninput=e=>{
    const field=e.target,k=field.dataset.holdField,n=field.valueAsNumber;
    if(!k||!Number.isFinite(n))return;
    if(k==='addAt'){addAt=ms(clamp(n,v.at,endOf(v)-.001));$('#liveSeek').value=1000*(addAt-preview().at)/preview().length;$('#liveSeek').oninput();}
    else if(k==='enter'||k==='leave'){
      automatic=false;v.autoEase=false;v[k]=n;
      $('[data-hold=auto]').classList.remove('on');
      if(k==='leave'&&exit==='next'){exit='return';delete v.nextPose;$('[data-hold=return]').classList.add('on');$('[data-hold=connect]').classList.remove('on');}
    }else{
      if(k==='length'&&mode==='next')mode='seconds';
      if(k==='at'&&mode==='end')mode='seconds';
      set(k==='at'?n:v.at,k==='length'?n:v.length);
      for(const key of ['seconds','next','end'])$('[data-hold='+key+']').classList.toggle('on',mode===key);
    }
    sync();
  };
  $('#work').onchange=e=>{const k=e.target.dataset.holdField;if(k)e.target.value=ms(k==='addAt'?addAt:v[k]);};
  $('#work').onclick=e=>{
    const k=e.target.closest('[data-hold]')?.dataset.hold;if(!k)return;
    run(()=>{
      if(k==='ends'){
        const back=value=>poseEditor(api,{old,slot,path,at:v.at,replacement:value||v,length:v.length});
        return api.ends(v,value=>({...c,routine:{...c.routine,regions:scenes(value)}}),back,()=>back());
      }
      if(k==='save')return change(()=>{c.routine.regions=scenes();time(v.finishHold?duration:v.at);});
      if(k==='replace')return choose('pose',{at:v.at,length:v.length,path:path.length?path:null,slot,edit:old,replaceHold:v});
      if(['step','iso','pose'].includes(k))return choose(k,{at:addAt,limit:endOf(v),prepared:scenes(),overlay:true});
      if(['time','fade','add'].includes(k))tab=k;
      if(['seconds','next','end'].includes(k)){
        mode=k;if(k==='end')exit='return';
        set(v.at,k==='end'?ms(duration-v.at):v.length);
      }
      if(k==='return'||k==='connect'){exit=k==='return'?'return':'next';automatic=true;set(v.at,v.length);}
      if(k==='auto'||k==='sharp'||k==='soft'){if(k==='auto')automatic=true;else v.style=k;set(v.at,v.length);}
      show();
    });
  };
  show();
}
