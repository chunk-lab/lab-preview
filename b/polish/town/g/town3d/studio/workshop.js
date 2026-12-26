import {compass,bindCompass} from './heading.js';
import {all,lower,bodyPicker} from './parts.js';
import {partsTitle} from './flow.js';
import {travel,travelAt,pathPoint} from './travel.js';
import {laneNames,packRange,placeSequence,anchorAt} from './sequence.js';
import {ms,endOf} from './routine.js';
import {location} from './stage.js';
import {replaceAt,fitBand} from './bands.js';
import {songData,setSongData} from './easy.js';
import {empty,lengths,id} from './animation.js';
const names={dance:'ダンス全体',sequence:'ルーチン',path:'移動辞書'};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const sec=v=>ms(v)+'秒';
export function workshop(api){
  const {$,esc,run,change,sheet,hide,clip,now,source,session,message,live}=api;
  let saved=[];
  const key='town:studio:collections';
  async function init(){
    saved=(api.db()?await api.db().collection():JSON.parse(localStorage.getItem(key)||'[]'))||[];
  }
  async function persist(next){
    if(api.db())await api.db().collection(next);
    else localStorage.setItem(key,JSON.stringify(next));
    saved=next;
  }
  const button=(k,label,on=false)=>'<button data-work="'+k+'" class="'+(on?'on':'')+'">'+esc(label)+'</button>';
  const field=(k,label,value,lo,hi,step=.01)=>'<label class="miniField">'+esc(label)+'<input type="number" inputmode="decimal" data-field="'+k+'" step="'+step+'" min="'+lo+'" max="'+hi+'" value="'+ms(value)+'"></label>';
  const slider=(k,label,v,lo,hi,step=.01)=>'<label class="workSlider">'+esc(label)+'<input data-field="'+k+'" type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+v+'"><output>'+ms(v)+'</output></label>';
  function bind(fn){
    $('#work').onclick=e=>{
      const k=e.target.closest('[data-work]')?.dataset.work;
      if(k)run(()=>fn(...k.split(':')));
    };
  }
  function page(title,html,fn){
    sheet(esc(title),'<div id="work">'+html+'</div>');
    bind(fn);
  }
  const input=name=>'<input id="workName" maxlength="60" aria-label="保存名" placeholder="名前" value="'+esc(name)+'">';
  function name(){
    const v=$('#workName').value.trim();
    if(!v)throw Error('名前を入力してください');
    return v;
  }
  const songLabel=()=>session().song==='short'?'ショート':'ロング';
  const make=(type,name,data)=>({id:id(),type,name,data:structuredClone(data),song:session().song,date:Date.now()});
  function saveAs(item,after){
    page(names[item.type]+'を保存',input(item.name)+'<div class="workActions">'+button('save','新規保存',true)+button('back','戻る')+'</div>',async k=>{
      if(k==='back')return after();
      await persist([{...item,name:name()},...saved]);message('この端末に保存しました');shelf(item.type);
    });
  }
  function confirm(title,desc,yes,back){
    page(title,'<p>'+esc(desc)+'</p><div class="workActions">'+button('yes',title,true)+button('no','取消')+'</div>',k=>k==='yes'?yes():back());
  }
  function saveDance(){
    const s=session();saveAs(make('dance',songLabel()+' '+(saved.filter(o=>o.type==='dance'&&o.song===s.song).length+1),songData(s.book,s.song)),()=>shelf('dance'));
  }
  function shelf(type='dance'){
    const rows=saved.filter(o=>o.type===type&&(type!=='dance'||o.song===session().song));
    const tabs=Object.entries(names).map(([k,v])=>button('tab:'+k,v,k===type)).join('');
    // Show compatibility actions only when the library actually contains
    // an older editable project or the song has saved studio layers.
    const old=type==='dance'&&api.previous?
      (session().book.library?.some(v=>v.studioProject)?button('previous','以前の保存作品を開く'):'')+
      (clip().studioMix?.length?button('layers','以前の重ね合わせを編集'):''):'';
    page('保存一覧 ・ '+songLabel(),'<div class="workActions">'+tabs+'</div>'+
      '<div class="workActions">'+button('new',type==='dance'?'＋ 今のダンスを保存':type==='sequence'?'＋ 範囲を保存':'＋ 経路を作る',true)+'</div>'+
      (old?'<div class="workActions">'+old+'</div>':'')+
      (rows.map(o=>'<div class="saveCard"><strong>'+esc(o.name)+'</strong><small>'+esc(api.danceState(o))+'</small><small>'+sec(type==='dance'?clip().duration:o.data.length)+' ・ '+new Date(o.date).toLocaleString('ja-JP')+'</small><div class="workActions">'+button('preview:'+o.id,'▶ プレビュー')+button('use:'+o.id,type==='dance'?'読み込む':'配置',true)+button('more:'+o.id,'•••')+'</div></div>').join('')||'<p>まだ保存されていません</p>')+
      '<small>この端末のブラウザ内に保存します。ダンスは曲別、ルーチンと移動は曲をまたいで使えます。</small>',(k,n)=>{
        if(k==='previous'||k==='layers'){hide();return api.previous(k==='previous');}
        if(k==='tab')return shelf(n);
        if(k==='new')return type==='dance'?saveDance():type==='sequence'?range():travelEditor();
        const item=rows.find(o=>o.id===n);
        if(k==='more')return manage(item);
        if(type!=='dance')return type==='path'?travelEditor(null,[],null,{...item.data,name:item.name}):sequence(item);
        if(k==='use')return loadDance(item);
        const d=item.data,src={...empty(item.song,lengths[item.song]),revue:true,crossfade:true,parts:d.shows||[],route:d.routes,layers:d.layers,...d.keys};
        live(item.name,()=>({c:src,at:0,length:src.duration}),'<div class="workActions">'+button('back','一覧')+button('use','読み込む',true)+'</div>',false);
        bind(k=>k==='use'?loadDance(item):shelf(type));
      });
  }
  function loadDance(o){
    confirm('読み込む',o.name+' を編集中の曲に読み込みます。↶ で戻せます。',()=>change(()=>{
      const s=session();
      setSongData(s.book,s.song,o.data);api.reset(0);
    }),()=>shelf('dance'));
  }
  function manage(o){
    const back=()=>shelf(o.type);
    page(o.name,input(o.name)+'<div class="workGrid">'+button('rename','名前を変更')+button('clone','複製')+
      (o.type==='dance'?button('overwrite','今のダンスで上書き'):'')+button('delete','削除')+button('back','一覧')+'</div>',async k=>{
        if(k==='back')return back();
        if(k==='delete')return confirm('削除',o.name+' をこの端末から削除します。',async()=>{await persist(saved.filter(v=>v!==o));back();},back);
        if(k==='overwrite')return confirm('上書き保存',o.name+' の保存内容を今のダンスに更新します。',async()=>{
          await persist(saved.map(v=>v===o?{...o,archive:false,data:structuredClone(songData(session().book,o.song)),date:Date.now()}:v));back();
        },back);
        const label=name();
        await persist(k==='clone'?[{...o,id:id(),archive:false,name:label===o.name?label+' のコピー':label,date:Date.now()},...saved]:
          saved.map(v=>v===o?{...o,name:label}:v));back();
      });
  }
  function range(a=now(),b=Math.min(clip().duration,a+4),offer=false){
    const c=clip(),mask={ids:all.slice(),lock:[]};
    page('範囲を保存',input('ルーチン '+(saved.filter(o=>o.type==='sequence').length+1))+
      '<div class="workActions">'+field('a','開始 秒',a,0,c.duration,.001)+field('b','終了 秒',b,0,c.duration,.001)+'</div>'+
      '<div class="workGrid">'+Object.entries(laneNames).map(([k,v])=>'<label><input type="checkbox" checked data-lane-name="'+k+'">'+v+'</label>').join('')+
      '</div><details id="rangeMask"><summary>元の振付の部位 ・ <span id="rangeParts"></span></summary><div id="rangeBody"></div></details><div class="workActions">'+button('save','ルーチン保存',true)+(offer?button('pose','ポーズで差し替え'):button('mark','タイムラインで指定'))+'</div>',async k=>{
        if(k==='mark'){hide();api.mark();return;}
        const start=ms($('[data-field=a]').valueAsNumber),end=ms($('[data-field=b]').valueAsNumber);
        if(!(start>=0&&end<=c.duration&&end-start>=.03))throw Error('開始・終了を曲の範囲内で指定してください');
        if(k==='pose')return api.pose(start,ms(end-start));
        const lanes=[...$('#work').querySelectorAll('[data-lane-name]:checked')].map(n=>n.dataset.laneName);
        const label=name();
        const group=packRange(c,source(),start,end,lanes,label,api.capture,mask.ids);
        await persist([make('sequence',label,group),...saved]);message('ルーチンを保存しました');shelf('sequence');
      });
    const update=()=>{$('#rangeParts').textContent=partsTitle(mask.ids);};
    const chooseMask=()=>{
      const step=$('[data-lane-name=step]').checked,pose=$('[data-lane-name=pose]').checked;
      $('#rangeMask').hidden=!step&&!pose;
      mask.ids=step&&pose?all.slice():step?lower.slice():all.filter(j=>!lower.includes(j));
      bodyPicker($('#rangeBody'),mask,update);update();
    };
    for(const el of $('#work').querySelectorAll('[data-lane-name=step],[data-lane-name=pose]'))el.onchange=chooseMask;
    chooseMask();
  }
  function sequence(item,resume){
    const c=clip(),at=now(),max=ms(c.duration-at);
    if(max<.03)throw Error('曲の終わりより前に移動してください');
    const anchor=anchorAt(c,at);
    let group=resume||placeSequence({...item.data,name:item.name},at,Math.min(item.data.length,max),anchor);
    const preview=()=>({c:api.overlay([group]),at,length:group.length});
    live(item.name,preview,'<div class="workActions">'+field('duration','持続 秒',group.length,.03,max,.001)+button('back','一覧')+button('place','ここに配置',true)+'</div>'+button('ends','入り・終わり')+
      '<p>'+group.children.length+'本 ・ 配置後は長押しの「編集」で中の動きを変更できます。</p>',true);
    const read=()=>{
      const n=$('[data-field=duration]').valueAsNumber;
      if(n>=.03&&n<=max){if(ms(n)!==group.length)group=fitBand(group,at,ms(n));return true;}
      return false;
    };
    $('#work').oninput=read;
    bind(k=>{
      if(k==='back')return shelf('sequence');
      if(!read())throw Error('持続時間は残り '+max+'秒以内で指定してください');
      if(k==='ends')return api.ends(group,v=>api.overlay([v]),v=>sequence(item,v),()=>sequence(item,group));
      api.place(group);
    });
  }
  function travelEditor(old=null,path=[],slot=null,preset=null,mix=null){
    const c=mix?.clip||clip(),at=old?.at??mix?.at??now(),max=ms(c.duration-at);
    let playTime=0,anchor=false;
    const patterns=api.dictRows('travel');
    const create=kind=>{
      const row=patterns.find(o=>(o.key||o.id)===kind);
      const base=row?.make()||travel(kind,at,max);
      const value=fitBand(base,at,Math.min(max,base.length));delete value.period;
      if(!old&&!mix&&!value.bridge&&api.defaultBridge())value.bridge=structuredClone(api.defaultBridge());
      if(mix&&!mix.admin){value.length=Math.min(max,mix.length);value.period=value.length;value.gait='dance';value.followStep=true;}
      return value;
    };
    if(max<.05)throw Error('曲の終わりより前に移動してください');
    let v=preset?fitBand(preset,at,Math.min(max,preset.length)):old?structuredClone(old):create(patterns[0]?.key||patterns[0]?.id||'circle');
    let mode=old||preset?'distance':'patterns';
    const start=travelAt(c.routine.regions,at-.0001,x=>location(c.route,x))||location(c.route,at);
    const regions=()=>mix?mix.regions(v):replaceAt(c.routine.regions||[],path,rows=>{
      const list=rows.slice();if(old)list[slot]=v;else list.push(v);return list;
    });
    const track=time=>{
      playTime=time;
      const point=pathPoint(v,start,(v.offset||0)+time),dot=$('#mapDot');
      $('#mapDir')?.setAttribute('transform','translate('+(150+point.x*52)+' '+(63+point.z*53)+') rotate('+(-point.yaw)+')');
      if(dot){dot.setAttribute('cx',150+point.x*52);dot.setAttribute('cy',63+point.z*53);}
    };
    const preview=()=>({c:{...c,routine:{...c.routine,regions:regions()}},at,length:v.length,track});
    live('移動 ・ '+sec(at),preview,'<div id="pathTop"><svg id="pathMap" viewBox="0 0 300 122" aria-label="上から見たステージ"></svg><div id="pathSummary"></div></div>'+
      '<div class="workActions" id="pathTabs"></div><div id="pathFields"></div>'+
      '<div class="workActions fixedActions">'+(mix?button('cancel','‹ 戻る')+button('saved','移動辞書'):button('store','☆ 登録')+button('saved','移動辞書'))+button('apply',mix?.admin?'編集完了':mix?'組み合わせに戻る':'決定',true)+'</div>',true);
    if(mix){
      const back=$('#sheet [data-a=dismiss]');
      back.removeAttribute('data-a');back.textContent='取消';back.onclick=()=>mix.done(null);
    }
    const svg=$('#pathMap'),fields=$('#pathFields');
    function draw(){
      const xy=p=>[150+p.x*52,63+p.z*53];
      const pts=Array.from({length:81},(_,i)=>xy(pathPoint(v,start,(v.offset||0)+v.length*i/80)));
      const [x,y]=pts.at(-1);
      svg.innerHTML='<path d="M150 0V122M0 63H300" stroke="#45526b" stroke-dasharray="4 4"/><polyline fill="none" points="'+pts.map(p=>p.join(',')).join(' ')+'" stroke="#70ead4" stroke-width="3"/><circle cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="5" fill="#fff"/><circle cx="'+x+'" cy="'+y+'" r="7" stroke="#ffc477" fill="none" stroke-width="3"/><path id="mapDir" d="M-6 5L0 17L6 5Z" fill="#ffe68b" stroke="#423554"/><circle id="mapDot" r="4" fill="#ff93bd"/><text x="8" y="115" font-size="11" fill="#b6bacb">客席</text>';
      $('#pathSummary').innerHTML='<strong>'+esc(v.name)+'</strong><br>'+sec(v.length)+'<br><small>'+(v.kind==='draw'?'地図に描く':'地図をドラッグ')+'</small>';
    }
    function form(){
      const kind=v.kind,round=['circle','arc','eight','ellipse','zig','side'].includes(kind);
      $('#pathTabs').innerHTML=[['patterns','経路'],['distance','距離'],['time','時間'],['face','向き・足'],['ends','入り・終わり']].map(([k,label])=>button('tab:'+k,label,mode===k)).join('');
      const select=(k,items)=>'<div class="workActions">'+items.map(([value,label])=>button(k+':'+value,label,v[k]===value)).join('')+'</div>';
      const lock='<label class="lockFront"><input id="frontLock" type="checkbox" '+(v.frontLock?'checked':'')+'>前向きロック</label>';
      if(mode==='patterns')fields.innerHTML='<div class="pathGrid">'+patterns.map(o=>{
        const k=o.key||o.id,n=esc(o.name),s=o.symbol;
        const demo=o.make(),at={x:k==='center'?-1.4:0,z:0,yaw:0};
        const points=Array.from({length:42},(_,i)=>pathPoint(demo,at,i*demo.length/41));
        const x=points.map(o=>o.x),z=points.map(o=>o.z);
        const project=(v,a)=>4+(a-Math.min(...v))/Math.max(.001,Math.max(...v)-Math.min(...v))*28;
        const xy=i=>[(Math.max(...x)===Math.min(...x)?18:project(x,x[i])),(Math.max(...z)===Math.min(...z)?18:project(z,z[i]))];
        const graph=k==='turn'?s:'<svg viewBox="0 0 36 36" width="31" height="31"><polyline points="'+points.map((_,i)=>xy(i).join(',')).join(' ')+'" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="'+xy(41)[0]+'" cy="'+xy(41)[1]+'" r="3" fill="#ef92af"/></svg>';
        return '<button data-work="path:'+k+'" class="'+(o.id===v.dictId?'on':'')+'">'+graph+n+'</button>';
      }).join('')+'</div>';
      if(mode==='distance')fields.innerHTML=lock+
        (round?slider('radius',kind==='ellipse'?'横半径':'半径・幅',v.radius,.02,2.65):'')+
        (['ellipse','eight'].includes(kind)?slider('depth','縦半径',v.depth,.02,1):'')+
        (['left','right','line','point','back','zig'].includes(kind)?slider('dx','左右',v.dx,-5.3,5.3)+slider('dz','前後',v.dz,-2,2):'')+
        (kind==='turn'?slider('turn','回転 °',v.turn,-1080,1080,1):'')+
        (['circle','ellipse','eight','side','zig','back'].includes(kind)?slider('count','回数',v.count,1,12,1):'')+
        (round?button('reverse',v.reverse?'↺ 逆方向':'↻ 正方向',v.reverse):'')+
        (kind==='center'?'<p>現在地からステージ中央へ戻ります。</p>':kind==='draw'?'<p>地図を指でなぞって経路を描き直せます。</p>':'')+
        (['point','center','turn'].includes(kind)?'':select('basis',[['relative','キャラ基準'],['stage','ステージ基準']]));
      if(mode==='time')fields.innerHTML=(mix?button('sync','ステップと同じ長さ',v.followStep):'')+'<div class="workActions">'+field('move','移動 秒',v.length-v.hold,.03,max,.001)+field('hold','到着後の静止 秒',v.hold,0,max,.001)+'</div>'+
        slider('move','移動 秒',v.length-v.hold,.03,Math.min(max,Math.max(8,v.length)),.01)+
        select('pace',[['linear','一定'],['ease','加減速'],['in','加速'],['out','減速']])+
        slider('enter','入り 秒',v.enter||0,0,v.length/2)+slider('leave','抜け 秒',v.leave||0,0,v.length/2)+
        select('style',[['soft','ソフト'],['sharp','キレ']]);
      if(mode==='face'){
        const choices=[['path','進行方向'],['backward','後ろ向き'],['keep','向き維持'],['inward','中心向き'],['outward','外向き'],['spin','回転'],['fixed','方向指定']];
        fields.innerHTML=lock+(v.frontLock?'':select('face',choices)+
          (v.face==='fixed'?'<div class="directionBox">'+compass(v.yaw)+'<div>↓ 客席<br><output id="pathAngle">'+v.yaw+'°</output></div></div>':'')+
          (v.face==='spin'?slider('turn','回転 °',v.turn,-1080,1080,1):''))+
          select('gait',[['dance','振付を維持'],['walk','歩く'],['run','走る']])+
          '<div class="workActions">'+button('anchor',anchor?'取消':'＋ 現在位置で向き変更',anchor)+'</div>'+
          (anchor?'<div class="workActions">'+button('key:front','前向きロック')+button('key:path','進行方向')+button('key:backward','後ろ向き')+'</div>'+compass(null):'')+
          (v.headings||[]).map((key,i)=>button('deleteKey:'+i,sec(key.f*(v.length-v.hold))+' '+(key.face==='front'?'正面':key.face==='fixed'?key.yaw+'°':choices.find(x=>x[0]===key.face)?.[1])+' ×')).join('');
        if(anchor)bindCompass(fields,(d,done)=>{if(d!=null)v.keyAngle=d;if(done)addHeading('fixed',v.keyAngle);});
        else if(!v.frontLock&&v.face==='fixed')bindCompass(fields,(d,done)=>{
          if(d!=null)v.yaw=d;$('#pathAngle').textContent=v.yaw+'°';if(done)form();
        });
      }
      if(mode==='saved')fields.innerHTML=saved.map((o,i)=>o.type==='path'?button('usePath:'+i,o.name):'').join('')||'<p>まだ登録した経路はありません</p>';
      const check=fields.querySelector('#frontLock');
      if(check)check.onchange=()=>{v.frontLock=check.checked;if(!check.checked&&(!v.face||v.face==='front'||v.face==='keep'))v.face='path';form();};
      draw();
    }
    function addHeading(face,yaw=0){
      const f=clamp(playTime/Math.max(.01,v.length-v.hold),0,.98);
      v.headings=[...(v.headings||[]).filter(h=>Math.abs(h.f-f)>.005),{f,face,yaw}].sort((a,b)=>a.f-b.f);
      delete v.keyAngle;anchor=false;form();
    }
    form();
    fields.oninput=e=>{
      const target=e.target,k=target.dataset.field,n=target.valueAsNumber;
      if(!k||!Number.isFinite(n))return;
      if(k==='move'||k==='hold'){
        v.followStep=false;fields.querySelector('[data-work=sync]')?.classList.remove('on');
        const move=k==='move'?n:v.length-v.hold,hold=k==='hold'?n:v.hold;
        if(move<.03||hold<0||ms(move+hold)>max){$('#alert').textContent='移動と静止の合計は '+max+'秒までです';return;}
        $('#alert').textContent='';v.hold=ms(hold);v.length=ms(move+hold);delete v.period;delete v.offset;
        for(const el of fields.querySelectorAll('[data-field=move]')){
          if(el!==target)el.value=ms(move);if(el.nextElementSibling)el.nextElementSibling.textContent=ms(move);
        }
      }else v[k]=n;
      if(target.nextElementSibling)target.nextElementSibling.textContent=n;
      draw();
    };
    function trace(e,first){
      const b=svg.getBoundingClientRect(),x=(300*(e.clientX-b.left)/b.width-150)/52,z=(122*(e.clientY-b.top)/b.height-63)/53;
      const a=ms(x-start.x),d=ms(z-start.z);
      if(v.kind==='draw'){
        if(first)v.points=[[0,0]];
        if(v.points.length<400)v.points.push([a,d]);v.basis='stage';
      }else if(['circle','arc','ellipse','eight','side'].includes(v.kind)){
        v.radius=ms(clamp(Math.hypot(a,d),.02,2.65));
        if(['ellipse','eight'].includes(v.kind))v.depth=ms(clamp(Math.abs(d),.02,1));
      }else if(v.kind==='turn')v.turn=Math.round(Math.atan2(a,d)*180/Math.PI);
      else if(v.kind!=='center'){
        v.basis='stage';v.dx=v.kind==='point'?ms(x):a;v.dz=v.kind==='point'?ms(z):d;
      }
      if(mode==='distance')form();else draw();
    }
    svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);trace(e,true);};
    svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))trace(e,false);};
    bind((k,n)=>{
      if(k==='tab'&&n==='ends'){
        const test=value=>{const prior=v;v=value;const scene=preview().c;v=prior;return scene;};
        const back=value=>travelEditor(old,path,slot,value||v,mix);
        return api.ends(v,test,back,()=>back());
      }
      if(k==='tab'){mode=n;$('#work').scrollTop=0;}
      else if(k==='path'){$('#work').scrollTop=0;$('#alert').textContent='';
        const prev=v;v=create(n);anchor=false;if(prev.ends)v.ends=prev.ends;if(prev.bridge)v.bridge=prev.bridge;
        if(prev.frontLock)v.frontLock=true;
        if(mix&&old&&prev.followStep===false){v.length=prev.length;v.followStep=false;}
        mode=n==='center'?'time':'distance';}
      else if(k==='reverse')v.reverse=!v.reverse;
      else if(k==='anchor'){
        if(!anchor&&$('#livePause').textContent!=='▶')$('#livePause').click();
        anchor=!anchor;
      }
      else if(k==='key')return addHeading(n);
      else if(k==='deleteKey')v.headings.splice(+n,1);
      else if(k==='cancel')return mix.done(null);
      else if(k==='sync'){v=fitBand(v,at,mix.length);v.followStep=true;}
      else if(k==='saved'&&mix)mode='saved';
      else if(k==='usePath'){v=fitBand(saved[n].data,at,mix.length);v.followStep=true;v.gait='dance';mode='distance';}
      else if(k==='saved')return shelf('path');
      else if(k==='store')return saveAs(make('path',v.name,v),()=>travelEditor(old,path,slot,v));
      else if(k==='apply'){
        if($('#alert').textContent)return;
        if(mix)return mix.done(v);
        const next=regions();return change(()=>{clip().routine.regions=next;api.time(at);});
      }else{v[k]=n;if(k==='face')v.frontLock=false;}
      form();
    });
  }
  function transition(v,save){
    const d=structuredClone(v),max=v.snap?Math.min(5,clip().duration):v.length/2;
    page('つなぎ ・ '+v.name,slider('enter','入り 秒',v.enter||0,0,max,.001)+slider('leave','抜け 秒',v.leave||0,0,max,.001)+
      '<div class="workActions">'+button('soft','ソフト',v.style!=='sharp')+button('sharp','キレ',v.style==='sharp')+'</div>'+
      (v.snap?'<small>指定した静止時間の前後で元の動きとつなぎます。</small>':'')+
      '<div class="workActions">'+button('apply','決定',true)+'</div>',k=>{
        if(k==='apply'){if(d.snap)d.outerFade=true;return save(d);}
        d.style=k;for(const b of $('#work').querySelectorAll('[data-work]'))if(b.dataset.work!=='apply')b.classList.toggle('on',b.dataset.work===k);
      });
    $('#work').oninput=e=>{d[e.target.dataset.field]=+e.target.value;e.target.nextElementSibling.textContent=e.target.value;};
  }
  async function replaceSaved(replacements){
    const backups=[],next=saved.map(o=>{
      if(!replacements[o.id])return o;
      backups.push({...o,id:id(),archive:true,name:o.name+'（辞書更新前）'});
      return {...o,data:replacements[o.id],date:Date.now()};
    });
    await persist([...next,...backups]);
  }
  return {init,records:()=>saved.filter(v=>!v.archive),replaceSaved,shelf,range,transition,travelEditor,saveDance,savePath:v=>saveAs(make('path',v.name,v),()=>shelf('path'))};
}
