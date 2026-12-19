import {entriesOf,ownKey,equalPublic,liveData,liveRefs,stateOf} from './publication.js';
import {equipmentAt,equipmentNames} from './equipment.js';
import {catalogueEditor} from './catalogue-editor.js?v=single1';
import {entries,revise,migrateUses,scheduled,patchSchedule,picked as fromCatalog} from './catalogue.js';
import {bridgeEditor} from './bridge-editor.js';
import {presets} from './bridges.js';
import {routes,travel} from './travel.js';
import {editEnds,cards,drawCards} from './end-editor.js';
import {playbackView} from './playback.js';
import {compass,bindCompass} from './heading.js';
import {isSkip} from './skip.js';
import {gestureNames,gestureStep,armIds,heartPose} from './gestures.js';
import {order as dictionaryOrder,poseRank} from './dictionary-order.js';
import {poseEditor,asHold} from './pose-edit.js';
import {paced,loops,checkSpan,cycleSeconds,multiplier,jumpSeconds,transfer} from './pace.js';
import {workshop} from './workshop.js?v=single1';
import {bandUI} from './band-ui.js';
import {fitBand,replaceAt,bundle} from './bands.js';
import {partSets,partsTitle,memberValue,replaceMember,setWindow} from './flow.js';
import {sourceCues,splitCues,nextTime,resizeRegion,scoreHTML} from './scoreboard.js';
import {previewGrid} from './preview-grid.js';
import {groups as idolGroups,idols} from './idol-poses.js';
import {trackHTML,movedTime,moveMark} from './compose.js';
import {jumpOffset,keyOf,markers,markerAt,writeKey,timing,rangeTimes,peakTime,endOf,inside,ms,placeStep,isJump,byTime,isolations,isoIds,isSwing,migrate} from './routine.js';
import {songData,setSongData} from './easy.js';
import {jumpAt,legPoints,setJumpLegs,moveJumpLegs,jumpKeys,hold,activeHold,event,passAt,defaultMic,latest} from './performance.js';
import {bindTimeline,placeKnots} from './timeline.js';
import {pointsFor,posePoint,pointPose,linkedPoint,laneNames,partNames,laneIds,allEntries,contains,finish,replaceSpan,splitLane,clearSpan,spanAt,windowFor,toSong,toClip} from './lanes.js';
import {bodyPicker,all,subsets,lower,combine} from './parts.js';
import {hands,encode,labels} from './hands.js';
import {gap,erase,sizePlan,blocks,storeBlocks,end,atTime,fit,rearrange,pushIn,split,snapTime,childAt} from './arrange.js';
import {board,mapView} from './board.js';
import {putCue,stagePose,location as locationAt} from './stage.js';
import {songs,slots,uses,linkLegacy,neutralChain,refOf,interval} from './locations.js';
import {stillPair,joints,dances,daily,lengths,clamp,copy,id,round,empty,trim,insert,addKey,times,portion,engine,landingEnd} from './animation.js';
import {makeRig} from './rig.js';
import {drafts,publish} from './store.js?v=single1';

