import {bakeFaces} from './face-track.js';
import {applyEdits} from './edit-points.js';
import {trackPlayer,windowOf} from './studio-track.js';
import {equipmentAt,equipmentCode} from './equipment.js';
import {bridgePlayer} from './bridges.js';
import {edgeYaw} from './ends.js';
import {landingYaw} from './heading.js';
import {isSkip,prepareSkips} from './skip.js';
import {prepareRevue} from './gestures.js';
import {travelAt} from './travel.js';
import {player,rangeTimes} from './routine.js';
import {defaultMic,applyJumpLegs,applyPerformance,performanceTimes,heightAt,jumpPhase} from './performance.js';
import {allEntries,contains,finish} from './lanes.js';
import {combine,lower} from './parts.js';
import {easeHands,hands} from './hands.js';
import {mixer} from './combo.js';
import {leadIn,location,shortest,stagePose} from './stage.js';
export const joints=['腰','背中','胸','上胸','首','頭','右肩','右ひじ','右手','左肩','左ひじ','左手','右股関節','右ひざ','右足','左股関節','左ひざ','左足'];
export const dances='オープン タップ ゆらゆら リーチ 右ステップ 左ステップ スキップ ジャンプ ターン 掛け合い ツイスト 指差し ハート 突き上げ お辞儀 回転ジャンプ クロス 決めポーズ イントロ ウェーブ キック サイド ポーズ 立ち上がり'.split(' ');
export const daily={
 'Standard Walk':'歩く','Standard Run':'走る','Waving':'手を振る','Quick Formal Bow':'お辞儀','Breathing Idle':'立つ・呼吸','Jump':'跳ぶ','WomanSitting Idle':'座る・女','ManSitting Idle':'座る・男','Seating':'腰掛ける','Stand Up':'立ち上がる','OneHandWaving':'片手を振る','HandRaiseGreeting':'片手で挨拶','WomanTalking':'話す・女','ManTalking':'話す・男','WomanSitting Talking':'座って話す・女','MaleSittingTalking':'座って話す・男','Picking Up':'拾う','Frisbee Throw':'フリスビー','Golf Drive':'ゴルフ・ドライブ','Golf Putt':'ゴルフ・パット','Throw In':'スローイン','Throw Object':'投げる','Female Walk':'歩く・女','WomanRunning':'走る・女','Running':'ランニング','Female Laying Pose':'寝そべる・女','ManLaying Pose (1)':'寝そべる・男','Laying Hand Gesture':'寝そべって話す','Falling To Roll':'前転',Idle:'待機'
};
const basic={'Standard Walk':'walk','Standard Run':'run',Waving:'wave','Quick Formal Bow':'bow','Breathing Idle':'idle','Throw In':'throwin','Falling To Roll':'roll'};
export const lengths={short:61.665,long:234};
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const copy=a=>structuredClone(a);
export const id=()=>crypto.randomUUID();
export const round=t=>Math.round(t*1000)/1000;
export const empty=(source='stand',duration=2)=>({source,duration,tracks:{},parts:[]});
export const trim=(clip,a,b)=>({item:copy(clip),in:a,length:round(b-a),at:0});
// クリップの枠と素材の長さを分離。既存データの明示的な速度は維持。
export function clipTime(p,elapsed,last=false,time){
  const clock=time!=null?p.sourceClock:null;
  const offset=(clock?.in??p.in)+(clock?time-clock.at:elapsed)*(p.rate||1),start=p.base?p.baseAt:0;
  const period=p.base?p.baseLength:p.item.duration;
  if(p.once)return Math.min(offset,start+period);
  if(!period||offset<start+period||last&&offset<=start+period+.0001)return offset;
  return start+((offset-start)%period);
}
export function insert(parts,part){
  const end=round(part.at+part.length),out=[];
  for(const old of parts){
    const last=round(old.at+old.length);
    if(last<=part.at||old.at>=end){out.push(old);continue;}
    if(old.at<part.at)out.push({...old,length:round(part.at-old.at)});
    if(last>end)out.push({...old,in:round(old.in+(end-old.at)*(old.rate||1)),at:end,length:round(last-end)});
  }
  if(part.length>0)out.push(part);
  return out.sort((a,b)=>a.at-b.at);
}
export function section(clip,start,end){
  if(start<=0&&end>=clip.duration-.001)return copy(clip);
  const c=empty('stand',round(end-start));c.parts=[trim(clip,start,end)];return c;
}
export function addKey(clip,j,t,v){
  t=round(t);
  const row=clip.tracks[j]??=[];
  const m=row.find(q=>Math.abs(q[0]-t)<.001);
  if(m)m[1]=v;else{row.push([t,v]);row.sort((a,b)=>a[0]-b[0]);}
}
export function times(c){return [...new Set([...performanceTimes(c),...Object.values(c.tracks).flat().map(k=>k[0])])].sort((a,b)=>a-b);}
export function portion(p,j){return j<18?p.slice(j*4,j*4+4):j===18?p.slice(72,79):[p[79]];}
// Packed floats keep mobile drafts and undo snapshots small. Decode only the clips in use.
const samples=new WeakMap();
function decoded(c){
  let data=samples.get(c);
  if(!data){
    const bytes=Uint8Array.from(atob(c.data),ch=>ch.charCodeAt(0));
    data=new Float32Array(bytes.buffer);
    samples.set(c,data);
  }
  return data;
}
// Apply broad lanes first. Locks shrink the saved ids without changing lane priority.
const laneOrder=['pose','step','全身','上半身','下半身','両腕','両脚',
  '右腕','左腕','右脚','左脚','胴体','腰','首','頭','両手','手のみ','右手','左手'];
