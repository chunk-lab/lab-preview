const $ = id => document.getElementById(id);
const levels = ['EASY','NORMAL','HARD','EXPERT'];
const help = ['片手で２レーン。光のラインで鍵盤をタップ。','４レーン。長い帯は終わりまで押し続けよう。','同時押しと上フリックが登場。矢印を上に払おう。','横矢印は隣の鍵盤までスライド。両手で挑戦！'];
const get = (key, fallback) => {
  try { return localStorage.getItem('cs:piano:v1:'+key) ?? fallback; } catch { return fallback; }
};
function save(key, value) {
  try { localStorage.setItem('cs:piano:v1:'+key, value); } catch {}
}
let level = Number(get('level',1));
$('exit').hidden = !location.search.includes('town=1');
$('exit').onclick = () => parent.postMessage({town:1,type:'close'},location.origin);
$('levels').innerHTML = levels.map(name=>'<button>'+name+'</button>').join('');
function choose(i) {
  level=i;
  save('level',i);
  [...$('levels').children].forEach((b,k)=>b.setAttribute('aria-pressed',i===k));
  $('hint').textContent = help[i];
  $('best').textContent = 'BEST　'+Number(get('best'+i,0)).toLocaleString();
}
[...$('levels').children].forEach((b,k)=>b.onclick=()=>choose(k));
choose(level);
for (const key of ['speed','delay','calm']) {
  const el=$(key);
  if(key==='calm') el.checked=get(key,'false')==='true'||matchMedia('(prefers-reduced-motion:reduce)').matches;
  else el.value=get(key,el.value);
  el.oninput=()=>{
    save(key,key==='calm'?el.checked:el.value);
    $('ms').textContent=(+$('delay').value>0?'+':'')+$('delay').value+' ms';
  };
}
$('delay').oninput();

