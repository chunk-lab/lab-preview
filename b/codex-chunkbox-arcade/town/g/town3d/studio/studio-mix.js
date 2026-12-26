import {when,writePose,withKeys,poseOwner} from './phrase.js';
import {routes,travel} from './travel.js';
import {defaults} from './foundation.js';
import {positions,keyAt,putKey,retime,tick} from './studio-frames.js';
import {changedParts,correct,peak,zones} from './studio-adjust.js';
import {gestureStep} from './gestures.js';
import {foundationUI,stanceGrid,partAt} from './foundation-ui.js';
import {presets} from './pose-maker.js';
import {all,lower,subsets} from './parts.js';
import {hands,encode} from './hands.js';
import {isoIds,isolations} from './routine.js';
import {empty,clamp,joints,round} from './animation.js';
import {cycle} from './live.js';
import {defaultMic} from './performance.js';
import {sourceTime,ease,reflected,overlaps,endOf} from './studio-track.js';

const liveBeat=60/176;
const choices={全身:all,右腕:subsets.右腕,左腕:subsets.左腕,両腕:subsets.両腕,頭:[4,5],胸:[1,2,3],腰:[0,18],右脚:[12,13,14],左脚:[15,16,17],両脚:subsets.両脚,下半身:lower,上半身:subsets.上半身,右手:[8,20],左手:[11,19]};
const modeNames=['ポーズ','動き','コピー','つなぎ','合成中','コマ'];
const cats=['姿勢','腕','ひじ','手首','指','頭','胸','腰','脚','ひざ','足先','自作'];
const joint=[0,6,7,8,8,5,3,0,12,13,14];
const sides=[1,2,3,4,8,9,10];
const same=(a,b)=>a.length===b.length&&a.every(j=>b.includes(j));
const fmt=n=>n.toFixed(2);
const title=ids=>Object.keys(choices).find(k=>same(choices[k],ids))||
  (ids.length===1?[...joints,'腰位置','左指','右指'][ids[0]]:ids.length+'部位');
