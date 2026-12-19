// A tap on the picture reveals controls without passing through to the rig.
export function playbackView(view){
  const hud=view.querySelector('.hud'),wide=document.createElement('button'),stop=document.createElement('button');
  wide.className='expandShow';stop.className='stopShow';
  wide.textContent='全画面';stop.textContent='停止';hud.append(wide,stop);
  let timer,active=false,finish;
  function show(){
    clearTimeout(timer);
    view.classList.remove('quietShow');
    if(active)timer=setTimeout(()=>view.classList.add('quietShow'),2000);
  }
  function expand(on){
    view.classList.toggle('onlyShow',on);
    wide.textContent=on?'縮小':'全画面';show();
  }
  view.addEventListener('pointerdown',e=>{
    if(!active)return;
    if(e.target.closest('button,select,input')){show();return;}
    e.stopImmediatePropagation();
    if(view.classList.contains('quietShow'))show();
    else{clearTimeout(timer);view.classList.add('quietShow');}
  },true);
  wide.onclick=()=>expand(!view.classList.contains('onlyShow'));
  stop.onclick=()=>finish?.();
  return {
    start(fn){active=true;finish=fn;view.classList.add('watching');show();},
    stop(){active=false;finish=null;view.classList.remove('watching');expand(false);},
    escape(){if(!view.classList.contains('onlyShow'))return false;expand(false);return true;}
  };
}
