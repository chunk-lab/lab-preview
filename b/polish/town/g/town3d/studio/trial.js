// 町の更新が停止中の運営プレビュー。元のカメラ、体、動きには書き残さない。
export async function trial(api,root,ch,renderTown,engine,clip,a,b){
  const obj=ch?.root;
  if(!obj?.visible||!ch.glb)throw Error('町で自分の姿が見えるときに試せます');
  const bones=api.score.bones.map(n=>obj.getObjectByName('mixamorig'+n));
  if(bones.some(x=>!x))throw Error('このキャラには適用できません');
  const saved=bones.map(x=>x.quaternion.clone()),hips=bones[0].position.clone();
  const cam=new api.T.PerspectiveCamera(36,innerWidth/innerHeight,.1,600);
  const {x,y,z}=obj.position,angle=obj.rotation.y,h=ch.height;
  const radius=h*Math.max(2.1,1.35/cam.aspect);
  cam.position.set(x+Math.sin(angle)*radius,y+h*.68,z+Math.cos(angle)*radius);
  cam.lookAt(x,y+h*.52,z);
  const app=root.getElementById('app'),exit=document.createElement('button');
  exit.id='trial';exit.textContent='編集に戻る';exit.className='accent';
  exit.style.cssText='position:absolute;bottom:12%;left:50%;transform:translateX(-50%);box-shadow:0 2px 18px #15233670';
  const frames=[];
  for(let i=0;i<Math.ceil((b-a)*30);i++)frames.push(engine.sample(clip,a+i/30));
  if(!frames.length||api.signal.aborted)return;
  const currentY=obj.rotation.y,pos=obj.position.clone();
  let raf;
  const finish=()=>exit.click();
  try{
    app.hidden=true;root.append(exit);exit.focus();
    const start=performance.now();
    await new Promise((resolve,reject)=>{
      exit.onclick=resolve;
      api.signal.addEventListener('abort',finish,{once:true});
      const tick=now=>{
        try{
          const p=frames[Math.floor((now-start)*.03)%frames.length]||frames[0];
          bones.forEach((bone,i)=>bone.quaternion.fromArray(p,i*4));
          bones[0].position.fromArray(p,72);
          obj.rotation.y=currentY+p[78];obj.position.y=pos.y+p[76]*h*.5;
          renderTown(cam);raf=requestAnimationFrame(tick);
        }catch(e){reject(e);}
      };
      raf=requestAnimationFrame(tick);
    });
  }finally{
    api.signal.removeEventListener('abort',finish);cancelAnimationFrame(raf);
    bones.forEach((bone,i)=>bone.quaternion.copy(saved[i]));
    obj.rotation.y=currentY;obj.position.copy(pos);bones[0].position.copy(hips);
    exit.remove();app.hidden=false;if(!api.signal.aborted)renderTown();
  }
}