function el(parent,tag,cls='',text){
  const e=document.createElement(tag);e.className=cls;
  if(text!=null)e.textContent=text;
  parent.append(e);return e;
}
function button(parent,name,fn,cls=''){
  const b=el(parent,'button',cls,name);b.onclick=fn;return b;
}
function select(parent,name,options,index,fn){
  const s=el(parent,'select');s.setAttribute('aria-label',name);
  options.forEach((v,i)=>s.add(new Option(v,i)));s.selectedIndex=index;s.onchange=()=>fn(+s.value);return s;
}
function number(parent,name,n,fn,min=0,max=240,step=.01){
  const input=el(parent,'input');input.type='number';input.min=min;input.max=max;input.step=step;
  input.value=round(n);input.setAttribute('aria-label',name);input.onchange=()=>fn(clamp(+input.value,min,max));return input;
}
export function studioMix({flow=false,app,rig,anim,audio,songTime,clipTime,clip,song,t,lo,hi,locks,male,catalog,cues,library,data,builtin,names,savePose,saveWork,drag,cancel,save}){
  let D=clip.duration,beat=liveBeat;
  const view=app.querySelector('#view');
  const head=el(app,'div','smHead'),dock=el(app,'div','smDock'),tools=el(view,'div','smTools');
  app.classList.add('making','studioMix');
  let a=hi>lo?lo:Math.min(t,D-.08),b=hi>lo?hi:Math.min(D,a+4*beat),time=a;
  let span=Math.min(D,Math.max(b-a+beat,8*beat)),start=clamp(a-span*.15,0,D-span);
  let page='ポーズ',category=0,side='両方',ids=all,motion='ダンス',source=0,buffer,selected=-1,sub='',replace='',playing=0,painting=0,notice;
  let rows=clip.studioMix||[],original=rows,prior,compare=false,pins=true,zoomed=false;
  let undo=[],redo=[],rate=1,preview=null,replaceIndex=-1,poseScope=all;
  if(flow){app.classList.add('phrase');page='流れ';pins=false;motion='ステップ';}
  function staged(v=preview){
    if(!v)return rows;
    const next=rows.slice();next[replaceIndex<0?rows.length:replaceIndex]=v;return next;
  }
  const history=()=>({rows,a,b,time,selected,frameX,D,beat});
  const songClip=()=>({...clip,studioMix:compare?prior||original:staged()});
  const sample=(x=time,c=songClip())=>anim.sample(c,clamp(x,0,c.duration));
  const clone=p=>Object.assign(p.slice(),{equipment:p.equipment,mic:p.mic});
  const show=p=>{rig.cue(song,time);rig.apply(p,true,male);};
  // Store root positions in the same neutral frame as reusable live clips.
  const neutral=p=>anim.relative(p.slice());
  const mid=()=>a+(b-a)*.5;
  const available=list=>list.filter(j=>!locks.includes(j));
  const active=()=>rows[selected];
  function hint(msg){
    clearTimeout(notice);toast.textContent=msg;toast.hidden=false;notice=setTimeout(()=>toast.hidden=true,2400);
  }
  function keep(next,index=next.length-1){
    undo.push(history());redo.length=0;prior=rows;rows=next;selected=index;compare=false;
  }
  function transfer(from,to){
    if(!from.length)return;
    if(flow){preview=null;replaceIndex=-1;page='流れ';}
    stop();to.push(history());prior=rows;
    ({rows,a,b,time,selected,frameX,D,beat}=from.pop());
    if(work){work.bpm=Math.round(60/beat);work.count=Math.round(D/beat);clip={...clip,duration:D};clock();}
    compare=false;replace='';sub='';focus();render();
  }
  let soundtrack;
  function stop(){if(soundtrack&&flow)soundtrack.playbackRate=1;soundtrack?.pause();soundtrack=null;cancelAnimationFrame(playing);playing=0;play.textContent='▶ 再生';rig.pins(pins);}
  function loop(extra=false){
    stop();rig.pins(false);play.textContent='Ⅱ 停止';
    const x=extra?Math.max(0,a-.33):a,y=extra?Math.min(D,b+.33):b,begin=performance.now();
    const music=work?null:audio();
    if(work&&clicks){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(Context){metronome??=new Context();metronome.resume().catch(()=>{});playingBeat=-1;}
    }
    if(music&&y-x>.16){
      soundtrack=music;music.currentTime=songTime(x);music.playbackRate=rate;
      music.play().catch(()=>{if(soundtrack===music)soundtrack=null;});
    }
    function tick(now){
      if(document.hidden){stop();return;}
      if(soundtrack){
        if(soundtrack.ended||soundtrack.currentTime>=songTime(y)){
          soundtrack.currentTime=songTime(x);
          if(soundtrack.paused)soundtrack.play().catch(()=>soundtrack=null);
        }
        time=clamp(clipTime(soundtrack.currentTime),x,y);
      }else time=x+((now-begin)*rate/1000)%(y-x);
      if(work&&clicks)clickBeat(Math.floor(time/beat));
      show(sample());cursor();playing=requestAnimationFrame(tick);
    }
    playing=requestAnimationFrame(tick);
  }
  function focus(){span=Math.min(D,Math.max(span,b-a+.15));start=clamp(mid()-span/2,0,D-span);}
  function setRange(x,y,fit=false){
    stop();a=round(clamp(x,0,D-.04));b=round(clamp(y,a+.04,D));time=a;
    frameX=0;selected=-1;replace='';compare=false;if(fit)focus();render();
  }
  function range(){return {at:a,length:round(b-a)};}
  function layer(obj){
    const fade=Math.min(.15,(b-a)*.22);
    return {...range(),enter:round(fade),leave:round(fade),style:'soft',...obj};
  }
  function add(v,key='',animate=false){
    if(flow&&page==='動き'&&['move','iso','path'].includes(v.type))return audition(v);
    if(!v.ids.length&&v.type!=='mic')return hint('対象の部位が固定中です');
    stop();
    if(v.p)v={...v,p:neutral(v.p),...(v.to?{to:neutral(v.to)}:{})};
    const next=rows.slice(),i=key&&key===replace&&active()?selected:rows.length;
    next[i]=v;keep(next,i);replace=key;time=mid();sync();show(sample());
    if(animate)loop(true);
  }
  function modify(props,preview=true){
    if(!active())return;
    stop();const next=rows.slice();next[selected]={...active(),...props};keep(next,selected);render();
    if(preview)loop(true);
  }
  function remove(i){
    stop();keep(rows.filter((_,k)=>i!==k),-1);replace='';sub='';render();
  }
  function go(next,detail=''){
    if(next==='つなぎ'&&page!=='つなぎ'&&sub!=='settings'){
      targetOnly=false;
      if(rows.some(v=>v.type==='adjust'&&overlaps(v,a,b)))ids=all;
    }
    if(detail!=='parts'&&detail!=='multi'){assignKeys=false;partReturn='';}
    stop();page=next;sub=detail;replace='';compare=false;render();
  }
  let partReturn='',assignKeys=false;
  function chooseParts(back='',assign=false){
    partReturn=back;assignKeys=assign;go(page,'parts');
  }
  function finishParts(){
    const detail=partReturn;
    if(flow&&detail==='audition'&&preview)preview={...preview,ids:available(ids)};
    if(flow&&detail==='pickPose')poseScope=ids;
    if(detail==='project')pasteScope=ids;
    if(detail==='settings'&&active()?.item){
      const scope=available(ids);
      if(!scope.length)return hint('この部位は固定中です');
      if(!same(scope,active().ids))modify({ids:scope},false);
    }
    assignKeys=false;partReturn='';go(page,detail);
  }
  function pick(list){
    if(!list.length)return hint('部位を選んでください');
    ids=list;replace='';rig.select(ids[0]);
    if(assignKeys&&page==='コマ'&&keyLayer()&&!same(keyLayer().ids,ids)){
      const next=rows.slice(),scope=available(ids);
      if(!scope.length)return hint('選択した部位は固定中です');
      next[selected]={...keyLayer(),ids:scope,name:title(scope)+'・コマ'};
      keep(next,selected);
    }
    if(page==='ポーズ'&&sides.includes(category)){
      side=ids.some(j=>j>=6&&j<=8||j>=12&&j<=14||j===20)?
        ids.some(j=>j>=9&&j<=11||j>=15&&j<=17||j===19)?'両方':'右':'左';
    }
    render();
  }
  const closeButton=button(head,'取消',()=>work?backLive():cancel(),'quiet');
  const back=button(head,'↶',()=>transfer(undo,redo)),forward=button(head,'↷',()=>transfer(redo,undo));
  back.setAttribute('aria-label','一手戻す');forward.setAttribute('aria-label','やり直す');
  let pasteScope=null;
  const workButton=button(head,'新規・作品',()=>{pasteScope=null;go(page,'project');},'smWork');
  workButton.setAttribute('title','振付スタジオ');
  const commit=button(head,'反映',()=>{stop();if(work)openSave(false);else save(rows,a);},'accent');
  if(flow){
    const open=workButton.onclick;
    workButton.onclick=()=>{preview=null;replaceIndex=-1;page='流れ';open();};
    const apply=commit.onclick;
    commit.onclick=()=>{if(preview)return hint('プレビュー中の動きを決定または取消してください');apply();};
  }
  const part=button(tools,'全身',()=>sub==='parts'?finishParts():chooseParts(),'on');
  const micTool=button(tools,'マイク',()=>go(page,sub==='mic'?'':'mic'));
  const touchEdit=button(tools,'ここを編集',()=>editCurrent(),'violet');
  const dots=button(tools,'操作点',()=>{pins=!pins;rig.pins(pins);sync();},'on');
  button(tools,'拡大',()=>{zoomed=!zoomed;rig.view(zoomed?'focus':'reset');});
  button(tools,'正面',()=>{zoomed=false;rig.view('reset');});
  const toast=el(view,'div','smToast');toast.hidden=true;
  const strip=el(dock,'div','smStrip'),bar=el(strip,'div','smBar');
  const play=button(bar,'▶ 再生',()=>playing?stop():loop(!work&&!flow),'on');
  const timing=button(bar,'',()=>go(page,sub==='range'?'':'range'),'smTime');
  const length=button(bar,'',()=>go(page,'range'),'violet');
  const before=button(bar,'比較',()=>{compare=!compare;sync();show(sample());});
  const line=el(strip,'div','smLine'),track=el(line,'div','smTrack'),band=el(line,'div','smBand');
  const left=el(line,'div','smGrip','┃'),right=el(line,'div','smGrip','┃'),needle=el(line,'i','smNeedle');
  left.setAttribute('aria-label','開始位置');right.setAttribute('aria-label','終了位置');
  const scrub=el(strip,'input','smScrub');scrub.type='range';scrub.min=0;scrub.max=D;scrub.step=.01;scrub.setAttribute('aria-label','曲内の位置');
  scrub.oninput=()=>{
    const n=clamp(+scrub.value,0,D-(b-a));setRange(n,n+b-a,true);
  };
  const nav=el(dock,'div','smNav'),tabs=modeNames.map(n=>button(nav,n,()=>{
    if(n==='コマ'&&page!=='コマ'){
      if(!keyLayer())selected=rows.findLastIndex(v=>v.type==='keys'&&Math.abs(a-v.at)<.001&&Math.abs(b-endOf(v))<.001&&same(v.ids,ids));
      if(keyLayer())ids=keyLayer().ids;
      frameX=0;
    }
    go(n);
  }));
  const panel=el(dock,'div','smPanel');
  let flowNav,flowCount,flowHome,flowStamp;
  if(flow){
    flowNav=el(dock,'div','phNav');
    flowHome=button(flowNav,'‹ 戻る',()=>{if(setupDraft)return cancelSetup();home();});
    button(flowNav,'ポーズ追加',()=>{poseTab=0;poseScope=all;go('流れ','pickPose');},'on');
    button(flowNav,'動き追加',()=>chooseMotion(),'violet');
    flowCount=button(flowNav,'合成内容',()=>go('合成中'));
    button(flowNav,'つなぎ',()=>{ids=all;go('つなぎ');});
    flowStamp=el(bar,'strong','phStamp');
    select(bar,'再生速度',['0.25倍','0.5倍','0.75倍','1倍','1.5倍'],3,i=>{
      rate=[.25,.5,.75,1,1.5][i];if(playing)loop();
    });
  }
  const row=()=>el(panel,'div','smRow');
  const pct=x=>(x-start)/span*100+'%';
  function cursor(){
    needle.style.left=pct(time);
    if(flow)flowStamp.textContent=beatLabel(time);
    touchEdit.textContent=(work?(Math.round(100+time/beat*100)/100)+'拍':fmt(time)+'秒')+' 編集';timing.textContent=fmt(a)+' – '+fmt(b)+' 秒';
    length.textContent=fmt(b-a)+'s';scrub.value=a;
    if(work){
      const count=n=>Math.round(n/beat*100)/100;
      timing.textContent=count(a+beat)+'拍 〜 '+(Math.abs(b-D)<.001?'終点':count(b+beat)+'拍');
      length.textContent=count(b-a)+'拍';
    }
    left.style.left=pct(a);right.style.left=pct(b);band.style.left=pct(a);band.style.width=(b-a)/span*100+'%';
  }
  function sync(){
    if(flow){
      flowCount.textContent='合成内容 '+rows.length;
      flowHome.hidden=page==='流れ'&&!sub;
      app.classList.toggle('phMain',flowHome.hidden);
      app.classList.toggle('phShelf',['pickPose','sources','open'].includes(sub)||page==='動き'&&!sub);
      app.classList.toggle('phDraft',!!preview);
      touchEdit.disabled=!!preview;
      timing.disabled=length.disabled=!!preview;
      workButton.disabled=!!preview;
      micTool.disabled=!!preview;
      flowNav.querySelectorAll('button').forEach(b=>{if(b!==flowHome)b.hidden=!!preview;});
    }
    back.disabled=!undo.length;forward.disabled=!redo.length;
    part.textContent=title(ids)+' ▾';dots.classList.toggle('on',pins);
    before.textContent=compare?'変更前':'比較';before.classList.toggle('violet',compare);
    tabs.forEach((v,i)=>v.classList.toggle('on',page===modeNames[i]&&!sub));
    tabs[4].textContent='合成中'+(rows.length?' '+rows.length:'');
    track.replaceChildren();
    for(const edge of work?Array.from({length:work.count+1},(_,i)=>i*beat):anim.bars[song].edges)if(edge>=start&&edge<=start+span){
      const mark=el(track,'i');mark.style.left=pct(edge);
      if(work&&edge<D-.001&&(beat/span*track.clientWidth>26||Math.round(edge/beat)%4===0))
        mark.textContent=Math.round(edge/beat)+1;
    }
    const blocks=(cues.steps.length?cues.steps:clip.parts).filter(v=>overlaps(v,start,start+span));
    for(const v of blocks){
      const box=el(track,'span','',v.label||v.name||'ステップ');
      box.style.left=pct(Math.max(start,v.at));box.style.width=(endOf(v)-Math.max(start,v.at))/span*100+'%';
    }
    rows.forEach((v,i)=>{
      if(!overlaps(v,start,start+span))return;
      if(v.type==='adjust'){
        const dot=el(track,'em','smDot smAdjust');dot.style.left=pct(peak(v));
      }
      if(v.type==='keys'||v.type==='phrase')for(const k of v.keys){
        const dot=el(track,'em','smDot');dot.style.left=pct(v.at+k.at*v.length);
      }
      const line=el(track,'b');line.style.cssText='left:'+pct(v.at)+';width:'+v.length/span*100+'%;bottom:'+(i%3*4+2)+'px;background:'+(i===selected?'#fff09c':v.type==='pose'?'#bd99ff':'#5ce3cf');
    });
    cursor();
  }
  let gesture;
  line.onpointerdown=e=>{
    e.preventDefault();stop();line.setPointerCapture(e.pointerId);
    const rect=line.getBoundingClientRect(),x=start+(e.clientX-rect.left)*span/rect.width;
    gesture={x:e.clientX,a,b,dx:span/rect.width,mode:setupDraft?'seek':e.target===left?'a':e.target===right?'b':x>=a&&x<=b?'move':'seek',seek:x};
  };
  line.onpointermove=e=>{
    const g=gesture;if(!g)return;
    const d=(e.clientX-g.x)*g.dx;if(Math.abs(d)<g.dx*3&&!g.moved)return;
    g.moved=true;
    if(g.mode==='a'){a=round(clamp(g.a+d,start,b-.04));time=a;}
    else if(g.mode==='b'){b=round(clamp(g.b+d,a+.04,start+span));time=b-.001;}
    else if(g.mode==='move'){a=round(clamp(g.a+d,start,start+span-(g.b-g.a)));b=round(a+g.b-g.a);time=a;}
    else time=clamp(g.seek+d,0,D);
    cursor();show(sample());
  };
  line.onlostpointercapture=()=>{
    if(!gesture)return;
    const g=gesture;gesture=null;
    if(!g.moved||g.mode==='seek'){
      time=clamp(g.moved?time:g.seek,0,D);
      if(!g.moved){
        const targets=rows.filter(v=>v.type==='adjust').map(peak);
        if(flow){
          targets.push(...rows.filter(v=>v.type==='phrase').flatMap(v=>v.keys.map(k=>when(v,k))));
          targets.push(a+Math.round((time-a)/(beat*frameStep))*beat*frameStep);
        }else if(work)targets.push(Math.round(time/beat)*beat);
        const nearest=targets.sort((x,y)=>Math.abs(x-time)-Math.abs(y-time))[0];
        if(Math.abs(nearest-time)<Math.min(.075,g.dx*7))time=clamp(nearest,0,D);
      }
      if(time<a||time>b){const x=clamp(time,0,D-(b-a));return setRange(x,x+b-a,true);}
    }
    if(work&&g.moved&&g.mode!=='seek'){
      const step=flow?beat*Math.min(.5,frameStep):beat/2;
      a=round(clamp(Math.round(a/step)*step,0,D-step));
      b=round(clamp(Math.round(b/step)*step,a+step,D));
    }
    if(page==='コマ'&&!sub&&(!g.moved||g.mode==='seek')){
      const slots=positions(keyLayer()?.keys||[],b-a,beat*frameStep);
      const distance=x=>Math.abs(a+x*(b-a)-time);
      frameX=slots.reduce((near,x)=>distance(x)<distance(near)?x:near);
      render();return;
    }
    frameX=0;selected=-1;replace='';render();
  };
  function rangePanel(){
    if(work){
      const count=row();el(count,'span','','開始拍');
      number(count,'開始拍',1+a/beat,n=>setRange((n-1)*beat,b,true),1,b/beat+.5,.5);
      el(count,'span','','長さ');
      number(count,'長さ（拍）',(b-a)/beat,n=>setRange(a,a+n*beat,true),.5,work.count,.5);
      button(count,'次の区間',()=>{const n=Math.min(b,D-(b-a));setRange(n,n+b-a,true);});
    }
    const r=row();el(r,'span','','開始');number(r,'開始秒',a,n=>setRange(n,b,true),0,b-.04);
    el(r,'span','','終了');number(r,'終了秒',b,n=>setRange(a,n,true),a+.04,D);
    const beats=row();
    for(const n of [.5,1,2,4,8])button(beats,n+'拍',()=>setRange(a,a+n*beat,true));
    const opts=row();
    const block=[...clip.routine?.regions||[],...clip.routine?.steps||[],...cues.steps,...clip.parts].find(v=>v.at<=time&&endOf(v)>time);
    if(block)button(opts,'動き全体',()=>setRange(block.at,endOf(block),true));
    button(opts,work?'全区間':'曲全体',()=>setRange(0,D,true));
    button(opts,'＋ 拡大',()=>{span=Math.max(.3,b-a+.04,span/2);focus();sync();});
    button(opts,'－ 縮小',()=>{span*=2;focus();sync();});
    button(row(),'この範囲で選ぶ',()=>go(page),'accent');
  }
  function partsPanel(){
    const wrap=el(panel,'div','smChoose');
    const map=el(wrap,'div','smMap');
    const lines=['M75 24L75 35','M75 61L75 92','M59 112H91','M49 55L19 105','M101 55L131 105',
      'M14 117L11 125','M136 117L139 125','M60 131L46 192','M90 131L104 192'];
    const regions=['頭','胸','腰','右腕','左腕','右手','左手','右脚','左脚'];
    map.innerHTML='<svg viewBox="0 0 150 208" aria-label="編集する部位">'+lines.map((d,i)=>{
      const on=choices[regions[i]].every(j=>ids.includes(j));
      return '<path role="button" data-zone="'+i+'" aria-label="'+regions[i]+'を選択" d="'+d+'" fill="none" stroke="'+(on?'#72efd9':'#9195c0')+'" stroke-linecap="round" stroke-width="'+[38,39,24,20,20,16,16,23,23][i]+'"/>';
    }).join('')+'</svg>';
    map.onclick=e=>{
      if(e.target.dataset.zone!=null){pick(choices[regions[e.target.dataset.zone]]);finishParts();}
    };
    const grid=el(wrap,'div','smGrid');
    for(const [name,list] of Object.entries(choices))button(grid,name,()=>{pick(list);finishParts();},same(ids,list)?'on':'');
    const r=row();
    select(r,'関節単位',['個別に選択',...joints,'腰位置','左指','右指'],0,i=>{if(i)pick([i-1]);});
    button(r,'複数選択',()=>{sub='multi';render();});
    button(r,'完了',finishParts,'accent');
  }
  function multiPanel(){
    const r=row();button(r,'全選択',()=>pick(all));button(r,'選択解除',()=>{ids=[];render();});
    button(r,'完了',()=>ids.length?finishParts():hint('部位を選んでください'),'accent');
    const grid=el(panel,'div','smGrid');
    for(const [n,group] of zones){
      const on=group.every(j=>ids.includes(j));
      button(grid,n,()=>{ids=on?ids.filter(j=>!group.includes(j)):[...new Set([...ids,...group])];render();},on?'on':'');
    }
    const detail=el(panel,'details');el(detail,'summary','','関節を個別に選択');
    const jointsGrid=el(detail,'div','smGrid');
    [...joints,'腰位置','左指','右指'].forEach((n,i)=>button(jointsGrid,n,()=>{
      ids=ids.includes(i)?ids.filter(j=>j!==i):[...ids,i];render();
    },ids.includes(i)?'on':''));
  }
  function tiles(items,animate=false){
    const grid=el(panel,'div','smTiles'),cells=[];
    if(!items.length)el(grid,'small','','候補がありません');
    for(const v of items){
      const tile=button(grid,'',()=>{
        v.pick();
        for(const cell of cells)cell.tile.classList.toggle('on',cell.tile===tile);
      },active()?.name===v.name?'on':'');
      tile.title=v.name;
      const c=el(tile,'canvas');c.width=c.height=112;el(tile,'span','',v.name);
      if(v.favorite){
        const star=el(tile,'i','fbStar');
        const syncStar=()=>{star.textContent=stars.has(v.favorite)?'★':'☆';};
        syncStar();star.title='お気に入りを切り替える';
        star.onclick=e=>{
          e.stopPropagation();
          if(stars.has(v.favorite))stars.delete(v.favorite);else stars.add(v.favorite);
          try{localStorage.setItem(starKey,JSON.stringify([...stars]));}catch{hint('この端末への保存ができません');}
          syncStar();if(poseTab===2)render();
        };
      }
      cells.push({tile,c,v});
    }
    let clock=0,index=0;
    function paint(now){
      if(!grid.isConnected)return;
      if(now-clock>70){
        const frame=Math.floor(now/150)%12;
        const offset=grid.scrollTop;
        const visible=cells.filter(({tile})=>tile.offsetTop+tile.offsetHeight>offset&&tile.offsetTop<offset+grid.clientHeight+10);
        let count=0;
        for(let i=0;i<visible.length;i++){
          const cell=visible[(index+i)%visible.length],{c,v}=cell;
          if(cell.done&&!animate)continue;
          if(animate&&cell.cache?.[frame]){
            const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
            ctx.drawImage(cell.cache[frame],0,0);continue;
          }
          if(count>=3)continue;
          if(v.hand!=null)rig.handTile(c,side==='左'?'l':'r',v.hand);
          else{
            const p=clone(v.frame(animate?frame/12:.5));p.fill(0,75,79);
            if(v.face){rig.apply(p,true,male,true);rig.closeup(c,'neck',true);}
            else rig.card(c,p,true,male,v.close);
          }
          if(animate){
            const cached=c.cloneNode();cached.getContext('2d').drawImage(c,0,0);
            (cell.cache??=[])[frame]=cached;
          }
          cell.done=true;count++;
        }
        if(animate)for(const cell of cells)if(cell.cache&&!visible.includes(cell))cell.cache=null;
        index+=count;clock=now;
        if(count)show(sample());
        if(!animate&&!count){painting=0;return;}
      }
      painting=requestAnimationFrame(paint);
    }
    grid.onscroll=()=>{if(!painting)painting=requestAnimationFrame(paint);};
    painting=requestAnimationFrame(paint);
  }
  let editing,poseTab=0;
  const starKey='town:studio:favoritePoses';
  let stars=new Set();
  try{stars=new Set(JSON.parse(localStorage.getItem(starKey)||'[]'));}catch{}
  // Leave the live draft, its selection and its history untouched while composing.
  let liveDraft,setupDraft,work=null,clicks=false,metronome,playingBeat=-1,frameStep=1,frameX=0;
  let createBpm=120,createCount=8,saveType='動き',saveRange=false;
  function clickBeat(n){
    if(!metronome||n===playingBeat)return;
    playingBeat=n;
    const o=metronome.createOscillator(),g=metronome.createGain(),now=metronome.currentTime;
    o.frequency.value=n%4?820:1260;
    g.gain.setValueAtTime(.13,now);g.gain.exponentialRampToValueAtTime(.0001,now+.045);
    o.connect(g).connect(metronome.destination);o.start();o.stop(now+.05);
  }
  function clock(){
    scrub.max=D;
    workButton.textContent=work?'作品 ▾':flow?'曲なし・作品':'新規・作品';
    commit.textContent=work?'保存':'反映';
    closeButton.textContent=work?'ライブへ':'取消';
    app.classList.toggle('smFree',!!work);
  }
  function draft(){
    return {clip,cues,locks,ids,rows,original,prior,undo,redo,selected,a,b,time,start,span,page,
      pins,frameX,motion,work,beat,frameStep,source,from,to,targetOnly,poseTab,category,clicks};
  }
  function restoreDraft(state){
    stop();
    ({clip,cues,locks,ids,rows,original,prior,undo,redo,selected,a,b,time,start,span,page,
      pins,frameX,motion,work,beat,frameStep,source,from,to,targetOnly,poseTab,category,clicks}=state);
    D=clip.duration;compare=false;rig.pins(pins);clock();
  }
  function cancelSetup(){
    restoreDraft(setupDraft);setupDraft=null;go(page,'project');
  }
  function startBlank(setup,scope){
    if(setupDraft.work&&setupDraft.rows!==setupDraft.work.saved&&
      !confirm('保存していない作品の変更を破棄しますか？'))return;
    if(!setupDraft.work)liveDraft=setupDraft;
    setupDraft=null;
    loadProject({...setup,ids:scope},'');
  }
  function workspace(project,name=''){
    stop();
    if(!work)liveDraft=draft();
    else if(rows!==work.saved&&!confirm('保存していない作品の変更を破棄しますか？'))return;
    loadProject(project,name);
  }
  function beginSetup(){
    // The setup screen itself owns a silent timeline, including playback and
    // scrubbing. Keep the previous draft intact until the user chooses a scope.
    setupDraft=draft();
    loadProject({bpm:createBpm,count:createCount},'');
  }
  function loadProject(project,name){
    stop();toast.hidden=true;
    const {bpm,count}=project;
    beat=60/bpm;D=round(count*beat);
    const standing=rig.profile().body().build(defaults(),Array(80).fill(0));
    clip={...empty('gap',D),still:neutral(standing)};
    cues={steps:[],poses:[]};locks=[];ids=project.ids||all;
    pins=false;rig.pins(false);rig.select(-1);motion=same(ids,lower)?'ステップ':'ダンス';
    rows=structuredClone(project.rows||[]);original=rows;prior=null;undo=[];redo=[];
    work={bpm,count,name,saved:rows};
    a=0;b=D;time=start=frameX=0;span=D;selected=-1;compare=false;frameStep=1;
    source=0;from=to=0;targetOnly=false;poseTab=0;category=0;
    if(setupDraft)clicks=false;
    clock();go(flow?'流れ':rows.length?'合成中':'コマ',setupDraft?'create':'');
  }
  function backLive(paste=false){
    if(!work)return;
    let item,label,scopeIds;
    if(paste){
      if(!rows.length)return hint('先に動きを追加してください');
      scopeIds=(pasteScope||projectParts()).filter(i=>!liveDraft.locks.includes(i));
      if(!scopeIds.length)return hint('ライブでこの部位が固定されています');
      item=record(a,b);label=work.name||'自作振付';
    }
    if(rows!==work.saved&&!confirm(paste?'選択範囲をライブに移します。未保存の編集用コマは破棄しますか？':'未保存の作品を破棄してライブに戻りますか？'))return;
    restoreDraft(liveDraft);liveDraft=null;go(page);
    if(item){
      ids=scopeIds;
      add(layer({type:'move',item,ids,name:label,fit:'fit'}));
      page=flow?'流れ':'合成中';render();loop(true);
    }
  }
  function record(x,y){
    const item=anim.capture({...clip,studioMix:rows},x,y);
    if(work)item.studioFrame=true;
    return item;
  }
  function projectParts(){
    return [...new Set(rows.filter(v=>v.type!=='repair'&&overlaps(v,a,b)).flatMap(v=>v.ids))];
  }
  function projectPanel(){
    const top=row();
    button(top,'＋ 新規作成',beginSetup,'accent');
    button(top,'作品を開く',()=>go(page,'open'));
    button(top,'編集に戻る',()=>go(page));
    if(!work){
      el(panel,'small','','ライブ編集中です。「＋ 新規作成」で空のタイムラインに切り替わります。');
      button(row(),'選択区間を素材に保存',()=>openSave(true));
      return;
    }
    const r=row();
    el(r,'strong','',work.name||'新しい振付');
    button(r,work.bpm+' BPM ・ '+work.count+'拍',()=>go(page,'tempo'));
    button(r,clicks?'拍音 ON':'拍音 OFF',()=>{clicks=!clicks;render();},clicks?'on':'');
    button(row(),'作品を保存',()=>openSave(false),'violet');
    const put=row();
    button(put,pasteScope?title(pasteScope)+' ▾':'編集した部位 ▾',()=>{ids=pasteScope||projectParts();chooseParts('project');},'on');
    button(put,'選択範囲をライブへ配置',()=>backLive(true));
    el(panel,'small','','ライブの '+fmt(liveDraft.a)+'〜'+fmt(liveDraft.b)+' 秒に長さを合わせます。');
  }
  function setupPanel(){
    const edit=sub==='tempo',r=row();
    el(r,'strong','',edit?'テンポ・長さ':'曲なしで新規作成');
    button(r,'戻る',edit?()=>go(page,'project'):cancelSetup);
    const vals=row();el(vals,'span','','BPM');
    const bpm=number(vals,'BPM',edit?work.bpm:createBpm,()=>{},30,300,1);
    el(vals,'span','','拍数');
    const count=number(vals,'拍数',edit?work.count:createCount,()=>{},1,128,1);
    const fast=row();
    for(const v of [4,8,16,32,64])button(fast,v+'拍',()=>{count.value=v;preview();});
    function preview(){
      if(edit)return;
      stop();
      const setup=read();
      Object.assign(work,setup);
      beat=60/setup.bpm;D=round(setup.count*beat);clip.duration=D;
      time=start=a=0;b=span=D;clock();sync();show(sample());
    }
    for(const input of [bpm,count])input.addEventListener('change',preview);
    const next=row();
    const read=()=>{
      createBpm=clamp(Math.round(+bpm.value)||120,30,300);
      createCount=clamp(Math.round(+count.value)||8,1,128);
      return {bpm:createBpm,count:createCount};
    };
    if(edit){
      el(panel,'small','','今の配置を全体の長さに合わせて伸縮します。');
      button(next,'変更する',()=>{
        const setup=read(),duration=round(setup.count*60/setup.bpm),r=duration/D;
        keep(retime(rows,r),selected);
        work={...work,...setup};beat=60/work.bpm;D=duration;clip={...clip,duration};
        a*=r;b*=r;time*=r;span*=r;start*=r;clock();go(page);
      },'accent');
    }else{
      if(flow){button(next,'作り始める',()=>startBlank(read(),all),'accent');return;}
      button(next,'ステップを作る',()=>startBlank(read(),lower),'violet');
      button(next,'全身で作る',()=>startBlank(read(),all),'accent');
    }
  }
  function openSave(partial){
    saveRange=partial;
    const onlyLegs=rows.length&&rows.every(v=>v.ids.every(j=>lower.includes(j)));
    saveType=(partial?ids.length&&ids.every(j=>lower.includes(j)):onlyLegs)?'ステップ':'動き';
    go(page,'saveWork');
  }
  function savePanel(){
    const top=row();
    if(work)button(top,'作品全体',()=>{saveRange=false;render();},saveRange?'':'on');
    button(top,'選択範囲',()=>{saveRange=true;render();},saveRange?'on':'');
    button(top,'戻る',()=>go(page));
    const r=row(),input=el(r,'input');input.placeholder='作品名';input.maxLength=64;
    input.value=saveRange?'':work?.name||'';
    select(r,'保存する種類',['動き','ステップ'],saveType==='動き'?0:1,i=>saveType=i?'ステップ':'動き');
    el(panel,'small','',saveRange?'この区間の動きを素材として辞書に保存します。':'コマと重ねた動きを含めて保存。作品から再編集できます。');
    button(row(),'辞書に保存',()=>{
      const name=input.value.trim();
      if(!name)return hint('作品名を入力してください');
      if(work&&!rows.length)return hint('先に動きを追加してください');
      const existing=library.find(v=>v.name===name&&v.type!=='ポーズ');
      if(existing&&(!existing.studioProject||saveRange||name!==work?.name))return hint('同じ名前があります。別の名前を入力してください');
      if(existing&&!confirm('「'+name+'」を上書きしますか？'))return;
      try{
        const item=record(saveRange?a:0,saveRange?b:D);
        const project=saveRange?null:{bpm:work.bpm,count:work.count,rows:structuredClone(rows),ids:ids.slice()};
        saveWork({name,type:saveType,clip:item,...(project?{studioProject:project}:{})},existing);
        if(project){work.name=name;work.saved=rows;}
        go(page);hint('「'+name+'」を保存しました');
      }catch(e){hint(e.message);}
    },'accent');
  }
  function openPanel(){
    const r=row();el(r,'strong','','保存した作品');button(r,'戻る',()=>go(page,'project'));
    const list=library.filter(v=>v.studioProject).reverse();
    if(!list.length)el(panel,'small','','作品全体を保存すると、ここから再編集できます。');
    tiles(list.map(v=>({name:v.name,frame:u=>sample(u*v.clip.duration,v.clip),pick:()=>workspace(v.studioProject,v.name)})),true);
  }
  // Each strip is one independently removable layer. A key owns the easing
  // to the next key, so deleting a key also removes its old transition.
  const keyLayer=()=>active()?.type==='keys'&&Math.abs(a-active().at)<.001&&Math.abs(b-endOf(active()))<.001?active():null;
  const atFrame=()=>a+frameX*(b-a);
  const frameTime=()=>Math.max(a,Math.min(b-.000001,atFrame()));
  const frameLabel=x=>x===1?'終点':Math.round((1+(x*(b-a)+(work?a:0))/beat)*100)/100+'拍';
  function frameSample(){
    const v=keyLayer();
    return sample(frameTime(),{...clip,studioMix:v?rows.slice(0,selected+1):rows});
  }
  function changeKey(value,at=frameX,extra=[]){
    const v=keyLayer(),scope=[...new Set([...(v?.ids||available(ids)),...available(extra)])];
    if(!scope.length)return hint('部位を選んでください');
    const keys=putKey(v?.keys||[],at,value);
    if(!keys.length){remove(selected);return;}
    const layerData=v||layer({type:'keys',ids:scope,name:title(scope)+'・コマ',enter:0,leave:0});
    const next=rows.slice(),index=v?selected:rows.length;
    next[index]={...layerData,keys,ids:scope};
    keep(next,index);frameX=at;time=frameTime();go('コマ');
  }
  function editKey(kind){
    stop();cancelAnimationFrame(painting);compare=false;
    const v=keyLayer(),keys=v?.keys||[],current=keyAt(keys,frameX);
    const initial=frameSample(),scope=v?.ids||available(ids);
    if(!scope.length)return hint('適用部位を選択してください');
    let existing;
    if(kind==null){
      const nearest=current||keys.findLast(k=>k.at<frameX)||keys[0];
      const base=structuredClone(nearest?.base||defaults());
      base.toes=initial.toes;
      if(initial[76]>.001){base.kind=2;base.height=Math.round(initial[76]*100);}
      else if(base.kind===2)base.kind=0;
      existing={base};
    }
    editing=foundationUI({app,view,rig,male,initial,existing,kind,locks,
      range:frameLabel(frameX)+' ・ '+title(scope),
      finish:(value,opened)=>{
        editing();editing=null;rig.pins(pins);
        if(!value)return render();
        changeKey({...value,p:neutral(value.p),style:current?.style},frameX,changedParts(opened,value.p));
      }});
  }
  function pickFrame(){
    const top=row();
    button(top,'戻る',()=>go('コマ'));
    for(const [i,n] of ['基本姿勢','既存','自作・★'].entries())
      button(top,n,()=>{poseTab=i;render();},poseTab===i?'on':'');
    if(!poseTab)return stanceGrid(panel,k=>editKey(k));
    const cards=[];
    const offer=(name,pose)=>cards.push({name,frame:pose,pick:()=>{
      const p=pose().slice();p.fill(0,75,79);
      changeKey({name,p:neutral(p),style:keyAt(keyLayer()?.keys||[],frameX)?.style});
    }});
    if(poseTab===2)for(const v of library.filter(v=>v.type==='ポーズ'))offer(v.name,()=>sample(0,v.clip));
    names.forEach((n,i)=>{if(poseTab===1||stars.has('builtin:'+i))offer(n,()=>builtin(i));});
    tiles(cards);
  }
  function framesPanel(){
    const v=keyLayer(),keys=v?.keys||[],current=keyAt(keys,frameX);
    const top=row();
    button(top,title(v?.ids||ids)+' ▾',()=>chooseParts('',true),'on');
    select(top,'コマの間隔',['½拍','1拍','2拍','4拍'],[.5,1,2,4].indexOf(frameStep),i=>{
      frameStep=[.5,1,2,4][i];render();
    });
    button(top,'＋ 別の動き',()=>{selected=-1;frameX=0;time=a;chooseParts();hint('重ねる部位を選んでください');});
    const strip=el(panel,'div','smKeys');
    frameX=tick(frameX);
    const slots=positions(keys,b-a,beat*frameStep);
    if(!slots.includes(frameX))slots.push(frameX);
    let here;
    const thumbnails=[];
    for(const x of slots.sort((a,b)=>a-b)){
      const key=keyAt(keys,x);
      const cell=button(strip,'',()=>{
        stop();frameX=x;time=frameTime();compare=false;render();
      },frameX===x?'on':'');
      cell.setAttribute('aria-label',frameLabel(x)+(key?'の姿勢':'に追加'));
      if(frameX===x)here=cell;
      if(key||frameX===x){
        const c=el(cell,'canvas');c.width=c.height=92;
        thumbnails.push({cell,x,c});
      }else el(cell,'b','','＋');
      el(cell,'span','',frameLabel(x));
      if(key)cell.classList.add('filled');
    }
    if(here)strip.scrollLeft=here.offsetLeft-(strip.clientWidth-here.offsetWidth)/2;
    function drawCards(){
      for(const card of thumbnails){
        const {cell,c,x}=card;
        if(card.done||cell.offsetLeft+cell.offsetWidth<strip.scrollLeft||cell.offsetLeft>strip.scrollLeft+strip.clientWidth)continue;
        const pose=sample(Math.min(b-.000001,a+x*(b-a)),{...clip,studioMix:v?rows.slice(0,selected+1):rows});
        pose.fill(0,75,79);rig.card(c,pose,true,male);card.done=true;
      }
      show(sample());
    }
    time=frameTime();drawCards();strip.onscroll=drawCards;cursor();
    const edit=row();
    button(edit,current?'姿勢を編集':'ここで作る',()=>editKey(),'accent');
    button(edit,'ポーズを選ぶ',()=>{poseTab=1;go(page,'framePick');});
    if(current)button(edit,'削除',()=>changeKey(null),'danger');
    else button(edit,'今の姿勢を置く',()=>changeKey({name:'現在',p:neutral(frameSample())}));
    if(keys.length){
      const tools=row();
      const origin=keys.findLast((k,i)=>k.at<=frameX&&i<keys.length-1)||keys[0];
      select(tools,'次のコマへのつなぎ',['自然','一定','キレ','タメ','止める'].map(n=>'つなぎ・'+n),[...styles,'hold'].indexOf(origin.style||v.style),i=>{
        const newKey={...origin,style:[...styles,'hold'][i]};
        changeKey(newKey,origin.at);loop();
      });
      button(tools,'先頭で閉じる',()=>{
        if(keyAt(keys,1)&&!confirm('終点を先頭と同じ姿勢にしますか？'))return;
        changeKey({...keys[0]},1);loop();
      });
      button(tools,'区間再生',()=>loop(),'violet');
    }else el(panel,'small','','拍をタップして姿勢を決めると、次の姿勢まで自動でつながります。');
  }
  function openBase(kind,old){
    stop();cancelAnimationFrame(painting);compare=false;
    const initial=sample(mid());
    if(old){
      const at=rows.indexOf(old);
      const frame=sample(mid(),{...clip,studioMix:rows.slice(0,at+1)});
      for(let i=0;i<75;i++)initial[i]=frame[i];
      initial[79]=frame[79];
    }
    const scope=old?.ids||available(ids);
    editing=foundationUI({app,view,rig,male,initial,locks,existing:old,kind,
      range:fmt(a)+'〜'+fmt(b)+'秒',
      finish:(value,opened)=>{
        editing();editing=null;rig.pins(pins);
        if(value){
          if(old){selected=rows.indexOf(old);replace='basic';}
          const entry=old?{...old}:{...layer({type:'pose',ids:scope}),enter:0,leave:0};
          add({...entry,...value,ids:[...new Set([...scope,...available(changedParts(opened,value.p))])],name:'基本・'+value.name},'basic');
          page='ポーズ';sub='';poseTab=0;
        }
        render();
      }});
  }
  function posePanel(){
    const nav=row();
    ['基本姿勢','既存ポーズ','自作・お気に入り'].forEach((label,i)=>button(nav,label,()=>{
      poseTab=i;category=i===2?11:0;replace='';render();
    },poseTab===i?'on':''));
    if(!poseTab){
      const current=active()?.base?active():rows.findLast(v=>v.base&&overlaps(v,a,b));
      if(current)button(nav,'再編集',()=>{a=current.at;b=endOf(current);openBase(null,current);},'violet');
      stanceGrid(panel,k=>openBase(k));
      const r=row();
      button(r,'現在の姿勢を保存',()=>go(page,'store'));
      button(r,'適用 '+title(ids),()=>go(page,'parts'),'on');
      return;
    }
    const top=row();
    select(top,'ポーズの種類',cats,category,i=>{category=i;poseTab=i===11?2:1;replace='';render();});
    if(sides.includes(category))for(const s of ['右','両方','左'])button(top,s,()=>{side=s;replace='';render();},side===s?'on':'');
    else button(top,'適用 '+title(ids),()=>go(page,'parts'),'on');
    button(top,'保存',()=>go(page,'store'));
    const base=sample(time),key='pose'+category+side+ids;
    const make=(name,pick,scope,opts={})=>({name,...opts,frame:pick,pick:()=>{
      const v=layer({name,type:'pose',p:pick().slice(),ids:available(scope)});
      add(v,key);
    }});
    if(category===11){
      const own=library.filter(v=>v.type==='ポーズ').map(v=>make(v.name,()=>sample(0,v.clip),ids));
      const saved=[...stars].filter(key=>key.startsWith('builtin:')).map(key=>+key.slice(8))
        .filter(i=>names[i]).map(i=>make(names[i],()=>builtin(i),ids,{favorite:'builtin:'+i}));
      if(!own.length&&!saved.length)el(panel,'small','','既存ポーズの ☆ を押すとここに追加されます');
      return tiles([...saved,...own]);
    }
    if(category===0){
      const cards=presets[0].map(([name,i])=>make(name,()=>{
        const p=clone(base);
        if(i>0)p.splice(0,75,...builtin(i).slice(0,75));
        else{
          for(let j=0;j<18;j++)p.splice(j*4,4,...rig.neutral(j));
          rig.apply(p,true,male,true);
          for(const s of [-1,1]){
            rig.poseLimb(p,s<0?6:9,[s*.14,-1,0]);
            rig.poseLimb(p,s<0?12:15,[i===-1?s*.34:0,-1,0]);
          }
        }
        rig.profile().settle(p,true);return p;
      },ids));
      return tiles(cards.concat(names.map((name,i)=>make(name,()=>builtin(i),ids,{favorite:'builtin:'+i}))));
    }
    const which=sides.includes(category)?(side==='両方'?[0,3]:side==='右'?[0]:[3]):[0];
    const list=which.flatMap(k=>{
      const j=joint[category]+k;
      return category===4?[k?19:20]:category===5?[4,5]:category===1||category===8?[j,j+1]:[j];
    });
    tiles(presets[category].map(([name,x,y,z])=>make(name,()=>{
      const p=clone(base);
      for(const k of which){
        const j=joint[category]+k,s=k?1:-1;
        const put=(i,q)=>p.splice(4*i,4,...q),dir=d=>d&&[d[0]*s,d[1],d[2]];
        const load=()=>rig.apply(p,true,male,true);load();
        if(category===1||category===8)rig.poseLimb(p,j,dir(x),dir(y));
        else if(category===2||category===9)rig.poseLimb(p,j-1,null,null,x);
        else if(category===4){const h=hands(p[79]);h[k?'l':'r']=x;p[79]=encode(h);}
        else if(category===5){
          for(const i of [4,5]){load();put(i,rig.neck(i,[x,y,z],male));}
        }else if(category===6||category===7){
          put(j,rig.neutral(j));load();rig.partMove(p,j,[0,0,0],[x,y,z],true,new Set(),[]);
        }else put(j,rig.rotate(j,rig.neutral(j),x,y*(x===0?1:-s)*Math.PI/180,'character'));
      }
      return p;
    },list,{face:category===5,close:[2,3,6].includes(category),hand:category===4?x:null})));
  }
  function motionPanel(){
    const r=row(),categories=['ダンス','ステップ','頭','腕・手','胸・腰','自作'];
    if(flow)categories.push('移動','回転','ジャンプ');
    select(r,'動きの種類',categories,categories.indexOf(motion),i=>{
      motion=categories[i];replace='';ids=[all,lower,[4,5],subsets.両腕,[0,1,2,3,4,18],all,[18],lower,lower][i];render();
    });
    button(r,title(ids)+' ▾',()=>go(page,'parts'),'on');
    if(flow){
      if(replaceIndex<0)button(r,'範囲コピー',()=>go('コピー'));
      if(motion==='移動'){
        const grid=el(panel,'div','phPaths');
        for(const [k,name,icon] of routes.filter(r=>['circle','arc','ellipse','eight','line','zig','side','back'].includes(r[0]))){
          const v=layer({...travel(k,a,b-a),...range(),type:'path',enter:0,leave:0});
          const item=button(grid,'',()=>audition(v));el(item,'b','',icon);el(item,'span','',name);
        }
        return;
      }
    }else button(r,'＋ 重ねる',()=>{replace='';hint('次の動きを追加します。同じ部位は比率を調整できます');});
    if(!flow&&motion==='ステップ')button(r,'＋ 作る',()=>{selected=-1;frameX=0;ids=lower;go('コマ');},'violet');
    const key='motion'+motion+ids;
    function move(name,item){
      const stepMotion=['ステップ','回転','ジャンプ'].includes(motion),repeat=work&&stepMotion&&b-a>item.duration+.002;
      const parts=stepMotion&&gestureStep(item.step)&&same(ids,lower)?[...ids,...subsets.両腕]:ids;
      return {name,frame:u=>sample(u*item.duration,item),pick:()=>add(layer({type:'move',item,name,ids:available(parts),stepMotion,blend:.5,
        fit:repeat?'repeat':'fit',...(work&&a===0&&b===D?{enter:0,leave:0}:{})}),key,true)};
    }
    if(motion==='自作')return tiles(library.filter(v=>v.type!=='ポーズ'&&v.clip?.duration).map(v=>move(v.name,v.clip)),true);
    if(motion==='ダンス')return tiles(catalog.acts.map((v,i)=>move(v.name,{...empty('d:'+(24+i),8*beat),revue:true})),true);
    if(flow&&['回転','ジャンプ'].includes(motion)){
      const turn=motion==='回転';
      return tiles(catalog.steps.flatMap((name,i)=>{
        if(!(turn?[15,27].includes(i):/ジャンプ|跳|ホップ|スキップ/.test(name)||i===16))return [];
        const {beats,lead}=cycle(i);
        return [move(name,{...empty('combo',beats*beat),step:i,sequence:[92],beats,lead,single:true})];
      }),true);
    }
    if(motion==='ステップ')return tiles([...library.filter(v=>v.type==='ステップ').map(v=>move('★ '+v.name,v.clip)),...catalog.steps.map((name,i)=>{
      const {beats,lead}=cycle(i);
      return move(name,{...empty('combo',beats*beat),step:i,sequence:[92],beats,lead,single:true});
    })],true);
    const kinds=motion==='頭'?[28,29,3,0,1,2]:motion==='腕・手'?[30,31,4,5,6,7,8,21,22,23,24]:[9,10,11,12,13,14,15,16,17,18,19,20,26,27];
    const base=sample();
    tiles(kinds.map(k=>{
      const name=isolations[k],scope=available(isoIds(k).filter(j=>ids.includes(j)));
      const v=layer({name,type:'iso',kind:k,ids:scope,period:beat*2,amp:1,style:'soft'});
      const c={...empty('gap',1),still:anim.relative(base.slice()),studioMix:[{...v,ids:isoIds(k),period:1,at:0,length:1,enter:0,leave:0}]};
      return {name,frame:u=>sample(u,c),pick:()=>scope.length?add(v,key,true):hint('適用部位を「全身」か対象の部位に変更してください')};
    }),true);
  }
  let from=0,to=0,fit=0,mirror=false,style=0,enter=.15,leave=.15,outside=false,targetOnly=false;
  function copyPanel(){
    const r=row(),sources=['現在の振付','ショート','ロング',...catalog.acts.map(v=>v.name)];
    select(r,'コピー元',sources,source,i=>{source=i;from=to=0;render();});
    button(r,'絵で選ぶ',()=>go(page,'sources'),'violet');
    button(r,title(ids)+' ▾',()=>go(page,'parts'),'on');
    const src=source===0?songClip():source<3?data(source===1?'short':'long'):empty('d:'+(source+21),8*beat);
    const cut=row();let x=source?from:a,y=source?to||src.duration:b;
    const film=el(panel,'div','smFilm');
    for(let i=0;i<6;i++){
      const canvas=el(film,'canvas');canvas.width=canvas.height=90;
      const at=source?src.duration*(i+.5)/6:x+(y-x)*(i+.5)/6;
      const p=sample(at,src);p.fill(0,75,79);
      rig.card(canvas,p,true,male);
      canvas.onclick=()=>{stop();show(sample(at,src));};
    }
    show(sample());
    if(source){
      const shade=el(film,'div','smBand'),lo=el(film,'b','smGrip','┃'),hi=el(film,'b','smGrip','┃');
      const mark=()=>{
        lo.style.left=shade.style.left=100*x/src.duration+'%';
        hi.style.left=100*y/src.duration+'%';shade.style.width=100*(y-x)/src.duration+'%';
      };
      mark();
      for(const grip of [lo,hi]){
        grip.onpointerdown=e=>{stop();grip.setPointerCapture(e.pointerId);};
        grip.onpointermove=e=>{
          if(!grip.hasPointerCapture(e.pointerId))return;
          const r=film.getBoundingClientRect(),at=round((e.clientX-r.left)/r.width*src.duration);
          if(grip===lo)x=clamp(at,0,y-.04);else y=clamp(at,x+.04,src.duration);
          mark();show(sample(grip===lo?x:y-.001,src));
          cut.querySelectorAll('input').forEach((v,i)=>v.value=round(i?y:x));
        };
        grip.onlostpointercapture=()=>{from=x;to=y;render();};
      }
      el(cut,'span','','元');
      number(cut,'コピー開始',x,n=>{from=n;render();},0,y-.04);
      el(cut,'span','','〜');
      number(cut,'コピー終了',y,n=>{to=n;render();},x+.04,src.duration);
      button(cut,'▶ 元',()=>{
        stop();const begin=performance.now();play.textContent='Ⅱ 停止';
        function tick(now){show(sample(x+(now-begin)/1000%(y-x),src));playing=requestAnimationFrame(tick);}
        playing=requestAnimationFrame(tick);
      });
    }else el(cut,'span','','上の帯でコピーする区間を指定');
    button(cut,'部位コピー',()=>{
      stop();const item=anim.capture(src,x,y);if(work&&!source)item.studioFrame=true;
      buffer={item,ids:ids.slice(),name:sources[source]+' '+fmt(x)+'〜'+fmt(y)+'秒'};
      mirror=false;source=0;replace='';render();hint('貼り付け先の区間を上の帯で選択');
    },'accent');
    if(!buffer){el(panel,'small','','見本をタップで姿勢を確認。コピー後に貼り付け先を選びます。');return;}
    const info=row(),c=el(info,'canvas');c.width=c.height=100;
    rig.card(c,sample(buffer.item.duration*.5,buffer.item),true,male);show(sample());
    el(info,'span','',title(buffer.ids)+' ・ '+buffer.name);
    const dest=row();
    select(dest,'長さの合わせ方',['区間に合わせる','繰り返す','元の速度'],fit,i=>fit=i);
    button(dest,'左右反転',()=>{mirror=!mirror;render();},mirror?'on':'');
    button(dest,'貼り付け',()=>{
      const {item}=buffer,list=available(mirror?buffer.ids.map(i=>reflected[i]):buffer.ids);
      if(!list.length)return hint('対象部位が固定中です');
      if(flow)page='動き';
      add(layer({type:'move',name:title(list)+' コピー',ids:list,item,fit:['fit','repeat','raw'][fit],
        ...(fit===2?{length:Math.min(b-a,item.duration)}:{}),...(mirror?{mirror:rig.reflection()}:{})}),'paste',true);
    },'accent');
  }
  const styles=['soft','linear','sharp','wait'];
  function curve(parent,kind){
    const canvas=el(parent,'canvas','smCurve');canvas.width=180;canvas.height=48;
    const ctx=canvas.getContext('2d');ctx.strokeStyle='#79eed8';ctx.lineWidth=3;ctx.beginPath();
    for(let i=0;i<=90;i++)ctx.lineTo(2+i*1.94,43-ease(i/90,kind)*37);
    ctx.stroke();
  }
  function joinPanel(){
    const scope=row();
    if(!flow)button(scope,'コマでつなぐ',()=>{
      const scope=available(ids);
      if(!scope.length)return hint('部位を選んでください');
      frameX=0;
      if(!keyLayer()){
        const keys=[Math.max(0,a-.00001),Math.min(D-.00001,b)].map((x,i)=>{
          const pose=sample(x);
          return {at:i,name:i?'終点':'始点',p:neutral(pose),style:styles[style]};
        });
        keep([...rows,layer({type:'keys',ids:scope,name:title(scope)+'・つなぎ',keys,enter:0,leave:0})]);
      }
      go('コマ');loop();
    },'accent');
    button(scope,title(ids)+' ▾',()=>go(page,'parts'),'on');
    button(scope,'区間全体',()=>{targetOnly=false;render();},targetOnly?'':'violet');
    if(active())button(scope,'選択中のみ',()=>{targetOnly=true;render();},targetOnly?'violet':'');
    function applyJoin(reset=false){
      stop();
      const matches=v=>v.type!=='mic'&&v.type!=='adjust'&&overlaps(v,a,b)&&(!targetOnly||!active()||v===active())&&v.ids.some(j=>ids.includes(j));
      const next=[];
      let count=0;
      for(const v of rows){
        if(v.type==='adjust'&&(!targetOnly||v===active())&&peak(v)>=a&&peak(v)<b&&v.ids.some(j=>ids.includes(j))){
          const x=peak(v),start=Math.max(a,x-(reset?beat:enter)),end=Math.min(b,x+(reset?beat:leave));
          const rest=v.ids.filter(j=>!ids.includes(j));
          if(rest.length)next.push({...v,ids:rest});
          const length=Math.max(.000001,end-start);
          next.push({...v,ids:v.ids.filter(j=>ids.includes(j)),at:start,length,center:(x-start)/length,style:reset?'soft':styles[style]});
          count++;continue;
        }
        if(!matches(v)){next.push(v);continue;}
        if(v.type==='phrase'){
          const keys=v.keys.map((k,i)=>{
            if(when(v,k)>=b||i+1<v.keys.length&&when(v,v.keys[i+1])<=a)return k;
            const curves={...k.curves};
            for(const j of k.ids)if(ids.includes(j))curves[j]=reset?'soft':styles[style];
            return {...k,curves,style:k.ids.every(j=>ids.includes(j))?(reset?'soft':styles[style]):k.style};
          });
          next.push({...v,keys});count++;continue;
        }
        // A local join must not change the fades at either end of a longer clip.
        if(!targetOnly&&v.at<a-.000001&&endOf(v)>b+.000001&&v.type!=='repair'&&v.type!=='keys'){
          next.push(v);continue;
        }
        if(v.type==='repair'){
          const idsLeft=v.ids.filter(j=>!ids.includes(j));
          if(idsLeft.length)next.push({...v,ids:idsLeft});
          const shared=v.ids.filter(j=>ids.includes(j));
          if(v.at<a)next.push({...v,ids:shared,length:a-v.at});
          if(endOf(v)>b)next.push({...v,ids:shared,at:b,length:endOf(v)-b});
          continue;
        }
        count++;
        const other=v.ids.filter(j=>!ids.includes(j));
        if(other.length)next.push({...v,ids:other});
        if(v.type==='keys'){
          const keys=v.keys.map((k,i)=>{
            const next=v.keys[i+1];
            if(!next||v.at+next.at*v.length<=a||v.at+k.at*v.length>=b)return k;
            return {...k,style:reset?'soft':styles[style]};
          });
          next.push({...v,keys,ids:v.ids.filter(j=>ids.includes(j)),
            enter:reset?0:enter,leave:reset?0:leave,outside:reset?false:outside});
          continue;
        }
        const duration=work&&v.at===0&&endOf(v)===D?0:Math.min(.15,v.length*.22);
        const whole=work&&!targetOnly&&v.at===0&&Math.abs(endOf(v)-D)<.001;
        next.push({...v,ids:v.ids.filter(j=>ids.includes(j)),enter:whole||!targetOnly&&v.at<a?v.enter:reset?duration:enter,
          leave:whole||!targetOnly&&endOf(v)>b?v.leave:reset?duration:leave,
          style:reset?'soft':styles[style],outside:reset?false:outside});
      }
      if(!targetOnly||!active()){
        const points=[...cues.steps,...cues.poses,...clip.parts,...Object.values(clip.layers||{}).flat(),
          ...clip.routine?.steps||[],...clip.routine?.poses||[],...clip.routine?.regions||[]];
        const cuts=[...new Set(points.flatMap(v=>[v.at,endOf(v)]).filter(n=>n>a+.001&&n<b-.001))];
        const inner=x=>x>a+.001&&x<b-.001;
        const scope=available(ids).filter(j=>cuts.length||next.some(v=>v.type!=='adjust'&&v.type!=='repair'&&v.type!=='phrase'&&
          v.ids.includes(j)&&(inner(v.at)||inner(endOf(v)))));
        if(scope.length&&!reset&&(enter||leave))
          next.push({...range(),name:'区間のつなぎ',type:'repair',ids:scope,cuts,enter,leave,style:styles[style]});
        if(!count&&!cuts.length&&!reset)return hint('区間内に境目がありません。「両端から作成」でつなげます');
      }
      keep(next,-1);replace='';render();loop(true);
    }
    const durations=row();
    for(const [name,n,fn] of [['入り',enter,v=>enter=v],['抜き',leave,v=>leave=v]]){
      el(durations,'span','',name);
      number(durations,name+'秒',n,fn,0,10,.01);
    }
    select(durations,'接続位置',['内側','外側'],+outside,i=>outside=!!i);
    const fast=row();
    for(const [name,n] of [['なし',0],['¼拍',beat/4],['½拍',beat/2],['1拍',beat]])button(fast,name,()=>{enter=leave=round(n);render();});
    const grid=row();
    ['自然','一定','キレ','タメ'].forEach((name,i)=>{
      const b=button(grid,name,()=>{style=i;render();},i===style?'on':'');curve(b,styles[i]);
    });
    const actions=row();
    button(actions,'初期化',()=>applyJoin(true));
    button(actions,'両端から作成',()=>{
      const left=sample(a),right=sample(b);
      add(layer({type:'bridge',name:title(ids)+' 両端から',p:left.slice(),to:right.slice(),enter:0,leave:0,style:styles[style],ids:available(ids)}),'bridge',true);
    });
    button(actions,'つなぎ再作成',()=>applyJoin(),'accent');
    if(rows.some(v=>v.manual&&overlaps(v,a,b)&&v.ids.some(j=>ids.includes(j)))){
      button(row(),'この区間の手動調整だけを外す',()=>{
        const next=[];
        for(const v of rows){
          if(!v.manual||!overlaps(v,a,b)||v.type==='adjust'&&(peak(v)<a||peak(v)>=b)){next.push(v);continue;}
          const rest=v.ids.filter(j=>!ids.includes(j)),shared=v.ids.filter(j=>ids.includes(j));
          if(rest.length)next.push({...v,ids:rest});
          if(!shared.length||v.type==='adjust')continue;
          if(v.at<a)next.push({...v,ids:shared,length:a-v.at,leave:0});
          if(endOf(v)>b)next.push({...v,ids:shared,at:b,length:endOf(v)-b,enter:0});
        }
        keep(next,-1);render();loop(true);
      },'danger');
    }
  }
  function listPanel(){
    const top=row();
    button(top,'範囲内 '+rows.filter(v=>overlaps(v,a,b)).length,()=>go(page),'on');
    button(top,'全て '+rows.length,()=>go(page,'all'));
    button(top,'固定',()=>go(page,'hold'));
    const list=el(panel,'div','smItems');
    for(let i=rows.length-1;i>=0;i--){
      const v=rows[i];if(sub!=='all'&&!overlaps(v,a,b))continue;
      const item=el(list,'div','smItem');
      const edit=button(item,'',()=>{
        selected=i;a=v.at;b=endOf(v);time=v.type==='adjust'?peak(v):mid();focus();stop();sub='settings';render();
      },i===selected?'on':'');
      el(edit,'strong','',v.name+(v.type==='adjust'?' ・ '+stamp(peak(v)):''));
      if(v.item){
        const thumb=el(edit,'canvas','smMotionThumb');thumb.width=thumb.height=104;
        const p=sample(sourceTime(v,v.at+v.length*.375),v.item).slice();p.fill(0,75,79);
        rig.card(thumb,p,true,male);show(sample());
      }
      const label=work?(Math.round(100+v.at/beat*100)/100)+'拍目から '+Math.round(v.length/beat*100)/100+'拍':fmt(v.at)+'〜'+fmt(endOf(v))+'秒';
      el(edit,'small','',(v.type==='mic'?'マイク':v.part||title(v.ids))+'　'+label);
      const rail=el(edit,'div','smRail');
      const band=el(rail,'i');band.style.left=100*v.at/D+'%';band.style.width=100*v.length/D+'%';
      if(flow){
        item.classList.toggle('phMuted',!!v.hidden);
        button(item,v.hidden?'表示':'非表示',()=>{selected=i;modify({hidden:!v.hidden},false);});
      }
      button(item,'解除',()=>remove(i),'danger');
    }
    if(!list.childElementCount)el(list,'small','','この区間に追加した動きはありません');
  }
  function settings(){
    const v=active();if(!v)return go('合成中');
    if(v.type==='phrase')return phraseSettings(v);
    if(flow&&['move','iso','path'].includes(v.type)){
      const r=row();
      button(r,'‹ 一覧',()=>go('合成中'));
      button(r,'素材を選び直す',()=>chooseMotion(selected));
      button(r,'再適用・調整',()=>{replaceIndex=selected;audition(v);},'accent');
    }
    if(v.type==='keys')button(row(),'コマを再編集',()=>{frameX=0;ids=v.ids;go('コマ');},'accent');
    if(v.base)button(row(),'基本姿勢を再編集',()=>openBase(null,v),'accent');
    const top=row();if(!flow||!['move','iso','path'].includes(v.type))button(top,'‹ 一覧',()=>go('合成中'));el(top,'strong','',v.name);button(top,'解除',()=>remove(selected),'danger');
    if(flow&&['move','iso','path'].includes(v.type))return;
    if(v.type==='adjust'){
      const x=peak(v);
      button(top,stamp(x)+' を編集',()=>{time=x;editCurrent();},'accent');
      const set=(start,end,style=v.style)=>{
        if(end-start<.001)return hint('入りか抜きの長さを指定してください');
        a=start;b=end;time=x;modify({at:a,length:b-a,center:(x-a)/(b-a),style});
      };
      const r=row();el(r,'span','','前後の拍数');
      number(r,'手直しの入り',(x-a)/beat,n=>set(Math.max(0,x-n*beat),b),0,x/beat,.25);
      number(r,'手直しの抜き',(b-x)/beat,n=>set(a,Math.min(D,x+n*beat)),0,(D-x)/beat,.25);
      const opts=row();
      for(const n of [.25,.5,1,2])button(opts,n+'拍',()=>set(Math.max(0,x-beat*n),Math.min(D,x+beat*n)));
      select(opts,'手直しのつなぎ',['自然','一定','キレ','タメ'],styles.indexOf(v.style),i=>set(a,b,styles[i]));
      return;
    }
    const r=row();
    number(r,'開始秒',v.at,n=>{a=n;modify({at:a,length:b-a});},0,b-.04);
    el(r,'span','','〜');
    number(r,'終了秒',endOf(v),n=>{b=n;modify({length:b-a});},a+.04,D);
    button(r,'入り・抜き',()=>{
      if(v.ids.length)ids=v.ids;enter=v.enter;leave=v.leave;outside=!!v.outside;style=Math.max(0,styles.indexOf(v.style));targetOnly=true;go('つなぎ');
    });
    if(v.item){
      const parts=row();
      button(parts,'適用部位　'+title(v.ids)+' ▾',()=>{ids=v.ids;chooseParts('settings');},'on');
    }
    if(v.item||v.type==='iso'){
      const opts=row(),vals=[.5,.75,1,1.25,1.5,2];
      select(opts,'速度',vals.map(x=>'速さ '+x+'倍'),vals.indexOf(v.speed||1),i=>{
        const speed=vals[i];modify(v.item?{speed,fit:'repeat'}:{speed,period:beat*2/speed});
      });
      select(opts,'大きさ',vals.map(x=>'強さ '+x*100+'%'),vals.indexOf(v.power||1),i=>modify({power:vals[i]}));
      button(opts,'逆再生',()=>modify({reverse:!v.reverse}),v.reverse?'on':'');
    }
    if(v.item||v.type==='pose'){
      const mode=row();
      button(mode,'置き換え',()=>modify({ref:null,blend:null}),!v.ref&&v.blend==null?'on':'');
      if(v.item){
        const ratios=[.1,.25,.5,.75,.9];
        select(mode,'同じ部位の合成比率',['混ぜる',...ratios.map(x=>'元 '+Math.round(100-100*x)+'：'+Math.round(100*x))],
          1+ratios.indexOf(v.blend),i=>modify({ref:null,blend:ratios[i-1]??.5}));
      }
      button(mode,'差分を重ねる',()=>modify({blend:null,ref:v.item?neutral(sample(0,v.item)):neutral(sample(a,{...clip,studioMix:rows.slice(0,selected)}))}),v.ref?'on':'');
      if(v.item)button(row(),v.fit==='repeat'?'繰り返し':'区間に合わせる',()=>modify({speed:1,fit:v.fit==='repeat'?'fit':'repeat'}),'on');
      if(v.item)button(mode,'左右反転',()=>modify({ids:v.ids.map(i=>reflected[i]),mirror:v.mirror?null:rig.reflection()}),v.mirror?'on':'');
    }
    if(v.type==='mic')button(row(),'マイク調整',()=>go(page,'mic'));
  }
  function holdPanel(){
    const top=row();button(top,title(ids)+' ▾',()=>go(page,'parts'),'on');el(top,'small','','現在の姿勢を選択範囲に固定');
    button(row(),'関節の角度を固定',()=>add(layer({name:title(ids)+' 角度固定',type:'pose',ids:available(ids),p:sample().slice()}),'hold',true));
    button(row(),'手・足の位置を固定',()=>{
      const targets=ids.filter(j=>[8,11,14,17].includes(j)&&![j,j-1,j-2].some(k=>locks.includes(k)));
      if(!targets.length)return hint('手首か足首を含む部位を選んでください');
      add(layer({type:'pin',ids:targets,p:sample().slice(),name:title(ids)+' 位置固定'}),'hold',true);
    });
  }
  function micPanel(){
    const p=sample(mid());if(p.equipment&&p.equipment!=='hand'){
      el(panel,'p','','この区間では手持ちマイクを使っていません');return;
    }
    const item=rows.findLast(v=>v.type==='mic'&&overlaps(v,a,b));
    let value=[...item?.mic||p.mic||defaultMic],guard=item?.guard??false;
    const set=(redraw=true)=>{
      const v=layer({type:'mic',ids:[],name:value[0]===2?'前腕に沿わせる':'普通に持つ',mic:[...value],guard,enter:0,leave:0});
      if(item&&item.at===a&&Math.abs(endOf(item)-b)<.001){selected=rows.indexOf(item);replace='mic';}
      add(v,'mic');if(redraw)render();
    };
    const r=row();
    for(const [i,n] of [[0,'普通に持つ'],[2,'前腕に沿わせる']])button(r,n,()=>{value=[i,0,0,0,0];set();},(value[0]===2)===(i===2)?'on':'');
    button(r,'顔を避ける',()=>{guard=!guard;set();},guard?'on':'');
    for(const [k,name] of [[1,'前後'],[3,'左右'],[2,'ひねり']]){
      const line=row();el(line,'span','',name);
      const input=el(line,'input');input.type='range';input.min=-180;input.max=180;input.value=value[k];input.setAttribute('aria-label',name);
      const out=el(line,'output','',input.value+'°');
      input.oninput=()=>{
        stop();value[k]=+input.value;out.textContent=input.value+'°';
        const preview=sample(mid(),{...songClip(),studioMix:[...rows,layer({type:'mic',mic:value,guard,ids:[]})]});show(preview);
      };
      input.onchange=()=>set();
    }
    el(panel,'small','','向きはマイクだけに適用。顔を避けるときは肩と肘を少し動かします。');
  }
  function render(){
    if(playing)stop();
    app.classList.toggle('smPreparing',!!setupDraft);
    cancelAnimationFrame(painting);painting=0;panel.replaceChildren();sync();show(sample());
    const fn={流れ:storyPanel,pickPose:storyPoses,audition:auditionPanel,project:projectPanel,create:setupPanel,tempo:setupPanel,saveWork:savePanel,open:openPanel,
      コマ:framesPanel,framePick:pickFrame,sources:()=>tiles(catalog.acts.map((v,i)=>{
      const item=empty('d:'+(24+i),8*beat);
      return {name:v.name,frame:u=>sample(u*item.duration,item),pick:()=>{source=i+3;from=to=0;go('コピー');}};
    }),true),parts:partsPanel,multi:multiPanel,mic:micPanel,range:rangePanel,settings,hold:holdPanel,all:listPanel,
      ポーズ:posePanel,動き:motionPanel,コピー:copyPanel,つなぎ:joinPanel,合成中:listPanel,store:()=>{
        const r=row(),input=el(r,'input');input.placeholder='ポーズ名';
        button(r,'辞書に保存',()=>{
          try{savePose(input.value.trim(),sample());category=11;poseTab=2;go('ポーズ');}
          catch(e){hint(e.message);}
        },'accent');
      }};
    fn[sub||page]();
  }
  const stamp=x=>work?(Math.round(100+x/beat*100)/100)+'拍':fmt(x)+'秒';
  // The maker has one time cursor and one direct pose editor. Motion
  // candidates remain temporary until committed, including replacements.
  function beatLabel(x){return Math.round(100+100*(x-(work?0:a))/beat)/100+'拍';}
  function home(){
    stop();preview=null;replaceIndex=-1;selected=-1;go('流れ');
  }
  function chooseMotion(i=-1){
    replaceIndex=i;preview=null;
    motion=i>=0&&rows[i].category||'ステップ';
    ids=i>=0?rows[i].ids:lower;
    go('動き');
  }
  function audition(v){
    stop();
    if(!v.ids.length)return hint('適用できる部位を選んでください');
    const old=rows[replaceIndex];
    preview={...v,category:v.category||motion,hidden:false};
    if(old&&old!==v){
      const {at,length,power,speed,enter,leave,blend}=old;
      Object.assign(preview,{at,length,power,speed,enter,leave,blend});
    }
    ids=preview.ids;time=preview.at;go('動き','audition');loop();
  }
  function auditionPanel(){
    const v=preview;if(!v)return home();
    const top=row();el(top,'strong','',v.name);
    button(top,'選び直す',()=>chooseMotion(replaceIndex));
    button(top,'取消',home);
    button(top,replaceIndex<0?'決定':'再適用',()=>{
      const next=staged();stop();keep(next,replaceIndex<0?next.length-1:replaceIndex);
      time=v.at;home();
    },'accent');
    function change(patch){
      stop();preview={...v,...patch};a=preview.at;b=endOf(preview);focus();render();loop();
    }
    const range=row();
    button(range,title(v.ids)+' ▾',()=>chooseParts('audition'),'on');
    el(range,'span','','開始拍');
    number(range,'開始拍',1+v.at/beat,n=>change({at:Math.min(D-v.length,(n-1)*beat)}),1,1+(D-v.length)/beat,.25);
    el(range,'span','','拍数');
    number(range,'拍数',v.length/beat,n=>change({length:n*beat}),.1,(D-v.at)/beat,.25);
    if(v.item){
      const mode=row();
      button(mode,'置き換える',()=>change({blend:null,ref:null}),v.blend==null&&!v.ref?'on':'');
      button(mode,'混ぜる',()=>change({blend:.5,ref:null}),v.blend!=null?'on':'');
      button(mode,'差分を加える',()=>change({blend:null,ref:neutral(sample(v.trimIn||0,v.item))}),v.ref?'on':'');
      if(v.blend!=null){
        const ratios=[.1,.25,.5,.75,.9];
        select(mode,'合成比率',ratios.map(n=>Math.round(100-100*n)+'：'+100*n),ratios.indexOf(v.blend),i=>change({blend:ratios[i]}));
      }
      const crop=row(),d=v.item.duration;
      el(crop,'span','','素材の開始拍');
      number(crop,'素材の開始拍',1+(v.trimIn||0)/beat,n=>change({trimIn:(n-1)*beat}),1,1+((v.trimOut||d)-.03)/beat,.25);
      el(crop,'span','','終了拍');
      number(crop,'素材の終了拍',1+(v.trimOut||d)/beat,n=>change({trimOut:(n-1)*beat}),1+((v.trimIn||0)+.03)/beat,1+d/beat,.25);
      button(crop,v.fit==='repeat'?'繰り返し':'長さを合わせる',()=>change({fit:v.fit==='repeat'?'fit':'repeat'}),'on');
    }
    const opts=row(),vals=[.25,.5,.75,1,1.25,1.5,2];
    select(opts,'強さ',vals.map(x=>'強さ '+x*100+'%'),vals.indexOf(v.power??1),i=>change({power:vals[i]}));
    if(v.type!=='path')select(opts,'速さ',vals.map(x=>'速さ '+x+'倍'),vals.indexOf(v.speed||1),i=>change({speed:vals[i],fit:'repeat',period:beat*2/vals[i]}));
    button(opts,'逆再生',()=>change({reverse:!v.reverse}),v.reverse?'on':'');
    const fades=row();el(fades,'span','','入り（拍）');
    number(fades,'入りの拍数',v.enter/beat,n=>change({enter:n*beat}),0,v.length/beat,.25);
    el(fades,'span','','抜き（拍）');
    number(fades,'抜きの拍数',v.leave/beat,n=>change({leave:n*beat}),0,v.length/beat,.25);
  }
  function points(){
    return rows.flatMap((v,i)=>v.type==='phrase'&&!v.hidden?v.keys.map(k=>({v,k,i,x:when(v,k)})):[]);
  }
  function updatePoint(point,patch){
    const {v,k,i}=point,next=rows.slice();
    const keys=putKey(v.keys,k.at,patch?{...k,...patch}:null);
    if(keys.length)next[i]=withKeys(v,keys);else next.splice(i,1);
    stop();keep(next,-1);render();
  }
  function phraseSettings(v){
    const r=row();button(r,'‹ 一覧',()=>go('合成中'));
    el(r,'strong','','ポーズの流れ');
    button(r,'流れを外す',()=>remove(selected),'danger');
    for(const k of v.keys){
      const c=row();button(c,beatLabel(when(v,k))+' ・ '+k.name,()=>{time=when(v,k);if(flow)home();else go('合成中');},'on');
      button(c,'削除',()=>{updatePoint({v,k,i:selected},null);go('合成中');});
    }
  }
  function storyPanel(){
    const marks=points().filter(p=>p.x>=a-.0001&&p.x<b);
    const here=marks.findLast(p=>Math.abs(p.x-time)<.0001);
    const step=beat*frameStep,top=row();
    select(top,'拍の間隔',['¼拍','½拍','1拍','2拍','4拍'],[.25,.5,1,2,4].indexOf(frameStep),i=>{
      frameStep=[.25,.5,1,2,4][i];render();
    });
    button(top,'‹ 前',()=>{time=Math.max(a,time-step);render();});
    button(top,here?'姿勢を編集':'ここで作る',()=>storyEdit(),'accent');
    button(top,'次 ›',()=>{time=Math.min(b-.000001,time+step);render();});
    if(here)button(top,'削除',()=>updatePoint(here,null),'danger');
    const strip=el(panel,'div','smKeys');
    const places=new Set(marks.map(p=>round(p.x)));
    for(let n=0;n<512&&a+n*step<b-.001;n++)places.add(round(a+n*step));
    const cards=[];let current;
    for(const x of [...places].sort((l,r)=>l-r)){
      const key=marks.findLast(p=>Math.abs(p.x-x)<.0006),label=beatLabel(key?.x??x);
      const cell=button(strip,'',()=>{
        stop();time=key?.x??x;compare=false;render();
      },(key?'filled ':'')+(Math.abs(time-x)<.0006?'on':''));
      cell.setAttribute('aria-label',label+(key?'の姿勢':'に追加'));
      if(Math.abs(time-x)<.0006)current=cell;
      if(key){
        const c=el(cell,'canvas');c.width=c.height=100;cards.push({cell,c,x:key.x});
      }else el(cell,'b','','＋');
      el(cell,'span','',label);
    }
    if(current)strip.scrollLeft=current.offsetLeft-(strip.clientWidth-current.offsetWidth)/2;
    function paint(){
      if(editing||!strip.isConnected)return;
      for(const card of cards){
        const x=card.cell.offsetLeft-strip.scrollLeft;
        if(card.done||x>strip.clientWidth||x< -70)continue;
        const p=sample(card.x);p.fill(0,75,79);rig.card(card.c,p,true,male);card.done=true;
      }
      show(sample());
    }
    strip.onscroll=paint;paint();
    const opts=row();
    if(here){
      const {v,k}=here;
      const choices=[...styles,'hold'];
      select(opts,'次の姿勢へのつなぎ',['自然','一定','キレ','タメ','止める'],choices.indexOf(k.style||'soft'),i=>updatePoint(here,{style:choices[i],curves:null}));
      select(opts,'姿勢の続き',['引き継ぐ','元の動きに戻す','指定拍まで'],k.release==null?0:k.until?2:1,i=>{
        updatePoint(here,{until:i===2,release:i?k.at+beat*(i===1?1:2)/v.length:null});
      });
      if(k.until)number(opts,'維持する最終拍',1+(when(v,k)+(k.release-k.at)*v.length-beat)/beat,
        n=>updatePoint(here,{release:(n*beat-v.at)/v.length}),1+here.x/beat,D/beat,.25);
      button(opts,'辞書へ',()=>go('流れ','store'));
    }else el(opts,'small','',marks.length?'前の姿勢を引き継ぎます。体に触れて編集できます。':'体を直接動かすか、ポーズや動きを追加してください。');
  }
  function storyPoses(){
    const r=row();
    ['基本姿勢','既存ポーズ','自作・★'].forEach((label,i)=>button(r,label,()=>{poseTab=i;render();},poseTab===i?'on':''));
    button(r,title(poseScope)+' ▾',()=>{ids=poseScope;chooseParts('pickPose');});
    if(!poseTab)return stanceGrid(panel,kind=>storyEdit({kind,scope:poseScope}));
    const cards=[];
    const offer=(name,get,favorite)=>cards.push({name,frame:get,favorite,pick:()=>storyEdit({sourcePose:get(),scope:poseScope,name})});
    if(poseTab===2)for(const v of library.filter(v=>v.type==='ポーズ'))offer(v.name,()=>sample(0,v.clip));
    names.forEach((name,i)=>{if(poseTab===1||stars.has('builtin:'+i))offer(name,()=>builtin(i),'builtin:'+i);});
    tiles(cards);
  }
  function storyEdit({touch,kind,scope,sourcePose,name,camera}={}){
    if(editing||setupDraft||preview)return;
    stop();cancelAnimationFrame(painting);compare=false;
    const x=time=clamp(time,a,b-.000001),initial=sample(x),body=rig.profile().body();
    const last=points().filter(o=>o.x<=x+.00001&&x<endOf(o.v)).sort((p,q)=>p.x-q.x).at(-1);
    const base=structuredClone((!sourcePose&&last?.k.base)||defaults());
    if(kind!=null&&scope&&!same(scope,all)){
      sourcePose=body.build(defaults(kind),initial);
      kind=undefined;
    }
    if(sourcePose){
      const p=sample(x,{...clip,studioMix:[...rows,{type:'pose',ids:scope,at:a,length:b-a,enter:0,leave:0,p:neutral(sourcePose)}]});
      Object.assign(initial,p);
    }
    if(initial[76]>.001){base.kind=2;base.height=initial[76]*100;}
    else if(base.kind===2)base.kind=0;
    base.toes=initial.toes;
    const gaps=body.probe(initial).map(o=>o.gap);
    base.free=gaps.map(g=>base.kind===2||g>Math.min(...gaps)+.006);
    base.feet=base.free.map((free,i)=>free?5:base.feet[i]===5?1:base.feet[i]);
    const next=x+beat*frameStep;
    editing=foundationUI({app,view,rig,male,initial,existing:kind==null?{base}:undefined,kind,locks,touch,
      range:beatLabel(x),adjusting:kind==null&&rows.some(v=>v.type==='move'),sequence:{next:next<b-.001,camera},
      finish:(value,opened,advance)=>{
        editing();editing=null;rig.pins(pins);
        if(!value)return render();
        const target={...value,name:name||value.name,p:neutral(value.p)};
        // When an upper-body pose is revised through an existing step,
        // store the unlayered leg channels, so hiding the step restores them.
        const editIds=[...new Set([...(scope||[]),...changedParts(opened,value.p)])];
        const owner=poseOwner(rows,editIds);
        if(owner>=0&&owner<rows.length-1&&rows[owner].type==='phrase'){
          const covered=rows.slice(owner+1).filter(v=>!v.hidden&&v.type!=='repair').flatMap(v=>v.ids);
          const raw=sample(x,{...clip,studioMix:rows.slice(0,owner+1)});
          const original=neutral(raw);
          for(const j of covered)if(!editIds.includes(j)){
            if(j<18)target.p.splice(4*j,4,...original.slice(4*j,4*j+4));
            if(j===18){
              target.p.splice(72,5,...original.slice(72,77));
              target.base={...target.base,toes:raw.toes};
            }
            if(j>=19){
              const hand=j===19?'l':'r';
              target.p[79]=encode({...hands(target.p[79]),[hand]:hands(original[79])[hand]});
            }
          }
        }
        const ref=Object.assign(neutral(opened),{toes:opened.toes});
        const list=writePose(rows,a,b,x,beat,target,ref,editIds,locks);
        if(list!==rows)keep(list,-1);
        page='流れ';sub='';replace='';
        if(advance&&next<b-.001){time=next;storyEdit({camera:advance});return;}
        render();
      }});
  }

  function editCurrent(touch){
    if(editing||setupDraft)return;
    if(flow)return storyEdit({touch});
    stop();cancelAnimationFrame(painting);compare=false;
    const x=time=Math.min(time,D-.000001);
    const initial=sample(x),body=rig.profile().body();
    const gaps=body.probe(initial).map(f=>f.gap);
    const base=defaults(initial[76]>.001?2:0);
    base.height=initial[76]*100;
    base.toes=initial.toes;
    base.free=gaps.map(g=>base.kind===2||g>Math.min(...gaps)+.006);
    base.feet=base.free.map(f=>f?5:1);
    editing=foundationUI({app,view,rig,male,initial,existing:{base},locks,touch,adjusting:true,range:stamp(x),
      finish:value=>{
        editing();editing=null;rig.pins(pins);
        if(value){
          const reference=sample(x,{...clip,studioMix:rows.filter(v=>v.type!=='adjust')});
          // Height restored by the ground solver belongs to the foot edit.
          // It must disappear when that edit is removed.
          const edited=value.p;
          if([72,73,76].every(i=>Math.abs(initial[i]-edited[i])<1e-6)&&
            Math.abs(initial[74]-edited[74])>1e-6){
            const check=Object.assign(edited.slice(),{toes:edited.toes});
            check[74]=initial[74];body.floorAfterMix(check,true,{kind:2});
            if(Math.abs(check[74]-edited[74])<1e-6)edited[74]=initial[74];
          }
          const next=correct(rows,x,beat,D,initial,edited,reference,locks,value.base);
          if(next.some((v,i)=>v!==rows[i])){
            keep(next,-1);replace='';sub='';
            if(page==='コマ')page='合成中';
          }
        }
        render();
      }});
  }
  function beginTouch(e){
    if(editing||setupDraft||preview||!e.isPrimary||e.target.closest('.smTools,select,button:not(.pin)'))return;
    const rect=view.getBoundingClientRect();
    const hit=partAt(rig,e.clientX-rect.left,e.clientY-rect.top);
    if(!hit)return;
    e.preventDefault();e.stopImmediatePropagation();
    editCurrent({...hit,event:e,left:rect.left,top:rect.top,plane:rig.bodyPlane()});
  }
  view.addEventListener('pointerdown',beginTouch,true);
  // Keep the existing rig's camera gestures and optional joint markers.
  function direct(){return null;}
  direct.marked=j=>ids.length===all.length?undefined:ids.includes(j);
  drag(direct);rig.select(-1);if(flow){rig.pins(false);clock();}render();
  return {openPrevious:()=>go(page,'open'),dispose(){
    editing?.();stop();metronome?.close().catch(()=>{});app.classList.remove('smFree','smPreparing','phrase','phMain','phShelf','phDraft');clearTimeout(notice);cancelAnimationFrame(painting);
    view.removeEventListener('pointerdown',beginTouch,true);
    head.remove();dock.remove();tools.remove();toast.remove();app.classList.remove('making','studioMix','smDragging');
  }};
}