import {direct,resume,cycle,stepWindow,clearKeys,bodyEdit,nextOrder} from './live.js';
const idol='paid:idol_hikari';
const names={sora:'そら',hana:'はな',hikari:'ヒカリ',mio:'ミオ',ren:'レン',baron:'ハッタリ男爵',koharu:'こはる先生',yuzu:'ゆず',shiori:'しおりさん',maru:'マルさん',mii:'ミイ',gon:'ひろい屋ゴン',choco:'大喜利チョコ',luna:'ルナ',tetsu:'哲学者',suna:'潮見さん'};
const suffix={'paid:yk':'浴衣','paid:idol':'ライブ','paid:boy':'ボーイッシュ',paid:'水着',self:'自分',player:'主人公'};
function label(key){
  const n=key.split(/[:_]/).pop(),kind=suffix[key.slice(0,-n.length-1)];
  return (names[n]||n)+(kind?' ・ '+kind:'');
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const btn=(a,text,cls='',attr='')=>`<button data-a="${a}" class="${cls}" ${attr}>${text}</button>`;
const opts=(obj,value)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${k==value?'selected':''}>${esc(v)}</option>`).join('');
const secs=t=>t.toFixed(2)+'秒';
const poseOf=p=>{
  const c=empty('stand',1);
  for(let i=0;i<20;i++)addKey(c,i,0,portion(p,i));
  return c;
};
function stageHTML(){
  return `<div id="app">
  <header>${btn('close','×','icon quiet','aria-label="編集を閉じる"')}<strong id="sync" class="grow ellip">端末の下書き</strong>
  ${btn('undo','↶','icon','aria-label="元に戻す"')}${btn('redo','↷','icon','aria-label="やり直し"')}${btn('save','辞書登録','accent')}${btn('publish','公開','violet')}${btn('ezApply','反映','accent easyOnly')}</header>
  <nav>${btn('easy','かんたん編集','on')}<small class="easyOnly" id="trialName"></small>${btn('ezShelf','保存一覧','easyOnly')}${btn('ezPreview','最初から再生','easyOnly')}<select id="song" aria-label="曲">${opts({short:'ショート',long:'ロング'},'short')}</select>${btn('place','辞書を開く','on')}${btn('zoomTop','8秒表示')}</nav>
  <button id="context" data-a="details"><strong id="sourceName" class="ellip"></strong><small id="where" class="ellip"></small><span>詳細 〉</span></button>
  <main><div id="view">
  <select id="cast" aria-label="キャラ"></select>
  <div class="tools">${btn('ik','IK ON','on')}${btn('pins','操作点','on')}${btn('focus','拡大')}${btn('equipment','🎤 マイク')}${btn('help','？')}</div>
  <div class="hud"><small>視点のみ</small>${btn('reset','正面')}${btn('side','横')}${btn('back','後ろ')}${btn('wide','全景')}${btn('concert','本番')}${btn('trackActor','追従')}</div>
  </div>
  <div id="transport"><div class="bar">
  ${btn('prev','‹','', 'aria-label="前の点"')}${btn('play','▶ 再生','accent grow')}${btn('next','›','','aria-label="次の点"')}${btn('loop','反復')}
  ${btn('sound','♫','on','aria-label="曲の音を切り替え"')}<select id="speed" aria-label="再生速度">${opts({'1':'1×','0.5':'0.5×','0.75':'0.75×','1.5':'1.5×'},1)}</select>
  ${btn('seek','0.00','quiet','id="clock"')}</div>
  <div id="track" aria-label="再生位置"></div>
  <div class="row easyOnly" id="nudge">${btn('ezNudge:-1','−0.1秒')}${btn('ezTime','時刻','grow')}${btn('ezNudge:1','＋0.1秒')}${btn('ezCopy','コピー','violet')}${btn('ezPaste','貼り付け','on')}</div>
  <div id="range" class="row">${btn('start','始点')}${btn('end','終点')}<span class="grow ellip"></span>${btn('clear','解除')}${btn('fillMenu','静止','on')+btn('saveRange','区間登録','violet')}</div></div>
  <div id="panel"></div></main><div id="status" role="status" hidden></div><div id="sheet" hidden></div></div>`;
}
export async function open(api){
  if(!api.admin()||api.signal.aborted)return;
  const host=document.createElement('div');
  host.style.cssText='position:fixed;inset:0;z-index:2147483646;display:block;isolation:isolate';
  const root=host.attachShadow({mode:'open'}),$=s=>root.querySelector(s),button=k=>$('[data-a="'+k+'"]');
  const asset=p=>new URL(p,api.base);
  const read=async(p,type='json')=>{
    const r=await fetch(asset(p),{signal:api.signal,cache:'no-cache'});
    if(!r.ok)throw Error('読込失敗 '+p);
    return r[type]();
  };
  let watch,resolve,rig,db,media,frame,timer,closed=false,ready=false,busy=false;
  const done=new Promise(r=>resolve=r);
  function close(){if(closed)return;closed=true;resolve();}
  api.signal.addEventListener('abort',close,{once:true});
  function keys(e){
    if(e.key==='Escape'&&e.type==='keydown'&&watch?.escape()){e.preventDefault();return;}
    if(e.key==='Escape'&&stopDetail){e.preventDefault();stopDetail(true);return;}
    if(e.key==='Escape'&&$('#trial')){$('#trial').click();return;}
    if(e.key==='Escape'){e.preventDefault();if(!busy){if($('#sheet').hidden)run(()=>action('close'));else hide();}}
    e.stopPropagation();
  }
  let jointOpen=false,easy=null,pickRig=null;
  let s,t=0,axis=11,ik=true,show=true,loop=false,playing=false,lo=0,hi=null,pen,clipBoard,pose,anim,spec,cast,hips,src,preview,baseTime,started,zoom=false;
  let strip,magnet=true,space='joint',wide=false,readPoint,pendingInsert;
  const undo=[],redo=[],hipCache={};
  let published='',lastShows='',lastContext='',previewOnClose=false;
  const edits=()=>direct(s.book,s.song);
  const songClip=k=>({...empty(k,lengths[k]),revue:true,parts:s.book.shows[k],layers:s.book.layers?.[k],
    crossfade:true,route:s.book.routes?.[k],...s.book.keys?.[k]});
  const current=()=>songClip(s.song);
  const rangeEnd=()=>hi??current().duration;
  const defaultState=book=>({book,mode:'live',song:'short',actor:idol,mic:true});
  const getHips=async k=>hipCache[k]??=(await read('../models/hips/'+cast[k].key+'.json')).t;
  const freshBook=()=>read('book.json');
  function message(text,ms=2600){
    const el=$('#status');el.hidden=false;el.textContent=text;
    clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,ms);
  }
  function error(e){
    if(closed)return;
    const el=$('#alert');
    if(el)el.textContent=e.message;else message(e.message,5000);
    console.warn('モーション編集',e);
  }
  function sheet(title,html){
    stopDetail?.();stopPreview?.();stop();
    const el=$('#sheet');
    el.innerHTML=`<article><div class="row head"><strong class="grow">${esc(title)}</strong>${btn('dismiss','閉じる','quiet')}</div>${html}<div role="alert" id="alert"></div></article>`;
    el.hidden=false;
  }
  function hide(){pointMode=false;stopPreview?.();$('#sheet').hidden=true;$('#sheet').replaceChildren();}
  const sessionState=()=>({state:s,time:t,ik,lo,hi,zoom,scope,published,space,magnet,lane,part,beats,audible,paired:compare,wave});
  function store(){
    if(!ready)return;
    const v=easy?{...easy.base,trial:{time:t,actor:s.actor,blank:easy.blank,catalog:s.book.studioCatalog,other:s.book.keys?.[s.song==="short"?"long":"short"],replacements:s.replacements,library:s.book.library.slice(easy.base.state.book.library.length),data:songData(s.book,s.song)}}:sessionState();
    v.waiting=waiting;
    try{
      if(db)db.write(v).catch(()=>message('端末への保存に失敗しました',6000));
      else localStorage.setItem('town:studio:backup',JSON.stringify(v));
    }catch{message('端末の空き容量をご確認ください',6000);}
  }
  const stamp=()=>({s:copy(s),t,lo,hi,lane,part,zoom,ids:[...scope.ids],lock:[...scope.lock]});
  function remember(prev=stamp()){undo.push(prev);if(undo.length>40)undo.shift();redo.length=0;}
  function history(from,to){
    if(!from.length)return;
    bands?.reset();to.push(stamp());
    const actor=s.actor,revision=s.book.revision;
    ({s,t,lo,hi,lane,part,zoom,ids:scope.ids,lock:scope.lock}=from.pop());jointOpen=false;s.actor=actor;s.book.revision=revision;
    render();store();
  }
  function resetTime(time=0){lo=0;hi=null;t=time;zoom=false;}
  function change(fn){
    const prev=stamp();
    const model=easy?.form?.old;
    const idx=model?(model.kind!=null?routine().isolations:routine().steps).indexOf(model):-1;
    try{fn();hide();render();}
    catch(e){({s,t,lo,hi,lane,part,zoom,ids:scope.ids,lock:scope.lock}=prev);if(idx>=0)easy.form.old=(model.kind!=null?routine().isolations:routine().steps)[idx];render();throw e;}
    remember(prev);button('undo').disabled=false;button('redo').disabled=true;store();
  }
  async function choose(k){
    const h=await getHips(k);
    if(closed||!await rig.load(cast[k]))return;
    s.actor=k;spec=cast[k];anim.cast(h,spec.sex,rig.profile());$('#cast').value=k;
  }
  function sample(){return anim.sample(current(),t);}
  function normalized(includeHeight=true){
    const clip={...current(),route:undefined};
    if(!includeHeight)delete clip.heightKeys;
    return anim.relative(anim.sample(clip,t));
  }
  function pins(){rig.pins(pickRig?pickRig.active():show&&!playing&&!busy&&!stopDetail&&!stopPreview);}
  const heightMode=()=>jointOpen&&axis===18;
  const groundAt=()=>current().layers?.pose?.find(p=>contains(p,t))?.ground;
  const floorNames={back:'仰向け',crawl:'四つん這い'};
  function floorPreset(kind){
    const p=anim.sample({...current(),route:undefined,heightKeys:undefined},t);
    return anim.relative(rig.profile().preset(kind,p));
  }
  function writeRotation(p,ground){
    applyBody(t,{pose:p,ids:all.filter(i=>!scope.lock.includes(i)),limit:hi,ground,label:'全身回転'});
    timeline();draw();
  }
  let headroom=0,jumpDuration=.5,concert=false;
  function cameraMode(mode){
    concert=mode==='concert';wide=mode==='wide';
    rig.wide(wide,concert);
    for(const k of ['concert','wide','trackActor'])button(k).classList.toggle('on',mode===k);
  }
  // Keep the three touch targets separate, even when the first point is at song time 0.
  function heightSpan(){
    const row=current().heightKeys||[];
    let span=2;
    for(let i=1;i<row.length;i++){
      if(row[i-1].arc&&Math.abs(row[i].at-t)<=1){
        const gap=row[i].at-row[i-1].at;
        span=Math.min(span,gap<.09 ? .3 : gap<.2 ? .5 : gap<.38 ? 1 : 2);
      }
    }
    return span;
  }
  function frameHeight(){
    const data=current().routine;
    const jumps=(data?.steps||[]).filter(s=>s.jump).concat((data?.regions||[]).filter(v=>v.jump).map(v=>v.jump));
    const row=current().heightKeys;
    headroom=row?.length||heightMode()||jumps.length?Math.max(.4,...(row||[]).map(k=>k.value),...jumps.map(k=>k.cm/100)):0;
  }
  function setHeight(cm){
    const row=edits().heightKeys??=[],old=row.find(k=>k.at===t);
    event(row,{...old,at:t,value:cm/100,end:hi>t?hi:old?.end});
    revealPoint(t);frameHeight();timeline();draw();
  }
  function draw(followCursor=false){
    pose=sample();if(button('equipment'))button('equipment').textContent=({hand:'🎤 マイク',headset:'イヤモニ',none:'マイクなし'})[pose.equipment||'hand'];rig.cue(s.song,t);rig.apply(pose,s.mic,spec.sex==='m');
    if(heightMode()){
      const el=$('.jointEditor [data-axis="1"]'),cm=Math.round(pose[76]*100);
      el.value=cm;el.parentElement.nextElementSibling.textContent=cm+' cm';
      button('deleteHeight').disabled=!current().heightKeys?.some(k=>k.at===t);
    }
    if(jointOpen&&axis===21&&!pen){
      const values=rig.profile().angles(normalized(false));
      for(const el of root.querySelectorAll('.jointEditor [data-axis]')){
        const n=values[+el.dataset.axis];
        el.value=n;el.parentElement.nextElementSibling.textContent=n+'°';
      }
      const b=button('ground'),on=groundAt()!=='off';
      b.textContent='接地 '+(on?'ON':'OFF');b.classList.toggle('on',on);
    }
    if(jointOpen&&axis<18){
      syncMeters();
      const shape=$('#shapePicker');
      if(shape){
        shape.dataset.a='visualPick';
        shape.textContent='✋ 手の形';
      }
    }
    if(jointOpen&&axis===20){
      const v=pose.mic||defaultMic;
      for(const el of root.querySelectorAll('.jointEditor [data-axis]')){
        const n=Math.round(v[[1,3,2][el.dataset.axis]]);
        el.value=n;el.parentElement.nextElementSibling.textContent=n+'°';
      }
      $('.jointEditor [data-a=autoMic]')?.classList.toggle('on',!!v[0]);
    }
    $('#clock').textContent=songTime(t).toFixed(+$('#track').dataset.span<1?3:2);laneStatus();
    const track=$('#track'),pct=(t-Number(track.dataset.a))/Number(track.dataset.span);
    if((pct>1.0001||pct<-.0001)&&(!viewport||playing||followCursor))timeline(true);
    else{
      const cursor=$('#track b');
      cursor.hidden=pct<-.0001||pct>1.0001;
      cursor.style.left=clamp(pct*100,0,99.65)+'%';
    }
    if(!playing&&heightMode()){
      track.querySelector('[aria-current]')?.removeAttribute('aria-current');
      track.querySelector('[data-point="height"][data-at="'+t+'"]')?.setAttribute('aria-current','true');
    }
    if(easy)easyStatus();else{context();strip?.show(t);}
  }
  const binding=()=>windowFor('live',null,s.song,current().duration);
  const songTime=x=>toSong(binding(),x);
  const speed=()=>Number($('#speed').value);
  let audible=true,wave=false,compare=true,playingWindow=null,session=0;
  const localBeats=(outside=false)=>{
    const w=binding();
    if(!w)return [];
    return anim.bars[w.song].edges.map(x=>round(toClip(w,x))).filter(x=>outside||x>=0&&x<=current().duration);
  };
  function stop(){
    session++;cancelAnimationFrame(frame);media?.pause();playing=false;playingWindow=null;
    watch?.stop();button('play').textContent='▶ 再生';pins();
  }
  function locate(time){t=round(clamp(time,0,current().duration));draw(true);}
  function tick(){
    if(!playing||closed)return;
    const box=playingWindow,w=box.w;
    const x=w?media.currentTime:baseTime+(performance.now()-started)*.001*speed();
    if(x>=box.b||w&&media.ended){
      if(!loop){stop();locate(toClip(w,box.b));return;}
      baseTime=box.a;started=performance.now();
      if(w){media.currentTime=box.a;if(media.paused)media.play().catch(e=>{if(playingWindow===box){stop();error(e);}});}
      locate(toClip(w,box.a));
    }else{
      const local=toClip(w,x);
      if(local<0||local>current().duration){
        // Context outside an extracted passage comes from the unchanged live arrangement.
        rig.apply(anim.sample(songClip(w.song),x),true,spec.sex==='m');
        $('#clock').textContent=x.toFixed(2);
      }else{t=local;draw();}
    }
    frame=requestAnimationFrame(tick);
  }
  let soundURL,loadingSong,sourceBlob,waveJob;
  const waveCache=new Map();
  function releaseAudio(){
    if(media){media.pause();media.removeAttribute('src');media.load();media=null;}
    if(soundURL)URL.revokeObjectURL(soundURL);
    soundURL=src=sourceBlob=loadingSong=null;
  }
  function prepareSong(){
    const song=binding()?.song;
    if(!song||song===src||!audible&&!wave){if(wave&&song)loadWave();return;}
    releaseAudio();src=song;
    const job=loadingSong=read('../bgm/theme_'+song+'.mp3','blob').then(blob=>{
      if(closed||loadingSong!==job)return;
      sourceBlob=blob;soundURL=URL.createObjectURL(blob);
      media=new Audio();media.muted=!audible;
      return new Promise((resolve,reject)=>{
        media.onloadedmetadata=resolve;media.onerror=reject;
        media.preload='auto';media.src=soundURL;media.load();
      });
    }).catch(()=>{
      if(closed||loadingSong!==job)return;
      releaseAudio();audible=false;refreshPlay();message('曲を読み込めないため消音で再生できます');
    }).finally(()=>{
      if(!closed&&loadingSong===job){loadingSong=null;refreshPlay();if(wave)loadWave();}
    });
  }
  async function loadWave(){
    const key=binding()?.song;
    if(!key||!sourceBlob||key!==src||waveCache.has(key)||waveJob===key)return;
    waveJob=key;
    try{
      const ctx=new OfflineAudioContext(1,1,12000);
      const pcm=await ctx.decodeAudioData(await sourceBlob.arrayBuffer());
      const samples=pcm.getChannelData(0),peaks=new Float32Array(Math.ceil(pcm.duration*64));
      for(let i=0;i<samples.length;i+=2){
        const k=Math.floor(i*64/pcm.sampleRate);
        peaks[k]=Math.max(peaks[k],Math.abs(samples[i]));
      }
      waveCache.set(key,peaks);
      if(!closed&&binding()?.song===key)timeline();
    }catch{if(!closed)message('この端末では波形を表示できません');}
    finally{if(waveJob===key)waveJob=null;}
  }
  function refreshPlay(){
    const sync=!!binding();
    button('play').disabled=!!(audible&&sync&&loadingSong);
    button('play').textContent=button('play').disabled?'読込中':playing?'停止':'▶ 再生';
    button('sound').hidden=!sync;
    button('sound').textContent=audible?'♫':'消音';
    button('sound').classList.toggle('on',audible);
  }
  async function play(context=false){
    if(playing){stop();locate(t);return;}
    const w=audible?binding():null,n=++session;
    let a=toSong(w,lo),b=toSong(w,rangeEnd());
    if(context&&w){a=Math.max(0,a-1);b=Math.min(lengths[w.song],b+1);}
    if(t<lo||t>=rangeEnd()-.003)t=lo;
    const start=context?a:toSong(w,t);
    if(w){
      if(!media||src!==w.song||loadingSong){prepareSong();refreshPlay();return;}
      media.currentTime=start;media.playbackRate=speed();media.muted=!audible;
      try{await media.play();}catch{if(n===session)throw Error('楽曲を再生できませんでした');return;}
      if(closed||n!==session){if(!playing)media?.pause();return;}
    }
    playingWindow={w,a,b};baseTime=start;started=performance.now();playing=true;watch.start(()=>{stop();locate(t);});pins();refreshPlay();tick();
  }
  let lane='all',part='右腕',beats=0;
  const rowKey=()=>lane==='part'?part:lane;
  const inLane=()=>lane!=='all';
  const layerRows=()=>current().layers||{};
  const rowNow=()=>lane==='pose'?upperRow():layerRows()[rowKey()]||[];
  const written=()=>((s.book.layers??={})[s.song]??={});
  const laneAt=()=>rowNow().find(p=>contains(p,t));
  const laneMask=()=>laneIds(rowKey()).filter(i=>!scope.lock.includes(i));
  const linkPose=()=>lane==='pose'&&(pointMode||!beats&&hi==null);
  const isStep=()=>lane==='step'||lane==='part'&&laneIds(part).every(j=>lower.includes(j));
  let repeatStep=false;
  function stepPlan(clip){
    const a=hi!=null||lo?lo:t;
    const stop=hi??(beats?spanAt(a,0,null,current().duration,[],localBeats(true),beats)[1]:current().duration);
    return stepWindow(clip,a,stop,repeatStep&&hi!=null,!!beats||hi!=null);
  }
  function laneSpan(row,a,b,entry){
    const clip=entry.item;
    return lane==='pose'&&clip.source==='combo'&&clip.sequence.length===1&&!clip.customStep?
      posePoint(pointsFor(row),a,b,entry):replaceSpan(row,a,b,entry);
  }
  function span(){
    const c=current(),row=rowNow();
    if(linkPose()){
      const a=round(Math.min(t,c.duration-.03)),here=row.find(p=>p.point&&contains(p,a));
      const next=here?finish(here):row.find(p=>p.at>a+.001)?.at??c.duration;
      return [a,Math.min(next,hi!=null&&hi>a?hi:c.duration)];
    }
    const limits=[...row.flatMap(p=>[p.at,finish(p)]),...c.parts.flatMap(p=>[p.at,end(p)])];
    for(const [at] of anim.bars[s.song].phrases)limits.push(at);
    return spanAt(t,lo,hi,c.duration,limits.sort((x,y)=>x-y),beats?localBeats(true):[],binding()?beats:0);
  }
  function rangeLabel(a,b){return songTime(a).toFixed(2)+' 〜 '+songTime(b).toFixed(2)+'秒';}
  function laneBar(){
    const tabs={all:'全体',pose:'ポーズ',step:'下半身 <small>ステップ</small>',part:'部位'};
    return '<div class="laneBar">'+Object.entries(tabs).map(([k,v])=>btn('lane:'+k,v,k===lane?'on':'')).join('')+
      btn('lines','⋯','', 'aria-label="表示と同期の設定"')+'</div>';
  }
  function laneControls(){
    const options=Object.fromEntries(partNames.map(n=>[n,n]));
    return '<div class="laneTools">'+(lane==='part'?'<select aria-label="対象部位" id="partPick">'+opts(options,part)+'</select>':'')+
      '<select id="laneLength" aria-label="差し替える長さ">'+opts({'0':lane==='pose'?'次のポーズまで':isStep()?'1回':'次の境目まで',...(binding()?{1:'1拍',2:'2拍',4:'4拍',8:'8拍'}:{}),...((lo||hi!=null)?{range:'選択区間'}:{})},lo||hi!=null?'range':binding()?beats:0)+'</select>'+
      (lane==='part'?btn('laneMaker','動きを選ぶ','accent'):'')+'<span id="laneHint"></span></div>'+
      '<div class="laneTools">'+btn('lanePrev','‹','', 'aria-label="前の区間"')+
      btn('laneSelect','区間選択')+btn('laneSplit','分割')+btn('laneDrop','戻す','danger')+
      btn('laneNext','›','', 'aria-label="次の区間"')+'</div>';
  }
  function turnAt(){
    const c=current(),step=c.layers?.step?.findLast(p=>p.at<=t);
    return step?.item.step===40&&t<=landingEnd(c,step)?step:null;
  }
  function laneStatus(){
    const toggle=button('keepLanding'),end=button('releaseLanding');
    if(toggle){
      const step=turnAt();
      toggle.hidden=!step;
      const label=step?.keepLanding?'着地姿勢を維持 ON':'着地姿勢を維持 OFF';
      if(step&&toggle.textContent!==label)toggle.textContent=label;
      toggle.classList.toggle('on',!!step?.keepLanding);
      end.hidden=!step?.keepLanding||t<finish(step)||t>=landingEnd(current(),step);
    }
    const el=$('#laneHint');if(!el)return;
    const p=laneAt(),[a,b]=span(),select=$('#laneLength');
    if(lo||hi!=null){
      if(!select.querySelector('[value=range]'))select.add(new Option('選択区間','range'));
      select.value='range';
    }else if(select.querySelector('[value=range]')){
      select.querySelector('[value=range]').remove();select.value=binding()?beats:0;
    }
    el.textContent=(isStep()&&!beats&&hi==null?secs(lo||t)+' から1回':rangeLabel(a,b))+' ・ '+(p?.label||'元の振り');
    button('laneSplit').disabled=!p;button('laneSelect').disabled=!p;
    button('laneDrop').disabled=!p&&!lo&&hi==null;
    if(button('laneMaker'))button('laneMaker').disabled=b-a<.029;
  }
  function resolved(c,x){
    return anim.relative(anim.sample({...c,route:undefined,heightKeys:undefined},x));
  }
  function rebuild(c,at,options){
    return bodyEdit(c,at,x=>resolved(c,x),{start:lo,...options});
  }
  function applyBody(at,options){
    const result=rebuild(current(),at,options);
    written().pose=result.row;
    if(result.holds)edits().holds=result.holds;
    revealPoint(options.to??at);
  }
  function galleryPoint(c,at,clip,label,limit){
    const source=clip.sequence[0];
    const value=Array.isArray(source)?source:anim.danceMix.pose(source);
    const ids=all.filter(j=>!scope.lock.includes(j));
    const pose=combine(resolved(c,at),value,ids);
    return {pose,ids,label,limit,ground:clip.ground||'contact',thumb:clip.thumb??(floorNames[clip.ground]?rig.floorThumb(clip.ground):typeof source==='number'?source:undefined)};
  }
  function addLayer(clip,name,a,b,ids){
    if(!ids.length)throw Error('選択した部位は固定中です。「全体」から固定を解除してください');
    const k=rowKey();
    if(k==='pose'&&clip.source==='combo'&&clip.sequence.length===1&&!clip.customStep){
      applyBody(a,galleryPoint(current(),a,clip,name,hi));
      t=a;zoom=true;return;
    }
    clearKeys(s.book.keys?.[s.song],a,b,ids);
    const rows=written();
    rows[k]=laneSpan(rows[k],a,b,{item:copy(clip),label:name,in:0,ids,order:nextOrder(rows)});
    // Keep an explicit range while switching from upper to lower (or back).
    t=a;zoom=true;
  }
  function laneAction(cmd,n){
    if(cmd==='lane'){repeatStep=false;if(n!==lane)beats=0;
      lane=n;selecting=false;zoom=inLane()||zoom;
      render();$('#panel').scrollTop=0;return;
    }
    const p=laneAt(),row=rowNow(),k=rowKey();
    if(cmd==='laneMaker'){
      if(lane==='pose'&&hi!=null&&Math.abs(t-hi)<.001&&laneAt()==null&&upperRow().some(x=>x.point&&finish(x)===hi))
        return openAt('pose',round(hi-.03),false);
      return poseRoom();
    }
    if(cmd==='laneSelect'&&p){lo=p.at;hi=finish(p);t=lo;beats=0;}
    if(cmd==='lanePrev'||cmd==='laneNext'){
      const points=[0,...new Set(row.flatMap(q=>[q.at,finish(q)])),current().duration];
      resetTime(cmd==='lanePrev'?points.findLast(x=>x<t-.001)??0:points.find(x=>x>t+.001)??current().duration);zoom=true;
    }
    if(cmd==='laneSplit')return change(()=>{written()[k]=splitLane(row,t);lo=0;hi=null;});
    if(cmd==='laneDrop'&&p?.point&&!lo&&hi==null)return editTime({at:p.at,point:'pose'},null);
    if(cmd==='laneDrop'){
      const [a,b]=lo||hi!=null?[lo,rangeEnd()]:[p.at,finish(p)];
      return change(()=>{
        written()[k]=replaceSpan(row,a,b);
        clearKeys(s.book.keys?.[s.song],a,b,laneMask());
        resetTime(a);zoom=true;
      });
    }
    render();store();
  }
  function displaySettings(){
    sheet('表示と同期',`<div class="row">${btn('compare',compare?'時間軸を1段にする':'ポーズとステップを2段で表示','grow')}${binding()?btn('wave',wave?'波形を隠す':'波形を表示','grow'):''}</div>
      ${binding()?'<div class="row">'+btn('around','前後１秒を含めて再生','accent grow')+btn('syncSnap','最寄りの拍へ')+'</div>':''}
      <p>ポーズは全身でつながります。後から置いたステップで下半身の動きを変更できます。開始位置に合わせて拍数を選ぶか、始点・終点を指定してください。「戻す」は選んだ部位の追加分だけを外します。部位の指定はポーズ・ステップより優先します。</p>
      <p>曲はタイミングの確認に使えます。♫ で消音、もう一度押すと音が戻ります。</p>`);
  }
  function drawGuides(track,a,span){
    const w=binding();if(!w)return;
    const canvas=document.createElement('canvas'),width=Math.max(track.clientWidth,320)*2;
    canvas.width=width;canvas.height=track.clientHeight*2;
    const ctx=canvas.getContext('2d'),h=canvas.height;
    const peaks=wave&&waveCache.get(w.song);
    if(peaks){
      ctx.fillStyle='#a6f4e688';
      for(let x=0;x<width;x+=3){
        const start=Math.floor(toSong(w,a+x/width*span)*64),end=Math.ceil(toSong(w,a+(x+3)/width*span)*64);
        let amp=0;for(let i=start;i<end;i++)amp=Math.max(amp,peaks[i]||0);
        ctx.fillRect(x,h*(.58-.38*amp),2,h*.76*amp);
      }
    }
    anim.bars[w.song].edges.forEach((sec,i)=>{
      const x=(toClip(w,sec)-a)*width/span;
      if(x<0||x>width||span>25&&i%4)return;
      ctx.fillStyle=i%4?'#ffffff44':'#fff6c9aa';ctx.fillRect(x,0,i%4?1:2,h);
    });
    track.append(canvas);
  }
  const active=()=>current().parts.find(p=>t>=p.at&&t<round(p.at+p.length));
  const phrase=()=>anim.bars[s.song].phrases.findLast(p=>p[0]<=t);
  let picked=null,pointMode=false;
  const upperRow=()=>pointsFor(layerRows().pose);
  const pairedView=()=>!selecting&&lane!=='part'&&compare;
  const manualIds=()=>jointOpen?(axis===19?[19,20]:[axis]):effective();
  function manualPoints(c){
    const map=new Map(),ids=manualIds();
    for(const [id,row] of Object.entries(c.holds||{})){
      for(const k of row){
        // A legacy pose is edited as a whole, regardless of the selected joint.
        if(k.explicit&&(!ids.includes(+id)||jointOpen&&axis===20))continue;
        if(!map.has(k.at)||k.thumb!=null)map.set(k.at,k.thumb);
      }
    }
    return map;
  }
  function pairedHTML(c,rect){
    let html='<span class="poseBed">＋ ポーズ</span><span class="stepBed">＋ ステップ</span>';
    const points=upperRow(),steps=c.layers?.step||[];
    for(const p of points)html+=rect(p.at,finish(p),'pointSpan');
    for(const [i,[at,k]] of anim.bars[s.song].phrases.entries()){
      html+=rect(at,anim.bars[s.song].phrases[i+1]?.[0]??c.duration,'stepSpan baseStep',dances[k]);
    }
    for(const p of c.parts)html+=rect(p.at,finish(p),'stepSpan baseStep',p.label);
    for(const p of steps)html+=rect(p.at,finish(p),'stepSpan',p.label);
    for(const pass of c.passes||[])html+=rect(pass.at,pass.at+pass.length,'passBand');
    return html;
  }
  function pointButtons(c,a,span,paired,width){
    const rows=[[],[]];
    function add(at,point,label,text,thumb){
      if(at<a-.0005||at>a+span+.0005)return;
      const x=(at-a)*width/span;
      rows[paired&&point==='leg'?1:0].push({at,x,point,label,text,thumb});
    }
    const poses=upperRow();
    for(const p of poses)if(p.point||paired)
      add(p.at,p.point?'pose':'clip',p.label||'ポーズ','◆',p.item.thumb??pointPose(p));
    for(const [at,n] of manualPoints(c)){
      if(!explicitAt(at)&&poses.some(p=>p.point&&p.at===at))continue;
      add(at,'manual','姿勢','◆',n);
    }
    for(const k of c.heightKeys||[]){
      const cm=Math.round(k.value*100);
      add(k.at,'height','高さ '+cm+' cm',String(cm));
    }
    for(const {at,key} of legPoints(c)){
      const ids=Object.keys(key.joints).map(Number);
      const name=ids.every(i=>i<15)?'右脚':ids.every(i=>i>=15)?'左脚':'両脚';
      add(at,'leg','ジャンプ '+name,name);
    }
    let html='';
    for(const row of rows)for(const {at,x,left,point,label,text,thumb:n} of placeKnots(row,width)){
      const custom=typeof n==='string'&&/^data:image\/(webp|png);base64,[a-zA-Z0-9+/=]+$/.test(n);
      const photo=custom||Number.isInteger(n)&&n>=0&&n<100;
      const image=custom?'background-image:url('+n+');background-size:cover;background-position:center;':photo?'background-image:url('+esc(asset('gallery.webp').href)+');background-position:'+n%10*100/9+'% '+Math.floor(n/10)*100/9+'%;':'';
      const title=esc(label+' '+secs(songTime(at)));
      html+='<i class="knotTick" style="left:'+100*x/width+'%"></i>'+
        '<button class="knot '+(photo?'photo':'')+'" data-point="'+point+'" data-at="'+at+'" aria-label="'+title+'" style="left:'+100*left/width+'%;'+image+'">'+(photo?'':text)+'</button>';
    }
    return html;
  }
  function linkButtons(cmd,on,until){
    return '<p>次のポーズ（'+secs(songTime(until))+'）まで</p><div class="row">'+
      btn(cmd+':yes','つなぐ',on===true?'on grow':'grow')+
      btn(cmd+':no','つながない（静止）',on===false?'on grow':'grow')+'</div>';
  }
  function pickAt(data){
    const at=+data.at;
    if(data.point==='height'){locate(at);if(!heightMode())openJoint(18);return;}
    if(data.point==='leg'){
      picked={...data,at};locate(at);
      return sheet('ジャンプ中の脚 ・ '+secs(songTime(at)),
        '<div class="row">'+btn('refinePoint','脚を調整','accent grow')+btn('timePoint','時刻を変更','grow')+
        btn('erasePointKey','脚の点を削除','danger grow')+'</div>');
    }
    const p=data.point==='manual'?null:(data.point==='step'?layerRows().step:upperRow())?.find(x=>x.at===at);
    if(!p&&data.point!=='manual')return;
    picked={...data,at};locate(at);
    const step=data.point==='step',manual=data.point==='manual',single=data.point==='pose';
    const link=single&&p.body&&p.item.marks?.length>1?
      linkButtons('linkPose',p.connect??(current().curve!=='hold'),finish(p)):'';
    sheet((p?.label||'姿勢の点')+' ・ '+secs(songTime(at)),link+
      '<div class="row">'+(easy?'':btn('replacePoint',step?'ステップを差し替え':'ポーズを差し替え','accent grow'))+
      btn('refinePoint',manual?'関節を調整':step?'動きを編集':'姿勢を編集','grow')+'</div>'+
      '<div class="row">'+(single||manual?btn('timePoint','時刻を変更','grow'):'')+
      btn('erasePointKey',step?'ステップを削除':'この点を削除','danger grow')+'</div>');
  }
  const explicitAt=at=>!(jointOpen&&axis===20)&&manualIds().some(j=>
    current().holds?.[j]?.some(k=>k.at===at&&k.explicit));
  function manualChange(c,at,to){
    let changed=false;
    for(const j of manualIds()){
      if(jointOpen&&axis===20)continue;
      const row=c.holds?.[j],k=row?.find(v=>v.at===at);
      if(!k)continue;
      if(to==null)row.splice(row.indexOf(k),1);
      else{
        if(k.end!=null&&to>=k.end||row.some(v=>v!==k&&Math.abs(v.at-to)<.001))throw Error('同じ部位の点や終点と重なります');
        k.at=to;row.sort((a,b)=>a.at-b.at);
      }
      changed=true;
    }
    if(!changed)throw Error('変更する部位を選択してください');
  }
  function editTime(data,to){
    const at=+data.at;
    change(()=>{
      if(data.point==='leg')moveJumpLegs(edits(),at,to);
      else if(data.point==='height')edits().heightKeys.find(k=>k.at===at).at=to;
      else if(data.point==='manual'&&explicitAt(at))manualChange(edits(),at,to);
      else if(data.point==='manual'||data.point==='pose')applyBody(at,{to});
      else{
        const k=data.point==='step'?'step':'pose';
        const row=k==='pose'?upperRow():layerRows()[k];
        const entry=row.find(p=>p.at===at);
        if(entry)written()[k]=replaceSpan(row,at,finish(entry));
      }
      t=to??at;revealPoint(t);
    });
  }
  function openAt(k,at,replace){
    const d=current().duration;
    at=round(clamp(at,0,d-.03));
    if(hi!=null&&at>=lo&&at<=hi&&k==='pose')at=Math.min(at,round(hi-.03));
    t=at;
    jointOpen=false;selecting=false;
    const p=k==='step'?layerRows().step?.find(p=>contains(p,t)):upperRow().find(p=>p.at===t);
    if(k==='manual'){lane='all';render();return poseRoom();}
    if(k==='step'&&p&&!replace)return pickAt({point:'step',at:p.at});
    lane=k;
    if(replace&&p&&!p.point){lo=p.at;hi=finish(p);t=lo;beats=0;}
    else if(k==='step'){
      if(p)return pickAt({point:'step',at:p.at});
      if(t<lo||t>=rangeEnd()){lo=0;hi=null;}
    }
    render();$('#panel').scrollTop=0;
    pointMode=k==='pose'&&!(!p?.point&&replace);
    poseRoom();
  }
  function handlePoint(cmd){
    const {point,at}=picked;
    if(cmd==='erasePointKey')return editTime(picked,null);
    if(cmd==='timePoint')return seconds('点の時刻',songTime(at),songTime(0),songTime(current().duration),sec=>editTime(picked,round(toClip(binding(),sec))));
    hide();
    if(cmd==='replacePoint')return openAt(point==='clip'?'pose':point,at,true);
    if(point==='leg'){show=true;render();return;}
    if(point==='manual'){lane='all';t=at;show=true;render();return;}
    editPlaced(point==='step'?'step':'pose',at);
  }
  function editPlaced(k,at){
    const p=(k==='pose'?upperRow():layerRows()[k]).find(v=>v.at===at);
    if(!p)return;
    lane=k;t=at;zoom=true;show=true;selecting=false;
    if(k==='step'){lo=p.at;hi=finish(p);}
    else{lo=0;hi=null;}
    render();$('#panel').scrollTop=0;store();
    message(k==='step'?'時間を動かして脚の関節を調整できます':'関節を動かすとこのポーズが変わります');
  }
  let viewport=null;
  function revealPoint(at){
    if(!viewport||viewport.song!==s.song)return;
    const {a,span}=viewport;
    if(at<a||at>=a+span-.0005)viewport.a=clamp(at-span/2,0,current().duration-span);
  }
  function focusJump(){
    const span=Math.min(viewport?.span??Infinity,heightSpan(),current().duration);
    viewport={song:s.song,span,a:clamp(t-span/2,0,current().duration-span)};
  }
  function panTo(v){
    viewport={...v,song:s.song};
    timeline();
  }
  let bands,work,bandScroll=0;
  function live(title,get,html,wideMode){
    sheet(esc(title),'<div id="liveStage"></div><div class="row liveControls"><button id="livePause">❚❚</button><input type="range" min="0" max="1000" id="liveSeek" value="0" aria-label="プレビュー位置"><output id="liveClock"></output><button id="liveView">視点</button></div><div id="work">'+html+'</div>');
    const view=$('#view'),home=view.parentNode,restore=rig.frameView();
    $('#sheet article').classList.add('liveSheet');$('#liveStage').append(view);rig.pins(false);rig.wide(wideMode);
    let raf,paused=false,start=performance.now(),elapsed=0,last=0;
    const seek=$('#liveSeek'),toggle=$('#livePause');
    let lens=wideMode?1:0;
    const viewMode=()=>{$('#liveView').textContent=['追従','全景','本番'][lens];rig.wide(lens===1,lens===2);};
    $('#liveView').onclick=()=>{lens=(lens+1)%3;viewMode();};viewMode();
    toggle.onclick=()=>{paused=!paused;toggle.textContent=paused?'▶':'❚❚';start=performance.now()-elapsed*1000;};
    seek.oninput=()=>{elapsed=get().length*+seek.value/1000;paused=true;toggle.textContent='▶';};
    function tick(now){
      if(closed)return;
      raf=requestAnimationFrame(tick);if(now-last<32)return;last=now;
      try{
        const {c,at,length,track}=get();
        if(!paused)elapsed=((now-start)/1000)%length;
        const time=at+clamp(elapsed,0,Math.max(0,length-.00001));
        controls.before?.(now);rig.cue(s.song,time);rig.apply(anim.sample(c,time),s.mic,spec.sex==='m');
        seek.value=1000*(time-at)/length;
        $('#liveClock').textContent=secs(time);track?.(time-at);
      }catch(e){cancelAnimationFrame(raf);$('#alert').textContent=e.message;}
    }
    const controls={seek(x){elapsed=x;paused=true;toggle.textContent='▶';},time:()=>elapsed};
    stopPreview=()=>{cancelAnimationFrame(raf);controls.dispose?.();home.prepend(view);restore();stopPreview=null;pins();draw();};
    raf=requestAnimationFrame(tick);
    return controls;
  }
  function timeline(follow=false){
    const c=current();
    if(viewport?.song!==s.song)viewport=null;
    const span=viewport?.span??(heightMode()?heightSpan():zoom?Math.min(8,c.duration):c.duration);
    const centered=()=>clamp(t-span/2,0,c.duration-span);
    if(viewport&&follow)viewport.a=centered();
    const a=viewport?.a??centered();
    button('zoomTop').textContent=span>=c.duration?'8秒表示':'全体表示';
    const pct=x=>100*(x-a)/span;
    const rect=(x,y,css,txt='')=>y>a&&x<a+span?`<span class="${css}" style="left:${Math.max(0,pct(x))}%;width:${Math.min(100,pct(y))-Math.max(0,pct(x))}%">${esc(txt)}</span>`:'';
    let html='';
    for(let i=0;i<4;i++)html+=`<em style="left:${i*25+1}%">${songTime(a+span*i/4).toFixed(span>10?1:span<1?3:2)}</em>`;
    const paired=!heightMode()&&pairedView();
    const showScore=paired&&(c.routine||lane==='all'&&!allEntries(c.layers).length&&!c.heightKeys?.length&&!c.passes?.length);
    $('#track').classList.toggle('authored',!!showScore);
    if(showScore){
      const width=Math.max(34,$('#track').clientWidth);
      const score=c.routine||{poses:[],steps:[],isolations:[]};
      const native=scoreHTML(nativeScore(),score,a,span,width,esc,asset,c.parts);
      $('#track').style.setProperty('--rows',native.rows);
      $('#track').style.setProperty('--routes',Math.max(1,native.travelRows));
      html+=trackHTML(score,a,span,width,esc,asset)+native.html;
    }
    else if(paired)html+=pairedHTML(c,rect);
    else if(!heightMode()){
      if(!inLane()&&!compare)anim.bars[s.song].phrases.forEach(([x,k],i,arr)=>{
        const hook=api.festival.catalog.hooks[s.song].some(([a,b])=>i>=a&&i<b);
        html+=rect(x,arr[i+1]?.[0]??c.duration,hook?'item chorus':'item original',dances[k]);
      });
      const keys=inLane()?[rowKey()]:[];
      for(const [i,k] of keys.entries()){
        const cls='item laneItem '+(i?'second ':'')+(k==='step'?'step':'pose');
        html+=rect(a,a+span,cls+' backdrop',laneNames[k]||k);
        for(const p of c.layers?.[k]||[])html+=rect(p.at,finish(p),cls,p.label);
      }
      if(!keys.length)for(const p of c.parts)html+=rect(p.at,p.at+p.length,p.gap?'item vacant':p.preset!=null?'item preset':'item',p.label||'区間');
      for(const row of Object.values(c.holds||{}))row.forEach((h,i)=>{html+=rect(h.at,Math.min(h.end??c.duration,row[i+1]?.at??c.duration),'holdBand');});
      for(const pass of c.passes||[])html+=rect(pass.at,pass.at+pass.length,'passBand');
      for(const x of times(c))html+=`<i class="key" style="left:${pct(x)}%"></i>`;
      for(const cue of route())html+='<i class="cue" style="left:'+pct(cue.at)+'%"></i>';
      if(!keys.length)for(const p of allEntries(c.layers))html+=rect(p.at,finish(p),'laneMark');
    }
    const el=$('#track');el.classList.toggle('paired',paired);el.classList.toggle('guides',!!binding());el.dataset.a=a;el.dataset.span=span;
    if(!c.routine||!paired)html+=pointButtons(c,a,span,paired,Math.max(34,el.clientWidth));
    const top=el.querySelector('.isoScroll')?.scrollTop||0;
    bandScroll=top;
    el.innerHTML=html+rect(0,lo,'mask')+rect(rangeEnd(),c.duration,'mask')+`<b style="left:${clamp(pct(t),0,99.65)}%"></b>`;
    if(showScore){
      const scroll=document.createElement('div');scroll.className='isoScroll';
      scroll.setAttribute('aria-label','アイソレの編集区間');scroll.tabIndex=0;
      const bands=el.querySelectorAll('.section.iso,.section.link,.isoBar');
      for(const band of bands){
        if(band.dataset.lane)band.style.setProperty('--lane',band.dataset.lane);
        scroll.append(band);
      }
      if(!bands.length)scroll.innerHTML='<small>アイソレ</small>';
      el.append(scroll);
      if(easy){
        const moves=document.createElement('div');moves.className='travelLane';
        const paths=el.querySelectorAll('.section.travel');
        for(const band of paths)moves.append(band);
        if(!paths.length)moves.innerHTML='<small>移動</small>';
        el.append(moves);
      }
      scroll.scrollTop=easy?.focusLast?scroll.scrollHeight:top;
      if(easy)easy.focusLast=false;
      const more=()=>{el.classList.toggle('isoUp',scroll.scrollTop>1);el.classList.toggle('isoDown',scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop>1);};
      scroll.onscroll=more;more();
    }
    bands?.render(showScore?easy:null);
    el.querySelector('b').hidden=t<a-.0005||t>a+span+.0005;
    drawGuides(el,a,span);
    if(easy){easy.tag=null;easyStatus();}
    $('#range span').textContent=rangeLabel(lo,rangeEnd());
    button('clear').classList.toggle('on',lo>0||hi!=null);
  }
  function lineup(){
    return blocks(s.book,anim.bars,s.song);
  }
  const selectedIndex=list=>list.indexOf(atTime(list,t));
  function stillAt(c,at){
    return anim.relative(anim.sample({...c,route:undefined},Math.max(0,at)));
  }
  function finishList(next,focus){
    next=next.map(p=>p.gap&&!p.item.beat&&!p.item.still?
      gap(p.at,end(p),stillAt(current(),p.at-.00001)):p);
    storeBlocks(s.book,s.song,next);
    resetTime(focus);zoom=true;
  }
  let keepLanding=true;
  let stack=[],marks=[],selecting=false,mirrorArms=false;
  let selection=[],multi=false,chosenStep=1,spacing=2,filterGroup=-1,plan;
  const scope={ids:[...all],lock:[]};
  const effective=()=>scope.ids.filter(i=>!scope.lock.includes(i));
  function scopeLabel(){
    const ids=effective();
    return (Object.keys(subsets).find(k=>subsets[k].length===ids.length&&ids.every(i=>subsets[k].includes(i)))||ids.length+'部位')+(scope.lock.length?' 🔒':'');
  }
  let stopPreview,stopDetail,previewMode='solo',customStep,customLabel,swayAmount=.5;
  const stepParts=k=>isSkip(k)?[...lower,6,7,8,9,10,11]:gestureStep(k)?[...lower,...armIds]:lower;
  const swayStep=k=>k===36||k===37;
  function setStep(n){
    chosenStep=n;
    const saved=s.book.library.filter(i=>i.type==='ステップ')[-2-n];
    customStep=saved?.clip;customLabel=saved?.name;
  }
  function mixClip(solo=false){
    const seq=solo||!selection.length?[92]:selection.map(v=>v.p);
    const unit=cycle(chosenStep),beats=customStep?8:unit.beats;
    const d=customStep?.duration||round(beats*60/176);
    return {...empty('combo',d),stack:copy(stack),marks:copy(marks),sequence:seq,titles:solo?[]:selection.map(v=>v.name),
      ...(swayStep(chosenStep)||gestureStep(chosenStep)?{swayAmount}:{}),
      ...(solo||!selection[0]?.ground?{}:{ground:selection[0].ground}),
      step:customStep?-1:chosenStep,customStep:customStep&&copy(customStep),customLabel,spacing,beats,lead:unit.lead,single:true,loopPoses:false};
  }
  function applyParts(clip,a,d,ids){
    if(!ids.length)throw Error('適用する部位を選んでください');
    if(ids.length===all.length)return clip;
    const base={...current(),route:undefined};
    // 必要な区間だけを残し、同じ区間に元の立ち位置を二重に適用しない。
    base.parts=base.parts.filter(p=>p.at<a+d&&end(p)>a);
    return {...empty('stand',d),layer:{base:copy(base),over:clip,offset:a,ids:[...ids]}};
  }
  function previewRoom(){
    const view=$('#view'),home=view.parentNode,slot=$('#mixView'),restore=rig.frameView();
    slot.append(view);rig.pins(false);
    let raf,start=performance.now(),last=-100,solo,combined;
    const rail=$('#stepRail');
    const currentStep=()=>effective().filter(i=>marks.length||stepParts(chosenStep).includes(i));
    let overlay;
    const nowClip=current();
    const startAt=lo||hi!=null||t>=rangeEnd()-.03?lo:t;
    const w=binding(),stepTrack=isStep(),poseTrack=inLane()&&!stepTrack;
    let [a,b]=inLane()?span():[startAt,rangeEnd()],limit;
    const article=$('#sheet article');
    const caption=article.querySelector('.head strong');
    let synced=false,repeatAt,repeatEnd;
    const songButton=document.createElement('button');
    songButton.textContent='♫ 同期';songButton.hidden=!w;
    caption.after(songButton);
    function seekPreview(){
      repeatAt=toSong(w,a);repeatEnd=toSong(w,a+Math.min(limit,inLane()?limit:combined.duration));
      if(!media||!synced)return;
      media.currentTime=repeatAt;media.muted=false;media.playbackRate=speed();
      if(media.paused)media.play().catch(()=>{if(slot.isConnected){mutePreview();error(Error('♫ 同期をタップして再生してください'));}});
    }
    function mutePreview(){
      synced=false;media?.pause();if(media)media.muted=!audible;
      songButton.classList.remove('on');songButton.textContent='♫ 同期';start=performance.now();
    }
    function togglePreview(){
      if(synced)return mutePreview();
      if(!media||src!==w?.song||loadingSong){prepareSong();error(Error('読込後にもう一度押してください'));return;}
      ended=false;synced=true;songButton.textContent='Ⅱ 同期';songButton.classList.add('on');seekPreview();
    }
    songButton.onclick=togglePreview;
    const replay=document.createElement('button');
    replay.textContent='再生';replay.onclick=()=>refresh();
    songButton.after(replay);
    const sway=$('#swayAmount');
    sway.oninput=()=>{
      swayAmount=+sway.value/100;sway.nextElementSibling.textContent=sway.value+'%';
      for(const clip of [solo,combined])if(clip)clip.swayAmount=swayAmount;
      if(ended)refresh();
    };
    const landing=document.createElement('button');
    landing.onclick=()=>{keepLanding=!keepLanding;refresh();};
    $('#mixModes').append(landing);
    let stepFit,ended=false;
    if(stepTrack&&hi!=null){
      const repeat=document.createElement('button');
      repeat.textContent='区間で連続';
      repeat.onclick=()=>{repeatStep=!repeatStep;repeat.classList.toggle('on',repeatStep);refresh();};
      $('#mixModes').append(repeat);
    }
    if(inLane()){
      caption.textContent=rangeLabel(a,b);
      article.classList.add(stepTrack?'stepsOnly':'posesOnly');
      $('#mixScope').hidden=true;
      if(stepTrack){
        $('#useStep').textContent=rowKey()+'に適用';
        if(lane==='step')$('#useStep').textContent='ステップだけ適用';
        $('#legs').querySelector('[value="-1"]').disabled=true;
        rail.classList.add('stepGrid');
      }else{
        button('usePose').textContent=lane==='pose'?'ポーズだけ適用':part+'に適用';
        $('#stepRail').hidden=true;
        $('#legs').hidden=true;
        button('make').hidden=true;
        $('#useStep').hidden=true;
        $('#mixModes').hidden=true;
      }
    }
    function refresh(){
      start=performance.now();last=-100;
      solo=mixClip(true);combined=mixClip();ended=false;
      sway.parentElement.hidden=!(swayStep(chosenStep)||gestureStep(chosenStep))||poseTrack;
      sway.value=Math.round(swayAmount*100);sway.nextElementSibling.textContent=sway.value+'%';
      landing.hidden=lane!=='step'||chosenStep!==40;
      landing.textContent='着地維持 '+(keepLanding?'ON':'OFF');
      landing.classList.toggle('on',keepLanding);
      if(stepTrack){
        stepFit=stepPlan(solo);if(!landing.hidden)stepFit.keepLanding=keepLanding;a=stepFit.at;b=finish(stepFit);
        caption.textContent=rangeLabel(a,b);
        $('#useStep').textContent=stepFit.count+'回入れる ・ '+secs(stepFit.length);
      }
      limit=Math.max(.03,linkPose()?Math.min(b-a,3):b-a);
      if(poseTrack){combined.step=-1;delete combined.customStep;}
      const ids=lane==='step'?stepParts(chosenStep).filter(j=>!scope.lock.includes(j)):inLane()?laneMask():currentStep();
      overlay=nowClip;
      if(inLane()&&(stepTrack||selection.length)&&ids.length){
        const k=rowKey();
        if(k==='pose'&&combined.sequence.length===1){
          const {row,holds}=rebuild(nowClip,a,galleryPoint(nowClip,a,combined,'ポーズ',hi));
          overlay={...nowClip,holds,layers:{...nowClip.layers,pose:row}};
        }else{
          const overrides=copy(s.book.keys?.[s.song]||{tracks:{}});
          clearKeys(overrides,a,b,ids);
          overlay={...nowClip,...overrides,layers:{...nowClip.layers,[k]:laneSpan(nowClip.layers?.[k],a,b,{...stepFit,in:0,item:stepTrack?solo:combined,ids,order:nextOrder(nowClip.layers)})}};
        }
      }else if(!inLane()&&ids.length&&chosenStep!==-1)overlay=applyParts(solo,a,solo.duration,ids);

      for(const b of rail.children)b.classList.toggle('on',+b.dataset.step===chosenStep);
      $('#mixScope').textContent=scopeLabel();
      for(const el of root.querySelectorAll('[data-preview]'))el.classList.toggle('on',el.dataset.preview===previewMode);
      $('#useStep').disabled=chosenStep===-1;
      if(synced)seekPreview();
    }
    const runPreview=now=>{
      if(closed||!slot.isConnected)return;
      raf=requestAnimationFrame(runPreview);
      if(ended||now-last<33)return;
      last=now;
      if(synced&&(media.ended||media.currentTime>=repeatEnd))media.pause();
      const elapsed=synced?Math.max(0,toClip(w,media.currentTime)-a):(now-start)/1000*speed();
      const isSolo=previewMode==='solo',clip=isSolo?solo:combined;
      const duration=inLane()?limit:clip.duration;
      ended=elapsed>=duration-.0001||!!(synced&&media.ended);
      if(ended&&synced)media.pause();
      const u=Math.min(elapsed,duration);
      // Motion can loop or run at a different rate. Equipment follows song time.
      const songTime=inLane()?a+u:(a+u)%nowClip.duration;
      const mode=equipmentAt(nowClip,songTime);
      const preview=(item,time)=>anim.sample(item,time,false,mode);
      let p;
      if(inLane()&&!isSolo)p=preview(overlay,songTime);
      else if(isSolo)p=preview({...clip,marks:[]},stepFit?u>=limit?clip.duration:u*stepFit.rate%clip.duration:u);
      else if(previewMode==='base'){
        p=preview(overlay,overlay===nowClip?songTime:u);
        if(overlay!==nowClip&&nowClip.route?.length)stagePose(p,locationAt(nowClip.route,a+u));
      }else p=combine(preview(nowClip,songTime),preview(clip,u),effective());
      rig.apply(Object.assign(p,{equipment:mode}),(previewMode==='base'||inLane())?s.mic:true,spec.sex==='m');
    };
    function chooseStep(n){
      setStep(n);$('#legs').value=n;
      refresh();updateQueue();
      const b=rail.querySelector('.on');
      rail.scrollLeft=b.offsetLeft-(rail.clientWidth-b.offsetWidth)/2;
    }
    const select=$('#legs'),entries=Array.from(select.options).slice(1);
    for(const option of dictionaryOrder(entries,'step'))select.append(option);
    select.value=chosenStep;
    rail.innerHTML=Array.from($('#legs').options).map(o=>'<button data-step="'+o.value+'">'+esc(o.text)+'</button>').join('');
    rail.onclick=e=>{const b=e.target.closest('[data-step]');if(b)chooseStep(+b.dataset.step);};
    let swipe=false;
    rail.onpointerdown=()=>swipe=true;
    rail.onpointerup=()=>swipe=false;
    rail.onscroll=()=>{
      if(!swipe||stepTrack)return;
      const mid=rail.scrollLeft+rail.clientWidth/2;
      const candidate=[...rail.children].find(b=>b.offsetLeft<=mid&&b.offsetLeft+b.offsetWidth>mid);
      if(candidate&&+candidate.dataset.step!==chosenStep){
        setStep(+candidate.dataset.step);$('#legs').value=chosenStep;updateQueue();
      }
    };
    rail.onscrollend=()=>swipe=false;
    $('#legs').onchange=e=>chooseStep(+e.target.value);
    $('#spacing').onchange=e=>{spacing=+e.target.value;refresh();};
    $('#mixScope').onclick=()=>{
      const box=$('#mixParts');box.hidden=!box.hidden;bodyPicker(box,scope,refresh);
    };
    for(const b of root.querySelectorAll('[data-preview]'))b.onclick=()=>{previewMode=b.dataset.preview;refresh();};
    refresh();const first=rail.querySelector('.on');if(first)rail.scrollLeft=first.offsetLeft-30;

    raf=requestAnimationFrame(runPreview);
    stopPreview=()=>{
      mutePreview();
      cancelAnimationFrame(raf);home.prepend(view);restore();stopPreview=null;pins();draw();
      if($('#scopeBtn'))$('#scopeBtn').textContent=scopeLabel();
    };
    stopPreview.refresh=refresh;
    stopPreview.pause=mutePreview;
  }
  function mixOptions(){
    const article=$('#sheet article'),modes=$('#mixModes');
    const bar=document.createElement('div'),box=document.createElement('div');
    bar.className='plusBar';box.className='plusBox';box.hidden=true;modes.after(bar,box);
    const effects={spin:'一回転',half:'半回転',sway:'お尻フリフリ',circle:'腰回し',bend:'しゃがみ込み',hop:'ジャンプ',side:'左右移動',forward:'前後移動',orbit:'円移動'};
    const custom=s.book.library.filter(p=>p.type==='ステップ');
    const names=api.festival.catalog.steps;
    const nameOf=v=>v.name||names[v.step]||effects[v.kind];
    const keyOf=v=>v.kind==='step'?v.clip?'own'+v.name:String(v.step):v.kind;
    let page='',idx=0,adjust=false;
    function refresh(){
      bar.innerHTML='<button data-tool="stack">＋ 重ねる</button>';
      if(page)bar.querySelector('[data-tool="'+page+'"]').classList.add('on');
      box.hidden=!page;article.classList.toggle('plusOpen',!!page);
      if(!page){
        if(stack.length)bar.querySelector('[data-tool=stack]').textContent='＋ '+nameOf(stack[0])+(stack.length>1?' ほか'+(stack.length-1):'');
        return;
      }
      const done='<button class="accent" data-tool="done">完了</button>';
      if(page==='stack'){
        const base=customLabel||names[chosenStep]||'元の動き';
        const chips=stack.map((v,i)=>'<button data-effect="'+i+'" class="'+(adjust&&i===idx?'on':'')+'">'+esc(nameOf(v))+' ⚙</button>').join('');
        box.innerHTML='<div class="row"><strong class="grow ellip">'+esc(base)+' に重ねる</strong>'+done+'</div>'+
          (chips?'<div class="extraChips">'+chips+'</div>':'')+'<div id="adjustExtra"></div>';
        const v=stack[idx];
        if(!adjust||!v){
          const picks=dictionaryOrder(names.map((_,step)=>({step,kind:'step'})),'step');
          for(const item of custom)picks.push({kind:'step',name:item.name,clip:item.clip});
          for(const kind of ['side','forward','orbit','hop'])picks.push({kind});
          $('#adjustExtra').innerHTML='<div class="stackGrid">'+picks.map((option,i)=>{
            const on=stack.some(v=>keyOf(v)===keyOf(option));
            return '<button data-add="'+i+'" aria-pressed="'+on+'" class="'+(on?'on':'')+'">'+(on?'✓ ':'')+esc(nameOf(option))+'</button>';
          }).join('')+'</div>';
          $('#adjustExtra').options=picks;
          return;
        }
        $('#adjustExtra').innerHTML=[['amount',v.swayScale?'振り幅':'大きさ',0,v.swayScale?100:150],['speed','速さ',25,250],['start','開始位置',0,90],['repeat','回数',1,8]].map(([k,name,min,max])=>{
          const n=k==='repeat'?v[k]:Math.round(v[k]*100);
          return '<label class="angle">'+name+'<input type="range" data-param="'+k+'" min="'+min+'" max="'+max+'" step="'+(k==='repeat'?1:5)+'" value="'+n+'"><output>'+n+(k==='repeat'?'回':'%')+'</output></label>';
        }).join('')+'<div class="row"><button data-tool="reverse" class="'+(v.reverse?'on':'')+'">逆向き</button><button class="danger" data-tool="remove">外す</button></div>';
      }
    }
    function update(){
      updateQueue();refresh();
      if(!inLane())$('#useStep').textContent=marks.length?'指定ポーズとステップを適用':'今の振付にステップだけ適用';
    }
    bar.onclick=e=>{const k=e.target.closest('button')?.dataset.tool;if(k){page=page===k?'':k;adjust=false;refresh();box.scrollTop=0;}};
    box.oninput=e=>{
      const k=e.target.dataset.param;if(!k)return;
      const val=+e.target.value;
      e.target.nextElementSibling.textContent=val+(k==='repeat'?'回':'%');
      if(k){stack[idx][k]=k==='repeat'?val:val/100;stopPreview.refresh();}
    };
    box.onclick=e=>{
      const d=e.target.closest('button')?.dataset;if(!d)return;
      const tool=d.tool;
      if(tool==='done'){page='';refresh();return;}
      if(d.effect!=null){adjust=!adjust||idx!==+d.effect;idx=+d.effect;refresh();return;}
      if(d.add!=null){
        const chosen=$('#adjustExtra').options[+d.add],pos=stack.findIndex(v=>keyOf(v)===keyOf(chosen));
        const scroll=box.scrollTop;
        if(pos>=0)stack.splice(pos,1);
        else{
          const hip=chosen.kind==='sway'||swayStep(chosen.step);
          stack.push({...copy(chosen),amount:hip ? .5 : 1,...(hip?{swayScale:true}:{}),start:0,speed:1,repeat:1,reverse:false});
        }
        idx=Math.max(0,stack.length-1);update();box.scrollTop=scroll;return;
      }
      if(tool==='remove'){stack.splice(idx,1);idx=Math.max(0,idx-1);adjust=false;}
      else if(tool==='reverse')stack[idx].reverse=!stack[idx].reverse;
      else return;
      update();
    };
    refresh();
  }
  function poseRoom(advanced=false){
    if(t>=current().duration-.029&&hi==null)throw Error('少し前の時刻を選んでください');
    previewMode='solo';repeatStep=false;
    setStep(1);
    const {catalog}=api.festival;
    const old=inLane()?rowNow().find(p=>contains(p,span()[0]))?.item:null;
    keepLanding=old?.step===40?(rowNow().find(p=>p.item===old)?.keepLanding??true):true;
    swayAmount=old?.swayAmount??.5;
    stack=copy(old?.stack||[]);
    for(const v of stack)if(!v.swayScale&&(v.kind==='sway'||swayStep(v.step))){
      v.amount*=.5;v.swayScale=true;
    }
    marks=copy(old?.marks||[]);
    if(inLane()){marks=[];if(!isStep())stack=[];}
    if(inLane())previewMode='base';
    if(old?.source==='combo'){
      selection=old.sequence.map((p,i)=>({p,name:old.titles?.[i]||catalog.poses[p]||'自作'}));
      chosenStep=old.step;
      if(old.customStep){customStep=old.customStep;customLabel=old.customLabel;chosenStep=-10000;}
      spacing=old.spacing;multi=selection.length>1;
    }else selection=[];
    const groups=['歌唱','キュート','ジャンプ','大きく','クール','客席へ','低い姿勢','ターン','左マイク','決め',...idolGroups.map(n=>'新作・'+n)];
    const names=Object.fromEntries(catalog.steps.map((n,i)=>[i,n]));
    s.book.library.filter(x=>x.type==='ステップ').forEach((x,i)=>names[-2-i]='★ '+x.name);
    if(customStep)names[-10000]='★ '+customLabel;
    sheet('ポーズ × ステップ',`<div id="mixView"></div>
      <div id="mixModes"><button data-preview="solo">ステップ単独</button><button data-preview="mix">組み合わせ</button><button data-preview="base">現在の振付</button><button id="mixScope"></button></div>
      <div id="mixParts" hidden></div><div id="stepRail"></div>
      <div class="mixOptions">
      <div class="row">${btn('multi','連続選択','grow')}<select id="filter" aria-label="ポーズの分類">${opts({'-1':'ポーズ一覧','-3':'床のポーズ','-2':'自作ポーズ',...groups},filterGroup)}</select></div>
      <div id="queue"></div>
      <div class="row"><select id="legs" class="grow" aria-label="ステップ"><option value="-1">全身そのまま</option>${opts(names,chosenStep)}</select><select id="spacing" aria-label="切替間隔">${opts({1:'1拍ずつ',2:'2拍ずつ',4:'4拍ずつ',8:'8拍ずつ'},spacing)}</select></div>
      <div class="row">${btn('make','動きを作って再生','accent grow')}${btn('usePose','ここに配置','violet grow')}</div>
      <label class="angle" hidden>振り幅<input type="range" aria-label="振り幅" id="swayAmount" min="0" max="100" step="1" value="50"><output>50%</output></label>
      <button id="useStep" data-a="useStep" class="on">今の振付にステップだけ適用</button><small id="mixTip" hidden></small></div>
      <div class="tiles" id="gallery"></div>`);
    const article=$('#sheet article');article.classList.add('picking');
    $('#legs').value=chosenStep;
    $('#filter').onchange=e=>{filterGroup=+e.target.value;fillGallery();};
    if(linkPose()){selection=[];multi=false;setStep(-1);}
    if(!inLane()&&!advanced){setStep(-1);stack=[];marks=[];selection=[];multi=false;previewMode='mix';}
    fillGallery();previewRoom();
    if(!inLane()&&!advanced||linkPose()){
      article.classList.add('pointPicker');
      article.querySelector('.head strong').textContent='ポーズを選ぶ';
      $('#mixModes').hidden=$('#stepRail').hidden=button('make').hidden=$('#useStep').hidden=true;
    }else if(!inLane()||isStep())mixOptions();
  }
  function fillGallery(){
    const catalog=api.festival.catalog,own=s.book.library.filter(i=>i.type==='ポーズ');
    const assetURL=asset('gallery.webp').href;
    const saved=own.map((item,i)=>{
      const image=/^data:image\/(webp|png);base64,[a-zA-Z0-9+/=]+$/.test(item.image)?'<img src="'+item.image+'">':'<b>自作</b>';
      return btn('mine:'+i,image+'<small>'+esc(item.name)+'</small>','piece');
    });
    const standard=catalog.poses.map((name,i)=>{
      if(!easy&&(filterGroup===-3||filterGroup>=0&&Math.floor(i/10)!==filterGroup))return '';
      const style='background-image:url('+assetURL+');background-position:'+i%10*100/9+'% '+Math.floor(i/10)*100/9+'%';
      return btn('poseNo:'+i,'<i style="'+esc(style)+'"></i><small>'+esc(name)+'</small>','piece');
    });
    const floor=isStep()?'':Object.entries(floorNames).map(([k,name])=>{
      const image=rig.floorThumb(k);
      return btn('floorPick:'+k,(image?'<img alt="" src="'+image+'">':'<b>床</b>')+'<small>'+name+'</small>','piece');
    }).join('');
    const f=easy?easy.category??-1:filterGroup;
    const added=idols.map(({name,group},i)=>{
      if(f!==-1&&f!==group+(easy?0:10))return '';
      const style='background-image:url('+asset('idol-gallery.webp').href+');background-size:1000% 1200%;background-position:'+i%10*100/9+'% '+Math.floor(i/10)*100/11+'%';
      return btn('idol:'+i,'<i style="'+esc(style)+'"></i><small>'+esc(name)+'</small>','piece');
    }).join('');
    $('#gallery').innerHTML=([-1,-3].includes(f)?floor:'')+([-1,-2].includes(f)?saved.join(''):'')+added+
      ((easy?f===-1||f===-4:f!==-2)?standard.join(''):'')||
      '<p>ポーズを作り、辞書登録 → 今の姿勢で登録できます。</p>';
    const gallery=$('#gallery');
    const cards=Array.from(gallery.querySelectorAll('[data-a^="idol:"],[data-a^="poseNo:"]'));
    cards.sort((a,b)=>poseRank(a.textContent)-poseRank(b.textContent)).forEach(b=>{
      gallery.append(b);
      if(poseRank(b.textContent)!==0)return;
      const [source,id]=b.dataset.a.split(':'),item=idols[+id];
      const p=source==='idol'?heartPose(api.T,item.p.slice(),item.name):anim.danceMix.pose(+id);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=112;
      rig.card(canvas,Object.assign(p,{equipment:equipmentAt(current(),t)}),s.mic,spec.sex==='m',true);
      b.querySelector('i').style.background='center/contain no-repeat url('+canvas.toDataURL('image/webp',.85)+')';
    });
    gallery.scrollTop=0;if(!easy)updateQueue();
  }
  function updateQueue(){
    stopPreview?.refresh();
    const row=$('#queue');
    row.innerHTML=selection.map((x,i)=>btn('eject:'+i,(i+1)+' '+esc(x.name)+' ×')).join('')||'<small>下のポーズを選択</small>';
    row.scrollLeft=row.scrollWidth;
    button('multi').classList.toggle('on',multi);
    button('multi').textContent=multi?'連続選択 ON':'1枚を選択';
    if(!inLane()||linkPose())button('usePose').textContent=multi?'順につなぐ':'この時刻に入れる';
    button('usePose').disabled=button('make').disabled=!selection.length&&!marks.length;
    $('#spacing').disabled=selection.length<2;
    $('#mixTip').textContent=multi?'タップした順につなぎます。上の名前で取り消し。':'「連続選択」で複数の姿勢をつなげます。';
    for(const tile of root.querySelectorAll('#gallery .piece')){
      const [k,n]=tile.dataset.a.split(':');
      tile.classList.toggle('on',selection.some(x=>k==='idol'?x.idol===+n:k==='floorPick'?x.ground===n:k==='mine'?x.mine===+n:x.p===+n));
    }
  }
  function createMix(directPlacement,stepOnly=false){
    const step=stepOnly||isStep(),clip=mixClip(step);
    const name=step?customLabel||api.festival.catalog.steps[chosenStep]:clip.titles.join(' → ');
    if(!name)throw Error('動きを選んでください');
    if(!step&&inLane()){clip.step=-1;delete clip.customStep;}
    change(()=>{
      if(!inLane()&&!step&&(clip.step!==-1||clip.customStep)){
        const a=lo||hi!=null?lo:t,b=hi??Math.min(current().duration,a+clip.duration);
        const plan=stepWindow(clip,a,b,false,true);
        const rows=written(),ids=effective().filter(i=>stepParts(clip.step).includes(i));
        if(ids.length){
          clearKeys(s.book.keys?.[s.song],a,b,ids);
          rows.step=replaceSpan(rows.step,a,b,{...plan,order:nextOrder(rows),item:clip,label:customLabel||api.festival.catalog.steps[clip.step],ids,in:0});
        }
        lane='pose';t=a;
        clip.step=-1;delete clip.customStep;
      }
      if(step){
        const plan=stepPlan(clip),a=plan.at,b=finish(plan);
        const ids=inLane()?(lane==='step'?stepParts(clip.step).filter(j=>!scope.lock.includes(j)):laneMask()):effective().filter(j=>stepParts(clip.step).includes(j));
        if(!ids.length)throw Error('下半身の固定を確認してください');
        const key=inLane()?rowKey():'step';
        const extra=clip.stack.map(v=>v.name||api.festival.catalog.steps[v.step]||'動き');
        const label=[name,...extra].join(' ＋ ')+(plan.count>1?' ×'+plan.count:'');
        clearKeys(s.book.keys?.[s.song],a,b,ids);
        const rows=written();
        if(key==='step'&&clip.step===40)plan.keepLanding=keepLanding;
        rows[key]=replaceSpan(rows[key],a,b,{...plan,order:nextOrder(rows),item:clip,label,ids,in:0});
        t=a;zoom=true;repeatStep=false;
      }else if(inLane()&&clip.sequence.length===1){
        const [a,b]=span();
        addLayer(clip,name,a,b,laneMask());
      }else if(clip.sequence.length===1){
        putPose(anim.relative(anim.sample(clip,0)));
      }else{
        const a=hi==null?t:lo,b=hi??Math.min(current().duration,a+round(clip.sequence.length*spacing*60/176));
        const ids=effective().filter(i=>!lower.includes(i));
        if(!ids.length)throw Error('上半身の固定を確認してください');
        clip.sequence.forEach((p,i)=>{
          const at=round(a+(b-a)*i/clip.sequence.length);
          applyBody(at,galleryPoint(current(),at,{sequence:[p],ground:selection[i]?.ground},clip.titles[i],hi));
        });
        t=a;zoom=true;
      }
    });
    if(!step&&floorNames[clip.ground])rig.floorView();
    if(!directPlacement)return play();
  }
  function beatsAt(time){
    const list=anim.bars[s.song].edges;
    const i=Math.max(0,list.findLastIndex(a=>a<=time));
    return i+(time-list[i])/((list[i+1]??(list[i]+60/176))-list[i]);
  }
  function timeAt(beat){
    const list=anim.bars[s.song].edges,i=Math.min(Math.floor(beat),list.length-1);
    return round(list[i]+(beat-i)*((list[i+1]??(list[i]+60/176))-list[i]));
  }
  function editLength(){
    const p=atTime(lineup(),t);
    const beats=beatsAt(end(p))-beatsAt(p.at);
    sheet('長さ ・ '+p.label,`<p>${interval(p)}　速度はそのまま。短くすると末尾を切り、長くすると先頭から繰り返します。</p>
      <div class="row">${btn('less','− 1拍')}<input id="beatCount" type="number" min=".25" step=".25" value="${beats.toFixed(2)}">拍${btn('more','＋ 1拍')}</div>
      <div class="row"><input type="number" id="seconds" min=".05" step=".001" value="${p.length}">秒</div>
      ${btn('sizeOK','長さを変更','accent full')}<p>短くして空いたところは直前の姿勢で静止します。</p>`);
    $('#beatCount').oninput=()=>$('#seconds').value=round(timeAt(beatsAt(p.at)+Math.max(.25,+$('#beatCount').value))-p.at);
    $('#seconds').oninput=()=>$('#beatCount').value=(beatsAt(p.at+Number($('#seconds').value))-beatsAt(p.at)).toFixed(2);
  }
  function requestSize(index,a,b){
    const list=lineup(),p=list[index];
    if(!Number.isFinite(a+b))throw Error('長さを指定してください');
    const task=sizePlan(list,index,a,b);
    plan={task,a};
    if(!task.conflict.length)return resolveSize(false);
    sheet('ほかの振りと重なります',`<p>${task.conflict.map(x=>esc(x.label)).join('、')} と重なります。閉じると変更を取り消します。</p>
      ${btn('overwrite','重なる部分だけ上書き','accent full')}
      ${btn('shift',a<p.at?'前の振りを前へずらす':'後ろの振りを後ろへずらす','violet full')}
      <p>ずらして曲の外に出た部分は切れます。</p>`);
  }
  function resolveSize(shift){
    const {task,a}=plan;
    change(()=>finishList(shift?task.shift():task.replace(),a));
  }
  function fillRange(){
    const selected=!!lo||hi!=null,p=atTime(lineup(),t);
    const a=selected?lo:p.at,b=selected?rangeEnd():end(p);
    if(b-a<.029)throw Error('始点と終点を確認してください');
    return {a,b,selected};
  }
  function fillMenu(){
    const {a,b,selected}=fillRange(),pair=stillPair(current().parts,t);
    const link=pair?linkButtons('linkStill',pair.left.linkStill,pair.right.at)+
      btn('linkStill:reset','間の設定を解除','quiet full'):'';
    sheet((selected?'選択区間':'現在のブロック')+' ・ '+rangeLabel(a,b),
      link+'<p>この範囲の振付と修正点を置き換えます。完全静止は範囲の最初の姿勢を保ちます。</p>'+
      btn('fillStill','完全静止','accent full')+btn('fillBeat','ビート待機','full')+
      btn('fillBase','元の振付に戻す','full')+'<p>↶ で取り消せます。</p>');
  }
  function replaceInterval(c,a,b,mode){
    const pose=mode==='beat'||mode==='base'?null:stillAt(c,mode==='still'?a:a-.00001);
    clearSpan(c.layers,a,b);
    clearKeys(s.book.keys?.[s.song],a,b);
    const parts=erase(c.parts,a,b,pose,mode==='beat');
    s.book.shows[s.song]=mode==='base'?parts.filter(p=>p.at!==a):parts;
    resetTime(a);revealPoint(a);
  }
  function deleteMenu(){
    const p=atTime(lineup(),t);
    sheet(songs[s.song]+'の振り付け',`<p>削除したところは直前の姿勢で静止します。ほかの区間の時刻は変わりません。</p>
      ${btn('deleteBlock',esc(p.label)+' を削除','danger full')}
      ${lo||hi!=null?btn('deleteRange',secs(lo)+'〜'+secs(rangeEnd())+' を削除','danger full'):''}
      ${btn('deleteAll','この曲の振りを全消去','danger full')}
      ${btn('removeSlot','選んだ枠を初期振付に戻す','full')}
      ${btn('resetSong','この曲を初期振付に戻す','full')}
      <p>辞書と立ち位置は残ります。↶ で取り消せます。</p>`);
  }
  function railUI(){
    return `<div class="stripRow"><button data-a="blockPrev" aria-label="前のブロック">‹</button><div id="board" aria-label="振付ブロック"></div><button data-a="blockNext" aria-label="次のブロック">›</button></div>
      <div class="row commands">${btn('blockMenu','操作','grow')}${btn('size','長さ','grow on')}${btn('addAt','＋ 挿入','violet grow')}${btn('cutBlock','分割','grow')}${btn('magnet','拍吸着',magnet?'on':'')}</div>`;
  }
  const stripScales={};
  function mountBoard(){
    strip?.clear();strip=null;
    const node=$('#board');if(!node||jointOpen||selecting)return;
    const list=lineup();
    function select(i){
      // ブロックを選び直したら、前に設定したループ区間は編集対象にしない。
      lo=0;hi=null;timeline();locate(list[i].at);store();
    }
    strip=board(node,list,{
      live:true,snap:magnet,edges:anim.bars[s.song].edges,locked:()=>busy,
      secondsWidth:stripScales[s.song],
      scale(pps,at,f){
        stripScales[s.song]=pps;
        const d=current().duration,span=clamp(node.clientWidth/pps,.1,d);
        panTo({a:clamp(at-span*f,0,d-span),span});
      },
      pause:stop,cancel:()=>draw(),
      select,
      menu:i=>{if(i!==selectedIndex(list))select(i);menuBlock();},
      resize:(i,side,at)=>run(()=>{
        const p=list[i];
        requestSize(i,side==='left'?at:p.at,side==='right'?at:end(p));
      }),
      move:(from,to,swap)=>run(()=>{
        if(from===to||(!swap&&from+1===to)){locate(list[from].at);return;}
        change(()=>{
          const next=rearrange(list,from,to,swap);
          finishList(next,next[swap||to<from?to:to-1].at);
        });
      })
    });
  }
  function menuBlock(){
    const list=lineup(),p=atTime(list,t);if(!p)return;
    const child=childAt(p,t);
    const mid=round((p.at+end(p))/2);
    sheet(p.label||'ブロック',`<p>${interval(p)}　・　${secs(p.length)}</p>
      <div class="row">${btn('parseBlock','振りを編集','accent grow')}${btn('dup','複製','grow')}${btn('cutBlock','分割','grow')}</div>
      ${child?btn('child','中の動きを編集 ／ '+esc(child.label||'動き'),'full on'):''}
      <div class="row">${btn('addAt','前に挿入','violet grow')}${btn('addAfter','後ろに挿入','violet grow')}</div>
      <p>分割点を指定（秒）</p><div class="row"><input id="splitTime" type="number" step="0.001" min="${p.at}" max="${end(p)}" value="${round(t>p.at+.08&&t<end(p)-.08?t:mid)}">${btn('cutHere','ここで分割')}</div>
      ${btn('size','拍数・秒数で長さを変更','full')+btn('unplace','削除・初期化','danger full')}
      <p>左右にスワイプでスクロール。長押しして中央へ重ねると交換、境目で移動。両端で長さを調整します。</p>`);
  }
  function splitAt(value){
    const list=lineup(),i=selectedIndex(list),p=list[i];
    let at=value??(t<=p.at+.08||t>=end(p)-.08?(p.at+end(p))/2:t);
    if(magnet&&value==null){
      const beat=snapTime(anim.bars[s.song].edges,at);
      if(beat>p.at+.08&&beat<end(p)-.08)at=beat;
    }
    if(!Number.isFinite(at))throw Error('秒数を指定してください');
    const next=split(list,i,at);
    change(()=>finishList(next,next[i+1].at));
  }
  function offerInsert(part,after,duplicate=false){
    const list=lineup(),idx=selectedIndex(list),p=list[idx];
    const start=lo||hi!=null?lo:p.at,finish=lo||hi!=null?rangeEnd():end(p);
    const at=after?end(p):p.at;
    pendingInsert={part,after,idx,start,finish,at,duplicate};

    const can=at<lengths[s.song]-.08;
    sheet('「'+part.label+(duplicate?'」を複製':'」を挿入'),`<p>${secs(part.length)}の動きです。立ち位置と向きは曲の時刻に残ります。</p>
      ${duplicate?'':btn('fitIn','指定区間に収める','accent full')}
      ${duplicate?'':'<p>'+start.toFixed(2)+'〜'+finish.toFixed(2)+'秒に1回分を収めます。</p>'}
      ${btn('pushIn','後ろにずらす','violet full',can?'':'disabled')}
      <p>${can?secs(at)+'に挿入します。曲の末尾からはみ出す '+secs(part.length)+'分は切れます。元に戻すこともできます。':'曲の最後には追加できません。'}</p>`);
  }
  function insertBlock(fitOnly){
    const {part,after,idx,start,finish,at}=pendingInsert;
    if(fitOnly){
      const next=insert(s.book.shows[s.song],{...fit(part,start,round(finish-start)),once:true,rate:part.item.duration/(finish-start),soft:true});
      change(()=>{clearSpan(s.book.layers?.[s.song],start,finish);clearKeys(s.book.keys?.[s.song],start,finish);s.book.shows[s.song]=next;resetTime(start);zoom=true;});
    }else{
      const next=pushIn(lineup(),idx+(after?1:0),part,lengths[s.song]);
      change(()=>finishList(next,at));
    }
  }
  function focusBlock(inside){
    const p=atTime(lineup(),t),segment=inside?childAt(p,t):p;
    if(!segment)return;
    hide();lane='all';show=true;jointOpen=false;zoom=true;
    lo=segment.at;hi=end(segment);
    if(t<lo||t>=hi)t=lo;
    render();store();$('#panel').scrollTop=0;
  }
  const route=()=>s.book.routes?.[s.song]||[];
  function stageMap(at){
    const existing=route().find(pt=>Math.abs(at-pt.at)<.001);
    const rows=route().map(pt=>`<div class="row entry">${btn('map:'+pt.at,secs(pt.at)+'　'+(pt.mode==='walk'?'歩く':'踊る')+'　'+pt.yaw+'°','grow')}${btn('goPoint:'+pt.at,'見る')}${btn('erasePoint:'+pt.at,'×','danger')}</div>`).join('');
    sheet('本番の立ち位置 ／ '+at.toFixed(2)+'秒',`
      <div class="topNote">${songs[s.song]}　図をタッチして到着位置を指定</div>
      <div id="floorPlan" aria-label="本番のステージを上から見る">
        <small>ステージ奥</small><svg width="100%" height="100%"><line id="pathLine" stroke="#6ef1dd" stroke-dasharray="4 4" stroke-width="2"/></svg>
        <i id="previous"></i><i id="destination"></i><small>客席側</small>
      </div><div id="xyText"></div>
      <div class="row"><div id="compass" aria-label="向きを回す"><i id="direction"></i></div>
        <div class="grow"><div class="row"><strong class="grow">向き</strong><output id="yawText"></output></div>
        <div class="row faces">${[['左',-90],['正面',0],['右',90],['後ろ',180]].map(([n,v])=>'<button data-face="'+v+'">'+n+'</button>').join('')}</div></div></div>
      <div class="row"><select class="grow" id="travel"><option value="dance">踊りながら移動</option><option value="walk">歩いてから踊る</option></select>
      <input type="number" id="travelTime" aria-label="移動にかける秒数" step=".1" min="0">秒</div>
      <p id="travelNote"></p>
      <div class="row"><button id="toCenter">中央・正面</button>${btn('setPoint',existing?'位置を更新':'到着点を追加','accent grow')}</div>
      <p>円をなぞると向きが変わります。到着後は次の移動まで維持。視点操作は記録されません。</p>
      ${rows?'<h4>この曲の到着点</h4>'+rows:''}`);
    readPoint=mapView(root,route(),at,existing);
  }
  // Work on a copy and keep the normal undo stack separate. Only "反映" transfers edits.
  function enterEasy(blank,resumeTrial){
    hide();stop();clearTimeout(timer);$('#status').hidden=true;
    easy={base:sessionState(),undo:undo.splice(0),redo:redo.splice(0),viewport,show,selecting,jointOpen,axis,
      blank};
    easy.base.scope=copy(scope);
    s=copy(s);
    if(resumeTrial)setSongData(s.book,s.song,resumeTrial.data);
    else if(blank){
      const duration=current().duration;
      setSongData(s.book,s.song,{shows:[gap(0,duration,anim.danceMix.pose(92))]});
    }
    if(resumeTrial?.catalog)s.book.studioCatalog=resumeTrial.catalog;
    if(resumeTrial?.other)(s.book.keys??={})[s.song==='short'?'long':'short']=resumeTrial.other;
    if(resumeTrial?.replacements)s.replacements=resumeTrial.replacements;
    if(resumeTrial?.library)s.book.library.push(...resumeTrial.library);
    if(!current().routine){
      const clip=current();
      const readAt=x=>anim.relative(anim.sample({...clip,route:undefined},x));
      try{edits().routine=migrate(clip,readAt,jumpAt,legPoints,blank);}
      catch(e){finishEasy(false);throw e;}
    }
    for(const v of current().routine?.regions||[])if(v.snap&&v.outerFade==null){
      v.outerFade=true;v.enter=ms(Math.min(v.at,.16));v.leave=.18;
    }
    selecting=jointOpen=false;show=ik=compare=zoom=true;magnet=wave=false;
    lane='all';lo=beats=0;hi=null;scope.ids=[...all];scope.lock=[];
    t=resumeTrial?.time??(blank?0:t);
    const span=Math.min(4,current().duration);
    viewport={a:clamp(t-span/2,0,current().duration-span),span,song:s.song};
    rig.select(-1);render();store();
  }
  async function finishEasy(apply){
    const staged=s.book;
    if(apply&&s.replacements)await work.replaceSaved(s.replacements);
    hide();stop();
    const trial=easy,base=trial.base,added=s.book.library.slice(base.state.book.library.length),data=songData(s.book,s.song),time=t,actor=s.actor;
    easy=null;undo.length=redo.length=0;undo.push(...trial.undo);redo.push(...trial.redo);
    ({state:s,time:t,lo,hi,ik,zoom,space,magnet,lane,part,beats,paired:compare,wave}=base);
    ({viewport,show,selecting,jointOpen,axis}=trial);
    Object.assign(scope,base.scope);s.actor=actor;
    rig.select(jointOpen&&axis<18?axis:-1);
    if(apply){
      change(()=>{
        if(staged.studioCatalog)s.book.studioCatalog=copy(staged.studioCatalog);
        const other=s.song==='short'?'long':'short';
        if(staged.keys?.[other])(s.book.keys??={})[other]=copy(staged.keys[other]);
        setSongData(s.book,s.song,data);s.book.library.push(...added);t=time;revealPoint(t);});
      message('下書きに反映しました。↶ で元に戻せます');
    }else{render();store();}
  }
  function confirmPose(){
    if(!easy?.pending)return false;
    remember(easy.pending);easy.pending=null;
    button('undo').disabled=false;button('redo').disabled=true;
    return true;
  }
  const routine=()=>current().routine;
  const slotLabel={entry:'入り',peak:'頂点',exit:'出'};
  const moveAt=()=>routine().steps.find(x=>inside(x,t))||routine().steps.find(x=>endOf(x)===t);
  const nowKey=()=>markerAt(routine(),t);
  let slide;
  const slideActive=()=>slide?.input?.matches('[data-axis]');
  function syncMeters(){
    if(!jointOpen||axis>=18||!pose||slideActive())return;
    const values=rig.angles(axis,portion(pen?.body||pose,axis),space);
    for(const el of root.querySelectorAll('.jointEditor [data-axis]')){
      const n=Math.round(values[+el.dataset.axis]);
      el.value=n;el.parentElement.nextElementSibling.textContent=n+'°';
    }
  }
  function jointTools(frame=space){
    const modes={joint:'関節',character:'キャラ',screen:'画面',world:'舞台'};
    return '<div class="row axes" role="group" aria-label="回転の基準">'+
      Object.entries(modes).map(([k,n])=>btn('axis:'+k,n,'grow '+(frame===k?'on':''),'aria-pressed="'+(frame===k)+'"')).join('')+
      btn('neutral','先まで戻す','resetChain','aria-label="選んだ関節から先まで基本姿勢に戻す"')+'</div>';
  }
  function angleMeters(angles,j=axis,frame=space){
    const local=j<18;
    if(local&&frame!=='joint'){
      angles=frame==='screen'?['横軸 X','縦軸 Y','奥行 Z']:frame==='character'?['左右軸 X','上下軸 Y','前後軸 Z']:['舞台 X','高さ Y','前後 Z'];
    }else if(local){
      angles=j===8||j===11?['手のひら↔甲','親指↔小指','ひねり']:
        j===4||j===5?['上下','傾き','左右を向く']:
        j===14||j===17?['上げ下げ','左右','ひねり']:
        ['曲げ伸ばし','左右','ひねり'];
    }
    return angles.map((v,i)=>{
      const limit=local&&frame==='joint'&&j!==8&&j!==11&&i===1?90:180;
      const step=sign=>local?`<button type="button" class="degreeStep" data-degree="${sign}" aria-label="${v}を1度${sign<0?'減らす':'増やす'}">${sign<0?'−':'＋'}</button>`:'';
      return `<div class="angle${local?' absoluteAngle':''}"><span>${v}</span>${step(-1)}<span class="anglePad"><input type="range" aria-label="${v}" data-axis="${i}" min="-${limit}" max="${limit}" value="0"></span><output>0${j===18&&i<3?' cm':'°'}</output>${step(1)}</div>`;
    }).join('');
  }
  // Keep edits on the caller's draft. Only its owner decides when and where to save.
  function poseControls(node,key,changed,edge=null){
    const profile=rig.profile(),allowed=j=>key.ids.includes(j);
    const full=allowed(0)&&allowed(18);
    let joint=full?21:key.ids.find(j=>j<18)??19,frame=space,useIK=ik,start=null,visible=true;
    const previous=pickRig;
    const names={...joints,8:'右手首',11:'左手首',18:'全体の位置',19:'手の形',21:'全身回転'};
    const command=(op,n,on=false)=>'<button type="button" data-body="'+op+'" class="'+(on?'on':'')+'">'+n+'</button>';
    const row=html=>'<div class="workActions">'+html+'</div>';
    const values=()=>{
      if(joint===21){
        const a=profile.angles(key.p);
        if(edge&&key.yaw!=null)a[1]=(key.yaw+540)%360-180;
        return a;
      }
      if(joint===18)return (edge?key.bodyOffset||[0,0,0]:key.p.slice(75,78)).map(n=>100*n);
      if(joint<18)return rig.angles(joint,portion(key.p,joint),frame);
      return [];
    };
    function sync(){
      if(start)return;
      const a=values();
      for(const el of node.querySelectorAll('[data-axis]')){
        el.value=Math.round(a[el.dataset.axis]);
        el.parentElement.nextElementSibling.textContent=el.value+(joint===18?' cm':'°');
      }
    }
    function update(){
      delete key.dictId;delete key.dictVersion;delete key.thumb;
      changed();sync();
    }
    const handler={active:()=>visible,marked:j=>j===joint,tips:true,sync,
      select:j=>{
        if(!allowed(j)||j>=18)return true;
        choose(j);return false;
      },
      patch:changes=>{
        for(const [j,q] of Object.entries(changes))if(allowed(+j))key.p.splice(4*j,4,...q);
        update();
      }};
    pickRig=handler;
    function choose(id){
      joint=id;start=null;
      const list=Object.fromEntries(Object.entries(names).filter(([j])=>+j===19?allowed(19)||allowed(20):+j>=18?full:allowed(+j)));
      let html=row('<select aria-label="操作部位" data-body-part>'+opts(list,joint)+'</select>'+command('ik','IK '+(useIK?'ON':'OFF'),useIK)+command('pins','操作点',visible));
      if(full)html+=row(command('turn','全身回転',joint===21)+command('move','位置・高さ',joint===18)+command('ground',key.ground==='off'?'接地 OFF':'接地 ON',key.ground!=='off'));
      if(joint===19){
        const h=hands(key.p[79]);
        html+=row(['l','r'].map((side,i)=>allowed(19+i)?'<label class="miniField">'+(i?'右':'左')+'手<select data-fingers="'+side+'">'+opts(labels,h[side])+'</select></label>':'').join(''));
      }else{
        if(joint<18)html+=jointTools(frame).replaceAll('data-a=','data-body=');
        html+=angleMeters(joint===21?['前後 X','向き Y','左右 Z']:['左右','高さ','前後'],joint,frame);
        if(joint===21)html+=row(command('roll','寝返り（仰向け ⇄ うつ伏せ）'));
      }
      if(allowed(19)||allowed(20))html+=row(command('hands','左右の手の形',joint===19));
      node.innerHTML=html;
      rig.select(joint<18?joint:-1);
      rig.setIK(useIK&&(![8,11,14,17].includes(joint)||[joint-2,joint-1].every(allowed)));
      rig.pins(visible);sync();
    }
    function yaw(n){
      if(!edge)key.p=profile.turn(key.p,1,n);
      else{
        key.yaw=n;delete key.same;
        if(edge.jump&&edge.ends.exit===key)edge.landing=n;
      }
    }
    function ground(){if(key.ground!=='off')key.ground='pivot';}
    node.oninput=ev=>{
      const el=ev.target;
      if(!el.matches('[data-axis]'))return;
      ev.stopPropagation();
      const i=+el.dataset.axis,n=+el.value;
      start??=key.p.slice();
      if(joint===21){
        if(i===1)yaw(n);else key.p=profile.turn(start,i,n);
        ground();
      }else if(joint===18){
        if(edge)(key.bodyOffset??=[0,0,0])[i]=n/100;
        else key.p[75+i]=n/100;
      }else key.p.splice(4*joint,4,...rotateJoint(joint,start,i,n,frame));
      el.parentElement.nextElementSibling.textContent=n+(joint===18?' cm':'°');
      update();
    };
    node.onchange=ev=>{
      ev.stopPropagation();
      const el=ev.target;
      start=null;
      if(el.matches('[data-body-part]'))return choose(+el.value);
      if(el.dataset.fingers){
        const h=hands(key.p[79]);h[el.dataset.fingers]=+el.value;key.p[79]=encode(h);update();
      }
      sync();
    };
    node.onclick=ev=>{
      const op=ev.target.closest('[data-body]')?.dataset.body;
      if(!op)return;
      ev.stopPropagation();
      if(op==='ik')useIK=!useIK;
      else if(op==='pins')visible=!visible;
      else if(op==='turn')return choose(21);
      else if(op==='move')return choose(18);
      else if(op==='hands')return choose(19);
      else if(op.startsWith('axis:'))frame=op.slice(5);
      else{
        if(op==='roll'){
          const [x,y]=values(),half=n=>n>0?n-180:n+180;
          key.p=profile.turn(key.p,0,half(x));yaw(half(y));ground();
          rig.floorView();
        }else if(op==='ground')key.ground=key.ground==='off'?'pivot':'off';
        else if(op==='neutral'){
          const h=hands(key.p[79]);
          for(const j of neutralChain(joint))if(j<18&&allowed(j))key.p.splice(j*4,4,...rig.neutral(j));
          if(allowed(19)&&(joint<=3||joint>=9&&joint<=11))h.l=hands(0).l;
          if(allowed(20)&&(joint<=3||joint>=6&&joint<=8))h.r=hands(0).l;
          key.p[79]=encode(h);
        }
        update();
      }
      choose(joint);
    };
    choose(joint);
    return ()=>{pickRig=previous;rig.pins(false);rig.setIK(ik);rig.select(jointOpen?axis:-1);};
  }
  function rotateJoint(j,p,i,n,frame){
    return rig.rotate(j,portion(p,j),i,n*Math.PI/180,frame);
  }
  function visualPicker(){
    if(axis===8||axis===11)return '<button id="shapePicker" data-a="visualPick">✋ 手の形</button>';
    return axis===4||axis===5?btn('visualPick','◎ 首の向き'):'';
  }
  function easyJointPanel(){
    const names={...joints,8:'右手首',11:'左手首',20:'マイク'};
    if(axis===20)return '<div id="detail" hidden></div><div class="jointEditor"><div class="row">'+
      '<select id="joint" class="grow" aria-label="関節">'+opts(names,axis)+'</select>'+
      btn('switchHand','持ち替え')+btn('neutral','初期値')+btn('closeJoint','完了','accent')+'</div>'+
      '<div class="row">'+btn('autoMic','自動補正','grow')+btn('flipMic','上下反転','grow')+btn('clearMicKey','角度の点を削除')+'</div>'+
      angleMeters(['前後','左右','ひねり'])+'</div>';
    return '<div id="detail" hidden></div><div class="jointEditor"><div class="row" style="margin:0">'+
      '<select id="joint" class="grow" aria-label="関節">'+opts(names,axis)+'</select>'+
      btn('ezSelect','部分')+btn('ezPin','固定')+visualPicker()+btn('closeJoint','完了','accent')+'</div>'+jointTools()+angleMeters()+'</div>';
  }
  function easyPanel(){
    if(jointOpen)return easyJointPanel();
    return '<div id="easyHint" hidden></div>'+
      '<div class="row mainActions">'+btn('ezGallery','ポーズ','grow')+btn('ezSteps','ステップ','grow')+btn('ezIso','アイソレ','grow')+btn('ezSnap','スナップ','grow')+btn('ezTravel','移動')+btn('ezLibrary','辞書')+'</div>'+
      '<div class="row easyLinks">'+btn('ezKey','差し込み','grow')+btn('ezTiming','つなぎ','grow')+btn('ezStyle','ソフト','grow')+btn('ezRange','範囲','grow')+btn('ezParts','部位','grow')+btn('ezJump','ジャンプ')+btn('ezMore','調整')+btn('ezRemove','削除','danger')+'</div>';
  }
  function easyStatus(){
    if(!easy)return;
    if(jointOpen||!$('#easyHint'))return;
    const tag=playing?'playing':[t,!!easy.pending,axis].join('/');
    if(easy.tag===tag)return;
    easy.tag=tag;
    const m=nowKey(),k=m?.key,s=moveAt();
    const label=regionAt()?.name||(m?.step?m.step.name+' ・ '+slotLabel[m.slot]:k?.name);
    $('#easyHint').textContent=playing?'再生中':easy.pending?'調整中 ・ 移動時にも確定します':
      label?secs(t)+'　'+label:'手首で腕を移動・指先の点で手を回転';
    button('ezKey').textContent=easy.pending?'この姿勢で確定':k?'更新':routine().blank?'姿勢を記録':'差し込み';
    button('ezRemove').hidden=!k;
    button('ezJump').hidden=!!k&&!s?.jump;
    button('ezParts').hidden=!k;
    button('ezRange').hidden=!!k&&easy.anchor==null;
    button('ezKey').classList.toggle('on',!!easy.pending);
    button('ezMore').hidden=!!k&&!!s?.jump;
    const next=k?.rest&&markers(routine()).find(p=>p.at>t);
    const rest=next?timing(k,next.key,next.at-t).rest:k?.rest||0;
    button('ezTiming').textContent=!k?'つなぎ':k?.rest==='auto'?'直前まで':'静止 '+rest+'秒';
    button('ezStyle').hidden=!k;
    button('ezRange').textContent=easy.anchor!=null?'終点':'範囲';
    button('ezStyle').textContent=k?.style==='sharp'?'キレ':'ソフト';
    button('ezParts').textContent=k?scopeName(k.ids):'部位指定';
    button('ezJump').textContent=s?.jump?'高さ・時間':'ジャンプ';
    button('ezPaste').disabled=!poseCopy&&!regionCopy;
    $('#track [aria-current]')?.removeAttribute('aria-current');
    $('#track [data-point=pose][data-at="'+t+'"]')?.setAttribute('aria-current','true');
  }
  let poseCopy=null;
  const scopeName=ids=>Object.keys(subsets).find(n=>ids.length===subsets[n].length&&ids.every(j=>subsets[n].includes(j)))||ids.length+'部位';
  const field=(label,id,v,min,max,step=.01,unit='秒')=>'<label class="row">'+label+'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" inputmode="decimal">'+unit+'</label>';
  const number=id=>{
    const el=$('#'+id),value=el.valueAsNumber;
    if(!Number.isFinite(value)||value<+el.min||value>+el.max)throw Error(el.parentNode.firstChild.textContent+'は '+el.min+'〜'+el.max+' で指定してください');
    return value;
  };
  // Keep exact authored joints: floor fitting, jump height and isolation are playback effects.
  function storedBody(){
    const k=nowKey()?.key;
    if(regionAt()||!k||k.ids.length!==all.length||moveAt()?.jump||routine().isolations.some(x=>inside(x,t)))return;
    const p=k.p.slice();
    if(k.mic)p.mic=k.mic.slice();
    return p;
  }
  function withoutOverlay(p){
    const c=current();
    if(!c.routine.isolations.some(x=>inside(x,t)))return p;
    const before=anim.relative(anim.sample({...c,route:undefined,routine:{...c.routine,isolations:[]}},t));
    const after=normalized();
    const q=()=>new api.T.Quaternion();
    for(let i=0;i<72;i+=4){
      if(p.slice(i,i+4).every((v,j)=>v===after[i+j]))p.splice(i,4,...before.slice(i,i+4));
      else q().fromArray(p,i).multiply(q().fromArray(after,i).invert()).multiply(q().fromArray(before,i)).normalize().toArray(p,i);
    }
    for(let j=72;j<79;j++)p[j]+=before[j]-after[j];
    return p;
  }
  function authorPose(value,name,thumb,ground,ids,fromScreen=false,ref){
    const row=routine(),m=nowKey(),prev=m?.key;
    const key={...keyOf(value,name||prev?.name,ids||prev?.ids||all),thumb,ground:ground||prev?.ground||'contact',
      rest:prev?.rest??0,style:prev?.style||'soft',travel:prev?.travel||0};
    if(ref?.dictId)Object.assign(key,{dictId:ref.dictId,dictVersion:ref.dictVersion});
    if(m?.step?.jump||moveAt()?.jump)key.p[76]=0;
    if(fromScreen){withoutOverlay(key.p);key.p[78]-=jumpOffset(moveAt(),t);}
    writeKey(row,t,key,m);revealPoint(t);
  }
  function currentKey(){
    const m=nowKey();
    if(m?.key)return m.key;
    const k=keyOf(withoutOverlay(normalized()),'姿勢');
    k.p[78]-=jumpOffset(moveAt(),t);
    if(moveAt()?.jump)k.p[76]=0;
    return k;
  }
  function updateKey(fn){
    const key=copy(currentKey());fn(key);
    writeKey(routine(),t,key);
  }
  function timingMenu(){
    const k=currentKey(),next=markers(routine()).find(v=>v.at>t);
    const dt=round((next?.at??current().duration)-t),limit=timing(k,next?.key,dt).max;
    sheet('静止と移行 ・ '+secs(t),
      '<p>'+(next?'次の点は '+secs(next.at):'次の点が未指定です。追加時に再計算します。')+'</p>'+
      '<label class="row">静止<select id="waitMode">'+opts({pass:'止まらず通過',fixed:'秒数で指定',auto:'次の動きの直前まで'},k.rest==='auto'?'auto':k.rest?'fixed':'pass')+'</select></label>'+
      field('静止時間','restSec',Math.min(limit,+k.rest||0),0,limit,.001)+
      '<label class="row">移行時間<select id="travelMode">'+opts({auto:'変化量から自動計算',fixed:'秒数で指定'},k.travel?'fixed':'auto')+'</select></label>'+
      field('移行に使う時間','travelSec',Math.min(dt,k.travel||ms(dt-limit)),Math.min(.001,dt),dt,.001)+
      '<label class="row">静止と移行<input id="timeSplit" type="range" min="0" step=".001" max="'+limit+'" value="'+Math.min(limit,+k.rest||0)+'"></label>'+
      '<p id="timingText"></p>'+btn('ezSetTiming','決定','accent full'));
    function sync(){
      const fixed=$('#travelMode').value==='fixed';
      $('#travelMode').parentElement.hidden=$('#waitMode').value!=='auto';
      $('#travelSec').parentElement.hidden=!fixed||$('#waitMode').value!=='auto';
      const max=timing({...k,rest:$('#waitMode').value==='auto'?'auto':0,travel:fixed&&$('#waitMode').value==='auto'?+$('#travelSec').value:0},next?.key,dt).max;
      $('#restSec').max=max;$('#restSec').parentElement.hidden=$('#waitMode').value!=='fixed';
      const wait=$('#waitMode').value==='auto'?max:$('#waitMode').value==='pass'?0:Math.min(max,+$('#restSec').value);
      $('#timeSplit').value=wait;
      $('#timingText').textContent='静止 '+wait+'秒 ・ 移行 '+ms(dt-wait)+'秒';
    }
    $('#timeSplit').oninput=e=>{
      $('#restSec').value=e.target.value;$('#waitMode').value=+e.target.value?'fixed':'pass';sync();
    };
    $('#waitMode').onchange=$('#travelMode').onchange=$('#travelSec').oninput=sync;sync();
  }
  function partMenu(){
    const state={ids:currentKey().ids.slice(),lock:[]};
    sheet('このポーズの適用部位','<div id="poseParts"></div><p>選んだ部位だけを動かし、それ以外は下段の動きを保ちます。</p>'+btn('ezSetParts','決定','accent full'));
    easy.parts=state;bodyPicker($('#poseParts'),state,()=>{});
  }
  function poseSettings(){
    const k=currentKey(),angles=rig.profile().angles(k.p);
    sheet('全身と手の調整',field('前後 X','rx',angles[0],-180,180,1,'°')+
      field('向き Y','ry',angles[1],-180,180,1,'°')+field('左右 Z','rz',angles[2],-180,180,1,'°')+
      (moveAt()?.jump?'<p>ジャンプの高さは「高さ・時間」で変更できます。</p>':field('高さ','lift',Math.round(k.p[76]*100),0,180,1,'cm'))+
      '<label class="row">接地<select id="ezGround">'+opts({contact:'足先を補正',pivot:'床に合わせる',off:'オフ'},k.ground||'contact')+'</select></label>'+
      '<div class="row">'+['l','r'].map((side,i)=>btn('ezShape:'+side,
        '<canvas width="96" height="96"></canvas>'+(i?'右':'左')+'手','grow handPreview','id="hand'+side+'"')).join('')+'</div>'+
      '<div class="row">'+btn('mic','マイク表示切替','grow')+btn('ezSetMore','決定','accent grow')+'</div>');
    const hand=hands(k.p[79]);
    for(const side of ['l','r']){
      const button=$('#hand'+side);
      button.value=hand[side];
      rig.handTile(button.querySelector('canvas'),side,hand[side]);
    }
  }
  function settingsHand(side){
    const button=$('#hand'+side);

    const panel=$('#panel'),box=document.createElement('div');
    box.id='detail';box.hidden=true;panel.append(box);
    $('#sheet').hidden=true;
    detail(side,{button,box});
  }
  function newStep(i){
    const spec=cycle(i),length=round(spec.beats*60/176);
    const item={...empty('combo',length),sequence:[92],step:i,beats:spec.beats,lead:spec.lead,single:true,spacing:2};
    const p=storedBody()||withoutOverlay(normalized());p[76]=0;
    if(swayStep(i))item.swayAmount=1;
    if(isSkip(i))Object.assign(item,{kneeLift:.92,hopCm:i===25?10:8,armSwing:.66});
    if(gestureStep(i))item.waveAmount=.72;
    return {name:api.festival.catalog.steps[i],item,ids:stepParts(i).slice(),base:p,at:t,length,count:1,amp:swayStep(i) ? .5:1};
  }
  function newFlight(i=14){
    const s=newStep(i),p=s.base,peak=p.slice();
    const jump=anim.danceMix.sample({step:i,sequence:[92]},i===16?6:2);
    for(let k=48;k<72;k++)peak[k]=jump[k];
    const exit=p.slice();
    return {...s,jump:true,cm:30,length:jumpSeconds(30),turn:i===40||i===16?180:0,entry:keyOf(p,'入り'),peak:keyOf(peak,'頂点'),exit:keyOf(exit,'着地')};
  }
  function editMove(s,old=null){
    const jump=s.jump,iso=s.kind!=null;
    easy.form={s,old};
    const steps=api.festival.catalog.steps;
    const extra=s.item?.stack?.find(v=>v.easyExtra);
    const speed=iso?(s.item?.duration||1)*s.count/s.length:s.rate||1;
    const bounds=old&&!iso?'<div class="row">'+[['entry','入り'],...(jump?[['peak','頂点']]:[]),['exit','出']].map(([slot,label])=>
      btn('ezBound:'+slot,label+' ・ '+(s[slot]?'指定済':'自動'),'grow')).join('')+'</div><p>上のボタンでその時刻に移動し、一覧・貼り付け・関節操作で姿勢を指定できます。</p>':'';
    sheet(esc(s.name)+(old?'を編集':'を追加'),bounds+
      field('開始','ezAt',s.at,0,current().duration,.001)+
      field('持続時間','ezDuration',s.length,jump ? .12:.04,current().duration,.001)+
      (jump?field('倍率','ezJumpRate',s.speed||1,.25,3,.05,'倍')+field('最高点の高さ','ezHeight',s.cm,1,180,1,'cm')+field('回転','ezTurn',s.turn||0,0,720,1,'°'):
        field('回数','ezCount',s.count,1,64,1,'回')+field('速度','ezSpeed',+speed.toFixed(3),.001,100,.001,'倍')+
        '<label class="row">振幅<input type="range" id="ezAmp" min="0" max="100" step="1" value="'+Math.round(s.amp*100)+'"><output id="ezAmpValue">'+Math.round(s.amp*100)+'%</output></label>'+
        (iso?field('１回ごとの静止','ezWait',ms((s.wait||0)*s.length/s.count),0,s.length,.001)+
        '<label class="row">質感<select id="ezQuality">'+opts({soft:'ソフト',sharp:'キレ'},s.style||'soft')+'</select></label>':
        '<div class="row">重ねるステップ<button id="ezExtra" class="grow" value="'+(extra?.step??-1)+'">'+esc(steps[extra?.step]||'一覧から選ぶ')+'</button><button id="ezUnstack">解除</button></div>'+
        '<label class="row">適用<select id="ezGroup">'+opts(Object.fromEntries(['下半身','全身','上半身','腰','両脚','右脚','左脚','両腕','右腕','左腕'].map(v=>[v,v])),scopeName(s.ids))+'</select></label>'))+
      '<label class="row">方向<select id="ezReverse">'+opts({0:'通常',1:'逆方向'},s.reverse?1:0)+'</select></label>'+
      (old&&jump&&endOf(s)===t?btn('ezNextJump','着地から次のジャンプを追加','full'):'')+btn('ezSaveMove',old?'変更を確定':'追加','accent full')+(old?btn('ezRemoveMove','この動作を削除','danger full'):''));
    if($('#ezExtra')){
      const extraButton=$('#ezExtra'),panel=$('#sheet article');
      const selectStep=i=>{extraButton.value=i;extraButton.textContent=steps[i]||'一覧から選ぶ';};
      $('#ezUnstack').onclick=()=>selectStep(-1);
      extraButton.onclick=()=>{
        panel.remove();
        openChooser('step',{extra:selectStep,returnTo:panel});
      };
    }
    if(!jump){
      $('#ezAmp').oninput=e=>$('#ezAmpValue').textContent=e.target.value+'%';
      const d=$('#ezDuration'),speed=$('#ezSpeed'),count=$('#ezCount');
      const period=()=>s.item?.duration||1;
      if(iso)d.oninput=()=>{if(+d.value)speed.value=ms(period()*count.value/d.value);};
      count.oninput=()=>{if(+speed.value)d.value=ms(period()*count.value/speed.value);};
      if(iso)speed.oninput=count.oninput;
    }
  }
  function saveMove(){
    const {s:spec,old}=easy.form,row=routine(),v=copy(spec),duration=current().duration;
    v.at=round(number('ezAt'));v.length=round(number('ezDuration'));v.reverse=$('#ezReverse').value==='1';
    if(endOf(v)>duration)throw Error('終了が曲の長さを越えています');
    if(v.jump){
      v.cm=number('ezHeight');v.turn=number('ezTurn');v.speed=number('ezJumpRate');
      v.flightPeriod=ms(jumpSeconds(v.cm)/v.speed);v.peakAt=.5;
      if(v.length<v.flightPeriod)throw Error('着地まで最低 '+v.flightPeriod+'秒必要です');
    }else{
      v.count=number('ezCount');v.amp=number('ezAmp')/100;
      if(!Number.isInteger(v.count))throw Error('回数は整数で指定してください');
      if(v.kind!=null){
        v.wait=number('ezWait')*v.count/v.length;
        if(v.wait>.9)throw Error('動く時間を１回の長さの10%以上残してください');
        v.style=$('#ezQuality').value;
      }else{
        v.rate=number('ezSpeed');
        const extra=+$('#ezExtra').value;
        v.ids=subsets[$('#ezGroup').value].slice();
        v.item.stack=(v.item.stack||[]).filter(e=>!e.easyExtra);
        if(extra>=0)v.item.stack.push({kind:'step',step:extra,amount:.6,repeat:1,speed:1,start:0,easyExtra:true});
      }
    }
    change(()=>{
      if(v.kind!=null)row.isolations=row.isolations.filter(p=>p!==old).concat(v).sort(byTime);
      else placeStep(row,v,old,duration);
      t=v.jump?peakTime(v):v.at;revealPoint(t);
      if(v.jump)viewport={song:s.song,span:Math.min(duration,Math.max(.4,v.length*1.5)),a:0};
      if(v.jump)viewport.a=clamp(t-viewport.span/2,0,duration-viewport.span);
    });
  }
  const sources=new Map();
  function nativeScore(){
    if(routine()?.blank)return {poses:[],steps:[]};
    if(!sources.has(s.song))sources.set(s.song,sourceCues(s.song,anim.bars[s.song],api.festival.catalog,current().duration));
    const cues=splitCues(sources.get(s.song),routine()?.cuts);
    const map=s.book.keys?.[s.song]?.nativeMap;
    if(!map)return cues;
    return {poses:cues.poses.map(v=>map['pose/'+v.id]?{...v,name:map['pose/'+v.id].data.name}:v),
      steps:cues.steps.map(v=>map['step/'+v.step]?{...v,label:map['step/'+v.step].data.name}:v)};
  }
  function nextCue(at=t){
    return nextTime(routine(),nativeScore(),at,current().duration);
  }
  const regionNames={pose:'ポーズ',step:'ステップ',iso:'アイソレ',library:'辞書',link:'つなぎ',motion:'動き'};
  const regionAt=(at=t)=>routine()?.regions?.findLast(v=>inside(v,at));
  function regionSample(clip,at){
    const p=anim.relative(anim.sample({...clip,route:undefined},Math.min(at,clip.duration-.00001)));
    return p;
  }
  function jointScope(j){
    return j===11?[11,19]:j===8?[8,20]:j>=0&&j<18?[j]:all.slice();
  }
  function regionClip(base,regions){
    return {...base,routine:{...base.routine,regions}};
  }
  const normalizedAt=x=>anim.relative(anim.sample(current(),x).slice());
  const operatorCatalog=()=>s.book.studioCatalog??={};
  function stock(kind){
    const make=(key,name,original,category,meta={})=>({id:kind+'/'+key,name,original,category,...meta});
    const pose=(name,p,thumb,ground)=>({type:'pose',name,p,thumb,ground,ids:all.slice(),at:0,length:1,strength:1,style:'soft'});
    if(kind==='pose'){
      const own=s.book.library.filter(v=>v.type==='ポーズ').map(v=>make('own/'+v.id,v.name,()=>pose(v.name,anim.relative(anim.sample(v.clip,0)),v.image,v.clip.ground),'自作',{group:-2}));
      const floors=Object.entries(floorNames).map(([k,n])=>make(k,n,()=>pose(n,floorPreset(k),null,k),'床',{group:-3}));
      const extra=idols.map((v,i)=>make(100+i,v.name,()=>pose(v.name,heartPose(api.T,v.p.slice(),v.name),100+i,v.ground),idolGroups[v.group],{group:v.group}));
      const basic=api.festival.catalog.poses.map((n,i)=>make(i,n,()=>pose(n,anim.danceMix.pose(i),i),'基本',{group:-4}));
      return [...own,...floors,...extra.concat(basic).sort((a,b)=>poseRank(a.name)-poseRank(b.name))];
    }
    if(kind==='bridge')return presets.map(d=>make(d.key,d.name,()=>copy(d),'基本'));
    if(kind==='travel')return routes.map(([k,n,symbol])=>make(k,n,()=>travel(k,0,5),'基本',{key:k,symbol}));
    const names=kind==='step'?api.festival.catalog.steps:isolations;
    return dictionaryOrder(names.map((n,i)=>make(i,n,()=>{
      if(kind==='iso')return {type:kind,name:n,kind:i,at:0,length:1,period:1,ids:isoIds(i),style:'soft',strength:1,amp:1,count:1,wait:0,...(i===30||i===31?{leftDeg:i===30?30:25,rightDeg:i===30?30:25}:{})};
      const b=isJump(i)?newFlight(i):newStep(i);
      return {type:kind,name:n,at:0,length:b.length,period:b.length,ids:b.ids,step:i,speed:1,strength:1,style:'soft',...(b.jump?{jump:b}:{item:b.item})};
    },kind==='step'&&isJump(i)?'ジャンプ':/ハート|キュン/.test(n)?'ハート':'基本',{key:i})),kind);
  }
  function dictRows(kind,hidden=false){
    return entries(operatorCatalog(),kind,stock(kind),hidden).map(o=>{
      o.firstName=o.name;o.firstCategory=o.category;
      o.make=()=>fromCatalog(o,o.value?copy(o.value):o.original());
      return o;
    });
  }
  function idle(){
    return {c:{...empty('gap',8),still:anim.danceMix.pose(92),routine:{blank:true,steps:[],poses:[],isolations:[],regions:[]}},at:0,length:1};
  }
  function example(d){
    const {c}=idle();
    const parts=[2,12].map((i,j)=>({at:j*2,length:2,type:'pose',ids:all.slice(),p:anim.danceMix.pose(i),enter:0,leave:0}));
    parts[0].bridge=d;c.routine.regions=parts;
    return {c,at:.8,length:2.4};
  }
  function demo(kind,v){
    if(kind==='bridge')return example(v);
    const {c}=idle();c.duration=Math.max(8,v.length);
    if(kind==='pose')c.equipment=equipmentAt(current(),t);
    c.routine.regions=[{...v,at:0,enter:0,leave:0}];
    return {c,at:0,length:v.length};
  }
  function writeCatalog(fn){
    const prev=stamp();
    try{fn();}catch(err){s=prev.s;throw err;}
    remember(prev);store();
  }
  function custom(kind,name,value){
    const o={id:kind+'/'+id(),custom:true,fresh:true,name,kind,category:'追加'};
    return {...o,make:()=>fromCatalog(o,copy(value))};
  }
  function bridgeTools(){
    return {$,esc,run,live,rig,paint:paintEdge,sample:anim.sample,rows:dictRows,
      control:handler=>{pickRig=handler;rig.setIK(handler?ik&&handler.marked(6)&&handler.marked(9):ik);},
      defaultBridge:()=>operatorCatalog().defaultBridge,
      setDefault:d=>writeCatalog(()=>operatorCatalog().defaultBridge=d),
      registerBridge:(name,d)=>{
        const o=custom('bridge',name,d);
        writeCatalog(()=>revise(operatorCatalog(),o,{value:copy(d),custom:true}));
        return o;
      }};
  }
  function connectBand(v,preview,save){
    bridgeEditor(bridgeTools(),v,preview,d=>{
      const out={...v};if(d)out.bridge=d;else delete out.bridge;
      save(out);
    });
  }
  function connectSource(v){
    const seam=endOf(v),r=routine(),others=(r.connections||[]).filter(x=>endOf(x)!==seam);
    const old=r.connections?.find(x=>endOf(x)===seam);
    const stub={at:v.at,length:v.length,ids:v.ids||all,bridge:old?.bridge};
    connectBand(stub,x=>({...current(),routine:{...r,connections:[...others,x]}}),x=>change(()=>{
      r.connections=x.bridge?[...others,x]:others;t=seam;revealPoint(t);
    }));
  }
  function manage(kind='pose',focus=null){
    const targets=()=>Object.values(s.book.keys||{}).concat(work.records().filter(o=>o.type!=='path').map(o=>s.replacements?.[o.id]??o.data));
    const count=o=>targets().reduce((n,v)=>n+migrateUses(v,o),0);
    function originals(o,apply){
      if(o.fresh||o.custom||!['step','pose'].includes(o.kind))return 0;
      let total=0;
      function scan(song,parts,keys,write){
        if(!sources.has(song))sources.set(song,sourceCues(song,anim.bars[song],api.festival.catalog,lengths[song]));
        const cues=scheduled(o,sources.get(song),parts,keys?.routine);
        total+=cues.length;
        if(cues.length&&apply){
          const next=copy(keys||{tracks:{}});
          patchSchedule(next,o,apply,cues,o.original());write(next);
        }
      }
      for(const song of ['short','long'])scan(song,s.book.shows[song],s.book.keys?.[song],k=>{(s.book.keys??={})[song]=k;});
      for(const item of work.records())if(item.type==='dance'){
        const data=s.replacements?.[item.id]??item.data;
        scan(item.song,data.shows,data.keys,k=>{(s.replacements??={})[item.id]={...data,keys:k};});
      }
      return total;
    }
    function save(o,value,update,native){
      const source=copy(value);delete source.dictId;delete source.dictVersion;
      if(o.kind!=='bridge')for(const k of ['insert','lead','followStep','offset','separated','mixIds','mixKey','orderInMix','ratio','bridge','finishHold'])delete source[k];
      source.name=o.name;
      if(o.kind!=='bridge')source.at=0;
      writeCatalog(()=>{
        const next=revise(operatorCatalog(),o,{name:o.name,category:o.category,hidden:o.hidden,custom:o.custom,value:source});
        if(native)originals(o,source);
        if(!update)return;
        const row={...o,...next};
        for(const data of Object.values(s.book.keys||{}))migrateUses(data,row,source,true);
        for(const item of work.records()){
          if(item.type==='path')continue;
          const data=copy(s.replacements?.[item.id]??item.data);
          if(migrateUses(data,row,source,true))(s.replacements??={})[item.id]=data;
        }
        const def=operatorCatalog().defaultBridge;
        if(def?.dictId===o.id)operatorCatalog().defaultBridge=fromCatalog(next,copy(source));
      });
    }
    function edit(kind,v,done){
      if(kind==='pose'){
        const draft={...copy(v),at:0,ids:all.slice()};
        const scene=demo(kind,draft);
        scene.c.routine.regions=[draft];
        const clock=live(v.name+' ・ 関節編集',()=>scene,
          '<div id="edgeHead"></div><div id="edgePanel"><div class="poseControls"></div></div>'+
          '<div class="workActions fixedActions"><button id="cancelPose">キャンセル</button><button class="on" id="applyPose">決定</button></div>',false);
        const back=$('#sheet [data-a=dismiss]');
        back.removeAttribute('data-a');back.textContent='‹ 戻る';
        back.onclick=$('#cancelPose').onclick=()=>done(v);
        $('#applyPose').onclick=()=>done({...v,p:draft.p,ground:draft.ground,thumb:undefined});
        clock.seek(0);
        $('#liveStage').classList.add('editPins');
        clock.dispose=poseControls($('.poseControls'),draft,()=>clock.seek(0));
        return;
      }
      if(kind==='travel')return work.travelEditor(null,[],null,v,{admin:true,clip:demo(kind,v).c,at:0,length:v.length,regions:x=>[x],done});
      if(kind==='bridge')return bridgeEditor(bridgeTools(),example(v).c.routine.regions[0],x=>example(x.bridge).c,done,v,true);
      openChooser(kind,{edit:v,admin:done});
    }
    catalogueEditor({$,esc,live,statuses,ownKey,paint:paintEdge,sample:anim.sample,rows:dictRows,run,edit,count,originals,save,idle,demo,
      copyOf:o=>custom(o.kind,o.name+' コピー',o.make()),
      reorder:(k,ids)=>writeCatalog(()=>{(operatorCatalog().order??={})[k]=ids;})
    },kind,focus);
  }
  function edgeGallery(){
    return dictRows('pose').map(o=>({name:o.name,dictId:o.id,dictVersion:o.version||0,make:()=>o.make().p,get ground(){return o.make().ground;},still:true}));
  }
  function paintEdge(canvas,p){
    const body=p.slice();body[75]=body[77]=0;
    rig.card(canvas,Object.assign(body,{equipment:equipmentAt(current(),t)}),s.mic,spec.sex==='m');
  }
  // Explicit pose saves belong to the shared book, independently of trial choreography.
  function addEdgePose(name,p,ground){
    if(!name)throw Error('ポーズ名を入力してください');
    if(s.book.library.some(v=>v.type==='ポーズ'&&v.name===name))throw Error('同じ名前の自作ポーズがあります。別の名前を入力してください');
    const clip=poseOf(p);
    if(ground)clip.ground=ground;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=112;
    paintEdge(canvas,p);
    const item={id:id(),name,type:'ポーズ',clip,image:canvas.toDataURL('image/webp',.78)};
    if(easy){
      // Trial-only additions must stay after the permanent prefix during undo and restore.
      const base=easy.base.state.book.library,pos=base.length;
      base.push(item);
      for(const past of [...easy.undo,...easy.redo])past.s.book.library.push(item);
      for(const state of [s,...undo.map(x=>x.s),...redo.map(x=>x.s),easy.pending?.s]){
        if(state)state.book.library.splice(pos,0,item);
      }
    }else s.book.library.push(item);
    store();updateStatus();return "pose/own/"+item.id;
  }
  function ends(v,preview,save,cancel,slot){
    return editEnds({$,esc,run,live,rig,poseControls,paint:paintEdge,poses:edgeGallery,addEdgePose,
      sample:(c,x)=>anim.sample(c,Math.min(c.duration,x)),relative:p=>anim.relative(p),
      control:handler=>{pickRig=handler;rig.setIK(handler?ik&&handler.marked(6)&&handler.marked(9):ik);}
    },v,preview,save,cancel,slot);
  }
  function planPose(config){
    if(!config.old&&operatorCatalog().defaultBridge)config.bridge=copy(operatorCatalog().defaultBridge);
    poseEditor({$,live,ends,clip:current,now:()=>t,run,change,source:nativeScore,
      sample:(c,x)=>anim.relative(anim.sample(c,Math.min(x,c.duration-.000001)).slice()),
      time:x=>{bands.clear();t=x;revealPoint(x);},choose:openChooser},config);
  }
  function planBand(v,path=[],slot,edit=v){
    return planPose({old:v,replacement:edit,path,slot:slot??routine().regions.indexOf(v),at:edit.at,length:edit.length});
  }
  function lastPoseTime(){
    const end=current().duration;
    const v=routine()?.regions?.findLast(o=>o.type==='pose'&&endOf(o)===end&&!o.manual);
    return v?.at??ms(Math.max(0,end-1));
  }
  function openChooser(tab,options={}){
    const clip=options.prepared?regionClip(current(),options.prepared):current(),duration=clip.duration,cat=api.festival.catalog;
    const parentPath=!options.edit&&bands?.path();
    const old=options.edit,requested=old?.at??options.at??t;
    const terminal=tab==='pose'&&requested>=duration,at=terminal?ms(Math.max(0,duration-1)):requested;
    let snap=!!(options.snap||old?.snap&&!options.replaceHold);
    if(at>=duration)return message('曲の終わりより前を選んでください');
    const original=clip.routine.regions||[];
    const nested=values=>replaceAt(original,options.path,items=>{
      const next=items.slice();next.splice(options.slot,1,...values);return next;
    });
    const origin=options.path?nested([]):original.filter(v=>v!==old);
    const clean=regionClip(clip,origin),before=regionSample(clean,at);
    const span=ms(Math.min(duration-at,options.length??old?.length??(nextCue(at)-at)));
    let draft=options.replaceHold?[]:old?[copy(old)]:options.seed?[copy(options.seed)]:[],items=[],raf,mode='mix',paused=false,elapsed=0,last=0;
    let category=-1,started=performance.now(),selected=options.replaceHold?-1:old||options.seed?0:-1,segment=tab,editing=!!old&&!options.replaceHold;
    if(options.remix&&old?.children){
      draft=copy(old.children);selected=Math.max(0,draft.findLastIndex(v=>v.type!=='travel'));editing=false;segment=draft[selected].type;
    }
    const resume=options.resume;
    if(resume){draft=resume.draft;selected=resume.selected;segment=draft[selected]?.type||tab;editing=false;}
    const currentDraft=()=>draft[selected];
    let pending=null,checkpoint=null,removeTimer,press,ignoreTap=0;
    function syncMove(){
      const step=draft.find(v=>v.type==='step');
      if(!step)return;
      for(const [i,v] of draft.entries())if(v.type==='travel'&&v.followStep&&(v.length!==step.length||v.at!==step.at))
        draft[i]=fitBand(v,step.at,step.length);
    }
    function mixMove(){
      const step=currentDraft()?.type==='step'?currentDraft():draft.find(v=>v.type==='step')||currentDraft();
      if(!step)return;
      const pos=draft.findIndex(v=>v.type==='travel'),prior=draft[pos];
      const rest=draft.filter(v=>v!==prior);
      const withMove=v=>assemble([bundle([...rest,v],false,step,{mixSet:true,isolation:false})]);
      work.travelEditor(prior,[],null,null,{clip:regionClip(clip,assemble(rest)),at:step.at,length:step.length,
        regions:withMove,done:value=>{
          if(value){
            if(prior)draft[pos]=value;else draft.push(value);
          }
          const i=Math.max(0,draft.indexOf(step));
          openChooser(tab,{...options,mixStart:false,flight:null,fixed:false,resume:{draft,selected:i}});
        }});
    }
    let stack=false,replaceLayer=false;
    const mixKey=id();
    function mixed(){
      if(draft.length===1)return draft[0];
      const first=draft[0];
      return bundle(draft,false,first,{name:draft.map(v=>v.name).join(' ＋ '),mixSet:true,
        isolation:!draft.some(v=>v.type==='step'||v.type==='motion'),
        ...(old?.ends?{ends:old.ends}:{}),
        ...(old?.bridge?{bridge:old.bridge}:!old&&operatorCatalog().defaultBridge?{bridge:operatorCatalog().defaultBridge}:{}),
        enter:old?.mixSet?old.enter:0,leave:old?.mixSet?old.leave:0,style:old?.style||'soft'});
    }
    function sharedIds(v,i){
      return v.ids.filter(j=>draft.slice(0,i).some(o=>o.type!=='travel'&&o.ids.includes(j)&&o.at<endOf(v)&&endOf(o)>v.at));
    }
    function refreshRatios(){
      syncMove();
      draft.forEach((v,i)=>{
        if(draft.length>1){v.mixKey=mixKey;v.orderInMix=i;}
        if(!i||v.ratio==null)return;
        v.mixIds=sharedIds(v,i);
      });
    }
    if(options.member)draft=[memberValue(old,options.member)];
    const buttonHTML=(op,text,extra='')=>'<button type="button" data-pick="'+op+'" '+extra+'>'+text+'</button>';

    function assemble(values){
      if(options.path)return nested(values);
      if(parentPath?.length)return replaceAt(original,parentPath,items=>items.concat(values));
      if(!old)return origin.concat(values);
      const a=original.slice();
      if(options.member)a[a.indexOf(old)]=replaceMember(old,options.member,values[0]);
      else a.splice(a.indexOf(old),1,...values);
      return a;
    }
    const adjusted=()=>regionClip(clip,assemble(draft.length>1?[mixed()]:draft));
    const poseDefault=()=>options.length??(clip.routine.blank?1:span);
    function entry(type,name,d,length,ids){
      const len=Math.min((options.limit??duration)-at,options.length??length);
      return {type,name,at,length:ms(len),period:ms(length),ids:(options.ids||ids).slice(),style:'soft',
        strength:1,enter:Math.min(.12,len/4),leave:Math.min(.16,len/4),...(options.overlay?{ratio:1,mixIds:all.slice()}:{}),...d};
    }
    function poseItem(name,p,thumb,ground){
      return entry('pose',name,{p:p.slice(),thumb,ground,period:undefined},poseDefault(),all);
    }
    function stepItem(i){
      const v=isJump(i)?newFlight(i):newStep(i);
      if(options.extra&&v.jump)return entry('step',v.name,{item:v.item,step:i},v.length,lower);
      const data=v.jump?{jump:v,speed:1}:{item:v.item,speed:1};
      return entry('step',v.name,{...data,step:i},v.length,stepParts(i));
    }
    function swingSpan(x){
      const edges=[...(clip.routine.regions||[]),...clip.routine.isolations].filter(v=>v!==old)
        .flatMap(v=>[v.at,endOf(v)]).filter(n=>n>x+.0005);
      return ms(Math.min(nextCue(x),...edges,options.limit??duration)-x);
    }
    function isoItem(i){
      if(i===30||i===31){
        const length=options.length??old?.length??swingSpan(at);
        const angle=i===30?30:25;
        return entry('iso',isolations[i],{kind:i,amp:1,count:1,wait:0,leave:0,period:length,
          leftDeg:angle,rightDeg:angle},length,isoIds(i));
      }
      return entry('iso',isolations[i],{kind:i,amp:1,count:1,wait:0},1,isoIds(i));
    }
    function linkItem(){
      const length=options.length??span;
      return entry('link','つなぎ',{p:before.slice(),to:regionSample(clean,at+length),rest:0,travel:0,leave:0},length,all);
    }
    function libraryItem(v){
      if(v.type==='ポーズ'){
        const p=Array.from({length:20},(_,j)=>v.clip.tracks?.[j]?.[0]?.[1]||[]).flat();
        return poseItem(v.name,p.length===80?p:anim.relative(anim.sample(v.clip,0)),v.image,v.clip.ground);
      }
      if(v.region?.children&&!isGroup&&!stack)return fitBand({...copy(v.region),name:v.name},at,Math.min(duration-at,v.region.length));
      if(v.region?.children)return {type:'motion',name:v.name,item:v.clip,ids:v.region.ids.slice(),at,length:Math.min(duration-at,v.clip.duration),period:v.clip.duration,strength:1,style:'soft'};
      if(v.region)return {...copy(v.region),name:v.name,ids:(options.ids||v.region.ids).slice(),at,length:Math.min(duration-at,options.length??v.region.length)};
      return entry(v.type==='ステップ'?'step':'motion',v.name,{item:v.clip},v.clip.duration,v.type==='ステップ'?stepParts(v.clip.step):all);
    }
    let filterGroup='';
    function listFor(kind){
      if(['pose','step','iso'].includes(kind)){
        const rows=dictRows(kind);
        return rows.filter(o=>{
          if(filterGroup)return o.category===filterGroup;
          if(kind==='pose')return category===-1||o.group===category||category===1&&o.group===-4&&o.name.includes('ハート');
          return kind!=='iso'||!isGroup||(o.value?.ids||isoIds(o.key)).some(j=>scopeIds.includes(j));
        }).map(o=>({name:o.name,still:kind==='pose',length:o.value?.length||(kind==='step'?cycle(o.key).beats*60/176:1),make:()=>{
          if(kind==='pose'){
            const v=o.make();return fromCatalog(o,poseItem(o.name,v.p,v.thumb,v.ground));
          }
          if(!o.value)return fromCatalog(o,kind==='step'?stepItem(o.key):isoItem(o.key));
          const v=o.make(),length=Math.min((options.limit??duration)-at,options.length??v.length);
          const out=fitBand(v,at,length);
          if(options.ids)out.ids=options.ids.slice();
          if(options.overlay)Object.assign(out,{ratio:1,mixIds:all.slice()});
          return out;
        }}));
      }
      if(kind==='library'){const status=statuses();return s.book.library.filter(v=>v.region||v.clip).map(v=>({name:v.name,length:v.region?.length||v.clip?.duration||1,still:v.type==='ポーズ',share:status('lib:'+v.id),make:()=>libraryItem(v)}));}
      return [];
    }
    sheet('振付を試す ・ '+secs(at),'<div id="tryStage"></div><div class="tryTools">'+
      buttonHTML('play','❚❚')+buttonHTML('mix','組み合わせ')+buttonHTML('only','単独')+buttonHTML('before','変更前')+buttonHTML('lens','追従')+'</div>'+
      '<div class="tryClock"><input type="range" id="scrubDraft" min="0" max="1000" value="0" aria-label="プレビュー位置"><output></output></div>'+
      '<div id="layers" hidden></div><div id="crumbs"></div><div id="pickTabs" hidden></div><section id="pickMenu"></section>'+
      '<div id="pickGrid"></div><section id="pickForm" hidden></section>'+
      '<div class="tryFooter">'+buttonHTML('prev','‹ 戻る')+buttonHTML('next','次へ','class="grow on"')+
      buttonHTML('apply','決定','class="accent"')+'</div>');
    const article=$('#sheet article'),view=$('#view'),home=view.parentNode,restore=rig.frameView(),menu=$('#pickMenu'),grid=$('#pickGrid'),form=$('#pickForm');
    article.classList.add('audition');article.querySelector('[data-a=dismiss]').textContent='取消';
    $('#tryStage').append(view,article.querySelector('.tryTools'));rig.pins(false);
    let lens=draft.some(v=>v.type==='travel')?1:0;
    function setLens(){
      article.querySelector('[data-pick=lens]').textContent=['追従','全景','本番'][lens];
      rig.wide(lens===1,lens===2);
    }
    if(lens)setLens();
    const report=e=>{$('#alert').textContent=e.message||String(e);};
    const control=id=>article.querySelector('[data-pick="'+id+'"]');
    function previewClip(v,solo=false){
      const neutral={...empty('gap',duration),equipment:clip.equipment,equipmentKeys:clip.equipmentKeys,still:anim.danceMix.pose(92),routine:{blank:true,poses:[],steps:[],isolations:[],regions:[v.ratio==null?v:{...v,ratio:1}]}};
      return solo?neutral:regionClip(clip,assemble([v]));
    }
    const tiles=previewGrid(grid,(item,f,canvas)=>{
      const v=item.data??=item.make();
      const demo=item.clip??=previewClip({...v,enter:0,leave:0,length:v.period||v.length},true);
      const p=anim.sample(demo,v.at+(v.period||v.length)*f);
      rig.card(canvas,p,s.mic,spec.sex==='m',v.type==='iso'&&v.kind<9);
    },report);
    let isGroup=snap||!!options.member||tab==='iso'||!!old?.isolation||!!options.parts||!!options.ids||old?.type==='pose'&&!old.insert&&old.ids.length<all.length;
    if(resume||options.remix||options.replaceHold)isGroup=!!resume?.group;
    const member=options.member;
    let reached=0,page='',scopeIds=options.remix?currentDraft().ids.slice():member?.slice()||options.ids?.slice()||old?.ids.slice()||[],direct=false;
    const phaseNames={parts:'部位',motion:'動き',placement:'入れ方',time:'時間',finish:'仕上げ',link:'つなぎ'};
    function stages(){
      const v=currentDraft();
      if(snap)return ['parts','time','finish'];
      if(options.extra)return ['motion'];
      if(v?.type==='travel')return ['time'];
      if(v?.children)return ['motion','time'];
      if(v?.type==='link'||tab==='link')return ['link','finish'];
      if(isGroup)return [...(member?[]:['parts']),'motion',...(member?[]:['time']),'finish'];
      if(draft.length>1)return ['motion','parts','time','finish'];
      if(v?.type==='pose'||(!v&&tab==='pose'))return ['motion','placement','parts','time','finish'];
      return ['motion','parts','time','finish'];
    }
    function labelPhase(k,v){
      if(k==='parts')return partsTitle(scopeIds.length?scopeIds:v?.ids||[]);
      if(k==='motion')return v?.name||'動き';
      if(k==='placement')return v?.insert?'差し込み':'差し替え';
      if(k==='time')return v?.insert?secs(v.at):secs(v?.length||span);
      if(k==='finish')return v?.style==='sharp'?'キレ':'ソフト';
      return phaseNames[k];
    }
    function progress(){
      const v=currentDraft(),path=stages(),index=path.indexOf(page),next=path[index+1];
      const valid=!!v&&v.ids.length>0;

      reached=Math.max(reached,index+1);
      const shown=path.slice(0,reached);
      $('#crumbs').innerHTML=shown.map(k=>buttonHTML('phase:'+k,esc(k===page?phaseNames[k]:labelPhase(k,v)),
        'aria-label="'+esc(phaseNames[k])+'" class="'+(k===page?'on':'')+'"')).join('');
      $('#crumbs').hidden=shown.length<2;
      const nextBtn=control('next');
      nextBtn.hidden=!next;nextBtn.disabled=page==='parts'?!scopeIds.length:!valid;
      nextBtn.textContent=next?'次へ　'+phaseNames[next]+' ›':'';
      control('apply').disabled=!valid;
      control('apply').textContent=options.extra?'選択':old?'変更を確定':'決定';
      control('prev').hidden=index<=0&&!pending&&!checkpoint;
      control('prev').textContent=pending||checkpoint&&page==='parts'?'‹ 戻る・選び直す':'‹ 戻る';
      const title=snap?'スナップ':member?partsTitle(member):isGroup?'アイソレ':regionNames[tab]||'振付';
      article.querySelector('.head strong').textContent=title+' ・ '+secs(v?.at??at);
      $('#layers').hidden=!v||options.extra||!!member||snap||v.type==='link'||!!v.children;
      control('only').disabled=!valid;
      article.dataset.phase=page;
    }
    function setInsert(v,yes){
      if(!v||v.type!=='pose')return;
      if(yes&&!parentPath?.length&&!options.overlay){
        v.insert=true;v.enter=v.leave=0;
        setWindow(v,nativeScore(),markers(clip.routine),duration);
        v.lead=Math.min(v.at,Math.max(v.lead,transfer(before,v.p,v.ids)));
        v.length=Math.min(ms(duration-v.at),Math.max(v.length,transfer(v.p,regionSample(clean,endOf(v)),v.ids)));
        v.finishHold=endOf(v)===duration;
      }else{
        if(v.insert){
          v.length=Math.min(span,duration-v.at);
          v.enter=Math.min(v.length*.45,transfer(before,v.p,v.ids));
          v.leave=Math.min(v.length*.45,transfer(v.p,regionSample(clean,endOf(v)),v.ids));
        }
        delete v.lead;delete v.insert;delete v.finishHold;
      }
    }
    function motionPage(){
      if(isGroup){
        const waves=[30,31].filter(k=>dictRows('iso').some(o=>o.key===k)&&isoIds(k).some(j=>scopeIds.includes(j))).map(k=>
          buttonHTML('swing:'+k,'<span>'+(k===30?'↔':'✋')+'</span>'+isolations[k])).join('');
        formPage('<div class="actionCards">'+buttonHTML('joint','<span>✥</span>直接動かす')+
          buttonHTML('fixed','<span>Ⅱ</span>今の姿勢を固定')+buttonHTML('tab:pose','<span>▧</span>ポーズから')+
          buttonHTML('tab:iso','<span>↝</span>アイソレ辞書')+waves+buttonHTML('tab:step','ステップから')+buttonHTML('tab:library','自作辞書')+'</div>');
      }else gallery(segment==='motion'?'library':segment);
    }
    let releaseDirect;
    function leaveDirect(){releaseDirect?.();releaseDirect=null;}
    function phase(k){
      const v=currentDraft();
      if(!k||page==='parts'&&!scopeIds.length&&k!=='parts'&&isGroup)return;
      leaveDirect();direct=false;rig.setIK(ik);rig.pins(false);article.classList.remove('direct','bodySelect');
      page=k;$('#pickTabs').hidden=true;
      if(k==='time'&&(!old||v?.autoEase))autoTransition(v);
      if(k==='parts')showParts();
      else if(k==='motion')motionPage();
      else if(k==='placement'){
        formPage('<div class="row">'+buttonHTML('poseTime','静止時間・途中に追加','class="grow on"')+buttonHTML('toEnd','最後まで')+'</div><div class="actionCards placement">'+
          buttonHTML('insert','<span>● ＋ ●</span>差し込み<small>前後の姿勢とつなぐ</small>',v.insert?'class="on"':'')+
          buttonHTML('replace','<span>▰</span>差し替え<small>選んだ区間だけ変更</small>',!v.insert?'class="on"':'')+'</div>' );
      }else optionsPage();
      refresh(false);
    }
    function selectBody(j){
      if(j>=18)return true;
      const unit=partSets(all).find(g=>g.ids.includes(j));
      if(page==='parts'){
        const list=unit?.ids||[j];
        scopeIds=snap&&scopeIds.length===all.length?list.slice():list.every(i=>scopeIds.includes(i))?scopeIds.filter(i=>!list.includes(i)):[...new Set([...scopeIds,...list])];
        if(currentDraft()){currentDraft().ids=scopeIds.slice();currentDraft().pickedParts=true;}
        showParts();refresh(false);return true;
      }
      return true;
    }
    function directPage(){
      if(!scopeIds.length)return phase('parts');
      const held=entry('pose','直接調整',{p:before.slice(),mode:'hold',isolation:true},span,scopeIds);
      if(currentDraft()?.type==='pose')held.p=currentDraft().p.slice();
      choose(held);direct=true;page='motion';paused=true;elapsed=0;
      formPage('<div class="poseControls"></div><div class="row">'+buttonHTML('resetPose','調整前に戻す')+buttonHTML('phase:motion','動きを選び直す')+'</div>');
      releaseDirect=poseControls(form.querySelector('.poseControls'),held,()=>rig.apply(anim.sample(adjusted(),held.at),s.mic,spec.sex==='m'));
      article.classList.add('direct');rig.pins(true);control('play').textContent='▶';progress();
    }

    pickRig={active:()=>page==='parts',marked:j=>scopeIds.includes(j),select:selectBody,patch:()=>{}};
    function autoTransition(v){
      if(!v||v.autoEase===false||old&&v.autoEase==null||v.insert||v.snap||v.jump||v.manual||v.shapeSide||v.children||v.type==='link'||v.type==='iso')return;
      if(!v.p&&!v.item||!v.ids.length)return;
      const from=regionSample(clean,v.at),to=regionSample(clean,endOf(v));
      const raw=previewClip({...v,enter:0,leave:0,ratio:1,strength:1},true);
      const first=regionSample(raw,v.at),last=regionSample(raw,Math.max(v.at,endOf(v)-.0001));
      const sharp=v.style==='sharp';
      v.enter=Math.min(ms(v.length*.48),transfer(from,first,v.ids,sharp));
      v.leave=Math.min(ms(v.length*.48),transfer(last,to,v.ids,sharp));
      if(isSkip(v.item?.step)){
        v.enter=Math.min(v.enter,cycleSeconds(v)*.22);
        v.leave=Math.min(v.leave,cycleSeconds(v)*.22);
      }
      v.autoEase=true;
    }
    function refresh(reset=true){
      const v=currentDraft();
      if(reset){started=performance.now();elapsed=0;}
      refreshRatios();
      const routeButton=draft.some(x=>x.type==='step')&&!draft.some(x=>x.type==='travel')?buttonHTML('addTravel','＋ 移動','class="addTravel"'):'';
      $('#layers').innerHTML=buttonHTML('stack','＋ 混ぜる','class="mixAdd"')+routeButton+draft.map((val,i)=>buttonHTML('layer:'+i,esc(val.name),i===selected?'class="on"':'')).join('')||
        '<small>下の一覧をタップして試す</small>';
      for(const k of ['before','only','mix'])control(k).classList.toggle('on',mode===k);
      progress();
      for(const b of grid.querySelectorAll('[data-slot]'))b.classList.toggle('on',items[+b.dataset.slot]?.picked===v&&!!v);
      $('#alert').textContent='';
    }
    function choose(v,append=false){
      if(!v)return;
      if(old?.separated)v.separated=true;
      if(isGroup&&!append){
        v.ids=isSwing(v)?isoIds(v.kind).filter(j=>scopeIds.includes(j)):scopeIds.slice();
        v.pickedParts=true;v.isolation=true;
        if(member){v.at=old.at;v.length=old.length;}
        draft=[v];selected=0;autoTransition(v);
        mode='mix';paused=false;control('play').textContent='❚❚';refresh();return;
      }
      if(append){
        const first=draft[0];
        for(const layer of draft)if(layer.insert)setInsert(layer,false);
        v.at=first.at;v.length=first.length;v.timed=true;v.ratio=.5;
        if(isSwing(v))v.period=v.length;
      }
      if(editing&&draft.length===1&&!append){
        const prev=currentDraft();
        Object.assign(v,{at:prev.at,length:prev.length,ids:prev.ids.slice()});
      }
      const replace=append?-1:editing||replaceLayer||draft.length>1?selected:draft.findIndex(d=>d.type===v.type);
      if(replace>=0){
        const prev=draft[replace];
        if(prev.ends&&!v.ends){
          v.ends=copy(prev.ends);if(!v.jump)delete v.ends.peak;
        }
        if(prev.ratio!=null){v.ratio=prev.ratio;v.mixIds=prev.mixIds;}
        replaceLayer=false;
        if(prev.pickedParts){v.ids=prev.ids.slice();v.pickedParts=true;}
        if(prev.timed){v.at=prev.at;v.length=prev.length;v.timed=true;}
        draft[replace]=v;selected=replace;
      }
      else{draft.push(v);selected=draft.length-1;}
      if(v.type==='pose'&&!v.snap&&!v.shapeSide&&!options.extra)setInsert(v,draft.length===1&&(old?!!old.insert:!options.length&&!options.fixed&&!clip.routine.blank));
      scopeIds=v.ids.slice();autoTransition(v);
      mode='mix';paused=false;control('play').textContent='❚❚';refresh();
    }
    function tabs(){
      $('#pickTabs').innerHTML=(options.extra?['step']:['pose','step','iso','library']).map(k=>buttonHTML('tab:'+k,regionNames[k],segment===k?'class="on"':'')).join('')+(options.extra?'':buttonHTML('join','つなぎ'));
    }
    function gallery(kind){
      if(segment!==kind)filterGroup='';
      segment=kind;grid.hidden=false;form.hidden=true;menu.hidden=false;
      $('#pickTabs').hidden=true;
      menu.innerHTML=kind==='pose'?'<select id="ezCategory" aria-label="分類">'+opts({'-1':'すべてのポーズ','-2':'自作','-3':'床のポーズ','-4':'基本の100ポーズ',...idolGroups},category)+'</select>':
        kind==='iso'?'':
        kind==='library'?buttonHTML('admin','辞書管理','class="on"')+btn('checkPublic','公開状況')+buttonHTML('savePose','今のポーズを登録')+buttonHTML('saveRange','範囲を登録'):'';
      if(isGroup)menu.insertAdjacentHTML('afterbegin',buttonHTML('phase:motion','‹ 選び直す'));
      if(['pose','iso','step'].includes(kind)){
        const groups=[...new Set(dictRows(kind).filter(o=>o.version&&o.category).map(o=>o.category))];
        if(groups.length&&kind!=='pose')menu.innerHTML='<select id="ezCategory" aria-label="分類"><option value="-1">すべて</option></select>';
        const sel=$('#ezCategory');
        if(sel){
          groups.forEach((n,i)=>sel.add(new Option(n,'cat'+i)));
          if(filterGroup)sel.value='cat'+groups.indexOf(filterGroup);
          sel.onchange=e=>{const k=e.target.value;filterGroup=k.startsWith('cat')?groups[+k.slice(3)]:'';category=filterGroup?-1:+k;gallery(kind);};
        }
      }
      items=listFor(kind);
      grid.innerHTML=items.map((v,i)=>'<button data-slot="'+i+'" aria-label="'+esc(v.name)+'"><canvas width="112" height="112"></canvas><small>'+(v.share?esc(v.share)+' ・ ':'')+esc(v.name)+'</small></button>').join('')||(kind==='iso'?'<p>選択部位に合う動きがありません。直接動かすか、ポーズから選べます。</p>':'<p>登録した素材がここに並びます。</p>');
      tiles.reset(items);refresh(false);
    }
    function formPage(html){
      menu.hidden=grid.hidden=true;form.hidden=false;form.scrollTop=0;
      form.innerHTML=html;
    }
    function showParts(){
      const v=currentDraft();
      if(!isGroup&&!snap&&v)scopeIds=v.ids.slice();
      formPage('<div id="mixPanel"></div><div id="maskBody"></div>');
      function mixPanel(){
        if(!v||draft.length<2&&v.ratio==null)return;
        refreshRatios();
        const box=$('#mixPanel');
        box.innerHTML=buttonHTML('swapPick','選び直す')+(v.ratio!=null&&v.mixIds?.length?
          '<label>混合<input id="mixWeight" type="range" min="0" max="100" value="'+Math.round(v.ratio*100)+'"><output>'+Math.round(v.ratio*100)+'%</output></label>':
          '<small>'+(selected?'重なる部位で比率を調整':'基準の動き')+'</small>');
        const range=$('#mixWeight');
        if(range){
          const show=()=>{v.ratio=+range.value/100;range.nextElementSibling.textContent=(100-range.value)+' : '+range.value;};
          range.oninput=show;show();
        }
      }
      mixPanel();
      const state={ids:scopeIds.slice(),lock:[]};
      const update=()=>{
        scopeIds=state.ids.slice();
        if(v){v.ids=scopeIds.slice();v.pickedParts=true;}
        mixPanel();rig.pins(true);refresh(false);
      };
      const body=$('#maskBody');
      bodyPicker(body,state,update);
      if(isGroup||snap)body.addEventListener('click',e=>{
        const name=e.target.closest('[data-group]')?.dataset.group;
        const part=e.target.closest('[data-part]')?.dataset.part;
        if(snap&&part!=null&&scopeIds.length===all.length){
          e.stopImmediatePropagation();scopeIds=[];selectBody(partSets(all)[+part].ids[0]);return;
        }
        if(!name)return;
        e.stopImmediatePropagation();
        const ids=subsets[name];
        scopeIds=snap&&(scopeIds.length===all.length||name==='全身')?ids.slice():ids.every(i=>scopeIds.includes(i))?scopeIds.filter(i=>!ids.includes(i)):[...new Set([...scopeIds,...ids])];
        if(v){v.ids=scopeIds.slice();v.pickedParts=true;}
        showParts();refresh(false);
      },true);
      function annotate(){
        if(isGroup)for(const btn of body.querySelectorAll('[data-group]'))btn.classList.toggle('on',subsets[btn.dataset.group].every(i=>scopeIds.includes(i)));
        const note=body.querySelector('small');if(note)note.textContent=partsTitle(scopeIds);
        const clear=body.querySelector('[data-none]');
        if(clear){clear.textContent='全解除';clear.onclick=e=>{e.stopPropagation();scopeIds=[];if(v)v.ids=[];showParts();refresh(false);};}
      }
      body.addEventListener('click',annotate);annotate();article.classList.add('bodySelect');rig.pins(true);
    }
    const slider=(name,value,max,label,min=0,step=.01)=>'<label class="tune"><span>'+label+'</span><input type="range" data-set="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output>'+value+'</output></label>';
    function optionsPage(){
      const v=currentDraft();if(!v)return;
      if(v.type==='travel')return formPage(buttonHTML('addTravel','移動を調整','class="full"'));
      const link=v.type==='link',pose=v.type==='pose';
      const fields='<div class="row values"><label>開始<input type="number" step="0.01" min="0" max="'+duration+'" data-set="at" value="'+v.at+'"></label>'+
        (v.insert?'':'<label>秒数<input type="number" step="0.01" min="0.01" max="'+duration+'" data-set="length" value="'+v.length+'"></label>')+'</div>';
      const edges=slider('enter',v.enter||0,ms(v.length/2),'入り 秒')+slider('leave',v.leave||0,ms(v.length/2),'抜け 秒');
      const wave=isSwing(v)?slider('leftDeg',v.leftDeg, v.kind===30?90:60,'左振幅 °',0,1)+
        slider('rightDeg',v.rightDeg,v.kind===30?90:60,'右振幅 °',0,1)+
        '<div class="row">'+buttonHTML('leftFirst','キャラの左から','class="'+(v.reverse?'on':'')+' grow"')+
        buttonHTML('rightFirst','キャラの右から','class="'+(!v.reverse?'on':'')+' grow"')+'</div>':'';
      const amplitude=isSkip(v.item?.step)?
        slider('kneeLift',Math.round((v.item.kneeLift??.92)*100),100,'膝上げ %',0,1)+
        slider('hopCm',v.item.hopCm??(v.item.step===25?10:8),22,'跳ぶ高さ cm',0,1)+
        slider('armSwing',Math.round((v.item.armSwing??.66)*100),100,'腕振り %',0,1):gestureStep(v.item?.step)?slider('waveAmount',Math.round((v.item.waveAmount??.72)*100),100,'振り幅 %',0,1):'';
      const landing=v.jump?'<div class="directionBox">'+compass(v.landing)+'<div>着地方向　<output id="landAngle">'+(v.landing==null?'指定なし':v.landing+'°')+'</output><br>↓ 客席<br>'+
        buttonHTML('landAuto','指定なし',v.landing==null?'class="on"':'')+
        (v.landing==null?'':'<div class="row">'+[[-1,'↻'],[0,'最短'],[1,'↺']].map(([d,n])=>buttonHTML('spinSign:'+d,n,(v.spinSign||0)===d?'class="on"':'')).join('')+'</div>')+'</div></div>'+
        (v.landing==null?slider('turnDeg',v.jump.turn||0,720,'回転 °',0,15):slider('spins',v.spins||0,3,'追加回転',0,1)):'';
      const tempo=paced(v)?amplitude+'<div class="row">'+buttonHTML('once','１回','class="grow '+(!loops(v)?'on':'')+'"')+buttonHTML('loopStep','繰り返す','class="grow '+(loops(v)?'on':'')+'"')+'</div>'+
        slider('speed',ms(multiplier(v)),3,'倍率 ×',.25,.05)+
        (v.jump?landing+slider('heightCm',v.jump.cm,180,'高さ cm',1,1):'')+
        '<small id="motionPeriod">１回 '+secs(cycleSeconds(v))+'</small>':'';
      const time=wave+(pose&&!v.manual&&!v.shapeSide&&!options.overlay&&draft.length===1?buttonHTML('poseTime','静止時間・途中に追加','class="full on"'):'')+fields+tempo+(link?'<div class="row">'+buttonHTML('pass','通過')+buttonHTML('auto','直前まで')+buttonHTML('fixedTime','秒数指定')+'</div><div id="transition"></div>':
        v.insert?'<p>前の姿勢から '+secs(v.at)+' に到着し、'+secs(endOf(v))+' の姿勢へつなぎます。</p>':
        slider('length',v.length,Math.min(duration-v.at,Math.max(5,Math.ceil(v.length))), '持続 秒',.01)+edges);
      const finish=(member?wave:'')+'<div class="row">'+buttonHTML('soft','ソフト','class="grow"')+buttonHTML('sharp','キレ','class="grow"')+'</div>'+
        (link?'':slider('strength',Math.round(100*(v.strength??1)),100,'強さ %',0,1)+
        (v.type==='iso'&&!isSwing(v)?slider('amp',Math.round((v.amp??1)*100),100,'振幅 %',0,1):'')+
        (pose?(v.insert?'':'<div class="row">'+buttonHTML('hold','姿勢を維持')+buttonHTML('delta','差分を重ねる')+'</div>'):
        (paced(v)?tempo:slider('speed',ms((v.originalPeriod||v.period)/v.period),3,'速さ',.15,.05))+'<div class="row">'+buttonHTML('reverse','逆方向')+(member?'':buttonHTML('repeat','回数を指定'))+'</div>')+
        (member?'':'<div class="row">'+buttonHTML('mirror','左右反転')+'</div>'))+
        (member?'':'<div class="row">'+buttonHTML('register','辞書登録')+(old||draft.length>1?buttonHTML('remove','削除','class="danger"'):'')+'</div>');
      formPage(snap?(page==='finish'?'<div class="row">'+buttonHTML('soft','ソフト','class="grow"')+buttonHTML('sharp','キレ','class="grow"')+'</div>'+edges:
        '<div class="row">'+buttonHTML('toNext','次の動きまで','class="grow"')+buttonHTML('toEnd','曲の最後まで','class="grow '+(v.finishHold?'on':'')+'"')+'</div>'+fields+slider('length',v.length,Math.min(duration,Math.max(5,Math.ceil(v.length))),'静止 秒',.001,.001)):v.children?fields+slider('length',v.length,Math.min(duration-v.at,Math.max(5,Math.ceil(v.length))),'持続 秒',.01):page==='finish'?finish:time);
      if(page==='time'&&!member&&!options.extra){
        form.insertAdjacentHTML('afterbegin',cards(v,'data-pick'));
        drawCards(form,v,x=>anim.sample(adjusted(),v.at+x),paintEdge,null,duration);
      }
      if(v.jump)bindCompass(form,(d,done)=>{
        if(d!=null){
          if(v.ends?.exit)v.ends.exit.yaw=d;v.landing=d;v.takeoff=anim.sample(clean,v.at)[78]*180/Math.PI;
          $('#landAngle').textContent=d+'°';
        }
        if(done){optionsPage();refresh();}
      });
      if(snap){
        for(const input of form.querySelectorAll('input[type=number]')){
          input.step='.001';
          if(input.dataset.set==='length')input.min='.001';
        }
      }
      if(link&&page!=='finish'){
        const info=timing({p:v.p,style:v.style,rest:v.rest,travel:v.travel,ids:v.ids},{p:v.to},v.length);
        $('#transition').innerHTML='<div class="ends"><canvas width="100" height="100"></canvas><div class="splitMeter"><span>静止</span><span>移行</span></div><canvas width="100" height="100"></canvas></div>'+
          slider('rest',ms(info.rest),info.max,'静止 秒',0,.001)+
          '<label class="row">移行時間（秒）<input id="directTravel" type="number" min=".001" max="'+v.length+'" step=".001" value="'+ms(info.travel)+'"></label><small id="travelLabel"></small>';
        for(const [j,canvas] of [...form.querySelectorAll('.ends canvas')].entries()){
          const sample=anim.sample(adjusted(),j?Math.min(duration-.00001,endOf(v)):v.at);
          rig.card(canvas,sample,s.mic,spec.sex==='m');
        }
        $('#directTravel').onchange=e=>{
          v.travel=ms(clamp(+e.target.value,.001,v.length));v.rest='auto';
          optionsPage();refresh();
        };
        const meter=form.querySelector('.splitMeter');
        const scrub=e=>{
          const bounds=meter.getBoundingClientRect(),rest=form.querySelector('[data-set=rest]');
          rest.value=ms(clamp((e.clientX-bounds.left)/bounds.width,0,1)*v.length);
          tune(rest,false);
        };
        meter.onpointerdown=e=>{meter.setPointerCapture(e.pointerId);scrub(e);};
        meter.onpointermove=e=>{if(meter.hasPointerCapture(e.pointerId))scrub(e);};
        syncTravel(v);
      }
      for(const [key,on] of Object.entries({mirror:!!v.mirror,soft:v.style!=='sharp',sharp:v.style==='sharp',reverse:v.reverse,hold:v.mode!=='delta',delta:v.mode==='delta',pass:v.rest===0,auto:v.rest==='auto',fixedTime:v.rest>0}))control(key)?.classList.toggle('on',!!on);
    }
    function syncTravel(v){
      const value=+form.querySelector('[data-set=rest]').value;
      $('#directTravel').value=ms(v.length-value);
      $('#travelLabel').textContent='動き始め '+secs(v.at+value)+' ・ 到着 '+secs(endOf(v));
      form.querySelector('.splitMeter').style.setProperty('--split',100*value/v.length+'%');
    }
    function tune(el,commit){
      const v=currentDraft(),k=el.dataset.set;
      if(!v||!k||el.value==='')return;
      const n=clamp(+el.value,+el.min,+el.max);
      if(snap&&(k==='at'||k==='length')){
        if(k==='at'){v.at=ms(clamp(n,0,duration-v.length));v.finishHold=false;}
        else if(v.finishHold)asHold(v,v.at,n,duration,true);
        else v.length=ms(clamp(n,.001,duration-v.at));
        if(v.autoEase!==false){
          v.enter=Math.min(v.at,transfer(regionSample(clean,v.at),v.p,v.ids));
          v.leave=endOf(v)===duration?0:transfer(v.p,regionSample(clean,endOf(v)),v.ids);
        }
        if(k==='length')form.querySelector('[data-set=at]').value=v.at;
        v.timed=true;
        const range=form.querySelector('input[type=range][data-set=length]');
        const length=form.querySelector('input[type=number][data-set=length]');
        range.max=Math.min(v.finishHold?duration:duration-v.at,Math.max(5,Math.ceil(v.length)));
        range.value=v.length;range.nextElementSibling.textContent=v.length;
        if(el!==length||commit)length.value=v.length;
        if(commit&&k==='at')el.value=v.at;
        return refresh(commit);
      }
      if(['enter','leave'].includes(k))v.autoEase=false;
      if(paced(v)&&['speed','heightCm','turnDeg'].includes(k)){
        const previous=cycleSeconds(v);
        if(k==='speed')v.speed=n;
        else if(k==='heightCm')v.jump.cm=n;
        else v.jump.turn=n;
        v.period=cycleSeconds(v);
        if((v.jump&&v.length<v.period)||(!v.timed&&Math.abs(previous-v.length)<.002))
          v.length=ms(Math.min(duration-v.at,v.period));
        const label=$('#motionPeriod');if(label)label.textContent='１回 '+secs(v.period);
        for(const field of form.querySelectorAll('[data-set=length]')){
          field.value=v.length;if(field.type==='range')field.nextElementSibling.textContent=v.length;
        }
        el.nextElementSibling.textContent=n;return refresh(false);
      }
      if(k==='speed'){v.originalPeriod??=v.period;v.period=v.originalPeriod/n;}
      else if(['waveAmount','kneeLift','armSwing','hopCm'].includes(k))v.item={...v.item,[k]:k==='hopCm'?n:n/100};
      else if(k==='strength'||k==='amp')v[k]=n/100;
      else if(k==='at'||k==='length'){
        if(!commit){
          if(el.type==='range'){el.nextElementSibling.textContent=n;form.querySelector('input[type=number][data-set=length]').value=n;}
          return;
        }
        v.timed=true;
        if(v.children){Object.assign(v,fitBand(v,k==='at'?clamp(n,0,duration-v.length):v.at,k==='length'?Math.min(n,duration-v.at):v.length));optionsPage();refresh();return;}
        const prevLength=v.length;
        if(k==='at'&&isSwing(v)&&!v.customLength){
          v.at=ms(clamp(n,0,duration-.001));v.length=swingSpan(v.at);
        }else if(k==='at')v.at=ms(clamp(n,0,duration-(v.insert ? .001 : v.length)));
        else v.length=ms(Math.min(n,duration-v.at));
        if(isSwing(v)){
          if(k==='length')v.customLength=true;
          v.period*=v.length/prevLength;
          if(v.originalPeriod)v.originalPeriod*=v.length/prevLength;
        }
        if(v.insert)setInsert(v,true);
        if(v.type==='link'){v.period=v.length;v.p=regionSample(clean,v.at);v.to=regionSample(clean,endOf(v));}
        autoTransition(v);
        for(const edge of ['enter','leave'])v[edge]=Math.min(v[edge]||0,v.length/2);
        optionsPage();refresh();return;
      }else if(k==='repeat'){v.repeatMotion=true;v.timed=true;v.length=ms(Math.min(duration-v.at,Math.round(n)*(paced(v)?cycleSeconds(v):v.period)));}
      else v[k]=n;
      if(el.nextElementSibling)el.nextElementSibling.textContent=n;
      if(k==='rest'){
        v.travel=0;syncTravel(v);
        for(const key of ['auto','pass','fixedTime'])control(key)?.classList.toggle('on',key===(n?'fixedTime':'pass'));
      }
      refresh(false);
    }
    form.oninput=e=>tune(e.target,false);form.onchange=e=>tune(e.target,true);
    function finish(){
      syncMove();draft.forEach(checkSpan);draft.forEach(autoTransition);refreshRatios();if(currentDraft()?.snap)currentDraft().outerFade=true;
      if(!draft.length||draft.some(v=>!v.ids.length||!(v.length>0)||v.at<0||endOf(v)>duration))throw Error('適用部位と時間を確認してください');
      if(options.admin){
        const item=mixed();if(item.type!==tab)throw Error('同じ種類の動きを選んでください');
        return options.admin(copy(item));
      }
      if(options.extra){const step=currentDraft().step;hide();options.extra(step);return;}
      const v=currentDraft();
      if(!old&&draft.length===1&&operatorCatalog().defaultBridge&&!draft[0].bridge&&endOf(draft[0])<duration)draft[0].bridge=copy(operatorCatalog().defaultBridge);
      change(()=>{
        for(const item of draft)if(isSwing(item)){
          item.ids=isoIds(item.kind).filter(j=>item.ids.includes(j));
          if(!item.ids.length)throw Error(item.kind===30?'振る腕を選んでください':'振る手を選んでください');
        }
        const r=routine();
        if(!v.bridge&&!old&&!options.overlay&&!parentPath?.length&&!isGroup&&r.blank&&!options.length&&draft.length===1&&v.type==='pose'&&!v.manual&&!options.fixed&&!v.timed&&!v.ends&&!v.mirror&&v.mode!=='delta'&&v.strength===1&&!regionAt()){
          authorPose(v.p,v.name,v.thumb,v.ground,v.ids,false,v);
        }else{
          r.regions=assemble([mixed()]);
          if(v.insert)r.regions=r.regions.filter(o=>o===v||!o.insert||o.at!==v.at);
          if(!old)bands?.clear();
          easy.focusLast=!old&&(v.isolation||v.snap&&v.ids.length<all.length);
        }
        t=v.finishHold?duration:v.at;revealPoint(t);
      });
    }
    function pick(op,n){
      const v=currentDraft();
      const path=stages(),index=path.indexOf(page);
      if(op==='edge'){
        const preview=value=>{
          const next=draft.slice();next[selected]=value;
          return regionClip(clip,assemble(next.length===1?next:[bundle(next,false,next[0],{mixSet:true})]));
        };
        const back=value=>{
          if(value)draft[selected]=value;
          openChooser(tab,{...options,flight:null,fixed:false,mixStart:false,resume:{draft,selected,group:isGroup}});
        };
        return ends(v,preview,back,()=>back(null),n);
      }
      if(op==='once'||op==='loopStep'){v.repeatMotion=op==='loopStep';optionsPage();refresh();return;}
      if(op==='poseTime')return planPose({dictId:v.dictId,dictVersion:v.dictVersion,at:v.at,length:v.length,p:v.p,ids:v.ids,name:v.name,thumb:v.thumb,old,replacement:v,slot:options.slot??original.indexOf(old),path:options.path||[]});
      if(op==='toEnd'||op==='toNext'){
        if(op==='toNext')v.length=ms(nextCue(v.at)-v.at);
        asHold(v,v.at,op==='toEnd'?duration-v.at:v.length,duration,op==='toEnd');
        v.enter=Math.min(v.at,transfer(before,v.p,v.ids));v.leave=v.finishHold?0:transfer(v.p,regionSample(clean,endOf(v)),v.ids);
        snap=true;return phase('time');
      }
      if(op==='lens'){lens=(lens+1)%3;return setLens();}
      if(op==='addTravel')return mixMove();
      if(op==='landAuto'){if(v.ends?.exit)delete v.ends.exit.yaw;delete v.landing;delete v.takeoff;delete v.spins;delete v.spinSign;optionsPage();refresh();return;}
      if(op==='spinSign'){v.spinSign=+n;optionsPage();refresh(false);return;}
      if(op==='prev'&&pending){
        const back=pending;pending=null;stack=replaceLayer=false;
        isGroup=back.isGroup;editing=back.editing;segment=back.segment;
        return phase(back.page==='motion'?'parts':back.page);
      }
      if(op==='prev'&&checkpoint&&(page==='parts'||index===0)){
        const saved=checkpoint;checkpoint=null;draft=saved.draft;selected=saved.selected;scopeIds=currentDraft()?.ids.slice()||[];
        stack=saved.stack;replaceLayer=saved.replaceLayer;pending=saved.pending;
        page='motion';article.classList.remove('bodySelect','direct');rig.pins(false);gallery(saved.kind);refresh();return;
      }
      if(op==='prev'){
        if(path[index-1]==='motion'&&v&&!isGroup){replaceLayer=true;segment=v.type;}
        return phase(path[index-1]);
      }
      if(op==='next')return phase(path[index+1]);
      if(op==='phase')return phase(n);
      if(op==='insert'||op==='replace'){setInsert(v,op==='insert');autoTransition(v);return phase('placement');}
      if(op==='resetPose'){v.p=before.slice();delete v.ground;pickRig?.sync?.();return refresh();}
      if(op==='tab')return gallery(n);
      if(op==='play'){paused=!paused;if(!paused)started=performance.now()-elapsed;control('play').textContent=paused?'▶':'❚❚';return;}
      if(['mix','before','only'].includes(op)){mode=op;refresh();return;}
      if(op==='layer'){if(draft[+n]?.type==='travel')return mixMove();pending=checkpoint=null;stack=replaceLayer=false;selected=+n;segment=currentDraft().type;scopeIds=currentDraft().ids.slice();phase('parts');return;}
      if(op==='parts')return phase('parts');
      if(op==='settings')return optionsPage();
      if(op==='back')return gallery(segment);
      if(op==='join'){
        if(v?.type==='link')return optionsPage();
        const length=v?.length??options.length??span;
        const scene=adjusted(),link=linkItem();
        link.at=v?.at??at;link.length=link.period=length;
        if(v)link.ids=v.ids.slice();
        link.p=regionSample(scene,link.at);link.to=regionSample(scene,endOf(link));
        choose(link,true);optionsPage();return;
      }
      if(op==='admin')return manage();
      if(op==='savePose'){hide();return easyChoice('ezSavePose');}
      if(op==='saveRange'){hide();return registerInterval(at,span);}
      if(op==='register'){const value=copy(mixed());hide();return registerInterval(value.at,value.length,value);}
      if(op==='swing'){
        const o=dictRows('iso').find(x=>x.key===+n);if(!o)return;
        choose(o.value?fitBand(o.make(),at,Math.min(duration-at,o.value.length)):fromCatalog(o,isoItem(+n)));return phase(member?'finish':'time');}
      if(op==='joint')return directPage();
      if(op==='fixed'||op==='isoParts'){
        choose(entry('pose','部分固定',{p:before.slice(),period:undefined},Math.min(1,duration-at),scopeIds),true);phase(member?'finish':'time');return;
      }
      if(op==='apply')return finish();
      if(!v)return;
      if(op==='stack'||op==='swapPick'){
        if(pending){const prev=pending;pending=null;stack=replaceLayer=false;isGroup=prev.isGroup;editing=prev.editing;segment=prev.segment;return phase(prev.page==='motion'?'parts':prev.page);}
        if(direct){leaveDirect();rig.setIK(ik);}
        pending={page,isGroup,editing,segment};checkpoint=null;
        stack=op==='stack';replaceLayer=!stack;isGroup=false;editing=false;direct=false;rig.pins(false);article.classList.remove('bodySelect','direct');page='motion';formPage('<div class="actionCards">'+['pose','step','iso','library'].map(k=>buttonHTML('tab:'+k,regionNames[k])).join('')+'</div>');
        refresh(false);return;
      }
      if(op==='remove'){
        pending=checkpoint=null;
        if(draft.length===1&&!old){draft=[];selected=-1;scopeIds=[];return phase('motion');}
        draft.splice(selected,1);
        if(selected===0&&draft.length){delete draft[0].ratio;delete draft[0].mixIds;}
        if(!draft.length&&old)return change(()=>{routine().regions=origin;});
        selected=Math.max(0,draft.findLastIndex(x=>x.type!=='travel'));scopeIds=currentDraft().ids.slice();segment=currentDraft().type;phase('finish');return;
      }
      if(op==='pass'){v.travel=0;v.rest=0;}
      if(op==='auto'){v.rest='auto';v.travel=0;}
      if(op==='fixedTime'){v.travel=0;v.rest=ms(v.length*.5);}
      if(op==='sharp'||op==='soft'){v.style=op;autoTransition(v);}
      if(op==='hold'||op==='delta'){v.mode=op;v.reference=regionSample(clean,v.at);}
      if(op==='leftFirst'||op==='rightFirst')v.reverse=op==='leftFirst';
      if(op==='reverse')v.reverse=!v.reverse;
      if(op==='mirror'){
        const map=v.mirror||rig.reflection();
        v.ids=v.ids.map(j=>j===19?20:j===20?19:map.map[j]??j);
        if(v.mirror)delete v.mirror;else v.mirror=map;
        scopeIds=v.ids.slice();
      }
      if(op==='repeat'){
        control('repeat').parentNode.insertAdjacentHTML('afterend',slider('repeat',Math.max(1,Math.round(v.length/v.period)),16,'回数',1,1));
        control('repeat').disabled=true;return;
      }
      optionsPage();refresh();
    }
    const layerBox=$('#layers');
    function cancelPress(){clearTimeout(removeTimer);press=null;}
    layerBox.oncontextmenu=e=>e.preventDefault();
    layerBox.onpointerdown=e=>{
      const key=e.target.closest('[data-pick^="layer:"]')?.dataset.pick;
      if(!key||e.button)return;
      cancelPress();press=[e.clientX,e.clientY];
      removeTimer=setTimeout(()=>{
        cancelPress();ignoreTap=performance.now()+550;
        const i=+key.split(':')[1],gone=draft[i];if(!gone)return;
        if(draft.length===1&&old){
          formPage('<div class="row">'+buttonHTML('phase:time','戻る','class="grow"')+buttonHTML('remove','削除','class="danger grow"')+'</div>');
          return;
        }
        draft.splice(i,1);pending=checkpoint=null;stack=replaceLayer=false;
        if(!i&&draft[0]){delete draft[0].ratio;delete draft[0].mixIds;}
        selected=draft.findIndex(x=>x.type!=='travel');
        if(!draft.length){segment=gone.type==='travel'?'step':gone.type;scopeIds=[];phase('motion');}
        else if(selected<0){selected=0;scopeIds=draft[0].ids.slice();phase('time');}
        else{scopeIds=currentDraft().ids.slice();segment=currentDraft().type;phase('parts');}
        refresh();
      },480);
    };
    layerBox.onpointermove=e=>{if(press&&Math.hypot(e.clientX-press[0],e.clientY-press[1])>9)cancelPress();};
    layerBox.onpointerup=layerBox.onpointercancel=layerBox.onpointerleave=cancelPress;
    article.addEventListener('click',e=>{
      if(performance.now()<ignoreTap&&layerBox.contains(e.target))return;
      const b=e.target.closest('[data-pick],[data-slot]');if(!b)return;
      try{
        if(b.dataset.slot!=null){
          const item=items[+b.dataset.slot],v=item.make();
          if(options.extra&&v.type!=='step')return;
          if(v.type==='pose'&&terminal)return planPose({dictId:v.dictId,dictVersion:v.dictVersion,at:duration,length:1,p:v.p,ids:v.ids,name:v.name,thumb:v.thumb});
          if(options.replaceHold&&v.type==='pose'){
            const hold={...options.replaceHold,dictId:v.dictId,dictVersion:v.dictVersion,p:v.p,name:v.name,thumb:v.thumb};
            return planPose({...hold,old,slot:options.slot??original.indexOf(old),path:options.path||[],replacement:hold});
          }
          if(stack||replaceLayer||draft.length>1){
            checkpoint={draft:copy(draft),selected,kind:segment,stack,replaceLayer,pending};pending=null;
          }
          item.picked=v;choose(v,stack);stack=false;
          if(v.type==='pose'&&options.overlay)return phase('parts');
          if(draft.length>1)return phase('parts');
          if(v.snap){snap=true;return phase('parts');}
          if(v.children)return phase('time');
          if(!options.extra)phase(isGroup?(member?'finish':'time'):v.type==='pose'?'placement':'parts');
          return;
        }
        pick(...b.dataset.pick.split(':'));
      }catch(e){report(e);}
    });
    const scrub=$('#scrubDraft');
    scrub.oninput=()=>{paused=true;elapsed=+scrub.value;control('play').textContent='▶';};
    const startHeight=headroom;
    function loopFrame(now){
      if(!article.isConnected||closed)return;
      raf=requestAnimationFrame(loopFrame);
      if(document.hidden||now-last<32)return;last=now;
      try{
        if(!paused)elapsed=now-started;
        const v=currentDraft(),start=mode==='only'?v?.at??at:draft.length?Math.min(...draft.map(d=>d.at)):at;
        const len=Math.max(.04,mode==='only'?v?.length||span:draft.length?Math.max(...draft.map(endOf))-start:span);
        const pad=mode==='only'?0:v?.snap?Math.max(v.enter||0,v.leave||0)+.08:v?.type==='link'?.22:0;
        const lead=Math.max(0,...draft.filter(p=>p.insert).map(v=>v.lead||0));
        const cycleMs=Math.max(1,Math.round((len+lead+pad*2)*1000));
        const playhead=elapsed%cycleMs;
        const local=direct?currentDraft().at:clamp(start-lead-pad+playhead/1000,0,duration-.00001);
        scrub.max=cycleMs-1;scrub.value=playhead;scrub.nextElementSibling.textContent=secs(local);
        const c=mode==='before'||!v?clip:mode==='only'?previewClip(v,true):adjusted();
        tiles.tick(now);
        headroom=v?.jump?Math.max(.4,v.jump.cm/100):startHeight;
        const p=anim.sample(c,local);
        rig.cue(s.song,local);rig.apply(p,s.mic,spec.sex==='m');
      }catch(e){cancelAnimationFrame(raf);report(e);}
    }
    stopPreview=()=>{
      cancelPress();leaveDirect();pickRig=null;rig.setIK(ik);cancelAnimationFrame(raf);tiles.dispose();headroom=startHeight;
      home.prepend(view);restore();stopPreview=null;pins();draw();
      if(options.returnTo&&!closed)queueMicrotask(()=>{
        const el=$('#sheet');el.replaceChildren(options.returnTo);el.hidden=false;
      });
    };
    stopPreview.pause=()=>{};
    if(options.fixedCopy&&old){draft[0].mode='hold';draft[0].p=regionSample(clip,at);}
    if(tab==='link'&&!old&&!resume){draft=[linkItem()];selected=0;}
    if(snap&&!old&&!resume){
      const frame=sample(),p=anim.relative(frame.slice());
      draft=[entry('pose','スナップ',{p,mode:'hold',snap:true,thumb:options.thumb,snapMic:frame.mic?.slice(),pickedParts:true,outerFade:true,enter:ms(Math.min(.16,at)),leave:.18,ground:'off',period:undefined},1,all)];
      selected=0;
      const held=draft[0];
      if(terminal)asHold(held,at,1,duration,true);
      held.enter=Math.min(at,transfer(regionSample(clean,Math.max(0,at-.3)),held.p,held.ids));
      held.leave=terminal?0:transfer(held.p,regionSample(clean,endOf(held)),held.ids);
    }
    if(options.flight){
      const o=dictRows('step').find(o=>o.id==='step/'+options.flight);
      if(!o)options.flight=null;
      else{draft=[o.value?fitBand(o.make(),at,Math.min(duration-at,o.value.length)):fromCatalog(o,stepItem(options.flight))];selected=0;}
    }
    if(options.fixed&&!resume){draft=[entry('pose','部分固定',{p:before.slice(),period:undefined},span,options.ids)];selected=0;}
    if(!scopeIds.length&&currentDraft())scopeIds=currentDraft().ids.slice();
    phase(resume?'time':options.replaceHold?'motion':options.flight?'time':snap?'parts':tab==='link'?'link':member?'motion':options.parts?'parts':old||options.fixed?'time':isGroup?'parts':'motion');
    if(!resume&&options.remix)phase('parts');
    if(options.mixStart)pick('stack');
    raf=requestAnimationFrame(loopFrame);
  }
  let registration,regionCopy;
  function registerInterval(at,length,value){
    registration={at,length,value};
    sheet('辞書に登録','<input id="regionName" maxlength="64" value="'+esc(value?.name||'振付')+'">'+
      '<p>'+rangeLabel(at,at+length)+'</p>'+btn('ezRegister','登録','accent full'));
  }
  function registerNow(){
    const {at,length,value}=registration,name=$('#regionName').value.trim();
    if(!name)throw Error('名前を入力してください');
    const source=value?regionClip({...empty('gap',current().duration),still:anim.danceMix.pose(92),routine:{poses:[],steps:[],isolations:[]}},[value]):current();
    const clip=anim.capture(source,at,ms(at+length));
    const item={id:id(),version:id(),name,clip,type:value?.type==='step'?'ステップ':'動き'};
    if(value)item.region=copy(value);
    change(()=>s.book.library.push(item));
    message('辞書に登録しました');
  }
  function menuTarget(data,long=false){
    if(!easy)enterEasy(false);
    const r=routine(),index=+data.ref,kind=data.point;
    const native=kind.startsWith('base'),isPose=kind==='basePose';
    const v=native?(isPose?nativeScore().poses:kind==='baseBlock'?current().parts:nativeScore().steps)[index]:r.regions[index];
    if(!v)return;
    if(!long&&isPose)return planPose({at:v.at,length:v.length,name:v.name,ids:all,thumb:v.id,p:normalizedAt(v.at)});
    if(!long&&v.insert)return planBand(v,[],index);
    const cursor=t;
    locate(v.at);
    const type=native?(isPose?'pose':'step'):v.type;
    const edit=native?null:v;
    const opts={at:v.at,length:v.length,edit};
    if(v.children)return bands.enter(index);
    if(!long)return openChooser(type,opts);
    const cmd=(label,fn)=>{
      const b=document.createElement('button');b.className='full';b.textContent=label;
      b.onclick=()=>run(fn);$('#regionMenu').append(b);
    };
    sheet(esc(v.name||v.label||'区間')+' ・ '+rangeLabel(v.at,endOf(v)),'<div id="regionMenu"></div>');
    if(edit&&!v.insert&&v.type!=='link'&&(v.isolation||v.type==='iso'||v.ids.length!==all.length)){
      const sets=partSets(v.ids);
      if(sets.length>1){
        $('#regionMenu').innerHTML='<h4>部位ごとに編集</h4>';
        for(const unit of sets){
          const member=memberValue(v,unit.ids);
          cmd(unit.name+'　'+member.name+'　›',()=>openChooser(member.type,{edit:v,member:unit.ids}));
        }
        $('#regionMenu').insertAdjacentHTML('beforeend','<h4>まとめて編集</h4>');
      }
    }
    cmd('選び直す・調整',()=>openChooser(type,opts));
    cmd('次の動きへのつなぎ',()=>openChooser('link',{at:v.at,length:v.length}));
    cmd('この範囲を部分編集',()=>openChooser('iso',{at:v.at,length:v.length}));
    cmd('コピー',()=>{
      regionCopy=native?{type:'motion',name:v.name||v.label||'区間',item:anim.capture(current(),v.at,endOf(v)),at:v.at,length:v.length,period:v.length,strength:1,ids:all.slice()}:copy(v);
      hide();render();message('貼り付け先の時刻を選んでください');
    });
    cmd('辞書に登録',()=>registerInterval(v.at,v.length,edit));
    const cut=cursor>v.at+.04&&cursor<endOf(v)-.04?cursor:ms(v.at+v.length/2);
    if(!v.insert&&v.length>.08&&type!=='link')cmd(secs(cut)+' で分割',()=>change(()=>{
      const left={...v,length:ms(cut-v.at),leave:0};
      const right={...copy(v),at:cut,length:ms(endOf(v)-cut),offset:ms((v.offset||0)+cut-v.at),enter:0};
      if(native){
        (r.cuts??=[]).push({at:cut,kind:isPose?'pose':'step'});
      }else r.regions.splice(index,1,left,right);
      t=cut;
    }));
    if(!native)cmd('この編集を削除',()=>change(()=>r.regions.splice(index,1)));
    else cmd('この区間を静止に置き換える',()=>openChooser('pose',{at:v.at,length:v.length,fixed:true,ids:all.slice()}));
  }
  function dragRegion(data,x,apply){
    const r=routine(),list=r.regions.slice(),v={...list[+data.ref]};
    const edge=data.point==='edgeL'?'left':data.point==='edgeR'?'right':'move';
    if(v.insert){
      v.at=ms(clamp(x,0,current().duration-.001));
      setWindow(v,nativeScore(),markers(r),current().duration);
    }else resizeRegion(v,edge,x,current().duration);
    list[+data.ref]=v;
    if(v.type==='link'){
      const c=regionClip(current(),list.filter(k=>k!==v));
      v.p=regionSample(c,v.at);v.to=regionSample(c,endOf(v));
    }
    if(apply){r.regions=list;t=v.at;revealPoint(t);return;}
    const c=regionClip(current(),list);
    rig.apply(anim.sample(c,edge==='right'?endOf(v)-.001:v.at),s.mic,spec.sex==='m');
    $('#clock').textContent=secs(x);
  }
  function easyChoice(cmd,n){
    const i=Number(n),c=current(),r=routine();
    if(cmd==='ezBack')return sheet('通常編集に戻る',
      '<p>反映するまで元の振付は変わりません。反映するとこの曲の下書きを置き換えます。</p>'+
      btn('ezKeep','下書きに反映して戻る','accent full')+btn('ezDiscard','試した変更を破棄して戻る','danger full'));
    if(cmd==='ezApply')return sheet('下書きに反映',
      '<p>'+esc(songs[s.song])+'の振付を今の内容で置き換えます。通常編集の ↶ で取り消せます。公開はされません。</p>'+
      btn('ezKeep','反映して通常編集に戻る','accent full')+
      btn('ezPublish','反映して公開内容を確認','full'));
    if(cmd==='ezPublish')return finishEasy(true).then(publishDialog);
    if(cmd==='ezKeep'||cmd==='ezDiscard')return finishEasy(cmd==='ezKeep');
    if(cmd==='ezShelf')return work.shelf();
    if(cmd==='ezTravel')return work.travelEditor(null,bands.path());
    if(cmd==='ezTime')return action('seek');
    if(cmd==='ezNudge')return locate(t+i/10);
    if(cmd==='ezPreview'){stop();closeJoint();lo=0;hi=null;if(!concert)cameraMode('wide');locate(0);return play();}
    if(cmd==='ezCopy'){
      regionCopy=null;
      poseCopy={p:storedBody()||normalized(),thumb:rig.snapshot(true),name:nowKey()?.key?.name||'コピー',ground:nowKey()?.key?.ground};
      clipBoard=poseCopy.p.slice();button('ezPaste').disabled=false;message(secs(t)+' の全身をコピーしました',1200);return;
    }
    if(cmd==='ezPaste'&&poseCopy&&t>=c.duration)return planPose({...poseCopy,at:t,length:1});
    if(cmd==='ezPaste'&&poseCopy)return change(()=>{
      if(!r.blank&&!nowKey()?.key)(r.regions??=[]).push({at:t,length:ms(nextCue()-t),type:'pose',p:poseCopy.p.slice(),name:poseCopy.name,thumb:poseCopy.thumb,ids:all.slice(),strength:1,leave:.08});
      else authorPose(poseCopy.p,poseCopy.name,poseCopy.thumb,poseCopy.ground,all);
    });
    if(cmd==='ezKey'){
      if(confirmPose()){render();store();return;}
      if(t>=c.duration)return openChooser('pose');
      if(!r.blank&&!nowKey()?.key)return openChooser('pose',{insert:true});
      return change(()=>authorPose(storedBody()||normalized(),null,rig.snapshot(true),null,null,true));
    }
    if(cmd==='ezCurve'){
      const at=clamp(t,.021,c.duration-.021);
      return connectSource({at:Math.max(0,at-2),length:Math.min(2,at),ids:all});
    }
    if(cmd==='ezTiming'){
      const last=r.regions?.findLast(v=>v.type==='link'&&inside(v,t));
      if(last)return openChooser('link',{edit:last});
      if(nowKey()?.key)return timingMenu();
      if(t>.02&&t<c.duration-.02)return sheet('つなぎ ・ '+ms(t)+'秒',btn('ezCurve','◇ この位置でつなぐ','accent full')+btn('ezLink','区間を指定してつなぐ','full'));
      return openChooser('link');
    }
    if(cmd==='ezSetTiming')return change(()=>updateKey(k=>{
      k.travel=$('#waitMode').value==='auto'&&$('#travelMode').value==='fixed'?number('travelSec'):0;
      k.rest=$('#waitMode').value==='auto'?'auto':$('#waitMode').value==='pass'?0:number('restSec');
    }));
    if(cmd==='ezStyle'&&!nowKey()?.key)return openChooser('link');
    if(cmd==='ezStyle')return change(()=>updateKey(k=>k.style=k.style==='sharp'?'soft':'sharp'));
    if(cmd==='ezParts'){
      const v=regionAt();
      if(v?.children)return bands.enter(r.regions.indexOf(v));
      if(v?.shapeSide){openJoint(v.shapeSide==='l'?11:8);return detail(v.shapeSide);}
      if(v)return openChooser(v.type,{edit:v,parts:true});
      return nowKey()?.key?partMenu():openChooser('pose',{fixed:true,parts:true,ids:all.slice()});
    }
    if(cmd==='ezSetParts'){
      if(!easy.parts.ids.length)throw Error('適用する部位を選んでください');
      return change(()=>updateKey(k=>k.ids=easy.parts.ids.slice()));
    }
    if(cmd==='ezMore')return poseSettings();
    if(cmd==='ezShape')return settingsHand(n);
    if(cmd==='ezSetMore')return change(()=>updateKey(k=>{
      for(const [j,id] of ['rx','ry','rz'].entries()){
        if(number(id)!==+$('#'+id).defaultValue)k.p=rig.profile().turn(k.p,j,number(id));
      }
      if($('#lift')&&number('lift')!==+$('#lift').defaultValue)k.p[76]=number('lift')/100;
      k.ground=$('#ezGround').value;
      const h=hands(k.p[79]);
      for(const side of ['l','r']){
        const value=+$('#hand'+side).value,id=side==='l'?19:20;
        if(h[side]!==value&&!k.ids.includes(id))k.ids.push(id);
        h[side]=value;
      }
      k.p[79]=encode(h);delete k.thumb;
    }));
    if(cmd==='ezRemove'){
      const m=nowKey();
      if(!m?.key)return;
      return change(()=>{
        if(m.step?.jump){
          const p=m.step.base.slice();
          if(m.slot==='peak')p.splice(48,24,...anim.danceMix.sample({step:14,sequence:[92]},2).slice(48,72));
          writeKey(r,t,keyOf(p,slotLabel[m.slot]),m);
        }else writeKey(r,t,null);
      });
    }
    if(cmd==='ezNextJump')return openChooser('step',{flight:14});
    if(cmd==='ezJump'){
      const jump=moveAt();
      if(jump?.jump)return editMove(jump,jump);
      const existing=r.regions?.findLast(o=>o.jump&&inside(o,t));
      if(existing)return openChooser('step',{edit:existing});
      return openChooser('step',{flight:14});
    }
    if(cmd==='ezIso'){
      const hold=r.regions?.findLast(v=>v.snap&&inside(v,t));
      return openChooser('iso',hold?{limit:endOf(hold)}:{});
    }
    if(cmd==='ezSteps')return openChooser('step');
    if(cmd==='ezRegister')return registerNow();
    if(cmd==='ezPin'){
      const edited=r.regions?.findLast(v=>v.at===t&&v.manual&&v.ids.includes(axis));
      if(edited)return openChooser('pose',{edit:edited,fixedCopy:true});
      return openChooser('pose',{fixed:true,ids:jointScope(axis)});
    }
    if(cmd==='ezSelect')return openChooser('pose',{ids:jointScope(axis)});
    if(cmd==='ezLink')return openChooser('link');
    if(cmd==='ezRange'){
      if(easy.anchor==null){easy.anchor=t;render();message('終点へ移動して「終点」を押してください');return;}
      if(t===easy.anchor){easy.anchor=null;render();return;}
      const at=Math.min(t,easy.anchor),length=ms(Math.abs(t-easy.anchor));easy.anchor=null;
      locate(at);render();return work.range(at,ms(at+length),true);
    }
    if(cmd==='ezPaste'&&regionCopy){
      const v=fitBand(copy(regionCopy),t,Math.min(regionCopy.length,c.duration-t));
      if(v.insert)setWindow(v,nativeScore(),markers(r),c.duration);
      if(v.length<.01)return message('曲の終わりより前を選んでください');
      return change(()=>{if(v.insert)r.regions=(r.regions||[]).filter(o=>!o.insert||o.at!==v.at);(r.regions??=[]).push(v);easy.focusLast=true;});
    }
    if(cmd==='ezEditS'||cmd==='ezEditI'){
      const v=(cmd==='ezEditS'?r.steps:r.isolations)[i];return editMove(v,v);
    }
    if(cmd==='ezBound'){
      const s=easy.form.old;
      hide();locate(n==='entry'?s.at:n==='peak'?peakTime(s):endOf(s));
      message(slotLabel[n]+'のポーズを選ぶか、関節を動かしてください',1700);return;
    }
    if(cmd==='ezSaveMove')return saveMove();
    if(cmd==='ezRemoveMove')return change(()=>{
      const old=easy.form.old;
      if(old.kind!=null)r.isolations=r.isolations.filter(x=>x!==old);
      else r.steps=r.steps.filter(x=>x!==old);
      t=old.at;revealPoint(t);
    });
    if(cmd==='ezSnap')return openChooser('pose',{snap:true,thumb:rig.snapshot(true)});
    if(cmd==='ezGallery')return openChooser('pose');
    if(cmd==='ezLibrary')return openChooser('library');
    if(cmd==='ezSavePose')return sheet('ポーズを登録','<input id="poseName" placeholder="ポーズ名" maxlength="64">'+btn('ezStorePose','試作の辞書に追加','accent full'));
    if(cmd==='ezStorePose'){
      const name=$('#poseName').value.trim();if(!name)throw Error('名前を入力してください');
      return change(()=>s.book.library.push({id:id(),name,type:'ポーズ',clip:poseOf(normalized()),image:rig.snapshot(true)}));
    }
    if(cmd==='ezHelp')return sheet('振付の作り方',
      '<p>配置したポーズの「＋ 追加」で途中から動きを重ねられます。終点で選ぶと静止秒数から開始位置を逆算します。ステップのテンポは「倍率」で調整します。「＋ 混ぜる」で重なった部位の比率を調整。決定後は一本の帯を長押しして「混合を調整」。移動は橙の帯、保存一覧は曲別のダンス・ルーチン・移動辞書。帯をタップして「持続時間」で秒数を変更。両端で長さ、中央で位置を調整。「スナップ」で今の姿勢を全身または一部だけ固定。途中で「アイソレ」を加えると、選択した部位だけ動きます。２本指を左右に広げると伸びます。長押しで編集・分割・登録。中では長押しの複数選択で、続けて帯を選べます。選択した帯を上下に重ねるか、上下からつまむとまとまります。範囲を押してから移動して終点を指定できます。</p>'+
      '<p>「つなぎ」で静止と移行の境目を調整します。部位を選ぶと選んだ関節だけが変わります。関節を直接動かし「固定」で長さを指定できます。</p>'+
      '<p>関節をタップして回転の基準を選びます。関節はその部位、キャラは体、画面はカメラ、舞台は固定の向きが基準です。「先まで戻す」で選んだ関節とその先を基本姿勢に戻します。</p>'+
      '<p>ピンクの指先を引くと手首だけが回ります。手首の「手の形」は画像から、首・頭の「首の向き」はパッドで選べます。</p>'+
      '<p>上段がポーズ、下段がステップです。時刻を選び、関節を動かすか一覧からポーズを置きます。「コピー」→別の時刻→「貼り付け」で全身を複製できます。</p>'+
      '<p>前の点で静止時間、キレ／ソフト、適用部位を選びます。静止０秒は通過。「直前まで」は必要な移行時間を残します。</p>'+
      '<p>下段の帯をタップすると長さや入り・出を編集できます。ジャンプの頂点も同じ方法です。アイソレは複数重ねられます。</p>'+
      '<p>横にドラッグで時刻変更、２本指で時間軸の拡大縮小。反映まで元の下書きは変わりません。</p>');
  }
  function render(){
    const c=current();
    t=clamp(t,0,c.duration);
    button('undo').disabled=!undo.length;button('redo').disabled=!redo.length;
    button('ik').textContent=ik?'IK ON':'IK OFF';button('ik').classList.toggle('on',ik);
    button('pins').classList.toggle('on',show);
    $('#song').value=s.song;
    $('#app').classList.toggle('easy',!!easy);
    button('close').textContent=easy?'戻る':'×';
    button('close').setAttribute('aria-label',easy?'通常編集に戻る':'編集を閉じる');
    if(easy){
      $('#sync').textContent='かんたん編集';
      $('#trialName').textContent=s.song==='short'?'ショート':'ロング';
      button('undo').disabled=!easy.pending&&!undo.length;
      button('redo').disabled=!!easy.pending||!redo.length;
    }else{updateStatus();context();}
    const panel=$('#panel');
    if(panel.dataset.mode!==s.mode){panel.scrollTop=0;panel.dataset.mode=s.mode;}
    button('wide').classList.toggle('on',wide);
    if(selecting)jointOpen=false;
    frameHeight();
    panel.classList.toggle('jointOpen',jointOpen);
    panel.classList.toggle('selecting',selecting);
    if(easy){
      strip?.clear();strip=null;
      panel.innerHTML=easyPanel();panel.scrollTop=0;

      prepareSong();refreshPlay();rig.setIK(ik);pins();timeline();draw();
      return;
    }
    {
      const jointList=[...joints,'全体の位置','空いた手の形','マイク','全身回転'];
      const angles=axis===21?['前後 X','向き Y','左右 Z']:axis===20?['前後','左右','ひねり']:axis===19?[]:axis===18?['左右','高さ','前後','向き']:space==='screen'?['横軸 X','縦軸 Y','奥行 Z']:space==='world'?['舞台 X','高さ Y','前後 Z']:['曲げる','横に回す','ひねる'];
      panel.innerHTML=laneBar()+`<div id="quick"></div>
      <div class="row primaryEdit">${btn('quickPose','＋ ポーズ','accent grow')}${btn('quickStep','＋ ステップ','grow')}${btn('key','姿勢を記録','grow')}${btn('height','高さ')}${btn('rotateBody','全身回転')}</div>
      <div style="display:flex;gap:6px">${btn('keepLanding','','grow','hidden')}${btn('releaseLanding','ここで解除','','hidden')}</div>
      ${inLane()?laneControls():''}
      <div id="editExtras"></div><div id="scopeBox" hidden></div><div id="detail" hidden></div>
      <div class="jointEditor" ${jointOpen?'':'hidden'}>
      <div class="row"><select id="joint" aria-label="部位" class="grow">${opts(jointList,axis)}</select>
      ${visualPicker()}${axis<18?'':btn('neutral','初期値','on')}${axis===20?btn('switchHand','持ち替え','violet'):''}${btn('closeJoint','完了','accent')}</div>
      ${axis<18?jointTools():''}
      ${angleMeters(angles)}
      ${axis===21?'<div class="row">'+btn('floor:back','仰向け','grow')+btn('floor:crawl','四つん這い','grow')+btn('ground','接地 ON','grow on')+'</div>':''}
      ${axis===18?'<div class="row"><select aria-label="ジャンプの長さ" id="jumpDuration" class="grow">'+opts({'0.2':'一瞬 0.2秒','0.35':'短め 0.35秒','0.5':'標準 0.5秒','0.8':'長め 0.8秒','1':'ゆっくり 1秒'},jumpDuration)+'</select>'+btn('jumpHeight','ジャンプ','accent grow')+'</div><div class="row">'+btn('adjustHeight:-1','−1 cm','grow')+btn('adjustHeight:1','＋1 cm','grow')+btn('zeroHeight','0 cm')+btn('deleteHeight','点削除')+'</div>':''}
      ${axis===19?'<div class="chips">'+['開く','指差し','握る','軽く指す'].map((n,i)=>btn('hand:'+i,n)).join('')+'</div>':''}
      ${axis===20?'<div class="chips">'+btn('autoMic','自動補正')+btn('flipMic','上下反転')+btn('clearMicKey','角度の点を削除')+'</div>':''}
      </div><details class="otherEdit"${$('#panel .otherEdit')?.open?' open':''}><summary>その他の編集</summary>
      <div class="chips">${btn('remove','点を削除')}${btn('mirror','左右反転')}${btn('copy','コピー')}${btn('paste','貼る','',clipBoard?'':'disabled')}${btn('mic','機材表示',s.mic?'on':'')}</div>
      <div class="row"><small>点の間</small><select class="grow" id="curve">${opts({smooth:'なめらか',linear:'一定速度',hold:'切り替え'},c.curve||'smooth')}</select>${btn('restore','選択関節の編集を消す')}</div>
      <div class="chips">${btn('compose','ポーズ × ステップ')}${btn('trial','町の自分で試す')}${btn('test','ビーチで試す')}</div></details>
      <div class="arrangement">
      ${railUI()}
      <div class="row blockActions">${btn('stage','立ち位置・向き'+(route().length?' '+route().length:''),'stageBtn')}${btn('list','配置一覧')}${btn('unplace','削除','danger')}</div>
      <div class="row">${btn('snap','最寄りの拍へ','grow')}${btn('jumpHook','サビへ','grow')}${btn('lines','表示設定','grow')}</div></div>`;
      if(inLane())$('#laneHint').parentElement.nextElementSibling.insertAdjacentHTML('beforeend',btn('laneLoad','辞書'));
      quickTools();extras();
      if(jointOpen){
        panel.scrollTop=0;
      }
    }
    mountBoard();prepareSong();refreshPlay();rig.setIK(ik);pins();timeline();draw();
  }
  const handImages=new Map();
  const holdIds=effective;
  function endHold(c,ids,at,remove=false){
    let changed=0;
    for(const j of ids){
      const h=activeHold(c,j,at);
      if(!h)continue;
      if(remove||h.at===at)c.holds[j]=c.holds[j].filter(v=>v!==h);
      else h.end=at;
      changed++;
    }
    return changed;
  }
  function saveHold(range){
    const a=range?lo:t,b=range?rangeEnd():hi;
    if(range&&!(hi!=null||lo>0))throw Error('先に始点・終点を指定してください');
    if(b!=null&&b<=a)throw Error('終点より前で持続を開始してください');
    if(!holdIds().length)throw Error('持続する部位を選んでください');
    const p=normalized();
    change(()=>{
      for(const j of holdIds()){
        hold(edits(),j,a,portion(p,j),b);
        edits().holds[j].find(k=>k.at===a).explicit=true;
      }
      selecting=false;
    });
    message(scopeLabel()+'を'+(b!=null&&b>a?secs(songTime(b))+'まで':'動きの最後まで')+'維持');
  }
  function togglePin(j){
    scope.ids=scope.ids.includes(j)?scope.ids.filter(k=>k!==j):[...scope.ids,j];
    refreshPins();
  }
  function refreshPins(){
    $('#scopeBtn').textContent=scopeLabel();
    for(const el of root.querySelectorAll('[data-joint]'))
      el.classList.toggle('on',scope.ids.includes(+el.dataset.joint));
    pins();
  }
  function extras(){
    const host=$('#editExtras');
    host.innerHTML=selecting?'<div class="row">'+btn('holdNow','選択した点でポーズを打つ','accent grow')+btn('pickPins','完了')+'</div>':'';
    if(selecting){
      host.insertAdjacentHTML('beforeend','<div class="jointChoices">'+joints.map((n,i)=>'<button data-joint="'+i+'" class="'+(scope.ids.includes(i)?'on':'')+'">'+n+'</button>').join('')+'</div>');
      host.querySelector('.jointChoices').onclick=e=>{if(e.target.dataset.joint)togglePin(+e.target.dataset.joint);};
    }
  }
  function holdTools(){
    sheet('適用する部位',`<div class="row">${btn('pickPins','関節を複数選択','grow')}${btn('mirrorPair','腕ミラー連動',mirrorArms?'on':'')}</div>
      <div id="holdParts"></div><h4 id="holdLabel"></h4>
      <div class="row">${btn('holdNow','ここから持続','accent grow')}${btn('holdSpan','区間固定','grow')}</div>
      <div class="row">${btn('holdEnd','ここで元の動きへ','grow')}${btn('holdClear','持続を解除','danger grow')}</div>
      <p>選んだ部位だけ、次のポーズまで滑らかにつなぎます。最後の姿勢は終点まで続きます。</p>`);
    const update=()=>{refreshPins();$('#holdLabel').textContent=scopeLabel()+' ・ 持続中 '+holdIds().filter(i=>activeHold(current(),i,t)).length+'点';};
    bodyPicker($('#holdParts'),scope,update);update();
    $('#holdParts').addEventListener('click',e=>{if(e.target.closest('[data-done]'))hide();});
  }
  function equipmentTools(){
    const c=current(),mode=equipmentAt(c,t);
    sheet('マイク・イヤモニ',`<p>現在：${equipmentNames[mode]} ・ ${secs(t)}</p><label>種類 <select id="equipmentMode">${opts(equipmentNames,mode)}</select></label><div class="row">${btn('equipmentAll','曲全体','accent grow')}${btn('equipmentFrom','この時刻から','grow')}</div><p>曲全体は途中の切り替えも消去します。この時刻からは次の指定まで有効です。</p>${(c.equipmentKeys||[]).map(k=>`<div class="row"><span class="grow">${secs(k.at)} ${equipmentNames[k.mode]}</span>${btn('equipmentDelete:'+k.at,'削除','danger')}</div>`).join('')}`);
  }
  function micTools(){
    if(equipmentAt(current(),t)!=='hand')return equipmentTools();
    stopDetail?.();stop();rig.pins(false);
    const box=$('#detail'),p=sample(),left=hands(p[79]).swap;
    let length=.3;
    box.hidden=false;box.scrollTop=0;$('#panel').scrollTop=0;
    box.innerHTML=`<div class="row"><strong class="grow">${left?'左':'右'}手から持ち替え</strong><button id="micCancel">閉じる</button></div>
      <div class="extraChips">${[0,.3,.5,.8].map((x,i)=>'<button data-length="'+x+'">'+['瞬時','速い 0.3','通常 0.5','ゆっくり 0.8'][i]+'</button>').join('')}</div>
      <div class="row"><input aria-label="持ち替え時間" id="passLength" type="number" step=".05" min="0" max="10" value="0.3">秒<button class="accent grow" id="switchMic">${left?'右':'左'}手へ</button><button id="doubleMic">両手持ち</button></div>
      <div class="row"><button id="releaseMic">ここで元の腕へ</button><button id="deletePass">持ち替え削除</button></div><small id="micInfo"></small>`;
    stopDetail=()=>{box.oninput=null;box.onclick=null;box.replaceChildren();box.hidden=true;stopDetail=null;pins();draw();};
    function timing(){
      length=$('#passLength').valueAsNumber;
      for(const b of box.querySelectorAll('[data-length]'))b.classList.toggle('on',length===+b.dataset.length);
    }
    box.oninput=timing;
    box.onclick=e=>{
      const el=e.target.closest('button');if(!el)return;
      if(el.dataset.length){$('#passLength').value=el.dataset.length;timing();return;}
      const k=el.id;
      if(k==='micCancel')return stopDetail();
      const pass=k==='switchMic'||k==='doubleMic',c=edits();
      if(pass&&(!Number.isFinite(length)||length<0||length>10||length>rangeEnd()-t+.0001)){
        $('#micInfo').textContent='残り '+secs(Math.max(0,rangeEnd()-t))+' 以内で指定してください';return;
      }
      if(pass&&scope.lock.some(i=>[6,7,8,9,10,11].includes(i))){
        $('#micInfo').textContent='両腕の固定を解除してください';return;
      }
      stopDetail();
      change(()=>{
        s.mic=true;
        if(k==='releaseMic'||k==='deletePass'){
          const old=latest(c.passes,t);if(!old)return;
          if(k==='releaseMic'&&old.at<t)old.end=t;else c.passes=c.passes.filter(v=>v!==old);
          return;
        }
        if(pass){
          passAt(c,t,length,k==='doubleMic',p,anim.danceMix);
          if(hi!=null&&hi>t)latest(c.passes,t).end=hi;
        }
      });
      if(pass&&length)play().catch(error);
    };
    timing();
  }
  function openJoint(j){
    axis=j;jointOpen=true;
    if(axis===20&&equipmentAt(current(),t)!=='hand'){axis=11;return equipmentTools();}
    if(axis===20)s.mic=true;
    if(axis<18||axis===20)rig.select(axis);
    render();$('#panel').scrollTop=0;
  }
  function closeJoint(){
    if(!jointOpen)return;
    jointOpen=false;rig.select(-1);render();$('#panel').scrollTop=0;
  }
  function quickTools(){
    const strip=$('#quick');
    strip.innerHTML='<button data-quick="r">右手</button><button data-quick="l">左手</button><button data-quick="neck">首・頭</button><button id="scopeBtn" data-a="holdTools">'+scopeLabel()+'</button>'+btn('equipment','マイク設定')+btn('micJoint','角度',axis===20?'on':'');
    strip.insertAdjacentHTML('beforeend',btn('jointList','関節'));
    for(const b of strip.querySelectorAll('[data-quick]')){
      b.onclick=()=>{if(!busy&&!pen){stopDetail?.();detail(b.dataset.quick);}};
    }
  }
  function detail(which,settings=null){
    const neck=which==='neck',base=sample(),hand=hands(base[79]),male=spec.sex==='m';
    if(settings)hand[which]=+settings.button.value;
    const held=s.mic&&equipmentAt(current(),t)==='hand'&&(hand.swap?'l':'r')===which;

    if(scope.lock.includes(neck?4:which==='l'?19:20)){message('この部位は固定中です');return;}
    const before=t,wasPlaying=playing;
    const syncDetail=wasPlaying&&audible&&media&&binding();
    stop();rig.pins(false);if($('#scopeBox'))$('#scopeBox').hidden=true;
    if(syncDetail){media.currentTime=songTime(before);media.play().catch(()=>message('再生を押して再開してください'));}
    const box=$('#detail'),lens=document.createElement('canvas');
    lens.width=lens.height=240;lens.id='lens';$('#view').append(lens);
    const angles=[['正面',0,0,0],['左に傾ける',0,0,-15],['右に傾ける',0,0,15],['深く左',0,0,-29],['深く右',0,0,29],['あごを引く',0,13,0],['上向き',0,-21,0],['左向き',46,0,0],['右向き',-46,0,0],['うなずき',0,16,0],['左右に振る',30,0,0]];
    const items=neck?angles.map((a,i)=>i):held?[19,20,18]:[19,20,...Array.from({length:14},(_,i)=>i+4),0,1,2,3];
    let selected=neck?-1:items.indexOf(hand[which]),patches,custom=false,raf,thumbJob;
    const title=i=>neck?angles[i][0]:labels[i];
    box.hidden=false;box.scrollTop=0;$('#panel').scrollTop=0;
    box.className=neck?'neckChoices':'handChoices';
    box.innerHTML='<div class="row"><strong class="grow" id="value"></strong><button id="backQuick">取消</button><button id="okQuick" class="accent">決定</button></div>'+
      '<div id="picks">'+items.map(i=>'<button aria-label="'+title(i)+'" data-choice="'+i+'">'+(neck?'':'<canvas width="96" height="96"></canvas>')+'<span>'+title(i)+'</span></button>').join('')+'</div>'+
      (neck?'<div id="neckTools"><div id="pad"><i></i></div><div class="grow"><small>中央で正面・外周で傾ける</small><span class="anglePad"><input aria-label="首の傾き" id="tilt" type="range" min="-40" max="40" value="0"></span><output id="deg"></output></div></div>':'');
    const rail=$('#picks'),tiles=[...rail.children];
    if(held){
      const swap=document.createElement('button');swap.textContent='持ち替え';
      swap.onclick=()=>{stopDetail(false);micTools();};
      rail.classList.add('gripChoices');rail.after(swap);
    }
    if(neck&&easy){
      const arrows=['正面','↶','↷','↶↶','↷↷','↓','↑','←','→'];
      tiles.slice(0,9).forEach((b,i)=>{b.title=angles[i][0];b.querySelector('span').textContent=arrows[i];});
      const motions=document.createElement('div');motions.className='neckMotions';
      for(const i of [9,10]){
        const b=tiles[i];b.textContent=title(i);
        b.onclick=()=>choose(i);motions.append(b);
      }
      $('#neckTools .grow').append(motions);
      $('#neckTools').append(rail);
    }
    const previewAt=performance.now();let rot=[0,0,0];
    function paint(a=rot){
      let local=before;
      if(wasPlaying){
        if(syncDetail){
          if(media.currentTime>=songTime(rangeEnd())||media.ended){media.currentTime=songTime(lo);if(media.paused)media.play().catch(()=>{});}
          local=clamp(toClip(syncDetail,media.currentTime),lo,rangeEnd());
        }else local=lo+((before-lo+(performance.now()-previewAt)*.001*speed())%(rangeEnd()-lo||1));
      }
      const p=wasPlaying?anim.sample(current(),local):base.slice();
      if(!wasPlaying&&base.mic)p.mic=base.mic;
      if(neck){
        for(const j of [4,5]){
          const q=easy&&dynamic()?new api.T.Quaternion().fromArray(base,j*4).multiply(
            new api.T.Quaternion().setFromEuler(new api.T.Euler(a[1]*Math.PI/180*(j===4?.57:.43),a[0]*Math.PI/180*(j===4?.57:.43),0,'YXZ'))).toArray():rig.neck(j,a,male);
          p.splice(j*4,4,...q);
        }
        patches={4:portion(p,4),5:portion(p,5)};
      }else{
        hand[which]=items[selected];p[79]=encode(hand);patches={19:[p[79]]};
      }
      rig.apply(Object.assign(p,{equipment:equipmentAt(current(),local)}),s.mic,male,true);rig.closeup(lens,which);
    }
    const dynamic=()=>neck&&!custom&&selected>=9;
    function choose(i){
      cancelAnimationFrame(raf);custom=false;selected=clamp(i,0,items.length-1);
      tiles.forEach((b,j)=>b.classList.toggle('on',j===selected));
      $('#okQuick').disabled=false;
      $('#value').textContent=(neck?'首':which==='r'?'右手':'左手')+' ・ '+title(items[selected]);
      if(neck){rot=angles[selected].slice(1);syncPad();}
      paint();
      if(dynamic()||wasPlaying){
        const begin=performance.now();
        const loop=now=>{const u=(now-begin)/1000;paint(dynamic()?wave(u):rot);raf=requestAnimationFrame(loop);};
        raf=requestAnimationFrame(loop);
      }
    }
    function wave(u){return selected===9?[0,(easy?11:9)-11*Math.cos(2*Math.PI*u),0]:[31*Math.sin(2*Math.PI*u),0,0];}
    function syncPad(){
      $('#tilt').value=rot[2];
      $('#pad i').style.transform='translate('+rot[0]*.58+'px,'+rot[1]*.9+'px)';
      $('#deg').textContent='横 '+rot[0]+'°　縦 '+rot[1]+'°　傾き '+rot[2]+'°';
    }
    function adjust(){
      $('#okQuick').disabled=false;if(!wasPlaying)cancelAnimationFrame(raf);custom=true;syncPad();paint();$('#value').textContent='首 ・ 手動';
      tiles.forEach(b=>b.classList.remove('on'));
    }
    function accept(){
      if(!box.isConnected||box.hidden||!stopDetail||!patches)return;
      const moving=dynamic();
      stopDetail(false);
      if(settings){
        settings.button.value=hand[which];
        rig.handTile(settings.button.querySelector('canvas'),which,hand[which]);
        return;
      }
      if(easy&&moving){
        const length=Math.min(1,current().duration-t);
        if(length<.1)return message('動きを入れる時間が足りません');
        const kind=selected===9?28:29;
        return change(()=>{
          routine().isolations.push({at:t,length:ms(length),kind,name:isolations[kind],ids:[4,5],amp:1,count:1});
          routine().isolations.sort(byTime);
        });
      }
      if(easy&&!neck){
        confirmPose();
        const p=base.slice();p[79]=encode(hand);
        const shape={type:'pose',shapeSide:which,name:labels[hand[which]],p,ids:[which==='l'?19:20],
          at:t,length:ms(Math.min(1,current().duration-t)),isolation:true,strength:1,enter:0,leave:0};
        if(!shape.length)return message('曲の終わりより前を選んでください');
        return change(()=>{bands.fingers(shape);easy.focusLast=true;});
      }
      if(easy){
        confirmPose();begin();patch(patches,neck?[]:[which==='l'?19:20]);commit();
        return;
      }
      change(()=>{
        if(!moving)patch(patches,[which==="l"?19:20]);
        else{
          const endTime=Math.min(hi>t?hi:current().duration,t+1);
          if(endTime-t<.1)throw Error('動きを入れる時間が足りません');
          endHold(edits(),[4,5].filter(j=>!scope.lock.includes(j)),t);
          for(let k=0;k<=8;k++)for(const j of [4,5])if(!scope.lock.includes(j))
            addKey(edits(),j,t+(endTime-t)*k/8,rig.neck(j,wave(k/8),male));
        }
      });
      if(wasPlaying)play();
    }
    stopDetail=(resume=false)=>{
      cancelAnimationFrame(raf);cancelAnimationFrame(thumbJob);lens.remove();box.replaceChildren();box.hidden=true;box.className='';
      if(settings){settings.box.remove();$('#sheet').hidden=false;}
      if(syncDetail)media?.pause();stopDetail=null;t=before;pins();draw();if(resume&&wasPlaying)play();
    };
    $('#backQuick').onclick=()=>stopDetail(true);$('#okQuick').onclick=()=>run(accept);
    // Dragging only previews. The same explicit buttons finish both hand and head edits.
    function previewTile(e){
      const tile=root.elementFromPoint(e.clientX,e.clientY)?.closest('[data-choice]');
      const i=tiles.indexOf(tile);
      if(i>=0&&i!==selected)choose(i);
    }
    rail.onpointerdown=e=>{
      if(e.button!==0||!e.target.closest('[data-choice]'))return;
      rail.setPointerCapture(e.pointerId);previewTile(e);
    };
    rail.onpointermove=e=>{if(rail.hasPointerCapture(e.pointerId))previewTile(e);};
    rail.onclick=e=>{
      const i=tiles.indexOf(e.target.closest('button'));
      if(!e.detail&&i>=0)choose(i);
    };
    if(neck){
      const pad=$('#pad');
      let ring=false;
      const padMove=e=>{
        if(!pad.hasPointerCapture(e.pointerId))return;
        const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
        if(ring)rot[2]=Math.round(clamp(Math.atan2(x,-y)*180/Math.PI,-40,40));
        else if(Math.hypot(x,y)<5)rot=[0,0,0];
        else{rot[0]=Math.round(clamp(x*1.65,-55,55));rot[1]=Math.round(clamp(y,-32,32));}
        adjust();
      };
      pad.onpointerdown=e=>{const r=pad.getBoundingClientRect();ring=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)>r.width*.39;pad.setPointerCapture(e.pointerId);padMove(e);};
      pad.onpointermove=padMove;$('#tilt').oninput=e=>{rot[2]=+e.target.value;adjust();};
    }
    const initial=Math.max(0,selected);
    $('#value').textContent=neck?'首・頭':which==='r'?'右手':'左手';
    $('#okQuick').disabled=true;
    if(selected>=0)tiles[selected].classList.add('on');
    selected=-1;
    rig.closeup(lens,which);
    if(!neck){
      let i=0;
      const next=()=>{
        const j=(initial+i)%tiles.length;
        const tile=tiles[j].querySelector('canvas'),key=s.actor+':'+which+':'+held+':'+items[j];
        if(handImages.has(key))tile.getContext('2d').drawImage(handImages.get(key),0,0);
        else{
          rig.handTile(tile,which,items[j]);
          if(handImages.size>=72)handImages.delete(handImages.keys().next().value);
          const image=document.createElement('canvas');image.width=image.height=96;
          image.getContext('2d').drawImage(tile,0,0);handImages.set(key,image);
        }
        i++;
        if(i<tiles.length)thumbJob=requestAnimationFrame(next);
      };
      thumbJob=requestAnimationFrame(next);
    }
  }
  function setMic(value){
    s.mic=true;
    event(edits().micKeys??=[],{at:t,value,end:hi>t?hi:null});
    timeline();draw();
  }
  function begin(){
    if(pen)return;
    t=round(t);
    const native=anim.sample({...current(),route:undefined,...(easy?{}:{heightKeys:undefined})},t);
    const start=anim.relative(native.slice());
    // The slider must start at the leg angles actually visible on screen.
    const jumpStart=axis>=12&&axis<=17&&jumpAt(current(),t)?sample():null;
    if(native.mic)start.mic=native.mic;
    pen={prev:stamp(),start,native,jumpStart,body:easy?storedBody():null};
  }
  const moveAtSafe=()=>easy&&moveAt()?.jump;
  function patch(values,fingers=[19,20]){
    const unlocked=Object.fromEntries(Object.entries(values).filter(([j])=>!scope.lock.includes(+j)));
    if(!easy&&setJumpLegs(current(),t,unlocked)){
      if(!viewport)focusJump();else revealPoint(t);
      if(pen)pen.jumpLeg=true;
      timeline();draw();return;
    }
    const base=pen?(pen.body||pen.start).slice():normalized(false);
    if(pen?.start.mic)base.mic=pen.start.mic.slice();
    let changed=false;
    if(mirrorArms&&pen){
      const ids=Object.keys(values).map(Number).filter(i=>i>=6&&i<=11);
      if(ids.length){
        const temp=pen.start.slice();
        for(const j of ids)temp.splice(j*4,4,...values[j]);
        rig.apply(Object.assign(temp,{equipment:equipmentAt(current(),t)}),s.mic,spec.sex==='m',true);
        const reflected=rig.mirror(temp);
        for(const j of ids){
          const other=j<9?j+3:j-3;
          if(!ids.includes(other))values[other]=portion(reflected,other);
        }
      }
    }
    for(const [j,v] of Object.entries(values)){
      const n=Number(j);
      if(n!==19&&scope.lock.includes(n))continue;
      if(n===19&&scope.lock.some(i=>i>=19)){
        const before=hands(sample()[79]),after=hands(v[0]);
        if(scope.lock.includes(19))after.l=before.l;
        if(scope.lock.includes(20))after.r=before.r;
        after.swap=before.swap;v[0]=encode(after);
      }
      if(n===19&&fingers.every(id=>scope.lock.includes(id)))continue;
      base.splice(n===19?79:n*4,v.length,...v);
      changed=true;
    }
    if(changed){
      const foot=[14,17].find(id=>values[id]&&Object.keys(values).length===1);
      if(foot&&!moveAtSafe()&&groundAt()!=='off'&&!scope.lock.some(i=>i>=foot-2&&i<=foot)){
        const local=pen?.native||anim.sample({...current(),route:undefined,heightKeys:undefined},t);
        const corrected=rig.profile().pivot(local,foot,values[foot]);
        for(let k=(foot-2)*4;k<(foot+1)*4;k++)base[k]=corrected[k];
      }
      const ids=all.filter(id=>!scope.lock.includes(id));
      const changedIds=Object.keys(values).flatMap(j=>+j===19?fingers:[+j]);
      const upperOnly=changedIds.every(j=>j>0&&j<12||j>=19);
      if(easy&&pen&&(!routine().blank||regionAt())&&(!nowKey()?.key||regionAt())&&axis<18){
        const r=routine(),regions=r.regions??=[];
        let v=pen.correction;
        if(!v){
          const last=regions.at(-1);
          const same=last?.manual&&last.at===t&&last.mode==='delta'&&!last.mirror&&!last.overrides&&last.strength===1;
          if(same)v=last;
          else{
            const length=ms(nextCue(t)-t);
            v={name:joints[axis]||'部分調整',type:'pose',manual:true,at:t,length,
              strength:1,enter:0,leave:Math.min(.08,length*.25),style:'soft',mode:'delta',reference:pen.start.slice(),ids:[]};
            regions.push(v);
          }
          pen.correction=v;
        }
        if(v.p){
          const merged=v.p.slice();
          for(const j of changedIds){
            if(j<18)merged.splice(4*j,4,...base.slice(4*j,4*j+4));
            else if(j===18)merged.splice(72,7,...base.slice(72,79));
            else merged[79]=base[79];
          }
          v.p=merged;
        }else v.p=base;
        v.isolation=true;v.ids=[...new Set([...v.ids,...changedIds])];
        timeline();draw();return;
      }
      if(easy){
        const prev=nowKey()?.key?.ids;
        const active=prev&&jointOpen?[...new Set([...prev,...changedIds])]:null;
        // A new upper-body edit must not introduce floor fitting on an untouched pose.
        const ground=!prev&&upperOnly&&pen&&!moveAt()?(pen.native.ground||'off'):null;
        authorPose(base,null,null,ground,active,true);
      }else applyBody(t,{pose:base,ids,limit:hi,ground:groundAt()||(upperOnly?'off':'contact')});
    }
    timeline();draw();
  }
  function commit(){
    if(!pen)return;
    const {jumpLeg}=pen;
    if(easy)easy.pending??=pen.prev;else remember(pen.prev);
    pen=null;
    if(easy&&nowKey()?.key)nowKey().key.thumb=rig.snapshot(true);
    const key=layerRows().pose?.find(p=>p.point&&p.at===t);
    if(!jumpLeg&&!heightMode()&&key&&Array.isArray(pointPose(key)))key.item.thumb=rig.snapshot(true);
    render();store();
  }
  function putPose(p){
    if(!effective().length)throw Error('適用する部位を選んでください');
    const ids=effective(),q=combine(normalized(false),p,ids);
    patch(Object.fromEntries([...new Set(ids.map(j=>Math.min(19,j)))].map(j=>[j,portion(q,j)])),ids.filter(i=>i>=19));
  }
  function place(c,name,at,d,item,link){
    const duration=Math.min(d||c.duration,lengths[s.song]-at);
    if(duration<.033)throw Error('もう少し前の位置を選んでください');
    const p={...trim(c,0,c.duration),at,once:true,rate:c.duration/duration,length:round(duration),label:name,...refOf(item),group:link?.key,kind:link?.type};
    clearSpan(s.book.layers?.[s.song],at,round(at+duration));
    clearKeys(s.book.keys?.[s.song],at,round(at+duration));
    s.book.shows[s.song]=insert(s.book.shows[s.song],p);
  }
  let choices=[],intent,saveItem,numberAction;
  function picker(what){
    choices=[];intent=what;
    const entry=(name,type,fn,item)=>btn('pick:'+choices.push({name,fn,item}),esc(name)+'<small>'+esc(type)+'</small>');
    const groups=[];
    const group=(title,list)=>list.length?`<h4 id="group${groups.push(title)}">${title} ・ ${list.length}</h4><div class="list">${list.join('')}</div>`:'';
    const items=s.book.library;
    const status=statuses();
    let html=group('辞書',items.map(i=>entry(i.name,status('lib:'+i.id)+' ・ '+i.type+' ・ '+secs(i.clip.duration)+' ／ '+useText(i),()=>copy(i.clip),i)));
    if(s.recovered?.length)html+=group('以前の下書き',s.recovered.map(i=>entry(i.name,i.type,()=>copy(i.clip))));
    {
      html+=group('日常',Object.entries(daily).map(([k,name])=>entry(name,secs(anim.motions.dur[k]),()=>empty(k,Math.max(.1,anim.motions.dur[k])))));
      html+=group('ライブの初期振付',dances.slice(24).map((n,i)=>entry(n,counts(i+24),()=>empty('d:'+(i+24),round(480/176)))));
      html+=group('旧振付',dances.slice(0,24).map((n,i)=>entry(n,'従来の8拍',()=>empty('d:'+i,round(480/176)))));
    }
    const jump=groups.length>1?'<div class="row jump">'+groups.map((n,i)=>btn('group:'+(i+1),n.startsWith('ライブ')?'ライブ':n,'grow')).join('')+'</div>':'';
    sheet({laneLoad:'選んだ部位に適用',place:'動きの辞書',addAt:'前に挿入',addAfter:'後ろに挿入'}[what],btn('checkPublic','辞書の公開状況 ・ 1件ずつ公開','full on')+jump+(html||'<p>「辞書登録」で追加できます。</p>')+(items.length?btn('manage','使用場所の確認・削除','full'):''));
  }
  function useItem(c,name,item,partial=false){
    const type=item?.type;
    const ids=partial?laneMask():effective();
    const at=lo||hi!=null?lo:t;
    if(type==='ポーズ'&&!partial){
      t=hi==null?t:lo;
      const p=anim.relative(anim.sample(c,0));
      if(c.ground)applyBody(t,{pose:p,label:name,ground:c.ground,ids:effective(),limit:hi});
      else putPose(p);
      return;
    }
    const step=partial?isStep():type==='ステップ';
    const upper=!partial&&type==='上半身モーション';
    if(step||upper||partial||ids.length!==all.length){
      const k=partial?rowKey():step?'step':upper?'pose':'選択部位';
      const mask=ids.filter(i=>step?stepParts(c.step).includes(i):upper?!lower.includes(i):true);
      if(!mask.length)throw Error('適用する部位を選んでください');
      if(partial&&type==='ポーズ'&&linkPose()){
        const [a,b]=span();
        return addLayer({...empty('combo',b-a),sequence:[anim.relative(anim.sample(c,0))],step:-1,titles:[name]},name,a,b,mask);
      }
      const plan=step?stepPlan(c):stepWindow(c,at,hi??current().duration,false,hi!=null);
      const rows=written();
      clearKeys(s.book.keys?.[s.song],at,finish(plan),mask);
      rows[k]=replaceSpan(rows[k],at,finish(plan),{...plan,order:nextOrder(rows),item:c,label:name,ids:mask,in:0,...refOf(item)});
      repeatStep=false;
    }else{
      const duration=hi!=null?hi-at:Math.min(c.duration,current().duration-at);
      place(c,name,at,duration,item);
    }
    t=at;zoom=true;
  }
  function pick(i){
    const {fn,name,item}=choices[i-1];
    useItem(fn(),name,item,intent==='laneLoad');
  }
  function counts(dance){
    return Object.keys(songs).map(k=>songs[k]+' '+slots(anim.bars,k,dance).length).join(' ／ ');
  }
  function useText(item){
    const list=uses(s.book,item);
    for(const song in songs)for(const p of allEntries(s.book.layers?.[song]))
      if(p.ref===item.id)list.push({...p,song,old:p.version!==item.version});
    if(!list.length)return 'ライブ未配置';
    const entries=Object.keys(songs).map(k=>{
      const n=list.filter(p=>p.song===k&&!p.old).length;
      return n?songs[k]+' '+n+'か所':'';
    }).filter(Boolean);
    if(list.some(p=>p.version==='live'))entries.push('ライブで編集済み');
    if(list.some(p=>p.old&&p.version!=='live'))entries.push('旧版の配置あり');
    return entries.join('・');
  }
  function updateStatus(){
    const shows=JSON.stringify([s.book.shows,s.book.routes,s.book.layers,s.book.keys]);
    if(lastShows!==shows){previewOnClose=true;lastShows=shows;}
    const sync=$('#sync'),unsent=!confirmed||!equalPublic(liveData(served),liveData(s.book));
    sync.textContent=stateText('live')||(unsent?'ライブに差分':'ライブ一致');
    sync.classList.toggle('pending',unsent);
    lastContext='';
  }
  function context(){
    const part=active(),ph=phrase(),upper=layerRows().pose?.find(p=>contains(p,t)),step=layerRows().step?.find(p=>contains(p,t));
    const name=[upper?.label,step?.label].filter(Boolean).join(' ＋ ')||part?.label||dances[ph[1]];
    const tag=name+'@'+part?.at;
    if(lastContext===tag)return;
    lastContext=tag;
    $('#sourceName').textContent=name;
    $('#where').textContent=part?interval(part):upper||step?'部分編集':'初期振付';
  }
  function placementRow(p,i){
    const item=s.book.library.find(x=>x.id===p.ref);
    const desc=p.preset!=null?'一括変更'+(p.label===dances[p.preset]?'':' ／ '+dances[p.preset]):'個別配置';
    const old=p.version==='live'?' ・ ライブで編集':item&&p.version!==item.version?' ・ 旧版':p.ref&&!item?' ・ 保存元削除済み':!p.ref?' ・ 直接配置':'';
    return `<div class="entry row"><button data-a="jump:${i}" class="grow location">${esc(p.label)}<small>${interval(p)}　${desc+old}</small></button>${btn('drop:'+i,'外す','danger')}</div>`;
  }
  function placementList(){
    const parts=current().parts;
    const partial=Object.entries(layerRows()).flatMap(([k,row])=>row.map(p=>btn('rowJump:'+k+':'+p.at,esc(laneNames[k]||k)+' ・ '+esc(p.label)+'　'+interval(p),'full location')));
    for(const at of times(current()))partial.push(btn('rowJump:all:'+at,'関節・マイク　'+secs(at),'full location'));
    sheet(songs[s.song]+'の配置一覧',`<div class="row">${Object.entries(songs).map(([k,n])=>btn('songList:'+k,n+' '+(s.book.shows[k].length+allEntries(s.book.layers?.[k]).length),'grow '+(s.song===k?'on':''))).join('')}</div>
      <p>名前を押すとその位置へ移動します。「外す」で元の振付に戻ります。</p>`+
      (parts.length?parts.map(placementRow).join(''):partial.length?'':'<p>全区間が初期振付です。</p>')+partial.join(''));
  }
  function summary(){
    return Object.entries(songs).map(([k,n])=>{
      const parts=s.book.shows[k],points=times(songClip(k)).length;
      return `<details><summary>${n} ・ 全身 ${parts.length}区間 ／ 関節など ${points}点</summary>${parts.map(p=>`<p>${interval(p)}　${esc(p.label)}</p>`).join('')||'<p>全身ブロックの差し替えなし</p>'}</details>`;
    }).join('');
  }
  function whereUsed(item){
    const list=uses(s.book,item);
    for(const song in songs)for(const p of allEntries(s.book.layers?.[song]))
      if(p.ref===item.id)list.push({...p,song,old:p.version!==item.version});
    return list.length?list.map(p=>btn('locate:'+p.song+':'+p.at,
      songs[p.song]+'　'+interval(p)+'　'+(p.version==='live'?'ライブで編集':p.old?'旧版':p.preset!=null?'一括変更':'個別配置'),'full location')).join(''):'<p>ライブへの配置はありません。</p>';
  }
  function save(range=false){
    const segment=(inLane()&&!laneAt()?.point&&laneAt())||atTime(lineup(),t);
    const a=lo||hi!=null?lo:segment.at,b=lo||hi!=null?rangeEnd():end(segment);
    const type=range||hi!=null||lo?'動き':'ポーズ';
    saveItem={a,b};
    const types={ポーズ:'今の姿勢',ステップ:'下半身 ・ ステップ',上半身モーション:'上半身モーション',動き:'全身の動き',ルーチン:'ルーチン'};
    sheet('辞書に登録',`<div class="row"><select id="type" aria-label="登録する種類" class="grow">${opts(types,type)}</select></div>
      <input aria-label="名前" id="name" placeholder="名前" maxlength="64" value=""><p id="options"></p>${btn('register','登録する','accent full')}`);
    saveOptions();
  }
  function saveOptions(){
    const type=$('#type').value,{a,b}=saveItem;
    $('#options').textContent=(type==='ポーズ'?secs(t)+' の姿勢':rangeLabel(a,b)+' の動き')+' ・ 全キャラ共通';
    $('#name').placeholder=type+' '+secs(type==='ポーズ'?t:a);
  }
  function register(){
    const name=$('#name').value.trim()||$('#name').placeholder,type=$('#type').value;
    const prev=s.book.library.find(i=>i.name===name&&i.type===type);
    if(prev&&!confirm('辞書の「'+name+'」を上書きしますか？'))return;
    const clip=type==='ポーズ'?poseOf(normalized()):anim.capture(current(),saveItem.a,saveItem.b);
    const item={id:prev?.id||id(),name,type,clip,version:id()};
    if(type==='ポーズ'){item.image=rig.snapshot();if(groundAt())clip.ground=groundAt();}
    change(()=>{
      if(prev)s.book.library[s.book.library.indexOf(prev)]=item;
      else s.book.library.unshift(item);
    });
    message('辞書に「'+name+'」を登録しました');
  }
  function seconds(title,value,min,max,fn){
    numberAction=fn;
    sheet(title,`<div class="row"><input type="number" id="number" inputmode="decimal" step="0.001" min="${min}" max="${max}" value="${round(value)}">秒${btn('number','決定','accent')}</div>`);
  }
  async function bake(){
    const needsFloor=Object.values(s.book.keys||{}).some(v=>v.routine)||Object.values(s.book.layers||{}).some(layer=>layer.pose?.some(p=>p.ground&&p.ground!=='off'));
    const profile=needsFloor?await rig.reference(cast[idol]):null;
    const e=engine(api,preview);e.setMotions(anim.motions);e.cast(hips,'w',profile);return e.bake(s.book.shows,s.book.routes,s.book.layers,s.book.keys);
  }
  // The device draft, GitHub's accepted version and the deployed page are distinct.
  let served,confirmed=false,waiting=null,checkedAt='',shareRows=[],shareSelection=null;
  function observe(book){
    if(!book?.revision||!Array.isArray(book.library)||!book.shows)throw Error('公開版を確認できませんでした');
    served=copy(book);confirmed=true;
    checkedAt=new Date().toLocaleTimeString('ja-JP');
    if(waiting&&!waiting.prior.includes(book.revision))waiting=null;
  }
  async function inspectPublic(){
    const controller=new AbortController(),cancel=()=>controller.abort();
    const timeout=setTimeout(cancel,12000);
    api.signal.addEventListener('abort',cancel,{once:true});
    try{
      const u=asset('book.json');
      if(u.hostname==='chunk-lab.github.io')u.pathname='/lab-preview/town/g/town3d/studio/book.json';
      u.searchParams.set('check',Date.now());
      const response=await fetch(u,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('読込失敗');
      observe(await response.json());
    }catch{confirmed=false;}finally{clearTimeout(timeout);api.signal.removeEventListener('abort',cancel);}
  }
  const stateText=key=>!confirmed?'公開状況未確認':waiting?.keys.includes(key)?'配信待ち':null;
  function statuses(){
    const local=entriesOf(s.book),remote=entriesOf(served);
    return key=>stateText(key)||(local.has(key)||remote.has(key)?stateOf(local.get(key),remote.get(key)):'標準');
  }
  function danceState(o){
    if(o.type!=='dance')return '保存ファイルは端末のみ';
    return stateText('live')||(equalPublic(o.data,songData(served,o.song))?'全体公開版と一致':'全体公開版と異なる');
  }
  function publicationList(){
    shareSelection=null;
    const local=entriesOf(s.book),remote=entriesOf(served);
    const last=waiting?.book||served;
    const accepted=entriesOf(last),placed=liveRefs(served);
    shareRows=[...new Set([...remote.keys(),...local.keys(),...accepted.keys()])].map(key=>{
      const mine=local.get(key),online=remote.get(key),before=accepted.get(key);
      const state=stateText(key)||stateOf(mine,online);
      return {key,mine,online,before,state};
    });
    const items=shareRows.map(({mine,online,before,state,key},i)=>{
      const entry=mine||online||before;
      const changed=mine&&before&&stateOf(mine,before)!=='全体公開済み';
      const actions=!confirmed||stateText(key)?'':[
        mine&&(!before||changed)?btn('reviewItem:'+i,before?'更新':'公開','accent'):'',
        before?btn('removeItem:'+i,'公開解除','danger'):''
      ].join('');
      return '<div class="saveCard"><strong>'+esc(entry.name)+'</strong><small>'+esc(entry.type)+' ・ <b class="shareState" data-state="'+state+'">'+state+'</b></small>'+
        (confirmed&&placed.has(key)?'<small>公開ライブに配置あり ・ 辞書の公開解除後も残ります</small>':'')+
        (online&&online.name!==entry.name?'<small>公開中の名前　'+esc(online.name)+'</small>':'')+
        '<div class="workActions">'+btn('seeItem:'+i,'プレビュー')+actions+'</div></div>';
    }).join('');
    sheet('辞書の全体公開', '<div id="work" class="shareList">'+
      '<div class="workActions">'+btn('checkPublic','公開状況を再確認')+'</div>'+
      '<small role="status">'+(confirmed?'配信版を確認　'+checkedAt:'公開状況未確認。通信を確認して再確認してください。')+'</small>'+
      '<p>新規登録は端末のみ。辞書の公開・更新・解除は1件ずつ行います。配置済みの動きは別にライブに残ります。</p>'+
      (items||'<p>自作素材・辞書の編集はありません。</p>')+'</div>');
  }
  function shareCredentials(){
    return '<label>'+(api.ghToken.get()?'保存済みキーを使用。変更する場合のみ入力':'運営用のGitHubキー（今回のみ）')+
      '<input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="GitHubキー"></label><p id="sendState" role="status"></p>';
  }
  function reviewItem(row,op){
    const entry=op==='remove'?row.before:row.mine||row.online||row.before;
    const label={remove:'公開解除',update:'更新',add:'公開',preview:'プレビュー'}[op];
    const item=entry.item,edit=entry.edit;
    let scene;
    if(edit?.value)scene=demo(edit.kind,copy(edit.value));
    else if(item?.clip)scene={c:copy(item.clip),at:0,length:item.clip.duration};
    else{
      const stockRow=dictRows(edit.kind,true).find(x=>x.id===edit.id);
      if(stockRow)scene=demo(edit.kind,stockRow.original());
    }
    if(!scene)throw Error('プレビューを準備できません');
    if(entry.type==='ポーズ')scene.c.equipment='none';
    const warning=op==='remove'?'公開辞書からこの1件を外します。端末の素材、配置済みの動き、過去の履歴は消えません。':
      'この1件の名前と内容を全体公開します。端末の編集履歴は送りません。';
    const sending=op!=='preview';
    shareSelection=null;
    live(label+' ・ '+entry.name,()=>scene,
      '<strong>'+esc(entry.name)+'</strong><small>'+esc(entry.type)+' ・ '+row.state+'</small>'+
      (sending?'<p>'+warning+'</p>'+shareCredentials():'')+
      '<div class="workActions">'+btn('shareBack','戻る')+(sending?btn('sendOne','この1件を'+label,op==='remove'?'danger':'accent'):'')+'</div>',false);
    if(entry.type==='ポーズ'&&['back','pivot','crawl'].includes(edit?.value?.ground||item?.clip?.ground))rig.floorView();
    if(sending)shareSelection={key:row.key,kind:op,before:copy(row.before),after:copy(row.mine),revision:(waiting?.book||served).revision};
  }
  function accepted(res,key){
    const prev=waiting?.book||served;
    waiting={prior:[...(waiting?.prior||[]),prev.revision],keys:[...new Set([...(waiting?.keys||[]),key])],book:res.outgoing};
    if(key==='live'||s.book.revision===prev.revision){
      s.book.revision=res.revision;
      if(easy)easy.base.state.book.revision=res.revision;
    }
    published=JSON.stringify(res.outgoing);
    if(easy)easy.base.published=published;
    shareSelection=null;store();
    if(!easy)updateStatus();
  }
  async function sendOne(){
    const op=shareSelection,input=$('#token'),state=$('#sendState');
    if(!op||!input||!button('sendOne'))return;
    const token=input.value.trim()||api.ghToken.get()?.trim();
    if(!token){state.textContent='運営用のGitHubキーを入力してください。';return;}
    const progress=text=>state.textContent=text;
    try{
      const res=await publish(api,token,s.book,null,progress,op);
      accepted(res,op.key);
      publicationList();
      $('#alert').textContent='1件をGitHubに送信しました。配信後に「公開状況を再確認」を押してください。';
    }catch(e){progress(e.message);}
  }
  function publishDialog(){
    const privateNames=[];
    const online=entriesOf(waiting?.book||served),placed=liveRefs(s.book);
    for(const [key,value] of entriesOf(s.book))if(!online.has(key)&&placed.has(key))privateNames.push(value.name);
    sheet('公開内容の確認',`${btn('checkPublic','辞書の公開状況 ・ 1件ずつ公開','full on')}
    <h4>ライブの公開</h4><p>ショートとロングの振り付けを送ります。端末の辞書や保存一覧は送りません。ライブに配置した動きとその名前は含まれます。</p>
    ${privateNames.length?'<p role="alert">辞書で非公開の素材が配置されています。配置分はライブに含まれます。<br>'+privateNames.map(esc).join('、')+'</p>':''}
    <p>部分編集 ・ ショート ${allEntries(s.book.layers?.short).length+(s.book.keys?.short?.routine?.regions?.length||0)}件 ／ ロング ${allEntries(s.book.layers?.long).length+(s.book.keys?.long?.routine?.regions?.length||0)}件</p>
    <p>立ち位置 ・ ショート ${s.book.routes?.short?.length||0}点 ／ ロング ${s.book.routes?.long?.length||0}点</p>
    ${summary()}
    <p>送信先　chunk-lab/lab ・ polish</p>
    ${shareCredentials()}
    ${btn('send','ライブだけを公開','accent full')}${btn('refresh','ライブだけを公開版に戻す','quiet full')}`);
  }
  async function send(){
    const input=$('#token'),state=$('#sendState'),sendButton=button('send');
    const token=input.value.trim()||api.ghToken.get()?.trim();
    if(!token){state.textContent='運営用のGitHubキーを入力してください。';input.focus();return;}
    $('#alert').textContent='';
    sendButton.disabled=input.disabled=true;
    const progress=text=>{state.textContent=text;state.scrollIntoView({block:'nearest'});};
    try{
      progress('ライブデータを書き出しています…');
      await new Promise(resolve=>setTimeout(resolve,30));
      const data=await bake(),res=await publish(api,token,s.book,data,progress);
      input.value='';
      accepted(res,'live');api.setTake(data);hide();
      message('GitHub に送信済み ・ '+res.commit+'　公開ページの更新を待っています',7000);
    }catch(e){
      progress('公開を完了できませんでした。'+e.message);
    }finally{sendButton.disabled=input.disabled=false;}
  }
  async function action(code){
    const [cmd,n]=code.split(':'),i=Number(n),c=current();
    if(easy&&cmd!=='ezKey'&&cmd!=='visualPick'&&confirmPose())easyStatus();
    if(cmd==='close'&&easy){stop();return easyChoice('ezBack');}
    if(cmd==='close'){stopDetail?.();if(previewOnClose)api.setTake(await bake());close();return;}
    if(!ready)return;
    stopDetail?.();
    if(cmd==='sound'){
      const resume=playing;stop();audible=!audible;if(audible)prepareSong();if(media)media.muted=!audible;refreshPlay();store();if(resume)return play();return;
    }
    if(cmd==='play'){
      if(heightMode()&&!playing){
        const row=c.heightKeys,peak=row?.findIndex(k=>k.at===t&&k.arc==='down');
        if(peak>0&&row[peak-1].arc==='up')t=row[peak-1].at;
      }
      closeJoint();return play();
    }
    if(cmd==='loop'){loop=!loop;button(cmd).classList.toggle('on',loop);return;}
    if(cmd==='wide'||cmd==='concert'||cmd==='trackActor'){
      cameraMode(cmd);rig.cue(s.song,t);draw();return;
    }
    if(!stopPreview)stop();
    t=round(t);
    if(cmd==='dismiss'){hide();return;}
    if(cmd==='easy')return sheet('かんたん編集',
      '<p>この曲のコピーで試せます。「反映」するまで元の下書きは変わりません。</p>'+
      btn('ezStart:copy','今の振付で試す','accent full')+btn('ezStart:blank','白紙から試す','full')+
      '<p>白紙では曲の最初から静止した状態で始めます。</p>');
    if(cmd==='ezStart')return enterEasy(n==='blank');
    if(easy&&cmd==='help')return easyChoice('ezHelp');
    if(easy&&cmd.startsWith('ez'))return easyChoice(cmd,n);
    if(['timePoint','erasePointKey','replacePoint','refinePoint'].includes(cmd))return handlePoint(cmd);
    if(cmd==='parseBlock'||cmd==='child')return focusBlock(cmd==='child');
    if(cmd==='lines')return displaySettings();
    if(cmd==='around'){hide();return play(true);}
    if(cmd==='syncSnap'){hide();const edges=localBeats();if(edges.length)locate(snapTime(edges,t));return;}
    if(cmd==='compare'||cmd==='wave'){
      if(cmd==='compare')compare=!compare;
      else {wave=!wave;if(wave)loadWave();}
      hide();timeline();store();return;
    }
    if(cmd==='laneLoad')return picker('laneLoad');
    if(cmd.startsWith('lane'))return laneAction(cmd,n);
    if(['reset','side','back','focus'].includes(cmd)){if(wide||concert)cameraMode('trackActor');return rig.view(cmd);}
    if(cmd==='place')return picker(cmd);
    if(cmd==='undo')return history(undo,redo);
    if(cmd==='redo')return history(redo,undo);
    if(cmd==='jumpHook'){
      const hooks=api.festival.catalog.hooks[s.song].map(([i])=>anim.bars[s.song].phrases[i][0]);
      resetTime(hooks.find(x=>x>t+.02)??hooks[0]);zoom=true;render();store();return;
    }
    if((c.routine||hi==null&&!inLane()&&['quickPose','quickStep'].includes(cmd))&&['quickPose','quickStep','key','rotateBody'].includes(cmd)){
      enterEasy(false);return easyChoice(({quickPose:'ezGallery',quickStep:'ezSteps',key:'ezKey',rotateBody:'ezMore'})[cmd]);
    }
    if(cmd==='quickPose'||cmd==='quickStep'){
      if(t>=current().duration-.029&&hi==null)throw Error('少し前の時刻を選んでください');
      const k=cmd==='quickPose'?'pose':'step';
      if(lane!==k)beats=0;
      lane=k;selecting=false;jointOpen=false;zoom=true;
      pointMode=k==='pose'&&hi==null;render();return poseRoom();
    }
    if(cmd==='compose'){lane='all';render();return poseRoom(true);}
    if(cmd==='idol'){
      if(!multi)selection=[];
      selection.push({name:idols[i].name,p:heartPose(api.T,idols[i].p.slice(),idols[i].name),ground:idols[i].ground,idol:i});
      previewMode='mix';updateQueue();return;
    }
    if(cmd==='multi'){multi=!multi;if(!multi)selection=selection.slice(-1);updateQueue();return;}
    if(cmd==='floorPick'){
      if(!multi)selection=[];
      selection.push({ground:n,name:floorNames[n],p:floorPreset(n)});
      previewMode='mix';rig.floorView();updateQueue();return;
    }
    if(cmd==='poseNo'||cmd==='mine'){
      const item=cmd==='mine'?s.book.library.filter(x=>x.type==='ポーズ')[i]:null;
      const v=item?{mine:i,name:item.name,ground:item.clip.ground,p:anim.relative(anim.sample(item.clip,0))}:{name:api.festival.catalog.poses[i],p:i};
      if(!multi)selection=[];
      selection.push(v);if(previewMode==='solo')previewMode='mix';updateQueue();return;
    }
    if(cmd==='eject'){selection.splice(i,1);updateQueue();return;}
    if(cmd==='useStep')return createMix(true,true);
    if(cmd==='make'||cmd==='usePose')return createMix(cmd==='usePose');
    if(cmd==='save'||cmd==='saveRange')return save(cmd==='saveRange');
    if(cmd==='register')return register();
    if(cmd==='checkPublic'){
      sheet('辞書の全体公開','<p role="status">配信版を確認しています…</p>');
      await inspectPublic();
      if(!closed){if(!easy)updateStatus();publicationList();}
      return;
    }
    if(cmd==='shareBack')return publicationList();
    if(cmd==='reviewItem'||cmd==='removeItem'||cmd==='seeItem'){
      const row=shareRows[i];
      return reviewItem(row,cmd==='seeItem'?'preview':cmd==='removeItem'?'remove':row.before?'update':'add');
    }
    if(cmd==='sendOne')return sendOne();
    if(cmd==='publish')return publishDialog();
    if(cmd==='send')return send();
    if(cmd==='refresh'){
      if(!confirm('ライブ配置を公開版に戻しますか？ 端末の辞書は残ります。'))return;
      await inspectPublic();
      if(!confirmed||waiting)throw Error('最新の配信版を確認できません。下書きはそのままです。');
      const book=copy(served);linkLegacy(book);published=JSON.stringify(book);
      change(()=>{for(const k of ['short','long'])setSongData(s.book,k,songData(book,k));s.book.revision=book.revision;});return;
    }
    if(cmd==='group'){$('#group'+i).scrollIntoView({block:'start'});return;}
    if(cmd==='manage')return sheet('辞書',btn('checkPublic','公開状況 ・ 1件ずつ公開','full on')+(s.book.library.map((x,k)=>`<div class="entry row"><button data-a="saved:${k}" class="grow location">${esc(x.name)}<small>${x.type} ・ ${useText(x)}</small></button>${btn('erase:'+k,'削除','danger')}</div>`).join('')||'<p>保存した動きはまだありません。</p>'));
    if(cmd==='saved'){
      const item=s.book.library[i];
      return sheet('保存した動き',`<h3>${esc(item.name)}</h3><p>${item.type} ・ ${secs(item.clip.duration)}</p>
        ${btn('reopen:'+i,'ここに呼び出す','accent full')}<h4>ライブでの使用場所</h4>${whereUsed(item)}`);
    }
    if(cmd==='reopen')return change(()=>{
      const item=s.book.library[i];
      useItem(copy(item.clip),item.name,item);
    });
    if(cmd==='erase'){
      if(confirm('「'+s.book.library[i].name+'」を辞書から削除しますか？ ライブの配置は残ります。'))change(()=>s.book.library.splice(i,1));
      return;
    }
    if(cmd==='rowJump'){
      lane=partNames.includes(n)?'part':n;if(lane==='part')part=n;
      resetTime(Number(code.split(':')[2]));zoom=true;hide();render();store();return;
    }
    if(cmd==='songList'){s.song=n;lane='all';resetTime();zoom=compare;render();placementList();return;}
    if(cmd==='locate'){s.song=n;s.mode='live';resetTime(Number(code.split(':')[2]));zoom=true;hide();render();return;}
    if(cmd==='pick'&&['addAt','addAfter'].includes(intent)&&['ステップ','上半身モーション','ポーズ'].includes(choices[i-1].item?.type))
      return change(()=>pick(i));
    if(cmd==='pick'&&['addAt','addAfter'].includes(intent)){
      const {fn,name,item}=choices[i-1],clip=fn();
      return offerInsert({...trim(clip,0,clip.duration),label:name,soft:true,...refOf(item)},intent==='addAfter');
    }
    if(cmd==='pick')return change(()=>pick(i));
    if(cmd==='number'){
      const input=$('#number'),v=input.valueAsNumber;
      if(!Number.isFinite(v)||v<+input.min||v>+input.max)throw Error(input.min+' 〜 '+input.max+' 秒で指定してください');
      hide();numberAction(round(v));return;
    }
    if(cmd==='seek')return seconds('位置を指定',songTime(t),songTime(0),songTime(c.duration),v=>locate(toClip(binding(),v)));
    if(cmd==='ik'){ik=!ik;show=true;message(ik?'手足を動かすと、ひじ・ひざも連動':'選んだ関節だけを回転');}
    if(cmd==='pins')show=!show;
    if(cmd==='equipment')return equipmentTools();
    if(cmd==='equipmentAll'||cmd==='equipmentFrom'){
      const mode=$('#equipmentMode').value;
      if(!Object.hasOwn(equipmentNames,mode))return;
      return change(()=>{
        const c=edits();s.mic=true;
        if(cmd==='equipmentAll'){c.equipment=mode;delete c.equipmentKeys;}
        else event(c.equipmentKeys??=[],{at:t,mode});
      });
    }
    if(cmd==='equipmentDelete')return change(()=>{const c=edits();c.equipmentKeys=(c.equipmentKeys||[]).filter(k=>k.at!==i);});
    if(cmd==='mic')s.mic=!s.mic;
    if(cmd==='clearMicKey'){
      if(!c.micKeys?.some(v=>Math.abs(v.at-t)<=.001))return message('この時刻には角度の点がありません');
      return change(()=>{edits().micKeys=c.micKeys.filter(v=>Math.abs(v.at-t)>.001);});
    }
    if((cmd==='autoMic'||cmd==='flipMic')&&equipmentAt(current(),t)!=='hand')return equipmentTools();
    if(cmd==='autoMic'||cmd==='flipMic')return change(()=>{
      const value=[...(sample().mic||defaultMic)];
      if(cmd==='autoMic')value[0]=1-value[0];
      else value[1]+=value[1]>0?-180:180;
      value[4]=0;setMic(value);
    });
    if(cmd==='closeJoint')return closeJoint();
    if(cmd==='keepLanding'||cmd==='releaseLanding'){
      const step=turnAt();if(!step)return;
      return change(()=>{
        if(cmd==='releaseLanding')step.releaseAt=t;
        else{step.keepLanding=!step.keepLanding;delete step.releaseAt;}
      });
    }
    if(cmd==='rotateBody')return openJoint(21);
    if(cmd==='floor'||cmd==='ground'||cmd==='neutral'&&axis===21){
      if(scope.lock.includes(0)||scope.lock.includes(18))throw Error('腰の固定を解除してください');
      return change(()=>{
        if(cmd==='floor'){
          const p=floorPreset(n);
          applyBody(t,{pose:p,label:floorNames[n],thumb:rig.floorThumb(n),ground:n,limit:hi,ids:all.filter(i=>!scope.lock.includes(i))});
          rig.floorView();
        }else{
          let p=normalized(false);
          if(cmd==='ground')return writeRotation(p,groundAt()==='off'?'pivot':'off');
          for(let j=0;j<3;j++)p=rig.profile().turn(p,j,0);
          writeRotation(p,groundAt()==='off'?'off':'pivot');
        }
      });
    }
    if(cmd==='height'&&c.routine){enterEasy(false);return moveAt()?.jump?easyChoice('ezJump'):poseSettings();}
    if(cmd==='height')return openJoint(18);
    if(['jumpHeight','adjustHeight','zeroHeight','deleteHeight'].includes(cmd)){
      if(scope.lock.includes(18))throw Error('腰の固定を解除してください');
      return change(()=>{
        if(cmd==='jumpHeight'){
          if(scope.lock.some(j=>lower.includes(j)))throw Error('ジャンプするには腰と両脚の固定を解除してください');
          t=jumpKeys(edits().heightKeys??=[],t,rangeEnd(),true,jumpDuration);
          focusJump();
        }
        else if(cmd==='adjustHeight')setHeight(clamp(Math.round(pose[76]*100)+i,-180,180));
        else if(cmd==='zeroHeight')setHeight(0);
        else edits().heightKeys=c.heightKeys.filter(k=>k.at!==t);
      });
    }
    if(cmd==='visualPick'){
      if(easy&&t>=current().duration)locate(lastPoseTime());
      return detail(axis===8?'r':axis===11?'l':'neck');
    }
    if(cmd==='jointList')return openJoint(axis);
    if(cmd==='micJoint'){show=true;return openJoint(20);}
    if(cmd==='switchHand'||cmd==='micTools')return micTools();
    if(cmd==='holdTools')return holdTools();
    if(cmd==='mirrorPair'){
      mirrorArms=!mirrorArms;
      holdTools();return;
    }
    if(cmd==='pickPins'){
      hide();selecting=!selecting;
      if(selecting){scope.ids=[];show=true;message('関節か下の一覧をタップ → 選択を維持');}
      else if(!scope.ids.length)scope.ids=[...all];
      lane='all';render();$('#panel').scrollTop=0;return;
    }
    if(cmd==='holdNow'||cmd==='holdSpan')return saveHold(cmd==='holdSpan');
    if(cmd==='holdEnd'||cmd==='holdClear')return change(()=>{
      if(!endHold(c,holdIds(),t,cmd==='holdClear'))throw Error('選択部位に持続中の点がありません');
    });
    if(cmd==='start'){
      if(t>=c.duration-.03)throw Error('少し前の時刻を選んでください');
      repeatStep=false;lo=t;hi=null;beats=0;
    }
    if(cmd==='end'){repeatStep=false;
      if(t<=lo+.03)throw Error('始点より後を選んでください');
      hi=t;
    }
    if(cmd==='clear'){repeatStep=false;beats=0;lo=0;hi=null;zoom=inLane()||compare;}
    if(cmd==='zoomTop'){
      const duration=current().duration;
      const span=+$('#track').dataset.span<duration?duration:Math.min(8,duration);
      panTo({span,a:clamp(t-span/2,0,duration-span)});
      return;
    }
    if(cmd==='snap')t=snapTime(anim.bars[s.song].edges,t);
    if(cmd==='prev'||cmd==='next'){
      const nodes=c.routine?[...new Set(rangeTimes(c.routine).concat(nativeScore().poses.map(p=>p.at)))].sort((a,b)=>a-b):heightMode()&&c.heightKeys?.length?c.heightKeys.map(k=>k.at):pairedView()||c.layers?.pose?.some(p=>p.body)?[...new Set([...times(c),...upperRow().map(v=>v.at),...layerRows().step?.map(v=>v.at)||[]])].sort((a,b)=>a-b):[];
      const marks=nodes.length?nodes:times(c).length?times(c):binding()?localBeats():c.parts.map(x=>x.at);
      t=cmd==='next'?marks.find(k=>k>t+.001)??c.duration:marks.findLast(k=>k<t-.001)??0;
      if(viewport)timeline(true);
    }
    if(cmd==='copy'){clipBoard=normalized();poseCopy={p:clipBoard.slice(),name:'コピー',thumb:rig.snapshot(true)};message('今の姿勢をコピーしました');}
    if(cmd==='paste'&&c.routine){enterEasy(false);return easyChoice('ezPaste');}
    if(cmd==='paste')return change(()=>putPose(clipBoard));
    if(cmd==='key')return change(()=>{
      if(!effective().length)throw Error('記録する部位を選んでください');
      applyBody(t,{pose:normalized(false),ground:groundAt()||'contact',thumb:rig.snapshot(true),ids:all.filter(id=>!scope.lock.includes(id)),limit:hi});
    });
    if(cmd==='mirror')return change(()=>putPose(anim.relative(rig.mirror(anim.sample({...c,route:undefined},t)))));
    if(cmd==='hand')return change(()=>{const h=hands(sample()[79]);h[h.swap?'r':'l']=i;patch({19:[encode(h)]},[h.swap?20:19]);});
    if(cmd==='neutral'&&axis===20)return change(()=>setMic([...defaultMic]));
    if(cmd==='neutral'){
      const ids=neutralChain(axis).filter(j=>j!==19);
      const base=axis===18?anim.relative(anim.sample(empty(),0)):null;
      // A reset changes the selected fingers, never which hand holds the microphone.
      const now=hands(sample()[79]),rest=hands(0);
      const sides=axis===19?[now.swap?20:19]:axis<=3?[19,20]:axis>=6&&axis<=8?[20]:axis>=9&&axis<=11?[19]:[];
      if(sides.includes(19))now.l=rest.l;
      if(sides.includes(20))now.r=rest.l;
      const edits=Object.fromEntries(ids.map(j=>[j,j===18?portion(base,j):rig.neutral(j)]));
      if(sides.length)edits[19]=[encode(now)];
      if(easy){
        if(t>=c.duration)return message('曲の終わりより前を選んでください');
        begin();patch(edits,sides);commit();confirmPose();store();
      }else change(()=>{patch(edits,sides);if(axis===18&&!scope.lock.includes(18))setHeight(0);});
      message((joints[axis]||'選択部位')+(ids.length>1?'から先':'')+'を基本姿勢に戻しました');
      return;
    }
    if(cmd==='restore'&&axis===20)return change(()=>{delete edits().micKeys;});
    if(cmd==='restore')return change(()=>{
      if(axis>=12&&axis<=17)for(const h of c.heightKeys||[]){
        if(!h.legKeys)continue;
        for(const k of h.legKeys)delete k.joints[axis];
        h.legKeys=h.legKeys.filter(k=>Object.keys(k.joints).length);
      }
      delete c.tracks[axis];
      if(c.holds){delete c.holds[axis];if(axis===19)delete c.holds[20];}
      for(const p of c.layers?.pose||[])if(p.body)
        p.ids=p.ids.filter(j=>j!==axis&&!(axis===19&&j===20));
    });
    if(cmd==='remove'){
      if(!heightMode()&&legPoints(c).some(k=>k.at===t))return editTime({point:'leg',at:t},null);
      const upper=upperRow().find(v=>v.point&&Math.abs(v.at-t)<.001);
      if(!heightMode()&&upper&&(upper.body||!times(c).some(x=>Math.abs(x-t)<.001)))return editTime({point:'pose',at:upper.at},null);
      const k=times(c).filter(x=>Math.abs(t-x)<.025).sort((a,b)=>Math.abs(t-a)-Math.abs(t-b))[0];
      if(k==null)throw Error('◀ ▶ で削除する点に移動してください');
      if(!heightMode()&&manualPoints(c).has(k))return editTime({point:'manual',at:k},null);
      return change(()=>{
        const ids=manualIds();
        for(const j in c.tracks)if(ids.includes(+j)||+j===19&&ids.includes(20))c.tracks[j]=c.tracks[j].filter(a=>a[0]!==k);
        const rows=ids.map(j=>c.holds?.[j]).filter(Boolean);
        if(ids.includes(18))rows.push(c.heightKeys||[]);
        if(ids.length===all.length)rows.push(c.passes||[],c.micKeys||[]);
        // The end of another hold may coincide with this key. Never unbound it.
        for(const row of rows){
          const i=row.findIndex(v=>v.at===k);
          if(i>=0)row.splice(i,1);
        }
      });
    }
    if(cmd==='trial'){
      const {actor,ch,renderTown}=api.player(),h=await getHips(actor);
      const e=engine(api,preview);e.setMotions(anim.motions);
      const profile=current().routine||current().layers?.pose?.some(p=>p.ground&&p.ground!=='off')?await rig.reference(cast[actor]):null;
      e.cast(h,cast[actor].sex,profile);
      const {trial}=await import('./trial.js');
      await trial(api,root,ch,renderTown,e,current(),lo,rangeEnd());
      return;
    }
    if(cmd==='test'){api.setTake(await bake());previewOnClose=false;message('この端末で試せます。編集を閉じてビーチへ',4800);return;}
    if(cmd==='list')return placementList();
    if(cmd==='jump'){resetTime(c.parts[i].at);zoom=true;hide();}
    if(cmd==='unplace')return deleteMenu();
    if(cmd==='size')return editLength();
    if(cmd==='less'||cmd==='more'){
      const el=$('#beatCount');
      el.value=Math.max(.25,round(+el.value+(cmd==='more'?1:-1)));el.oninput();return;
    }
    if(cmd==='sizeOK'){
      const list=lineup(),k=selectedIndex(list),p=list[k];
      return requestSize(k,p.at,round(p.at+$('#seconds').valueAsNumber));
    }
    if(cmd==='overwrite'||cmd==='shift')return resolveSize(cmd==='shift');
    if(cmd==='linkPose'||cmd==='linkStill')return change(()=>{
      if(cmd==='linkPose'){
        const row=upperRow(),point=row.find(p=>p.at===picked.at&&p.body);
        if(!point)throw Error('ポーズを選び直してください');
        written().pose=row.map(p=>p===point?{...p,connect:n==='yes'}:p);
      }else{
        const pair=stillPair(c.parts,t);
        if(!pair)throw Error('静止区間を選び直してください');
        if(n==='reset'){
          delete pair.left.linkStill;delete pair.left.linkOrder;
        }else{
          pair.left.linkStill=n==='yes';
          pair.left.linkOrder=nextOrder(c.layers)-1;
        }
      }
    });
    if(cmd==='fillMenu')return fillMenu();
    if(['fillStill','fillBeat','fillBase'].includes(cmd)){
      const {a,b}=fillRange();
      return change(()=>replaceInterval(c,a,b,cmd==='fillBase'?'base':cmd==='fillBeat'?'beat':'still'));
    }
    if(['deleteAll','resetSong','deleteBlock','deleteRange'].includes(cmd)){
      const p=atTime(lineup(),t),all=cmd==='deleteAll'||cmd==='resetSong';
      const a=all?0:cmd==='deleteRange'?lo:p.at,b=all?c.duration:cmd==='deleteRange'?rangeEnd():end(p);
      if(all&&!confirm(songs[s.song]+(cmd==='deleteAll'?'の振りを全消去しますか？':'の振りを初期状態に戻しますか？')))return;
      return change(()=>replaceInterval(c,a,b,cmd==='resetSong'?'base':'delete'));
    }
    if(cmd==='drop'){
      const p=cmd==='drop'?c.parts[i]:active();
      if(!p)throw Error('緑か紫の区間を選んでください');
      return change(()=>c.parts.splice(c.parts.indexOf(p),1));
    }
    if(cmd==='axis'){space=n;if(easy)easy.base.space=n;render();store();return;}

    if(cmd==='magnet'){magnet=!magnet;render();store();return;}
    if(cmd==='blockPrev'||cmd==='blockNext'){
      const list=lineup(),next=clamp(selectedIndex(list)+(cmd==='blockPrev'?-1:1),0,list.length-1);
      resetTime(list[next].at);zoom=true;render();return;
    }
    if(cmd==='blockMenu')return menuBlock();
    if(cmd==='cutBlock'||cmd==='cutHere')return splitAt(cmd==='cutHere'?$('#splitTime').valueAsNumber:undefined);
    if(cmd==='dup')return offerInsert(copy(atTime(lineup(),t)),true,true);
    if(cmd==='addAt'||cmd==='addAfter')return picker(cmd);
    if(cmd==='fitIn'||cmd==='pushIn')return insertBlock(cmd==='fitIn');
    if(cmd==='removeSlot')return change(()=>{
      const p=atTime(lineup(),t);
      clearSpan(s.book.layers?.[s.song],p.at,end(p));clearKeys(s.book.keys?.[s.song],p.at,end(p));
      const cut={...p,reset:true};
      s.book.shows[s.song]=insert(s.book.shows[s.song],cut).filter(slot=>!slot.reset);
      resetTime(p.at);
    });
    if(cmd==='stage'||cmd==='map')return stageMap(cmd==='map'?i:t);
    if(cmd==='goPoint'){hide();resetTime(i);wide=true;rig.wide(true);render();return;}
    if(cmd==='erasePoint')return change(()=>{s.book.routes[s.song]=route().filter(pt=>pt.at!==i);});
    if(cmd==='setPoint'){
      const cue=readPoint();
      change(()=>{s.book.routes??={};s.book.routes[s.song]=putCue(route(),cue,cue.at);resetTime(cue.at);zoom=true;});
      if(!wide){wide=true;rig.wide(true);button('wide').classList.add('on');}
      message('本番の立ち位置を記録しました');return;
    }
    if(cmd==='details')return placementList();
    if(cmd==='help')return sheet('ライブ編集',`<h4>その場で編集</h4><p>目盛りをなぞって時刻を決め、キャラの関節を動かします。指先のピンクの点を引くと手首だけが回ります。手・首・マイクは下のボタンでも調整できます。変更は端末の下書きに入ります。↶ で取り消せます。</p>
    <h4>全身回転と床のポーズ</h4><p>「全身回転」で前後・向き・左右を調節。仰向けと四つん這いを選んで関節を調整できます。浮かせるときは「高さ」、接地補正を外すときは「接地 OFF」を使います。</p>
    <h4>ポーズの間</h4><p>前の四角をタップし「つなぐ」で次の姿勢まで動かすか、「つながない」でそのまま止めます。完全静止の区間同士は、前の区間で「静止」を開いて選べます。間に別のブロックがある場合はその振付を優先します。</p>
    <h4>動きを止める</h4><p>始点と終点を選び「静止」から完全静止、ビート待機、元の振付を選べます。範囲を選ばない場合は現在のブロックが対象です。</p>
    <h4>時間軸の操作</h4><p>修正した時刻に四角い印が出ます。印を左右にドラッグして時刻を変更できます。紫の枠は姿勢、青い数字は高さ、黄色はジャンプ中の脚です。</p><p>2本指で左右に開くと時間軸だけ拡大、閉じると縮小。1本指で横にスクロール。目盛りをなぞると再生位置を移動。空白をダブルタップで全体表示。</p>
    <h4>ポーズとステップ</h4><p>上段にポーズを置くと、前後の編集点まで全身の姿勢をつなぎ直します。下段のステップは1回で終了します。始点と終点を決めると、その範囲だけ連続にできます。再生バーの反復は確認用です。</p>
    <h4>全キャラ共通の辞書</h4><p>今の姿勢や選んだ区間を「辞書登録」で残せます。区間を指定しなければ、動きは現在のブロックが対象です。左上でキャラを替えて同じ動きを確認できます。</p>
    <p>「辞書を開く」で現在位置に呼び出せます。登録済みの動きは、配置後に直して同じ名前で再登録できます。公開は「公開」から行います。</p>`);
    render();store();
  }
  async function run(fn){
    if(busy||closed)return;
    busy=true;
    try{await fn();}catch(e){error(e);}
    finally{busy=false;if(ready&&!closed)pins();}
  }
  function visibility(){if(document.hidden&&ready){stopDetail?.();stopPreview?.pause();stop();}}
  document.addEventListener('visibilitychange',visibility);
  const init=async()=>{
    const [catalog,poses,initial,revue,extra]=await Promise.all([read('catalog.json'),...['poses.bin','steps.bin','../paid/revue.bin','extra-steps.bin'].map(path=>read(path,'arrayBuffer').then(a=>new Float32Array(a)))]);
    const steps=new Float32Array(initial.length+extra.length);
    steps.set(initial);steps.set(extra,initial.length);
    if(poses.length!==8000||steps.length!==catalog.steps.length*96*80||revue.length!==489420)throw Error('振付のデータを読み直してください');
    catalog.steps.push(...gestureNames);
    api.festival={catalog,poses,steps,revue};
    const [css,people,book,data,motions]=await Promise.all([read('ui.css','text'),read('cast.json'),freshBook(),read('../paid/encore.bin','arrayBuffer'),read('../models/motions_all.json')]);
    if(closed)return;
    root.innerHTML='<style>'+css+'</style>'+stageHTML();
    (document.fullscreenElement||document.body).append(host);
    watch=playbackView($('#view'));
    host.tabIndex=-1;host.focus({preventScroll:true});
    host.onkeydown=host.onkeyup=keys;
    root.addEventListener('pointerdown',e=>{
      if(stopDetail&&!e.target.closest('#quick,#detail'))stopDetail();
    },true);
    root.addEventListener('click',e=>{
      const step=e.target.closest('[data-degree]');
      if(step&&!pen&&!busy&&!slide){
        const el=step.parentNode.querySelector('input'),value=+el.value;
        el.value=value+Number(step.dataset.degree);
        if(+el.value!==value){
          el.dispatchEvent(new Event('input',{bubbles:true}));
          el.dispatchEvent(new Event('change',{bubbles:true}));
        }
        return;
      }
      const cmd=e.target.closest('[data-a]')?.dataset.a;
      if(cmd==='close'&&!ready)return close();
      if(cmd&&!pen)run(()=>action(cmd));
      if(e.target===$('#sheet')&&!busy)hide();
    });
    message('キャラを読み込み中…',15000);
    let draft;
    try{db=await drafts();draft=await db.read();}catch{draft=JSON.parse(localStorage.getItem('town:studio:backup')||'null');}
    if(closed)return;
    waiting=draft?.waiting||null;observe(book);
    linkLegacy(book);
    s=draft?.state||defaultState(book);
    const prior=s.mode!=='live',origin=s.from?.a||0;
    resume(s);if(prior)s.mic=true;
    linkLegacy(s.book);
    published=s.book.revision===book.revision?JSON.stringify(book):(draft?.published||'');
    lastShows=JSON.stringify([s.book.shows,s.book.routes,s.book.layers,s.book.keys]);t=draft?.time||0;ik=draft?.ik??true;space=draft?.space||'joint';magnet=draft?.magnet??true;lo=draft?.lo||0;hi=draft?.hi??null;
    if(draft?.scope){scope.ids=draft.scope.ids;scope.lock=draft.scope.lock;}
    lane=draft?.lane||'all';part=draft?.part||'右腕';beats=draft?.beats||0;audible=draft?.audible??true;compare=draft?.paired??true;wave=!!draft?.wave;zoom=draft?.zoom??(compare);
    if(prior){resetTime(origin+t);zoom=compare;lane='all';beats=0;}
    cast=people;preview=new Float32Array(data);anim=engine(api,preview);anim.setMotions(motions);
    $('#cast').innerHTML=opts(Object.fromEntries([idol,...Object.keys(cast).filter(k=>k!==idol)].map(k=>[k,label(k)])),s.actor);
    rig=makeRig({...api,preview,bars:anim.bars},$('#view'),{stop:()=>{if(!pickRig)stop();},viewChanged:()=>pickRig?.sync?pickRig.sync():syncMeters(),tips:()=>pickRig?.tips,headroom:()=>headroom,marked:j=>pickRig?pickRig.marked(j):selecting?scope.ids.includes(j):undefined,
      select:j=>{
        if(pickRig)return pickRig.select(j);
        axis=j;
        if(selecting){
          togglePin(j);return true;
        }

        if(!easy&&routine())enterEasy(false);
        if(easy){
          if(t>=current().duration)locate(lastPoseTime());
          openJoint(j);return false;
        }
        openJoint(j);return false;
      },begin:()=>{if(!pickRig)begin();},patch:v=>pickRig?pickRig.patch(v):patch(v),
      commit:()=>{if(!pickRig)commit();},mic:setMic,background:()=>{if(!pickRig)closeJoint();}});
    if(draft?.trial&&cast[draft.trial.actor])s.actor=draft.trial.actor;
    hips=await getHips(idol);if(closed)return;
    await choose(s.actor);if(closed)return;
    ready=true;
    if(draft?.trial&&!prior)enterEasy(draft.trial.blank,draft.trial);else render();
    $('#status').hidden=true;
    if(prior&&s.recovered?.length)message('以前の下書きは「辞書を開く」から呼び出せます',4500);
    else if(s.book.revision!==book.revision)message('下書きを復元しました。公開版は「公開」で確認できます。',4800);
    const tr=$('#track');
    work=workshop({$,esc,danceState,dictRows,defaultBridge:()=>operatorCatalog().defaultBridge,change,run,sheet,hide,ends,clip:current,session:()=>s,db:()=>db,now:()=>t,source:nativeScore,message,live,
      reset:x=>{bands?.reset();easy.anchor=null;easy.blank=!!routine()?.blank;t=x;viewport={a:x,span:Math.min(4,current().duration),song:s.song};},
      mark:()=>{easy.anchor=t;render();message('終点へ移動して「終点」をタップ');},
      overlay:items=>regionClip(current(),[...(routine().regions||[]),...items]),
      place:v=>change(()=>{(routine().regions??=[]).push(v);bands.reset();t=v.at;revealPoint(t);}),
      capture:(c,a,b)=>anim.capture(c,a,b),time:x=>{t=x;revealPoint(t);bands.clear();},
      pose:(at,length)=>openChooser('pose',{at,length})});
    try{await work.init();}catch{message('保存一覧を読み込めませんでした');}
    bands=bandUI(tr,{
      $,esc,change,run,sheet,hide,locate,clip:current,now:()=>t,source:nativeScore,
      view:()=>viewport&&{...viewport},restore:v=>{viewport=v;revealPoint(t);},
      ready:()=>!busy&&!pen&&$('#sheet').hidden,stop:()=>{stop();confirmPose();},
      scrollTop:()=>bandScroll,refresh:()=>{timeline();draw();},note:message,
      time:x=>{t=x;revealPoint(t);},
      focus:v=>{
        const span=Math.min(current().duration,Math.max(.25,v.length*1.25));
        viewport={a:clamp(v.at-(span-v.length)/2,0,current().duration-span),span,song:s.song};
        t=v.at;
      },
      still:x=>regionSample(regionClip(current(),[]),x),
      capture:v=>{
        const c=current(),source=regionClip(c,[]);
        const item=anim.capture(source,v.at,endOf(v));
        return {type:'step',item,step:v.step,name:v.label||v.name||'区間',at:v.at,length:v.length,
          period:v.length,ids:v.ids?.slice()||all.slice(),strength:1,style:'soft'};
      },
      shape:(side,at)=>{locate(at);openJoint(side==='l'?11:8);detail(side);},
      connectBand,connectSource,manageBand:v=>manage(v.type,custom(v.type,v.name,fitBand(v,0,v.length))),
      ends,plan:planBand,transition:work.transition,travel:work.travelEditor,savePath:work.savePath,
      mix:(v,path,slot,native)=>openChooser(v.type,{mixStart:!v.mixSet,remix:!!v.mixSet,at:v.at,...(native?{seed:v}:{edit:v,path:path.length?path:null,slot})}),
      adjust:(v,path,slot)=>openChooser(v.type,{edit:v,path:path.length?path:null,slot}),
      editSource:(point,i,v)=>point.startsWith('base')?menuTarget({point,ref:i}):editMove(v,v),
      motion:(v,save)=>{
        if(save)return registerInterval(v.at,v.length,v);
        poseCopy=null;regionCopy=copy(v);bands.reset();render();message('貼り付け先の時刻を選んでください');
      },
      pose:save=>{bands.reset();render();easyChoice(save?'ezSavePose':'ezCopy');},
      preview:(keys,items,box,right,path)=>{
        const c=current(),at=right?endOf(box)-.001:box.at;
        const regions=replaceAt(c.routine.regions||[],path,rows=>rows.map((v,i)=>items[keys.indexOf('region:'+i)]||v));
        rig.apply(anim.sample(regionClip(c,regions),at),s.mic,spec.sex==='m');
        $('#clock').textContent=secs(at);
      }
    });
    bands.render(easy);
    bindTimeline(tr,{
      ready:()=>!busy&&!pen,stop:()=>{stop();confirmPose();},duration:()=>current().duration,viewport:panTo,
      scrub(time){
        const candidates=current().routine?rangeTimes(routine()).concat(nativeScore().poses.map(p=>p.at)):heightMode()?(current().heightKeys||[]).map(k=>k.at):[...times(current()),...upperRow().map(k=>k.at)];
        let near,dist=+tr.dataset.span*5/tr.clientWidth;
        for(const k of candidates)if(Math.abs(time-k)<dist){near=k;dist=Math.abs(time-k);}
        locate(near??time);
      },
      target(data,x,scale){
        if(data.ref!=null)return ms(clamp(x,0,current().duration));
        if(data.index!=null&&routine())return movedTime(routine(),data,x,current().duration);
        const row=upperRow(),at=+data.at,i=row.findIndex(p=>p.at===at);
        let min=0,max=current().duration;
        if(data.point==='leg'){
          const points=legPoints(current()),i=points.findIndex(p=>p.at===at),{jump}=points[i];
          const a=Math.max(jump.start.at,points[i-1]?.at??0),b=Math.min(jump.end.at,points[i+1]?.at??max);
          return round(clamp(x,a+.001,b-.001));
        }
        if(data.point==='height'){
          const keys=current().heightKeys,n=keys.findIndex(k=>k.at===at);
          return round(clamp(x,(keys[n-1]?.at??-.001)+.001,Math.min(max,(keys[n+1]?.at??Infinity)-.001,(keys[n].end??Infinity)-.001)));
        }
        if(data.point==='pose'&&i>=0){
          const prev=row[i-1],gap=row[i].body ? .001 : .03;
          min=linkedPoint(prev)&&finish(prev)===at?prev.at+gap:prev?finish(prev):0;
          max=finish(row[i])-gap;
        }
        if(data.point==='manual'){
          if(!explicitAt(at)){
            min=Math.max(min,(row.findLast(p=>p.at<at)?.at??-.001)+.001);
            max=Math.min(max,(row.find(p=>p.at>at)?.at??Infinity)-.001);
          }
          for(const j of manualIds()){
            const row=current().holds?.[j],i=row?.findIndex(k=>k.at===at);
            if(!(i>=0))continue;
            if(i>0)min=Math.max(min,row[i-1].at+.001);
            max=Math.min(max,(row[i].end??(max+1))-.001,(row[i+1]?.at??(max+1))-.001);
          }
        }
        if(magnet&&binding()){
          const beat=snapTime(localBeats(),x);
          if(Math.abs(x-beat)<scale*5)x=beat;
        }
        return round(clamp(x,min,max));
      },
      preview(x,data){
        if(data.ref!=null)return dragRegion(data,x,false);
        const c=current(),at=+data.at;
        let draft;
        if(data.index!=null&&c.routine){
          draft={...c,routine:copy(c.routine)};
          try{moveMark(draft.routine,data,x,c.duration);}catch{return;}
        }else if(data.point==='leg'){
          draft={...c,heightKeys:copy(c.heightKeys)};
          moveJumpLegs(draft,at,x);
        }
        else if(data.point==='height')draft={...c,heightKeys:c.heightKeys.map(k=>k.at===at?{...k,at:x}:k)};
        else if(data.point==='pose'||data.point==='manual'&&!explicitAt(at)){
          try{
            const {row,holds}=rebuild(c,at,{to:x});
            draft={...c,holds,layers:{...c.layers,pose:row}};
          }catch{return;}
        }
        else if(data.point==='manual'){
          draft={...c,holds:copy(c.holds)};
          try{manualChange(draft,at,x);}catch{draft=null;}
        }
        if(draft)rig.apply(anim.sample(draft,x),s.mic,spec.sex==='m');

        $('#clock').textContent=songTime(x).toFixed(2);
        tr.querySelector('b').hidden=false;tr.querySelector('b').style.left=clamp((x-tr.dataset.a)*100/tr.dataset.span,0,99.65)+'%';
      },
      cancel(){timeline();draw();},
      open:(data,long)=>run(()=>{
        if(data.ref!=null)return menuTarget(data,long);
        if(data.index!=null&&routine()){
          if(!easy)enterEasy(false);
          locate(+data.at);
          if(data.point==='pose'){
            const key=nowKey()?.key;
            if(key)return planPose({at:t,length:ms(nextCue(t)-t)||1,p:normalizedAt(t),thumb:key.thumb,name:key.name,ids:key.ids});
          }
          if(data.point!=='pose'){
            const v=(data.point==='stepBar'?routine().steps:routine().isolations)[+data.index];
            editMove(v,v);
          }
          return;
        }
        return pickAt(data);
      }),
      move:(data,x)=>run(()=>{
        if(data.ref!=null){if(!easy)enterEasy(false);return change(()=>dragRegion(data,x,true));}
        if(data.index==null||!routine())return editTime(data,x);
        if(!easy)enterEasy(false);
        change(()=>{moveMark(routine(),data,x,current().duration);t=x;revealPoint(x);});
      }),
      stepAt:x=>{
        const p=layerRows().step?.find(p=>contains(p,x));
        if(easy)return;
        if(p&&!jointOpen)run(()=>pickAt({point:'step',at:p.at}));
      }
    });
    // Native range inputs change on touch-down. Capture the wrapper and wait for
    // a horizontal gesture instead. Vertical pans are still handled by the browser.
    root.addEventListener('pointerdown',e=>{
      const pad=e.target.closest('.anglePad');
      if(!pad||e.button||busy||pen||slide)return;
      const input=pad.querySelector('input');
      slide={pad,input,id:e.pointerId,x:e.clientX,y:e.clientY,value:+input.value};
      pad.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove',e=>{
      const a=slide;if(!a||e.pointerId!==a.id||a.vertical)return;
      const dx=e.clientX-a.x,dy=e.clientY-a.y;
      if(!a.moved){
        if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
        if(Math.abs(dx)<1.35*Math.abs(dy)){a.vertical=true;return;}
        a.moved=true;
      }
      const el=a.input;
      const absolute=(axis<18||el.closest('.poseControls'))&&el.matches('[data-axis]');
      const delta=absolute?dx*(el.max-el.min)/Math.max(1,a.pad.clientWidth-16):
        (dx-Math.sign(dx)*Math.min(7,Math.abs(dx)))*(el.max-el.min)/a.pad.clientWidth;
      const value=clamp(Math.round(a.value+delta),+el.min,+el.max);
      if(+el.value===value)return;
      el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
    });
    function endSlide(e){
      if(!slide||slide.id!==e.pointerId)return;
      const a=slide;slide=null;
      if(!a.moved&&!a.vertical&&e.type==='pointerup'&&a.input.isConnected&&
         (axis<18||a.input.closest('.poseControls'))&&a.input.matches('[data-axis]')){
        const r=a.pad.getBoundingClientRect(),el=a.input;
        const n=clamp(Math.round(+el.min+(a.x-r.left-8)*(el.max-el.min)/Math.max(1,r.width-16)),+el.min,+el.max);
        if(n!==+el.value){el.value=n;a.moved=true;el.dispatchEvent(new Event('input',{bubbles:true}));}
      }
      if(a.moved&&a.input.isConnected)a.input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(evt,endSlide);
    root.addEventListener('input',e=>{
      const el=e.target;
      if(!el.matches('[data-axis]')||busy)return;
      if(easy&&t>=current().duration)locate(lastPoseTime());
      if((heightMode()&&scope.lock.includes(18))||(axis===21&&(scope.lock.includes(0)||scope.lock.includes(18)))){draw();message('腰の固定を解除してください');return;}
      stop();begin();
      const i=+el.dataset.axis,v=+el.value;
      el.parentElement.nextElementSibling.textContent=v+(axis===18&&i<3?' cm':'°');
      if(axis===20){
        const value=[...(pen.start.mic||defaultMic)],k=[1,3,2][i];
        value[k]=v;value[4]=0;
        return setMic(value);
      }
      if(axis===21){
        const p=rig.profile().turn(pen.start,i,v);
        return writeRotation(p,groundAt()==='off'?'off':'pivot');
      }
      if(axis===18&&i===1)return setHeight(v);
      if(axis===18){const start=portion(pen.body||pen.jumpStart||pen.start,axis);start[i+3]+=i===3?v*Math.PI/180:v/100;patch({18:start});}
      else patch({[axis]:rotateJoint(axis,pen.body||pen.jumpStart||pen.start,i,v,space)});
    });
    root.addEventListener('change',e=>run(async()=>{
      const el=e.target;
      if(el.matches('[data-axis]')){commit();return;}
      if(el.id==='laneLength'||el.id==='partPick'){
        stop();
        if(el.id==='laneLength'){if(el.value==='range')return;beats=+el.value;lo=0;hi=null;}
        else part=el.value;
        timeline();laneStatus();return;
      }
      if(el.id==='type'){saveOptions();return;}
      if(el.id==='jumpDuration'){jumpDuration=+el.value;return;}
      if(el.id==='speed'){if(media)media.playbackRate=+el.value;baseTime=t;started=performance.now();return;}
      if(!['cast','joint','curve','song'].includes(el.id))return;
      stop();
      if(el.id==='cast'){
        $('#view').inert=true;
        try{await choose(el.value);}finally{$('#view').inert=false;el.value=s.actor;}
      }
      if(el.id==='joint'){axis=+el.value;if(axis===20&&equipmentAt(current(),t)!=='hand'){axis=11;equipmentTools();return;}if(axis===20)s.mic=true;if(axis<18||axis===20)rig.select(axis);}
      if(el.id==='curve')return change(()=>edits().curve=el.value);
      if(el.id==='song'){repeatStep=false;lane='all';s.song=el.value;resetTime();zoom=compare;}
      render();store();
    }));
  };
  try{
    await init();
    if(!closed)await done;
  }finally{
    closed=true;document.removeEventListener('visibilitychange',visibility);api.signal.removeEventListener('abort',close);cancelAnimationFrame(frame);clearTimeout(timer);
    stopPreview?.();stopDetail?.();releaseAudio();
    watch?.stop();bands?.reset();strip?.clear();store();db?.close();rig?.dispose();host.remove();
  }
}
