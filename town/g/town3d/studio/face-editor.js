import {splitCue,joinCues} from './face-intervals.js';
import {suggest} from './singing.js';
import {eyes,vowels,phonemes,replaceCue,compileFaces,noteLengths,sustain} from './face-track.js';

const sec=x=>Number(x.toFixed(3));
const shapes=notes=>notes.map(([v])=>vowels[v]||'・').join('');
const label=item=>item.notes?shapes(item.notes).slice(0,14)+(item.notes.length>14?'…':''):eyes[item.mode]||'歌わない';
const options=list=>list.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');

export function faceEditor(api){
  const {app,view,rig,song,duration,stop,locate,track,now}=api;
  const desk=document.createElement('section'),home=view.parentNode,anchor=view.nextSibling;
  desk.id='faceDesk';desk.setAttribute('role','dialog');desk.setAttribute('aria-modal','true');desk.setAttribute('aria-label','表情・口パク');
  desk.innerHTML=`
    <div class="fdTop row"><strong class="grow">表情・口パク</strong><button id="fdZoom" class="on">顔アップ</button><button id="fdExit">戻る</button></div>
    <div class="fdImage"><small id="fdStatus"></small></div>
    <div class="fdClock">
      <div class="row"><button id="fdPlay" class="accent">再生</button><button id="fdPart">区間再生</button>
        <button id="fdRepeat">反復</button><button id="fdSound">音あり</button><output id="fdTime"></output></div>
      <div class="fdRail"><div id="fdMarks"></div><input id="fdSeek" type="range" aria-label="再生位置" min="0" max="${duration}" step=".001"></div>
      <div class="row"><button id="fdBack">−0.1秒</button><button id="fdStart" class="grow">ここを開始</button><button id="fdEnd" class="grow">ここを終了</button><button id="fdNext">＋0.1秒</button></div>
    </div>
    <div class="fdForm">
      <div class="row fdTabs"><button id="fdMouth" class="grow">口パク</button><button id="fdMute" class="grow">歌わない</button><button id="fdEyes" class="grow">目・ウインク</button>
        <button id="fdNew">＋ 新規</button></div>
      <div class="row" id="fdAutoRow"><button id="fdAuto" class="violet grow">歌声から自動で口パク</button>
        <select id="fdSense" aria-label="歌声の検出感度"><option value="0">少なめ</option><option value="1" selected>標準</option><option value="2">多め</option></select></div>
      <div class="row"><select id="fdList" class="grow" aria-label="登録した区間"></select><button id="fdCopy">複製</button><button id="fdDelete" class="danger">削除</button></div>
      <div class="row fdTimes"><label>開始<input id="fdA" type="number" step=".01" min="0" inputmode="decimal"></label>
        <label>終了<input id="fdB" type="number" step=".01" min="0" inputmode="decimal"></label><span>秒</span></div>
      <div class="row" id="fdCuts"><button id="fdSplit" class="grow">ここで分割</button><button id="fdJoin" class="grow">次と結合</button><button id="fdExclude">歌わない区間に</button></div>
      <small id="fdMuteHint">指定した時間だけ口を閉じ、自動解析の対象から外します。目の動きはそのままです。</small>
      <div id="fdEye">
        <div class="fdChoices">${eyes.map((v,i)=>'<button data-eye="'+i+'">'+v+'</button>').join('')}</div>
        <small>左右は本人から見た向き。指定のない区間は自然にまばたきします。</small>
      </div>
      <div id="fdLip">
        <div class="row"><input class="grow" id="fdText" maxlength="300" placeholder="歌詞・セリフ（かな推奨）" aria-label="歌詞・セリフ"><button id="fdConvert" class="violet">母音に変換</button></div>
        <div class="row"><input class="grow" id="fdNotes" maxlength="900" placeholder="あいうえお・" aria-label="母音の並び">
          <select id="fdLevel" aria-label="口の開き"><option value="1">小さく</option><option value="2">ふつう</option><option value="3">大きく</option></select></div>
        <div class="row fdVowels">${[...vowels,'・'].map(v=>'<button data-vowel="'+v+'">'+(v==='・'?'閉じる':v)+'</button>').join('')}<button id="fdErase" aria-label="最後の一音を消す">⌫</button></div>
        <div class="row" id="fdHoldRow"><select id="fdWhich" class="grow" aria-label="伸ばす母音"></select><input id="fdHold" type="number" min=".034" step=".1" inputmode="decimal" aria-label="伸ばす長さ">秒<button id="fdSet">伸ばす</button></div>
        <small>伸ばす音と秒数を選んで「伸ばす」を押すと、区間の終了も変わります。1文字なら形をキープ。「・」は休み。保存するのは口の動きだけです。</small>
      </div>
    </div>
    <div class="fdFoot">
      <div id="fdWarning" role="status"></div>
      <div class="row"><button id="fdCancel">取り消す</button><button id="fdSave" class="accent grow">区間を追加</button></div>
    </div>`;
  app.append(desk);
  const background=[...app.children].filter(v=>v!==desk&&v.id!=='status'&&!v.inert);
  for(const v of background)v.inert=true;
  const $=id=>desk.querySelector('#fd'+id),click=(id,f)=>$(id).onclick=()=>api.run(f);
  desk.querySelector('.fdImage').prepend(view);
  const slider=$('Seek'),stamp=$('Time'),play=$('Play'),sound=$('Sound'),warning=$('Warning');
  const a=$('A'),b=$('B'),text=$('Text'),notes=$('Notes'),list=$('List'),level=$('Level');
  let detection,proposal,original,scanBusy=false;
  let lane='mouth',index=-1,mode=3,reference=[],codes,dirty=false,repeat=false,zoom=true;
  const rows=()=>track()[lane]||[];
  function status(msg){$('Status').hidden=!msg;$('Status').textContent=msg;}
  let previousClock;
  function cursor(t){
    slider.value=t;stamp.textContent=t.toFixed(2)+'秒';
    const audio=api.audio(),active=api.running();
    const state=[active,audio.loading,audio.enabled,audio.available].join('/');
    if(previousClock===state)return;
    previousClock=state;
    play.textContent=active?'停止':audio.loading?'読込中':'再生';
    play.disabled=$('Part').disabled=audio.loading&&!active;
    sound.hidden=!audio.available;sound.textContent=audio.enabled?'音あり':'消音';
  }
  function mark(data){
    $('Marks').innerHTML=['eyes','mouth','mute'].map(k=>'<div>'+(data[k]||[]).map(v=>
      '<i style="left:'+v.at/duration*100+'%;width:'+(v.end-v.at)/duration*100+'%"></i>').join('')+'</div>').join('');
  }
  function candidate(unchecked=false){
    if(!a.value||!b.value)throw Error('開始と終了を入力してください');
    const item={at:sec(+a.value),end:sec(+b.value)};
    if(lane==='eyes')item.mode=mode;
    else if(lane==='mouth'){
      const value=notes.value.replace(/\s/g,'');
      if(!/^[あいうえお・]+$/.test(value))throw Error('母音に変換するか、あいうえお・で入力してください');
      item.level=+level.value;
      item.notes=[...value].map((ch,i)=>{
        const v=vowels.indexOf(ch),old=reference[i];
        return old&&old[0]===v?old:[v,old?.[1]||130,3,old?.[3]||0];
      });
      item.fixed=item.notes.length===1;
    }
    if(unchecked)return item;
    if(lane==='mouth'&&original?.curve&&item.level===original.level&&item.at===original.at&&item.end===original.end&&
       item.notes.length===original.notes.length&&item.notes.every((v,i)=>v===original.notes[i])){
      item.curve=original.curve;
      item.fixed=!!original.fixed;
      if(original.continues)item.continues=true;
    }
    return {...track(),[lane]:replaceCue(rows(),index,item,duration)};
  }
  function paint(data){
    codes=compileFaces(song,data);mark(data);
    for(const el of desk.querySelectorAll('[data-eye]'))el.classList.toggle('on',+el.dataset.eye===mode);
  }
  function holds(){
    const picker=$('Which'),i=+picker.value||0;
    const ok=lane==='mouth'&&/^[あいうえお・]+$/.test(notes.value)&&+b.value>+a.value;
    $('HoldRow').hidden=!ok;
    if(!ok)return;
    picker.innerHTML=options([...notes.value].map((v,j)=>(j+1)+'音目　'+v));
    picker.value=String(Math.min(i,notes.value.length-1));
    showLength();
  }
  function showLength(){
    const i=+$('Which').value,item=candidate(true);
    $('Hold').value=noteLengths(item)[i]/1000;
    $('Set').disabled=item.notes[i][0]<0;
  }
  $('Which').onchange=showLength;
  click('Set',()=>{
    try{
      const item=sustain(candidate(true),+$('Which').value,+$('Hold').value);
      reference=item.notes;b.value=item.end;preview();
      const times=noteLengths(item),i=+$('Which').value;
      locate(item.at+(times.slice(0,i).reduce((x,y)=>x+y,0)+times[i]/2)/1000);
    }catch(e){warning.textContent=e.message;}
  });
  function preview(jump=false){
    holds();
    stop();dirty=true;warning.textContent='';$('Save').disabled=false;
    try{
      paint(candidate());
      if(jump)locate((+a.value + +b.value)/2);else api.redraw();
    }catch(e){
      warning.textContent=e.message;paint(track());api.redraw();
    }
  }
  function select(i,at=now(),seed=null){
    stop();index=i;
    proposal=null;autoMode(false);
    const old=rows()[i],item=seed||old,lip=lane==='mouth';
    original=item;
    dirty=!!seed;warning.textContent='';
    const count=rows().length;
    list.innerHTML='<option value="-1">新しい区間'+(count?'（登録 '+count+'件）':'')+'</option>'+options(rows().map(v=>v.at.toFixed(2)+' 〜 '+v.end.toFixed(2)+'秒　'+label(v)));
    list.value=String(i);
    $('Mouth').classList.toggle('on',lip);$('Eyes').classList.toggle('on',lane==='eyes');
    $('Mute').classList.toggle('on',lane==='mute');
    $('MuteHint').hidden=lane!=='mute';
    $('Cuts').hidden=lane==='eyes'||!old;
    $('Exclude').hidden=!lip;
    $('Join').disabled=!rows()[i+1];
    $('Join').textContent=lane==='mute'&&old&&old.end<rows()[i+1]?.at?'間も含めて結合':'次と結合';
    $('AutoRow').hidden=!lip;
    $('Eye').hidden=lane!=='eyes';$('Lip').hidden=!lip;
    $('Copy').disabled=$('Delete').disabled=!old;
    $('Save').textContent=old?'区間を更新':lane==='mute'?'歌わない区間を追加':'区間を追加';
    $('Save').disabled=false;
    a.value=sec(item?.at??Math.min(at,duration-.04));
    b.value=sec(item?.end??Math.min(duration,+a.value+(lane==='eyes'?.55:2)));
    text.value='';reference=item?.notes||[];notes.value=shapes(reference);
    level.value=String(item?.level||3);mode=item?.mode??3;
    holds();paint(track());
    if(old)locate(old.at);else api.redraw();
    if(seed)preview();
  }
  function switchTo(next){
    const t=now();
    lane=next;
    const hit=rows().findIndex(v=>v.at<=t&&t<v.end);
    select(hit);
    if(hit>=0)locate(t);
    else if(api.selection)[a.value,b.value]=api.selection;
  }
  function safe(fn){
    if(!dirty)return fn();
    warning.replaceChildren('編集中の内容を破棄しますか？ ');
    const button=document.createElement('button');button.textContent='破棄して進む';button.className='danger';
    button.onclick=()=>api.run(()=>{dirty=false;return fn();});warning.append(button);
  }
  function autoMode(on){
    for(const key of ['New','Copy','Delete','Start','End','Eyes','Mute','Mouth','A','B','Auto'])$(key).disabled=on;
    $('Cuts').hidden=on||lane==='eyes'||index<0;
    $('Auto').textContent=on?'自動提案を確認中':'歌声から自動で口パク';
    $('Lip').hidden=on||lane!=='mouth';
    $('Sense').disabled=scanBusy;
    $('List').disabled=scanBusy;
    $('Cancel').disabled=$('Save').disabled=scanBusy;
  }
  function inspect(i){
    const item=proposal?.[i];
    if(item){a.value=item.at;b.value=item.end;stop();locate(item.at);}
  }
  function review(){
    const manual=rows().filter(v=>!v.auto);
    proposal=suggest(detection,manual.concat(track().mute||[]),+$('Sense').value);
    dirty=true;autoMode(true);
    const mouth=[...manual,...proposal].sort((a,b)=>a.at-b.at);
    paint({...track(),mouth});
    list.innerHTML=options(proposal.map(v=>v.at.toFixed(2)+' 〜 '+v.end.toFixed(2)+'秒　'+label(v)));
    list.value='0';
    $('Save').textContent=proposal.length+'区間を反映';
    $('Save').disabled=!proposal.length;
    warning.textContent=proposal.length?'歌声の推定結果です。反映すると前の自動分だけ置き換わります。':'歌声の候補がありません。感度を「多め」にしてみてください';
    if(proposal.length)inspect(0);else api.redraw();
  }
  click('Auto',()=>safe(async()=>{
    stop();scanBusy=true;autoMode(true);
    warning.textContent='端末で曲を解析中…';
    try{
      detection=await api.detectSinging(n=>warning.textContent='歌声を探しています　'+n+'%');
      scanBusy=false;review();
    }catch(e){
      scanBusy=false;select(index);warning.textContent=e.message||'解析できませんでした';
    }
  }));
  $('Sense').onchange=()=>{if(proposal)review();};
  function exit(){
    stop();
    safe(()=>{home.insertBefore(view,anchor);desk.remove();for(const v of background)v.inert=false;api.close();});
  }
  function store(remove){
    stop();
    try{
      if(proposal){
        const mouth=rows().filter(v=>!v.auto).concat(proposal).sort((x,y)=>x.at-y.at);
        api.save({...track(),mouth});
        select(rows().findIndex(v=>v.auto));
        warning.textContent='自動分を反映しました。各区間の母音と長さを直せます';
        return;
      }
      const data=remove?{...track(),[lane]:replaceCue(rows(),index,null,duration)}:candidate();
      if(!data[lane].length)delete data[lane];
      api.save(data);
      select(remove?-1:rows().findIndex(v=>v.at===sec(+a.value)));
      warning.textContent=remove?'削除しました':'下書きに反映しました';
    }catch(e){warning.textContent=e.message;}
  }
  function convert(){
    reference=phonemes(text.value);
    notes.value=shapes(reference);text.value='';preview(true);
  }
  click('Exit',exit);click('Zoom',()=>{zoom=!zoom;rig.faceZoom(zoom);$('Zoom').classList.toggle('on',zoom);});
  click('Play',()=>api.running()?stop():api.play(now()>=duration?0:now(),duration,repeat));
  click('Part',()=>{
    if(api.running())return stop();
    if(!a.value||!b.value||+a.value<0||+b.value<=+a.value||+b.value>duration){warning.textContent='開始と終了を確認してください';return;}
    return api.play(+a.value,+b.value,repeat);
  });
  click('Repeat',()=>{repeat=!repeat;api.setRepeat?.(repeat);$('Repeat').classList.toggle('on',repeat);});
  click('Sound',()=>{api.sound();cursor(now());});
  slider.oninput=()=>{stop();locate(+slider.value);};
  click('Back',()=>{stop();locate(now()-.1);});click('Next',()=>{stop();locate(now()+.1);});
  click('Start',()=>{const len=+b.value - +a.value;a.value=sec(now());if(+b.value<=+a.value)b.value=sec(Math.min(duration,now()+Math.max(.1,len)));preview();});
  click('End',()=>{b.value=sec(now());preview();});
  function cut(split){
    stop();
    if(dirty){warning.textContent='先に区間を更新するか、編集を取り消してください';return;}
    try{
      const t=sec(now()),data=rows();
      const result=split?splitCue(data,index,t):joinCues(data,index);
      api.save({...track(),[lane]:result});
      select(index);
      if(split)locate(t);
      warning.textContent=split?'分割しました。前半を選択中です。':'次の区間と結合しました';
    }catch(e){warning.textContent=e.message;}
  }
  click('Split',()=>cut(true));
  click('Join',()=>cut(false));
  click('Mute',()=>safe(()=>switchTo('mute')));
  click('Exclude',()=>safe(()=>{
    const {at,end}=rows()[index];
    lane='mute';
    select(-1,at,{at,end});
    if(!warning.textContent)warning.textContent='時間を確認し、「歌わない区間を追加」で確定してください';
  }));
  click('New',()=>safe(()=>select(-1)));
  click('Cancel',()=>select(index));
  click('Copy',()=>safe(()=>{
    const v=rows()[index],at=now()>=v.at&&now()<v.end?v.end:sec(now());
    select(-1,at,{...v,at,end:sec(Math.min(duration,at+v.end-v.at))});
  }));
  click('Save',()=>{if(!proposal&&lane==='mouth'&&text.value.trim())convert();store(false);});
  click('Delete',()=>safe(()=>store(true)));
  click('Eyes',()=>safe(()=>switchTo('eyes')));click('Mouth',()=>safe(()=>switchTo('mouth')));
  list.onchange=()=>{const to=+list.value;if(proposal)return inspect(to);list.value=String(index);safe(()=>select(to));};
  for(const el of [a,b,notes,level])el.oninput=()=>preview(el===level||el===notes);
  text.oninput=()=>{dirty=true;warning.textContent='「母音に変換」で確認できます';};
  click('Convert',convert);
  click('Erase',()=>{notes.value=notes.value.slice(0,-1);preview(true);});
  for(const el of desk.querySelectorAll('[data-vowel]'))el.onclick=()=>{notes.value+=el.dataset.vowel;preview(true);};
  for(const el of desk.querySelectorAll('[data-eye]'))el.onclick=()=>{
    mode=+el.dataset.eye;
    if(mode===1&&index<0&&!dirty&&!api.selection)b.value=sec(Math.min(duration,+a.value+.23));
    preview(true);
  };
  status(rig.faceStatus());rig.faceZoom(true);
  switchTo('mouth');
  cursor(now());
  return {at:i=>codes?.[i]||0,cursor,status,exit};
}