const laneRank=new Map(laneOrder.map((key,i)=>[key,i]));
function compareLanes(a,b){
  const rank=(laneRank.get(a)??laneOrder.length)-(laneRank.get(b)??laneOrder.length);
  return rank||(a<b?-1:a>b?1:0);
}

// The next step or full-body block takes ownership. Upper-body points can change
// the arms while the feet and heading keep the landing.
export function landingEnd(c,step){
  const end=finish(step);
  const next=c.layers.step.find(p=>p.at>=end);
  const block=c.parts.find(p=>p.at>=end);
  return Math.min(c.duration,next?.at??Infinity,block?.at??Infinity,step.releaseAt??Infinity);
}
// A transition belongs to the left block and stops at the next placement.
export function stillPair(parts,t){
  const i=parts.findLastIndex(p=>p.at<=t),left=parts[i],right=parts[i+1];
  if(left?.item.still&&right?.item.still&&finish(left)<right.at)return {left,right};
}
function pointCurve(layer,curve){
  return layer.connect===false?'hold':layer.connect&&curve==='hold'?'smooth':curve;
}
export function engine({T,score,stand,festival},binary){
  if(festival?.revue?.length===489420&&festival.catalog.acts[25]?.name==='左のハート')
    prepareRevue(T,festival.revue);
  if(festival?.revue?.length===489420)prepareSkips(T,festival.revue);
  const danceMix=festival?mixer(T,festival.poses,festival.steps):null;
  if(festival)dances.splice(24,Infinity,...festival.catalog.acts.map(a=>a.name));
  let motions,hips,contactRig,sex='w';
  const q=new T.Quaternion(),q2=new T.Quaternion();
  function interpolate(p,idx,start,a,end,b,u,n,curve){
    u=clamp(u,0,1);if(curve==='smooth')u=u*u*(3-2*u);if(curve==='hold'&&u<1)u=0;
    if(n===4)q.fromArray(start,a).slerp(q2.fromArray(end,b),u).normalize().toArray(p,idx);
    else for(let k=0;k<n;k++)p[idx+k]=start[a+k]*(1-u)+end[b+k]*u;
  }
  function track(out,i,tr,t,n){
    let j=0;while(j<tr.t.length-1&&tr.t[j+1]<=t)j++;
    const k=Math.min(tr.t.length-1,j+1);
    interpolate(out,i,tr.v,j*n,tr.v,k*n,(t-tr.t[j])/(tr.t[k]-tr.t[j]||1),n);
  }
  function native(kind,t){
    const [offset,len]=score[kind];
    return binary[offset+clamp(Math.floor(t*60+1e-8),0,len-1)];
  }
  const bars={};
  for(const kind of Object.keys(lengths)){
    const edges=[0],phrases=[];
    for(let i=0,prev=-1;i<score[kind][1];i++){
      const f=binary[score[kind][0]+i],beat=f>>4;
      if(beat!==prev){
        if(prev!==-1)edges.push(round(i/60));
        if((beat>>3)!==(prev>>3))phrases.push([round(i/60),beat>>3]);
        prev=beat;
      }
    }
    if(festival)phrases.forEach((p,i)=>p[1]=24+festival.catalog.schedule[kind][i]);
    bars[kind]={edges,phrases};
  }
  // キーには腰の基準位置からの相対量を保存。キャラを替えても高さを引き継がない。
  const origin=[.0155744,-.000038455,.438662];
  const offset=[0,0,0];
  function relative(p){
    for(let i=0;i<3;i++)p[72+i]+=origin[i]-hips.idle[1][i];
    return p;
  }
  function blend(p,other,u,walking=false){
    for(let i=0;i<18;i++){
      if(walking&&i>0&&i<12)continue;
      interpolate(p,i*4,p,i*4,other,i*4,u,4);
    }
    for(let i=72;i<(walking?75:78);i++)p[i]+=(other[i]-p[i])*u;
    if(p.sway)p.sway.x*=1-u;
    if(!walking)p[78]+=shortest(other[78]-p[78])*u;
    else p[76]*=1-u;
  }
  const mixTrack=trackPlayer(T),perform=player(T),connect=bridgePlayer(T);
  const walk=empty('Standard Walk',1),run=empty('Standard Run',1);
  function sample(c,t,raw=false,mode=equipmentAt(c,t)){
    // Nested clips have their own clocks. Keep the song's equipment for the whole frame.
    const read=mode==='hand'?readHand:readFree;
    let p=read(c,t),held,mask;
    if(p.sway)danceMix.stabilize(p);
    const routine=c.routine;
    const movement=travelAt(routine?.regions,t,x=>location(c.route,x));
    let applyGait;
    if(movement?.weight&&movement.gait!=='dance'){
      const gait=movement.gait==='run'?run:walk;
      if(motions?.rot?.[gait.source]){
        const stride=read(gait,movement.stride);
        applyGait=pose=>blend(pose,stride,movement.weight,false);
        applyGait(p);
      }
    }
    if(routine){
      if(c.heightKeys?.length)applyJumpLegs(c,t,p,interpolate);
      const y=heightAt(c,t);if(y!=null)p[76]=y;
      const frame={...c,applyGait,floorMode:true,swing:contactRig?.swing,snapIds:null,stagePosition:movement||(c.route?.length?location(c.route,t):null)};
      p=perform(frame,t,p,read);
      if(p.sway)danceMix.stabilize(p);
      if(raw)return p;
      connect(p,t,c,x=>sample(c,x,true));
      if(frame.snapIds){
        // Sample after the isolations so they can move selected parts of a held pose.
        mask=[...frame.snapIds];held=p.slice();
        if(p.mic)held.mic=p.mic.slice();
        for(let i=0;i<3;i++)held[72+i]+=hips.idle[1][i]-origin[i];
      }
    }
    // Keep stage position and walking phase fixed too, without editing the route.
    const still=c.route?.length&&c.parts.find(k=>k.item.source==='gap'&&!k.item.beat&&
      (contains(k,t)||t===c.duration&&finish(k)===t));
    let routeTime=still?Math.max(0,still.at-(still.in||0)):t;
    if(c.route?.length&&!still){
      const pair=stillPair(c.parts,t);
      if(pair&&pair.left.linkStill!=null){
        const {left,right}=pair,a=finish(left),u=left.linkStill?(t-a)/(right.at-a):0;
        const start=left.at-(left.in||0);
        routeTime=Math.max(0,start+(right.at-(right.in||0)-start)*u);
      }
    }
    if(movement)stagePose(p,movement);
    else if(c.route?.length&&routeTime>=leadIn(c.route)){
      const point=location(c.route,routeTime);
      if(point.walk)blend(p,read(walk,point.stride%1),point.walk,true);
      stagePose(p,point);
    }
    if(routine?.regions)p[78]=landingYaw(routine.regions,t,p[78]);
    if(!routine&&c.heightKeys?.length)applyJumpLegs(c,t,p,interpolate);
    const height=routine?null:heightAt(c,t);
    if(height!=null)p[76]=height;
    for(let i=0;i<3;i++)p[72+i]+=hips.idle[1][i]-origin[i];
    if(contactRig&&routine&&p[76]<=.00001){
      const mode=p.ground;
      if(mode&&mode!=='off')contactRig.contact(p,mode);
    }else if(!routine&&contactRig&&c.layers?.pose?.length&&jumpPhase(c,t)==null){
      const row=c.layers.pose,i=row.findIndex(k=>k.body&&(contains(k,t)||t===c.duration&&finish(k)===t));
      if(i>=0){
        const a=row[i],b=row[i+1],step=c.layers.step?.find(k=>contains(k,t));
        const next=b?.at===finish(a)&&b.ground;
        let mode=a.ground;
        const transition=b?.at===finish(a)&&a.item.marks?.length>1&&t>a.at&&pointCurve(a,c.curve)!=='hold';
        if(transition&&mode!=='off'&&next!=='off'&&
          (['back','crawl','pivot'].includes(mode)||['back','crawl','pivot'].includes(next)))mode='pivot';
        const left=stillPair(c.parts,t)?.left;
        if(left?.linkStill!=null&&finish(left)<=t&&(a.order||0)<=left.linkOrder)mode='off';
        if(mode&&mode!=='off'&&(!step||(step.order||0)<(a.order||0)))contactRig.contact(p,mode);
      }
    }
    const result=held?combine(p,held,mask):p;
    if(routine?.regions)result[78]=edgeYaw(routine.regions,t,result[78]);
    result.equipment=mode;
    if(c.studioMix?.length&&!raw){
      mixTrack(result,t,c.studioMix,{profile:contactRig,mount:score.mount,
        actor:p=>{
          const local=p.slice();
          for(let i=0;i<3;i++)local[72+i]+=hips.idle[1][i]-origin[i];
          return local;
        },
        clean:(x,studioMix)=>sample({...c,studioMix},x,false,mode),
        read:(item,x)=>sample(item,x,false,mode),
        iso:(p,v,x)=>{
          const region={...v,at:0,length:v.length+.001,enter:0,leave:0,strength:1};
          const routine={steps:[],poses:[],isolations:[],regions:[region]};
          return perform({routine,duration:region.length,swing:contactRig?.swing},clamp(x-v.at,0,v.length),p.slice(),read);
        }});
    }
    if(routine?.edits&&!raw)applyEdits(result,routine.edits,t,offset);
    return result;
  }
  // Full poses own every interpolated channel. Sample the two actual endpoints
  // directly, never the underlying dance or its former A→C blend.
  function bodyPose(layer,local,curve,hand){
    const item=layer.item,a=item.sequence[0],target=item.marks?.[1]?.p;
    return poseBetween(a,target,local/item.duration,pointCurve(layer,curve),hand);
  }
  function poseBetween(a,target,u,curve,hand){
    if(target==null||u<=0||curve==='hold')return a.slice();
    const b=Array.isArray(target)?target:danceMix.pose(target);

    if(u>=1)return b.slice();
    if(hand&&danceMix&&hands(a[79]).swap!==hands(b[79]).swap)return danceMix.join(a,b,u);
    if(curve!=='linear')u=u*u*(3-2*u);
    const p=a.slice();
    blend(p,b,u);
    p[79]=easeHands(a[79],b[79],u);
    return p;
  }
  function jumpLegs(c,t,p){
    if(!festival||!c.heightKeys?.length)return;
    const phase=jumpPhase(c,t);
    if(phase==null)return;
    const f=phase*48,i=Math.floor(f),offset=(14*96+i)*80;
    const data=festival.steps;
    if(data.length<offset+160)return;
    const w=clamp(Math.min(phase,1-phase)*8,0,1);
    const weight=w*w*(3-2*w);
    if(weight>0)delete p.sway;
    for(const j of [0,48,52,56,60,64,68,72]){
      const n=j===72?3:4;
      const v=[];
      interpolate(v,0,data,offset+j,data,offset+80+j,f-i,n);
      interpolate(p,j,p,j,v,0,weight,n);
    }
  }
  const readHand=(c,t,landing)=>readFrame(c,t,landing,true,readHand);
  const readFree=(c,t,landing)=>readFrame(c,t,landing,false,readFree);
  function readFrame(c,t,landingSample=false,hand,read){
    t=clamp(t,0,c.duration);
    if(c.source==='phrase')return read({...empty(c.song,lengths[c.song]),revue:true,nativeMap:c.nativeMap},c.start+t);
    let p=new Array(80).fill(0);
    const part=c.parts.find(a=>a.at<=t&&(t<a.at+a.length-1e-6||t===c.duration&&Math.abs(t-a.at-a.length)<.002));
    const pair=!part&&c.parts.length>1?stillPair(c.parts,t):null;
    const linked=pair&&pair.left.linkStill!=null;
    if(linked){
      const {left,right}=pair,start=finish(left);
      const u=left.linkStill?(t-start)/(right.at-start):0;
      p=poseBetween(left.item.still,right.item.still,u,'smooth',hand);
      const mic=(u<.5?left:right).item.stillMic;
      if(mic)p.mic=mic.slice();
    }else if(c.source==='capture'){
      const data=decoded(c),stride=c.hasMic?85:80,last=data.length/stride-1;
      const f=t/c.duration*last,i=Math.floor(f),j=Math.min(i+1,last),u=f-i;
      const a=data.subarray(i*stride,(i+1)*stride),b=data.subarray(j*stride,(j+1)*stride);
      p=danceMix.blend(Array.from(a.subarray(0,80)),b,u);
      if(c.hasMic){
        p.mic=Array.from(a.subarray(80));
        for(let k=1;k<5;k++){
          const d=b[80+k]-a[80+k];
          p.mic[k]+=u*(k<4&&Math.abs(d)>180?d-Math.sign(d)*360:d);
        }
      }
    }else if(c.layer){
      const {base,offset,over,ids}=c.layer;
      p=combine(read(base,Math.min(base.duration,offset+t)),read(over,t%over.duration),ids);
    }else if(part)p=read(part.item,clipTime(part,t-part.at,t===c.duration));
    else if(c.source==='combo'){
      p=danceMix.sample(c,t*(isSkip(c.step)&&c.beats===1?2:c.beats||8)/c.duration,hand);
      if(c.customStep)p=combine(p,read(c.customStep,c.single?t/c.duration*c.customStep.duration:t%c.customStep.duration),lower);
    }else if(c.source==='gap'){
      p=c.beat?danceMix.sample({step:0,sequence:[92]},t*176/60):
        c.still?c.still.slice():danceMix.pose(92);
      if(c.stillMic)p.mic=c.stillMic.slice();
    }else if(festival&&(c.revue&&lengths[c.source]||c.source.startsWith('d:')&&Number(c.source.slice(2))>=24)){
      const {revue}=festival;
      const tick=lengths[c.source]?revue[(c.source==='long'?3720:0)+clamp(Math.floor(t*60+1e-8),0,score[c.source][1]-1)]:
        (Number(c.source.slice(2))-24)*96+Math.min(95,Math.floor(t*96/c.duration));
      p=Array.from(revue.subarray(17820+80*tick,17900+80*tick));
      if(c.nativeMap){
        const regions=[];
        for(const {data,spans} of Object.values(c.nativeMap)){
          const win=spans.find(x=>x.at<=t&&t<x.at+x.length);
          if(!win)continue;
          const fade=Math.min(.16,win.length*.32);
          regions.push({...data,...win,enter:win.at?fade:0,leave:fade});
        }
        if(regions.length)p=perform({duration:c.duration,routine:{regions,steps:[],poses:[],isolations:[]}},t,p,read);
      }
    }
    else if(c.source.startsWith('d:')||lengths[c.source]){
      const tick=lengths[c.source]?native(c.source,t):Number(c.source.slice(2))*128+Math.min(127,Math.floor(t*128/c.duration));
      p=Array.from(binary.subarray(tick*80,tick*80+80));
    }else{
      const action=c.source,base=stand[sex],map=motions?.rot[action];
      if(action!=='stand'&&!map)throw Error('動きデータが未読です');
      const u=map?t*motions.dur[action]/c.duration:0;
      score.bones.forEach((name,i)=>{
        const key='mixamorig'+name;
        if(map?.[key])track(p,i*4,map[key],u,4);
        else p.splice(i*4,4,...base[key]);
      });
      const exact=hips['m:'+action];
      const h=exact||hips[basic[action]]||hips.idle;
      track(p,72,{t:h[0],v:h[1]},u,3);
      if(map&&!exact&&!hips[basic[action]]){
        const raw=motions.hips['self_'+(sex==='m'?'ren':'mio')+'.glb'][action];
        const ref=motions.hips['self_'+(sex==='m'?'ren':'mio')+'.glb']['Breathing Idle'];
        if(raw&&ref){const tmp=[];track(tmp,0,raw,u,3);for(let j=0;j<3;j++)p[72+j]+=tmp[j]-ref.v[j];}
      }
      relative(p);
    }
    if(c.stack?.length||c.marks?.length)p=danceMix.decorate(p,c,t/c.duration,read,hand);
    if(part&&part.item.source!=='gap'&&(c.crossfade||part.soft)){
      // クリップの内側だけでつなぎ、指定していない時間の踊りや拍を変えない。
      const fade=Math.min(.1,part.length*.3),last=part.at+part.length;
      const atStart=part.at>0&&t<part.at+fade;
      const atEnd=last<c.duration-.001&&t>last-fade;
      if(atStart||atEnd){
        const neighbor=c.parts.find(x=>x!==part&&Math.abs(atStart?x.at+x.length-part.at:x.at-last)<.001);
        if(neighbor?.item.source!=='gap'&&(atStart||!neighbor)){
          const from=neighbor?read(neighbor.item,clipTime(neighbor,neighbor.length,true)):
            read({...empty(c.source,c.duration),revue:c.revue},atStart?part.at:last);
          const amount=clamp(1-(atStart?t-part.at:last-t)/fade,0,1);
          blend(p,from,amount*amount*(3-2*amount));
        }
      }
    }
    let body;
    if(c.layers){
      const last=landingSample?null:c.layers.step?.findLast(q=>finish(q)<=t);
      const until=last?.keepLanding?landingEnd(c,last):-Infinity;
      const held=!linked&&t<until;
      if(held)p=read(c,finish(last)-.00001,true);
      else if(!linked&&t<until+.075){
        // Start a following step from the held landing, not the underlying dance.
        const next=c.layers.step.find(q=>q.at===until&&contains(q,t));
        if(next&&next.fadeIn!==false){
          const u=clamp((t-until)/Math.min(.075,next.length/4),0,1);
          const frozen=read(c,finish(last)-.00001,true);
          blend(p,frozen,1-u*u*(3-2*u));
          p=combine(p,frozen,next.ids);
        }
      }
      const active=[];
      for(const k of Object.keys(c.layers)){
        const layer=c.layers[k]?.find(q=>contains(q,t)||t===c.duration&&finish(q)===t);
        if(!layer||held&&layer.at<finish(last))continue;
        // Keep older layers intact for reset while allowing new edits on top.
        if(linked&&(layer.order||0)<=pair.left.linkOrder)continue;
        if(layer.body)body=layer;
        active.push({k,layer});
      }
      // Only deliberate later placements can override a rebuilt full-body segment.
      active.sort((a,b)=>(body&&((a.layer.order||0)-(b.layer.order||0)))||compareLanes(a.k,b.k));
      for(const {layer} of active){
        let item=layer.item;
        const local=clipTime(layer,t-layer.at,t===c.duration,t);
        if(item.single&&layer.count>1&&item.step!==16&&item.step>=0){
          // Carry the phase through alternating feet and half turns, up to the range end.
          const elapsed=(layer.in||0)+(t-layer.at)*(layer.rate||1);
          const completed=Math.round((elapsed-local)/item.duration);
          if(completed)item={...item,lead:(item.lead||0)+completed*item.beats};
        }
        const source=layer.body?bodyPose(layer,local,c.curve,hand):read(item,local);
        // The legacy fade belongs to the whole stamped placement, not each visible point.
        const span=layer.fadeSpan||layer,fade=Math.min(.075,span.length/4);
        const u=Math.min(1,layer.fadeIn===false?1:Math.max(0,t-span.at)/fade,
          layer.keepLanding||layer.fadeOut===false?1:Math.max(0,finish(span)-t)/fade);
        const result=combine(p,source,layer.ids);
        if(u<1){
          const alpha=u*u*(3-2*u);
          blend(result,p,1-alpha);
          result[79]=easeHands(p[79],result[79],alpha);
          // Preserve untouched channels bit for bit.
          p=combine(p,result,layer.ids);
        }else p=result;
      }
    }
    if(landingSample)return p;
    jumpLegs(c,t,p);
    for(const [key,row] of Object.entries(c.tracks)){
      if(!row.length)continue;
      if((c.layer||c.source!=='stand'||c.parts.length)&&(t<row[0][0]||t>row.at(-1)[0]))continue;
      const j=Number(key);let i=0;
      while(i<row.length-1&&row[i+1][0]<=t)i++;
      const [a,v]=row[i],[b,w]=row[Math.min(i+1,row.length-1)];
      if(j===19)p[79]=c.curve==='hold'||b===a?v[0]:easeHands(v[0],w[0],clamp(1-(b-t)/Math.min(.14,b-a),0,1));
      else interpolate(p,j===18?72:j*4,v,0,w,0,(t-a)/(b-a||1),v.length,c.curve||'smooth');
    }
    return applyPerformance(c,t,p,danceMix,interpolate,body,hand);
  }
  function portableFrame(c,t){
    const frame=sample(c,t);
    if(frame.toes)contactRig?.body?.().portable(frame);
    return frame;
  }
  function capture(c,a,b){
    const d=round(b-a);
    if(d<.029||a<0||b>c.duration+.001)throw Error('登録する範囲を確認してください');
    const count=Math.ceil(d*30),clip=empty('capture',d),local={...c,route:undefined};
    const frames=[];
    for(let i=0;i<=count;i++){
      // The last sample belongs to the selected interval, never the next placement.
      const p=relative(portableFrame(local,i===count?b-.00001:a+d*i/count));
      frames.push(p);
      if(p.mic)clip.hasMic=true;
    }
    const stride=clip.hasMic?85:80,data=new Float32Array(frames.length*stride);
    frames.forEach((p,i)=>{
      data.set(p,i*stride);
      if(clip.hasMic)data.set(p.mic||defaultMic,i*stride+80);
    });
    const bytes=new Uint8Array(data.buffer);
    let text='';
    for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
    clip.data=btoa(text);
    samples.set(clip,data);
    return clip;
  }
  function bake(shows,routes={},layers={},keys={}){
    return bakeFaces(bakeBody(shows,routes,layers,keys),keys);
  }
  function bakeBody(shows,routes,layers,keys){
    const keyTimes=k=>[...(keys[k]?.studioMix||[]).map(v=>v.at),...(keys[k]?.equipment||keys[k]?.equipmentKeys?.length?[0]:[]),...Object.keys(keys[k]?.nativeMap||{}),...times({tracks:{},...keys[k]}),...(keys[k]?.routine?rangeTimes(keys[k].routine):[])];
    if(!keyTimes("short").length&&!keyTimes("long").length&&!allEntries(layers.short).length&&!allEntries(layers.long).length&&!shows.short.length&&!shows.long.length&&!routes.short?.length&&!routes.long?.length)return new Float32Array(1);
    const index=new Float32Array(8911),frames=[],shared=new Map();
    // Keep legacy 80-value frames when a show does not use microphone automation.
    const extended=/"mic":\[|"(?:passes|micKeys)":\[\{|"hasMic":true/.test(JSON.stringify([shows,layers,keys]));
    const equipment=Object.values(keys).some(k=>k?.equipment||k?.equipmentKeys?.length);
    index[0]=equipment?3:extended?2:1;
    for(const k in lengths){
      const base=k==='short'?1:1861;
      const timeline={...empty(k,lengths[k]),parts:shows[k],revue:true,crossfade:true,route:routes[k],layers:layers[k],...keys[k]};
      const start=leadIn(routes[k]);
      const spans=[...(timeline.studioMix||[]).map(windowOf),...shows[k],...allEntries(layers[k])];
      for(const [i,left] of shows[k].entries()){
        const right=shows[k][i+1];
        if(left.linkStill!=null&&left.item.still&&right?.item.still&&finish(left)<right.at)
          spans.push({at:finish(left),length:right.at-finish(left)});
      }
      for(const step of timeline.layers?.step||[]){
        if(step.keepLanding)spans.push({at:finish(step),length:landingEnd(timeline,step)-finish(step)});
      }
      const edits=keys[k];
      if(edits?.equipment||edits?.equipmentKeys?.length)spans.push({at:0,length:lengths[k]});
      for(const v of Object.values(edits?.nativeMap||{}))spans.push(...v.spans);
      if(edits?.routine){
        const at=rangeTimes(edits.routine)[0];
        if(at!=null)spans.push({at,length:lengths[k]-at});
      }
      if(edits){
        for(const row of Object.values(edits.tracks))if(row.length)
          spans.push({at:row[0][0],length:row.at(-1)[0]-row[0][0]+.00001});
        for(const row of [...Object.values(edits.holds||{}),edits.heightKeys||[],edits.micKeys||[],edits.passes||[]]){
          for(const [i,x] of row.entries()){
            const stop=Math.min(x.end??lengths[k],row[i+1]?.at??lengths[k]);
            if(row===edits.heightKeys&&!x.value&&!row[i+1]?.value){
              spans.push({at:x.at,length:.000001});
              continue;
            }
            spans.push({at:x.at,length:stop-x.at});
          }
        }
      }
      if(start!==Infinity)spans.push({at:start,length:lengths[k]-start});
      for(const part of spans){
        const end=Math.min(lengths[k],part.at+part.length);
        for(let i=Math.ceil(part.at*30);i<Math.ceil(end*30);i++){
          if(index[base+i])continue;
          const frame=portableFrame(timeline,i/30);
          if(frame.length!==80||!frame.every(Number.isFinite))throw Error('保存できないポーズがあります');
          if(extended||equipment)frame.push(...(frame.mic||defaultMic));
          if(equipment)frame.push(equipmentCode(frame.equipment));
          const fingerprint=frame.map(n=>Math.round(n*100000)).join(',');
          if(!shared.has(fingerprint)){shared.set(fingerprint,index.length+frames.length);frames.push(...frame);}
          index[base+i]=shared.get(fingerprint);
        }
      }
    }
    const data=new Float32Array(index.length+frames.length);data.set(index);data.set(frames,index.length);return data;
  }
  return {sample,offset,relative,capture,bake,bars,danceMix,setMotions:m=>{motions=m;},get motions(){return motions;},cast:(h,g,rig)=>{hips=h;sex=g;contactRig=rig;for(let i=0;i<3;i++)offset[i]=h.idle[1][i]-origin[i];}};
}