// The chart is a sorted list of [onsetMs, lane, gesture, endMs?, pairedLane?].
// No pitch data or beat detection in the player.
const lanes=$('lanes'),pads=$('pads'),field=$('field');
const colors=['#64ffde','#ffc665','#ff83ca','#8dabff'];
const active=new Map(), pending=new Set();
let state='menu', rows=[], cursor=0, nLane=4, scrollMs, offset, clock, raf, total, stats;
const points=()=>Math.round(1000000*(stats.perfect+.65*stats.good)/total);
const format=n=>String(n).padStart(7,'0');
function prepare(chart,timer) {
  clock=timer;
  nLane=level===0?2:4;
  scrollMs=+$('speed').value;
  offset=+$('delay').value;
  rows=chart;cursor=0;total=rows.length;
  stats={perfect:0,good:0,miss:0,combo:0,max:0};
  pending.clear();active.clear();
  lanes.innerHTML='<div></div>'.repeat(nLane);
  pads.innerHTML=Array.from({length:nLane},(_,i)=>'<div>'+['D','F','J','K'][i]+'</div>').join('');
  $('mode').textContent=levels[level];
  $('score').textContent=format(0);
  $('combo').textContent=$('verdict').textContent=$('streak').textContent='';
  $('menu').hidden=$('dialog').hidden=true;
  $('stage').hidden=false;
  state='play';frame();
}
function add([at,lane,kind,end,pair]) {
  const el=document.createElement('div');
  el.className=kind==='hold'?'note long':'note';
  el.style.setProperty('--c',pair!=null?'#fff07c':colors[lane]);
  if(pair>lane) {
    el.classList.add('pair');
    el.style.setProperty('--span',((pair-lane)/.9-1)*100+'%');
  }
  el.textContent=({up:'↑',left:'←',right:'→',hold:'◆'})[kind]||'';
  lanes.children[lane].append(el);
  pending.add({el,at,lane,kind,end});
}
function judge(note,result) {
  if(!pending.delete(note)) return;
  note.el.remove();
  stats[result]++;
  stats.combo=result==='miss'?0:stats.combo+1;
  stats.max=Math.max(stats.max,stats.combo);
  $('combo').textContent=stats.combo>=2?stats.combo:'';
  $('score').textContent=format(points());
  const v=$('verdict');
  v.textContent=result.toUpperCase();
  v.style.color={miss:'#ff8ba7',perfect:'#fff577',good:'#76ffe4'}[result];
  v.getAnimations().forEach(a=>a.cancel());
  v.animate([{opacity:1,transform:'scale(1.16)'},{opacity:1,offset:.5},{opacity:0}],{duration:440,fill:'forwards'});
  if(result==='miss'||$('calm').checked) return;
  for(const x of [-36,0,36]) {
    const star=document.createElement('i');
    star.className='spark'; star.textContent='✦';
    pads.children[note.lane].append(star);
    const a=star.animate([{transform:'scale(.5)'},{transform:'translate('+x+'px,'+(x?-70:-110)+'px) rotate(80deg)',opacity:0}],340);
    a.onfinish=()=>star.remove();
  }
}
function frame(){
  if(state!=='play')return;
  const t=clock.now()-offset;
  while(cursor<total && rows[cursor][0]<=t+scrollMs) add(rows[cursor++]);
  for(const n of pending){
    if(n.held && n.kind==='hold' && t>=n.end) { judge(n,n.grade); continue; }
    if((!n.held && t>n.at+155)||(n.held && n.kind!=='hold' && t>n.at+285)) {judge(n,'miss');continue;}
    const head=n.held?0:n.at-t;
    n.el.style.top=(79-head*79/scrollMs)+'%';
    if(n.kind==='hold') n.el.style.setProperty('--tail',Math.max(0,n.end-t-head)*79/scrollMs+'cqh');
  }
  document.querySelector('.bar i').style.transform='scaleX('+Math.max(0,Math.min(1,t/clock.duration))+')';
  const hot=stats.combo>=15;
  $('stage').classList.toggle('hot',hot&&!$('calm').checked);
  const status=t<0?String(Math.ceil(-t/700)):hot?'✦ FEVER':'';
  if($('streak').textContent!==status) $('streak').textContent=status;
  if(t>=clock.duration && clock.ended!==false && cursor===total && !pending.size) {finish();return;}
  raf=requestAnimationFrame(frame);
}
function press(id,lane,x,y){
  if(state!=='play'||active.has(id))return;
  const t=clock.now()-offset;
  let target,delta=156;
  for(const n of pending){
    const d=Math.abs(t-n.at);
    if(!n.held&&n.lane===lane&&d<delta){target=n;delta=d;}
  }
  pads.children[lane].classList.add('lit');
  active.set(id,{lane,x,y,target});
  if(!target)return;
  target.grade=delta<=68?'perfect':'good';
  if(target.kind==='tap') judge(target,target.grade);
  else {target.held=true;target.el.style.background='#fff';}
}
function move(id,lane,x,y){
  const a=active.get(id), n=a?.target;
  if(!pending.has(n))return;
  if((n.kind==='up'&&a.y-y>22)||(n.kind==='left'&&lane===a.lane-1&&a.x-x>18)||(n.kind==='right'&&lane===a.lane+1&&x-a.x>18))judge(n,n.grade);
}
function release(id){
  const a=active.get(id);
  if(!a)return;
  active.delete(id);
  if(![...active.values()].some(b=>b.lane===a.lane))pads.children[a.lane].classList.remove('lit');
  const n=a.target;
  if(pending.has(n))judge(n,n.kind==='hold'&&clock.now()-offset>=n.end-110?n.grade:'miss');
}
const laneAt=x=>Math.max(0,Math.min(nLane-1,Math.floor(nLane*((x-innerWidth/2)/(Math.min(530,innerWidth)*.94)+.5))));
field.onpointerdown=e=>{
  field.setPointerCapture(e.pointerId);
  press(e.pointerId,laneAt(e.clientX),e.clientX,e.clientY);
};
field.onpointermove=e=>move(e.pointerId,laneAt(e.clientX),e.clientX,e.clientY);
field.onpointerup=field.onpointercancel=field.onlostpointercapture=e=>release(e.pointerId);
function modal(html){
  $('dialog').innerHTML=html;
  $('dialog').hidden=false;
}
function leave(){
  cancelAnimationFrame(raf);
  state='menu';clock?.stop();clock=null;
  $('stage').hidden=$('dialog').hidden=true;
  $('menu').hidden=false;choose(level);
}
function finish(){
  state='done';clock.stop();
  const score=points(),best=+get('best'+level,0);
  if(score>best)save('best'+level,score);
  modal('<small>'+levels[level]+'　/　RESULT</small><h2>'+(stats.miss===0?'✦ FULL COMBO ✦':score>best?'NEW BEST':'プレイ結果')+'</h2><em>'+score.toLocaleString()+'</em>'+
    ['perfect','good','miss','max'].map(k=>'<div class="row"><b>'+(k==='max'?'MAX COMBO':k.toUpperCase())+'</b>'+stats[k]+'</div>').join('')+
    '<button class="primary" id="again">もう一度</button><button id="back">難易度選択へ</button>');
  $('back').onclick=leave;
  $('again').onclick=()=>{leave();$('play').click();};
}
function pause(){
  if(state!=='play')return;
  state='paused';cancelAnimationFrame(raf);clock.pause();
  for(const a of active.values()){
    if(pending.has(a.target)){ a.target.held=false; a.target.at=clock.now()-offset; }
    pads.children[a.lane].classList.remove('lit');
  }
  active.clear();
  modal('<h2>一時停止</h2><button class="primary" id="resume">続ける</button><button id="restart">最初から</button><button id="back">難易度選択へ</button>');
  $('back').onclick=leave;
  $('restart').onclick=()=>{leave();$('play').click();};
  $('resume').onclick=async()=>{
    $('resume').disabled=true;
    const current=clock;
    try { await current.resume(); }
    catch { if(clock===current) $('resume').disabled=false; return; }
    if(clock!==current)return;
    state='play';$('dialog').hidden=true;frame();
  };
}
$('pause').onclick=pause;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);
window.addEventListener('blur',pause);
window.addEventListener('keydown',e=>{
  if(e.repeat||state!=='play')return;
  if(e.key==='Escape'){pause();return;}
  const lane='dfjk'.indexOf(e.key.toLowerCase());
  if(lane<0||lane>=nLane)return;
  press(e.code,lane,0,0);
  const k=active.get(e.code)?.target?.kind;
  if(k==='up')move(e.code,lane,0,-30);
  if(k==='left')move(e.code,lane-1,-30,0);
  if(k==='right')move(e.code,lane+1,30,0);
});
window.addEventListener('keyup',e=>release(e.code));
const charts=await fetch('short.json').then(r=>r.json()).catch(()=>null);
$('length').textContent='SHORT　1:02';
// 再生位置と判定を同じ音声時計に合わせる。端末を離れたら両方を止める。
let audio, buffer, gain;
const volume=$('volume');
volume.value=get('volume',70);
volume.oninput=()=>{
  save('volume',volume.value);
  if(gain)gain.gain.setTargetAtTime(+volume.value/100,audio.currentTime,.015);
};
function audioTimer(){
  const src=audio.createBufferSource();
  src.buffer=buffer;
  src.connect(gain);
  const start=audio.currentTime+2.1;
  let ended=false,stopped=false;
  src.onended=()=>{ended=true;};
  src.start(start);
  return {
    get ended(){return ended;},
    now:()=>(audio.currentTime-start)*1000,
    duration:buffer.duration*1000,
    pause(){audio.suspend().catch(()=>{});},
    resume(){return audio.resume();},
    stop(){
      if(stopped)return;
      stopped=true;
      src.onended=null;
      src.stop();
      src.disconnect();
      audio.suspend().catch(()=>{});
    }
  };
}
$('play').onclick=async()=>{
  if(!charts){$('hint').textContent='譜面を読み込めませんでした。再読み込みしてください。';return;}
  const play=$('play');
  play.disabled=true;
  play.textContent='読み込み中…';
  try{
    if(!audio){
      audio=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
      gain=audio.createGain();
      gain.gain.value=+volume.value/100;
      gain.connect(audio.destination);
      audio.onstatechange=()=>{if(audio.state==='interrupted'||audio.state==='suspended')pause();};
    }
    await audio.resume();
    if(!buffer){
      const response=await fetch('../bgm/theme_short.mp3');
      if(!response.ok)throw Error('Audio '+response.status);
      buffer=await audio.decodeAudioData(await response.arrayBuffer());
    }
    if(document.hidden || audio.state!=='running')return;
    prepare(charts[level],audioTimer());
  }catch(err){
    console.error(err);
    $('hint').textContent='音源を読み込めませんでした。もう一度プレイを押してください。';
  }finally{
    play.disabled=false;
    play.textContent='▶　プレイ';
  }
};
