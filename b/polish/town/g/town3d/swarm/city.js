// Tilted orthographic camera. The same 3D shapes can be projected on Canvas on low-spec browsers.
function makeCity(canvas){
 const T=window.__THREE,ctx=T&&canvas.getContext('webgl2',{alpha:false,antialias:true});
 const tilt=.92,s=Math.sin(tilt),c=Math.cos(tilt),view={};
 let start,finish,shape;
 if(ctx){
  const renderer=new T.WebGLRenderer({canvas,context:ctx,antialias:true}),scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,175);
  scene.background=new T.Color(0x5ed5ef);
  const light=new T.DirectionalLight(0xffecd2,2.1);light.position.set(-6,12,5);scene.add(light,new T.HemisphereLight(0xfffaff,0xffdde0,1.9));
  const obj=new T.Object3D(),colors=new Map(),mat=new T.MeshLambertMaterial(),groups=[new T.BoxGeometry(1,1,1),new T.SphereGeometry(.5,12,9),new T.CylinderGeometry(.5,.5,1,12)].map(geo=>{
    const group=new T.InstancedMesh(geo,mat,5400);group.frustumCulled=false;group.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(group);return group;
  });
  start=()=>{
   const {w,h,z,x,y,dpr}=view;
   if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr))renderer.setSize(Math.floor(w*dpr),Math.floor(h*dpr),false);
   cam.left=-w/z/2;cam.right=-cam.left;cam.top=h/z/2;cam.bottom=-cam.top;
   cam.position.set(x,70*s,y+70*c);cam.lookAt(x,0,y);cam.updateProjectionMatrix();
   groups.forEach(m=>m.count=0);
  };
  shape=(t,x,y,q,w,d,h,col)=>{
   const m=groups[t];if(m.count>=5400)return;
   obj.position.set(x,q,y);obj.scale.set(w,h,d);obj.updateMatrix();
   if(!colors.has(col))colors.set(col,new T.Color(col));
   m.setMatrixAt(m.count,obj.matrix);m.setColorAt(m.count++,colors.get(col));
  };
  finish=()=>{for(const group of groups){group.instanceMatrix.needsUpdate=true;if(group.instanceColor)group.instanceColor.needsUpdate=true;}renderer.render(scene,cam);};
 }else{
  const g=canvas.getContext('2d');
  start=()=>{const {w,h,dpr}=view;if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)){canvas.width=w*dpr;canvas.height=h*dpr;}
    g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#62dbf5';g.fillRect(0,0,w,h);};
  shape=(t,x,y,q,w,d,h,col)=>{
    const [u,v]=project(x,y,q),z=view.z,W=w*z,H=h*z*c,D=d*z*s;
    g.fillStyle=col;
    if(t===1){
      g.beginPath();g.ellipse(u,v,W/2,Math.hypot(D,H)/2,0,0,Math.PI*2);g.fill();
    }else if(t===2){
      g.beginPath();g.ellipse(u,v,W/2,D/2,0,0,Math.PI*2);g.fill();
    }else{
      g.fillRect(u-W/2,v-(D+H)/2,W,D+H);
      if(H>1){g.fillStyle='#38256936';g.fillRect(u-W/2,v+(D-H)/2,W,H);}
    }
  };
  finish=()=>{};
 }
 function project(x,y,q=0){return [view.w/2+(x-view.x)*view.z,view.h/2+((y-view.y)*s-q*c)*view.z];}
 const box=(...a)=>shape(0,...a),ball=(...a)=>shape(1,...a),disk=(x,y,q,w,d,col)=>shape(2,x,y,q,w,d,.024,col);
 function draw(v,props,flock,fx,t){
   Object.assign(view,v);start();
   const near=(x,y,r=4)=>Math.abs(x-v.x)<v.w/v.z/2+r&&Math.abs(y-v.y)<v.h/v.z/2/s+r;
   box(0,0,-.7,59,59,1.24,'#e9ac69');box(0,0,-.1,58,58,.2,'#93a1ba');
   for(let i=-25;i<=25;i+=10)for(let j=-25;j<=25;j+=10){
     if(!near(i,j,6))continue;
     box(i,j,.09,6.8,6.8,.18,'#fff3d7');box(i,j,.18,6.42,6.42,.09,'#a8e773');
     for(let n=-2;n<=2;n++){
       box(i+5,j+n*1.5,.026,.08,.64,.015,'#fffbd3');box(i+n*1.5,j+5,.026,.64,.08,.015,'#fffbd3');
       if(i<25&&j<25)box(i+5+n*.55,j+3.03,.025,.31,.7,.02,'#fffaf0');
     }
   }
   const nodes=props.filter(a=>!a.eaten&&near(a.x,a.y)).concat(flock).sort((a,b)=>a.y-b.y);
   for(const a of nodes){
    const {x,y,k,cl}=a;
    if(k==='mochi'){
      const r=a.size,q=a.alt+.25+r*(.56+.12*Math.abs(Math.sin(t*10+a.id)));
      disk(x,y,.259,1.14*r,r*.79,'#687792');
      for(const i of [-1,1])ball(x+i*r*.29,y+.13*r,q-r*.34,r*.24,r*.32,r*.32,'#643643');
      ball(x,y,q,r*1.17,r,r*.97,cl);
      if(r>.54||a.id%2===0){
       for(const i of [-1,1]){
         ball(x+i*.206*r,y+.335*r,q+.284*r,r*.088,r*.127,r*.173,'#392039');
         ball(x+i*.345*r,y+.36*r,q+.145*r,r*.17,r*.115,r*.115,'#ff929d');
       }
       ball(x,y+.437*r,q+.18*r,.155*r,.18*r,.15*r,'#672241');
      }
      if(a.id===0){
       for(let i=-1;i<=1;i++)box(x+i*.2*r,y-.31,q+.52*r,.17*r,.18*r,(i===0?.48:.32)*r,'#ffb20c');
      }
      continue;
    }
    const z=.26+(a.lift||0),w=a.r;
    disk(x+.06,y+.1,.247,2*w,1.8*w,'#657691');
    if(k==='sugar'){
      box(x,y,z+.23,.43,.43,.43,cl);box(x,y,z+.45,.11,.44,.025,'#ff6785');
    }else if(k==='cookie'){
      shape(2,x,y,z+.15,1,1,.24,'#ffad42');for(let i=0;i<3;i++)ball(x+Math.sin(i*2)*.23,y+Math.cos(i*2)*.23,z+.28,.13,.14,.09,'#853e36');
    }else if(k==='tree'){
      box(x,y,.85,.3,.3,1.4,'#9c5644');ball(x,y,1.6,1.48,1.54,1.68,cl);ball(x-.4,y+.39,1.63,.59,.63,.56,'#ff604a');
    }else if(k==='car'){
      box(x,y,.65,1.31,2.33,.63,cl);box(x,y-.06,1.08,1.19,1.26,.51,'#334372');box(x,y-.13,1.36,1.24,1.12,.13,cl);
      for(const m of [-1,1]){box(x+m*.42,y+1.18,.67,.27,.1,.21,'#ffffb4');for(const j of [-1,1])ball(x+m*.62,y+j*.76,.43,.22,.56,.56,'#33394e');}
    }else if(k==='house'||k==='hotel'){
      const h=k==='hotel'?4.9:2.16;
      box(x,y,h/2+.22,3.83,3.58,h,'#fff1cc');
      box(x,y,h+.29,4.22,3.94,.46,cl);
      if(k==='house')for(let i=1;i<4;i++)box(x,y,h+.3+i*.27,4.1-i*.19,3.85-i*.84,.32,cl);
      else{box(x+.73,y-.5,h+.68,1.42,.89,.61,'#ffeddd');box(x-1,y+.3,h+.62,.9,1.3,.38,'#65e2ff');}
      for(let j=0;j<h-1;j++)for(const i of [-1,0,1])box(x+i*1.21,y+1.808,j+.93,.75,.09,.84,'#287299');
      for(let i=-3;i<=3;i++)box(x+i*.55,y+1.97,1.61,.55,.73,.22,i%2?cl:'#fffaf2');
      box(x,y+1.85,.88,.72,.13,1.38,cl);
    }else if(k==='fan'){
      box(x,y,.57,2,1.3,.68,'#263556');disk(x,y,1,2.43,2.43,'#ff5c40');
      for(let i=0;i<4;i++)ball(x+.67*Math.sin(t*9+i*1.57),y+.67*Math.cos(t*9+i*1.57),1.08,.64,.64,.26,'#ffe69a');
      ball(x,y,1.25,.7,.7,.55,'#472950');
    }else if(k==='vac'){
      shape(2,x,y,.61,2.12,2.12,.72,'#432c64');disk(x,y,1.02,2,2,'#eb4077');box(x,y+.9,.65,1.51,.44,.52,'#111738');ball(x,y,1.14,.68,.68,.41,'#ffd951');
    }
   }
   for(const a of fx)box(a.x,a.y,a.z,.16,.16,.16,a.cl);
   finish();
 }
 return {draw,project,s};
}
