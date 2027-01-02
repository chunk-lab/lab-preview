import {kinds} from './catalogue.js';
import {previewGrid} from './preview-grid.js';
export function catalogueEditor(api,kind='pose',focus=null){
  const {$,esc,live,paint,sample,rows,run}=api;
  let filter='',sorting=false;
  const button=(op,n,on=false)=>'<button type="button" data-cat="'+op+'" class="'+(on?'on':'')+'">'+esc(n)+'</button>';
  const row=h=>'<div class="workActions">'+h+'</div>';
  const tabs=()=>row(Object.entries(kinds).map(([k,n])=>button(k,n,kind===k)).join(''));
  function bind(fn){
    $('#work').onclick=e=>{
      const k=e.target.closest('[data-cat]')?.dataset.cat;
      if(k)run(()=>fn(...k.split(':')));
    };
  }
  const cats=list=>[...new Set(list.map(o=>o.category).filter(Boolean))];
  function list(){
    const data=rows(kind,true),status=api.statuses();
    if(!cats(data).includes(filter))filter='';
    const visible=data.filter(x=>!filter||x.category===filter);
    let active=visible[0],grid;
    const demo=o=>o.scene??=api.demo(kind,o.make());
    const clock=live('辞書管理',()=>active?demo(active):api.idle(),tabs()+'<button data-a="checkPublic">公開状況 ・ 1件ずつ公開</button>'+
      row('<select id="catFilter" aria-label="カテゴリー">'+['',...cats(data)].map(n=>'<option '+(filter===n?'selected':'')+' value="'+esc(n)+'">'+esc(n||'すべて')+'</option>').join('')+'</select>'+
        button('sort',sorting?'並べ替え完了':'並べ替え',sorting)+button('add','＋ 追加',true))+
      '<small>'+(sorting?'カードをドラッグして移動':'画像で編集 ・ 全体公開は「公開状況」から1件ずつ')+'</small>'+
      '<div id="catCards" class="motionCards">'+visible.map((o,i)=>'<button data-cat="pick:'+i+'" data-slot="'+i+'"><canvas width="112" height="112"></canvas><small>'+esc((o.hidden?'一覧外・':'')+o.name)+'<br>'+esc(status(api.ownKey(o.id)))+'</small></button>').join('')+'</div>',kind==='travel');
    const box=$('#catCards');
    grid=previewGrid(box,(x,u,canvas)=>{const s=demo(x);paint(canvas,sample(s.c,s.at+u*s.length),kind);},e=>$('#alert').textContent=e.message);
    grid.reset(visible.map(o=>Object.assign(o,{length:1.6,still:kind==='pose'})));
    clock.before=x=>grid.tick(x);clock.dispose=()=>grid.dispose();
    $('#catFilter').onchange=e=>{filter=e.target.value;list();};
    let moved=false;
    if(sorting){
      let drag;
      box.classList.add('reorder');
      box.onpointerdown=e=>{
        const b=e.target.closest('[data-slot]');if(!b)return;
        moved=false;drag={b,i:+b.dataset.slot,x:e.clientX,y:e.clientY};box.setPointerCapture(e.pointerId);
      };
      box.onpointermove=e=>{
        if(!drag)return;
        const x=e.clientX-drag.x,y=e.clientY-drag.y;
        if(!moved&&Math.hypot(x,y)<6)return;
        moved=true;
        const r=box.getBoundingClientRect();
        if(e.clientY<r.top+28)box.scrollTop-=12;
        if(e.clientY>r.bottom-28)box.scrollTop+=12;
        drag.b.style.cssText='pointer-events:none;opacity:.65;position:relative;z-index:3;transform:translate('+x+'px,'+y+'px)';
      };
      box.onpointercancel=()=>{if(drag)drag.b.style.cssText='';drag=null;};
      box.onpointerup=e=>{
        if(!drag)return;
        const hit=box.getRootNode().elementFromPoint(e.clientX,e.clientY)?.closest('#catCards [data-slot]');
        const i=drag.i;box.onpointercancel();
        if(!hit||!moved)return;
        const target=+hit.dataset.slot;
        visible.splice(target,0,...visible.splice(i,1));
        let pos=0;
        api.reorder(kind,data.map(o=>(!filter||o.category===filter?visible[pos++]:o).id));
        const top=box.scrollTop;list();$('#catCards').scrollTop=top;
      };
    }
    bind((op,n)=>{
      if(kinds[op]){kind=op;filter='';sorting=false;return list();}
      if(op==='sort'){sorting=!sorting;return list();}
      if(op==='add'){
        const o=active||data[0];if(o)detail(api.copyOf(o),o.make());return;
      }
      if(op==='pick'&&!sorting&&!moved)detail(visible[n],visible[n].make());
    });
  }
  function detail(o,value,prior=null){
    const s=api.demo(kind,value);
    const history=o.history||[];
    const count=o.fresh?0:api.count(o),native=api.originals(o);
    const html=row(button('back','‹ 一覧')+button('edit',kind==='pose'?'関節編集':'動きを編集',true)+button('copy','別名で追加'))+
      '<label class="catField">名前<input maxlength="64" id="catName" value="'+esc(o.name)+'"></label>'+
      '<label class="catField">分類<input list="categories" id="catGroup" maxlength="32" placeholder="新しい分類も入力可" value="'+esc(o.category||'')+'"></label>'+
      '<datalist id="categories">'+cats(rows(kind,true)).map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist>'+
      '<label><input type="checkbox" id="catPublic" '+(o.hidden?'':'checked')+'> 選択一覧に表示（全体公開とは別）</label>'+
      (o.fresh?'':'<fieldset class="catScope"><legend>既存の振り付け</legend><label><input type="radio" name="catScope" checked> 今後のみ</label><label><input type="radio" name="catScope" id="catAll" '+(!count&&!native?'disabled':'')+'> 既存の配置も更新（'+count+'件）</label>'+(native?'<label><input id="includeNative" type="checkbox"> 元の振り付けも含める（'+native+'区間）</label>':'')+'</fieldset><small>両曲の編集中の配置と端末の保存済みダンス・ルーチンが対象。更新する保存分は旧版も残します。</small>')+
      (history.length?'<div class="workActions"><select id="catVersion" aria-label="履歴">'+history.map((x,i)=>'<option value="'+i+'">'+(x.version?'第'+x.version+'版':'初期版')+' ・ '+esc(x.name)+'</option>').join('')+'</select>'+button('restore','復元して確認')+'</div>':'')+
      '<div class="workActions fixedActions">'+(o.fresh?'':button('scope','今後のみ'))+button('save',o.fresh?'新規追加':prior?'復元を保存':'上書き保存',true)+'</div>';
    live(kinds[kind]+' ・ '+(o.fresh?'新規':o.name),()=>s,html,kind==='travel');
    const nativeBox=$('#includeNative');
    if(nativeBox){
      nativeBox.onchange=()=>{if(nativeBox.checked)$('#catAll').checked=true;};
      $('[name=catScope]').onchange=()=>{nativeBox.checked=false;};
    }
    if(!o.fresh){
      $('.catScope').onchange=()=>{
        $('[data-cat=scope]').textContent=nativeBox?.checked?'配置＋元の振付':$('#catAll').checked?'既存にも反映':'今後のみ';
      };
    }
    function read(){
      const name=$('#catName').value.trim();
      if(!name)throw Error('名前を入力してください');
      return {...o,name,category:$('#catGroup').value.trim(),hidden:!$('#catPublic').checked};
    }
    bind((op)=>{
      if(op==='back')return list();
      if(op==='scope')return $('.catScope').scrollIntoView({block:'center'});
      if(op==='restore'){
        const x=history[+$('#catVersion').value];
        return detail({...o,name:x.name,category:x.category,hidden:x.hidden},x.value?structuredClone(x.value):o.original(),x);
      }
      const next=read();
      if(op==='copy')return detail(api.copyOf(next),value);
      if(op==='edit')return api.edit(kind,value,v=>detail(next,v||value,prior));
      if(op==='save'){
        const update=!!$('#catAll')?.checked;
        if(update&&!count&&!nativeBox?.checked)throw Error('元の振り付けを含めるか、今後のみを選んでください');
        api.save(next,value,update,update&&nativeBox?.checked);
        list();$('#alert').textContent='保存しました。「反映」で下書きを確定してください';
      }
    });
  }
  if(focus)detail(focus,focus.make());else list();
}
