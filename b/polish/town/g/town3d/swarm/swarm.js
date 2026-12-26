'use strict';
const $=s=>document.getElementById(s),front=$('front'),g=front.getContext('2d'),city=makeCity($('world'));
const {sin,cos,hypot,PI}=Math,rand=Math.random,limit=(x,n)=>Math.max(-n,Math.min(n,x)),pick=a=>a[Math.floor(rand()*a.length)];
const names=['角砂糖','クッキー','リンゴの木','車','家','ホテル'],levels=[1,2,5,12,25,55];
let mode='title',w,h,dpr,zoom,camX=0,camY=0,t=0,left,pts,food,streak,chain,high=0,bestN,peak,msg='',msgTime=0,leader,flock,props,fx,joy=null,muted=false,ac,last=0,since=0,spawn=0;
try{high=Number(localStorage.getItem('swarm-record'))||0;}catch{}
function size(){
 w=front.clientWidth;h=front.clientHeight;dpr=Math.min(1.65,window.devicePixelRatio||1);
 front.width=w*dpr;front.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0);joy=null;
}
size();window.addEventListener('resize',size);
function chirp(freq,slide,dur=.12){
 if(!ac||muted)return;const o=ac.createOscillator(),v=ac.createGain(),n=ac.currentTime;
 o.type='triangle';o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(slide,n+dur);
 v.gain.setValueAtTime(.095,n);v.gain.exponentialRampToValueAtTime(.0001,n+dur);
 o.connect(v);v.connect(ac.destination);o.start();o.stop(n+dur);
}
function make(k,x,y,r,l,cl,value){props.push({k,x,y,r,l,cl,value,cd:0});}
function mochi(x,y){
 const id=spawn++;
 return {k:'mochi',id,x,y,alt:0,size:id?.7:1.26,cl:id?pick(['#fffbe7','#ffede4','#fefcf6','#fffdeb']):'#fff9e6',vx:0,vy:0,loose:false,flight:0};
}
function init(){
 t=0;left=90;pts=food=chain=streak=peak=spawn=since=msgTime=0;bestN=1;
 props=[];fx=[];flock=[leader=mochi(0,0)];camX=camY=0;zoom=w/12;
 const colors=['#fa668d','#ff973e','#36c9af','#6770dd','#fe6351'];
 for(let i=-25;i<=25;i+=10)for(let j=-25;j<=25;j+=10){
    const big=(i+2*j+75)%30===0;
    make(big?'hotel':'house',i,j,2.28,big?5:4,pick(colors),big?800:300);
    for(const d of [-1,1]){
      make('tree',i+2.6*d,j+2.51*d,.85,2,pick(['#36c074','#18af8b','#84d04a']),40);
      make('cookie',i-2.48*d,j+2.46*d,.48,1,'#ffcd62',20);
    }
 }
 for(let k=-20;k<=20;k+=10){
   for(let j=-25;j<=25;j+=10){
     make('car',k+.63,j,1.05,3,pick(colors),110);
     make('cookie',j,k+.68,.49,1,'#ffcd62',20);
     for(let i=-3;i<=3;i++){
       make('sugar',k-.66,j+i,.26,0,'#fffcef',8);
       make('sugar',j+i,k-.62,.26,0,'#fffae3',8);
     }
   }
 }
 for(let i=0;i<8;i++)make('sugar',0,1.5+i*.78,.26,0,'#ffffff',8);
 for(const [x,y] of [[-10,0],[10,10],[0,-10],[-20,-10],[20,-10],[-10,20]])make('fan',x,y,1.12,-1);
 for(const [x,y] of [[0,10],[10,-10],[-10,-20],[0,20]]){make('vac',x,y,1.04,-1);Object.assign(props[props.length-1],{ox:x,oy:y});}
}
const count=()=>flock.reduce((n,a)=>n+!a.loose,0);
function announce(str){msg=str;msgTime=1.4;}
function sparks(a,n){
 for(let i=0;i<n&&fx.length<125;i++)fx.push({x:a.x,y:a.y,z:.75,vx:rand()*6-3,vy:rand()*6-3,vz:rand()*6+1,cl:pick(['#ff4879','#fffdf2','#ffca23','#74ffe8'])});
}
const need=n=>Math.ceil(5+5*n**.9);
function eat(o,n){
 o.eaten=true;
 streak=chain>0?streak+1:1;chain=1.2;peak=Math.max(peak,streak);
 pts+=o.value*Math.min(5,1+Math.floor(streak/6));food+=[1,2,4,8,14,26][o.l];
 sparks(o,4+o.l*5);
 chirp(320+Math.min(12,streak)*25,760+o.l*105);
 if(food>=need(n)&&flock.length<128){
   food=0;const num=Math.min(n,128-flock.length);
   for(let j=0;j<num;j++){
     const a=mochi(leader.x+rand()-.5,leader.y+rand()-.5);a.flight=.35;flock.push(a);
   }
   chirp(340,1660,.27);announce('分裂！  '+(n+num)+'匹');sparks(leader,22);
   if(n<=2&&navigator.vibrate)navigator.vibrate(18);
 }
}
function hazard(o){
 const fan=o.k==='fan',n=count();o.cd=3.8;
 let lost=0;
 for(const a of flock){
   if(a===leader||a.loose||lost>=Math.ceil(n*.35))continue;
   if(hypot(a.x-o.x,a.y-o.y)>5)continue;
   a.loose=true;a.until=t+12;a.flight=.68;const dir=rand()*PI*2;
   a.vx=cos(dir)*10;a.vy=sin(dir)*10;lost++;
 }
 if(!fan&&lost)flock=flock.filter((v,i)=>!v.loose||i%3!==0);
 const angle=Math.atan2(leader.y-o.y,leader.x-o.x);
 leader.vx=cos(angle)*14;leader.vy=sin(angle)*14;
 streak=chain=0;chirp(390,48,.4);announce(lost?'散らばった！ 迎えに行こう':'危ない！');sparks(o,12);
}
function advance(dt){
 t+=dt;left-=dt;chain=Math.max(0,chain-dt);msgTime-=dt;
 if(left<=0){finish();return;}
 flock=flock.filter(a=>!a.loose||a.until>t);
 let n=count();const speed=6+Math.log2(n)*.67;
 const dx=joy?joy.x-joy.u:0,dy=joy?joy.y-joy.v:0,L=Math.max(40,hypot(dx,dy));
 leader.vx+=(speed*dx/L-leader.vx)*Math.min(1,dt*10);leader.vy+=(speed*dy/L-leader.vy)*Math.min(1,dt*10);
 leader.x=limit(leader.x+dt*leader.vx,28);leader.y=limit(leader.y+dt*leader.vy,28);
 let rank=0,rescued=0;
 for(let i=1;i<flock.length;i++){
   const a=flock[i];a.flight=Math.max(0,a.flight-dt);a.alt=a.flight*(.7-a.flight)*13;
   if(a.loose){
     a.x=limit(a.x+a.vx*dt,28);a.y=limit(a.y+a.vy*dt,28);a.vx*=Math.exp(-dt*3);a.vy*=Math.exp(-dt*3);
     if(!a.flight&&hypot(a.x-leader.x,a.y-leader.y)<2.4){a.loose=false;rescued++;}
     continue;
   }
   const r=.52*Math.sqrt(++rank)+.52,theta=rank*2.4+sin(t*.7+rank)*.2;
   const tx=leader.x+cos(theta)*r-leader.vx*.065*r,ty=leader.y+sin(theta)*r-leader.vy*.065*r;
   const k=Math.min(1,dt*(7-r*.52));a.x=limit(a.x+(tx-a.x)*k,28);a.y=limit(a.y+(ty-a.y)*k,28);
 }
 if(rescued){announce('おかえり！ ＋'+rescued);chirp(620,1380);}
 const trail=Math.min(1,food/need(n));
 leader.size=1.21+trail*.36+Math.log2(n)*.08;
 for(const a of props){
   if(a.eaten)continue;
   if(a.k==='vac'){a.x=a.ox+sin(t*1.24+a.y)*5;}
   if(a.cd>0)a.cd-=dt;
   const u=leader.x-a.x,v=leader.y-a.y,d=hypot(u,v);
   if(d>10)continue;
   if(a.l<0){
     if(a.cd<=0&&d<a.r+.76){hazard(a);n=count();}
     else if(a.cd<=0&&d<3.8&&a.k==='vac'){leader.vx-=dt*u*6;leader.vy-=dt*v*6;}
     continue;
   }
   if(n>=levels[a.l]){
     if(d<a.r+.71+Math.sqrt(n)*.18){eat(a,n);n=count();}
   }else if(a.l>=2){
     const r=a.r+.53;
     for(const m of flock){
       if(m.loose||m.flight)continue;
       const x=m.x-a.x,y=m.y-a.y,l=hypot(x,y)||.001;
       if(l<r){m.x=a.x+x*r/l;m.y=a.y+y*r/l;}
     }
   }
 }
 bestN=Math.max(bestN,count());
 for(const p of fx){p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vz-=15*dt;}
 fx=fx.filter(p=>p.z>0);
 if(props.length>0&&t-since>2){props=props.filter(o=>!o.eaten);since=t;}
 camX+=(leader.x+leader.vx*.12-camX)*Math.min(1,dt*7);
 camY+=(leader.y+leader.vy*.12-camY)*Math.min(1,dt*7);
 zoom+=(w/(11.7+Math.sqrt(n)*1.08)-zoom)*Math.min(1,dt*3);
}
function tag(txt,x,y,col='#fff',sz=14){
 g.font='bold '+sz+'px system-ui,sans-serif';g.textAlign='center';g.lineJoin='round';g.lineWidth=4;g.strokeStyle='#232047';g.strokeText(txt,x,y);g.fillStyle=col;g.fillText(txt,x,y);
}
function ring(x,y,r,col,width=3){
 g.strokeStyle=col;g.lineWidth=width;g.beginPath();g.arc(x,y,r,0,PI*2);g.stroke();
}
function paint(){
 const n=count(),view={w,h,dpr,z:zoom,x:camX,y:camY};
 const title=mode==='title',actors=title?[{...leader,size:2.04},...Array.from({length:11},(_,i)=>({id:i+1,k:'mochi',cl:'#fff7dc',size:1.15,x:sin(i*2.4)*(.7+i*.23),y:cos(i*2.4)*(.7+i*.23),alt:0}))]:flock;
 city.draw(view,props,actors,fx,t);
 g.clearRect(0,0,w,h);
 $('time').textContent=Math.ceil(Math.max(left,0))+'秒';$('score').innerHTML=pts.toLocaleString()+'<small>'+n+' 匹  /  MAX '+bestN+'</small>';
 if(mode!=='run')return;
 let closest=Infinity,target=null;
 for(const o of props){
   if(o.eaten)continue;
   const d=hypot(o.x-leader.x,o.y-leader.y);
   if(o.l>=0&&n>=levels[o.l]&&d<closest){closest=d;target=o;}
   if(d>12)continue;
   const [x,y]=city.project(o.x,o.y,.31);
   if(o.l<0){
     if(o.cd>0)tag(Math.ceil(o.cd),x,y,'#fff');
     else{ring(x,y,(o.r+.6+sin(t*7)*.11)*zoom,'#ff215b',3);tag('！',x,y-zoom*1.2,'#ffef6d',20);}
   }else if(o.l>0&&x>0&&x<w&&y>0&&y<h){
      if(n>=levels[o.l]){g.strokeStyle='#fff356';g.lineWidth=3;g.beginPath();g.ellipse(x,y,(o.r+.14)*zoom,(o.r+.14)*zoom*city.s,0,0,PI*2);g.stroke();}
      else if(d<6&&o.l>=2)tag(levels[o.l]+'匹',x,y-zoom*.27,'#fff',12);
   }
 }
 for(const a of flock)if(a.loose){const [x,y]=city.project(a.x,a.y,1.3);tag('！',x,y,'#60fff2');}
 const [mx,my]=city.project(leader.x,leader.y,leader.size*1.45);tag("▼",mx,my,"#ffbe24",17);
 if(target&&closest>3.2){
   const dir=Math.atan2((target.y-leader.y)*city.s,target.x-leader.x);
   const [x,y]=city.project(leader.x,leader.y,0);
   g.save();g.translate(x,y);g.rotate(dir);g.translate(w*.17,0);g.beginPath();g.moveTo(11,0);g.lineTo(-6,9);g.lineTo(-6,-9);g.closePath();g.fillStyle='#fcf753';g.fill();g.strokeStyle='#422547';g.lineWidth=2;g.stroke();g.restore();
 }
 const k=levels.filter(l=>l<=n).length-1;
 tag(msgTime>0?msg:names[k]+'まで食べられる！',w/2,104,'#ffeb69',Math.min(w*.053,22));
 if(chain>0)tag(streak+' コンボ ×'+Math.min(5,1+Math.floor(streak/6)),w/2,130,'white',16);
 const map=Math.min(w*.216,92),l=w-map-13,b=h-map-30;
 g.fillStyle='#1c2347aa';g.fillRect(l,b,map,map);
 for(const o of props)if(!o.eaten&&(o.l<0||o.l>=k&&o.l<=k+1)){
    g.fillStyle=o.l<0?'#f37':n>=levels[o.l]?'#ffe75c':'#a1c8ce';g.fillRect(l+(o.x/60+.5)*map,b+(o.y/60+.5)*map,2,2);
 }
 ring(l+(leader.x/60+.5)*map,b+(leader.y/60+.5)*map,3,'white');
 if(joy){
    const dx=joy.x-joy.u,dy=joy.y-joy.v,d=Math.max(1,hypot(dx,dy)/44);
    ring(joy.u,joy.v,45,'#fff9');ring(joy.u+dx/d,joy.v+dy/d,13,'#fff',10);
 }
 const len=Math.min(w*.54,240);
 g.fillStyle='#28214e';g.fillRect(16,h-53,len,11);g.fillStyle='#ffe556';g.fillRect(18,h-51,(len-4)*(Math.min(1,food/need(n))),7);
 tag(n===128?'MAX':flock.length===128?'仲間を救出！':n+' 匹  →  '+(n+Math.min(n,128-flock.length))+' 匹',16+len/2,h-62);
 if(t<5&&!joy)tag('どこでもスライドして移動',w*.5,h*.7,'#fff',17);
}
function finish(){
 mode='end';left=0;joy=null;high=Math.max(high,pts);
 try{localStorage.setItem('swarm-record',high);}catch{}
 $('title').innerHTML='ごちそうさま！<b>'+pts+' pt</b>';
 $('desc').innerText='最大 '+bestN+'匹　 最長 '+peak+'コンボ\nベスト '+high.toLocaleString()+' pt';
 $('start').textContent='もう一度！';$('sheet').hidden=false;chirp(740,240,.52);
}
function pause(){
 if(mode!=='run')return;
 mode='pause';joy=null;$('sheet').hidden=false;$('title').innerHTML='ひと休み';
 $('desc').innerText='赤い掃除機と扇風機に注意！\n黄色い輪は今食べられるもの。';
 $('start').textContent='つづける';
}
$('pause').onclick=pause;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
$('audio').onclick=()=>{muted=!muted;$('audio').textContent=muted?'×':'♪';};
$('start').onclick=()=>{
 try{ac??=new AudioContext();ac.resume();}catch{}
 if(mode!=='pause')init();mode='run';$('sheet').hidden=true;last=0;chirp(270,1050);
};
front.onpointerdown=ev=>{
 if(mode!=='run'||joy)return;
 front.setPointerCapture(ev.pointerId);joy={id:ev.pointerId,x:ev.offsetX,y:ev.offsetY,u:ev.offsetX,v:ev.offsetY};
};
front.onpointermove=ev=>{if(joy&&joy.id===ev.pointerId){joy.x=ev.offsetX;joy.y=ev.offsetY;}};
front.onpointerup=front.onpointercancel=ev=>{if(joy?.id===ev.pointerId)joy=null;};
function frame(now){
 const dt=last?Math.min(.09,(now-last)*.001):0;last=now;
 if(mode==='run'){advance(dt);paint();}
 else if(mode==='title'){t+=dt;paint();}
 requestAnimationFrame(frame);
}
init();$('desc').innerText='指1本で移動。角砂糖を食べて分裂！\n仲間を集めて車も家も丸ごとパクリ！\nBEST  '+high.toLocaleString();
requestAnimationFrame(frame);
