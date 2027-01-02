import {arms} from './gesture-data.js';
import {hands,encode,easeHands} from './hands.js';

export const gestureNames=['腕全体で振る','肘から振る','手首で振る','手のひらを返す','ハートステップ','キュンステップ'];
export const gestureStep=i=>i>=41&&i<41+gestureNames.length;
export const armIds=[6,7,8,9,10,11,19,20];
const V=(T,...a)=>new T.Vector3(...a),Q=T=>new T.Quaternion();
const forward=[0,0,1];
function chestFrame(T,p){
  const q=Q(T).set(-.5,-.5,-.5,.5);
  for(let i=0;i<4;i++)q.multiply(Q(T).fromArray(p,4*i));
  return q.normalize();
}
// Solve on the reference armature in actor space. Keep the bend on the
// outside of each elbow and preserve the wrist frame during torso motion.
// Neutral hand rotation relative to each forearm in the dance rig.
const wristRest=[[-.039634,.009494,-.240111,.96989],[-.068368,.060233,.15926,.983023]];
function reach(T,p,i,chest,target,pole,frame,roll=false){
  const d=arms[i],j=6+3*i;
  const upper=V(T,...d.upper),lower=V(T,...d.lower);
  const root=V(T,...d.offset).applyQuaternion(chest);
  const line=target.sub(root),a=upper.length(),b=lower.length();
  const length=Math.min(a+b-.001,Math.max(Math.abs(a-b)+.001,line.length()));
  line.normalize();
  const h=(a*a-b*b+length*length)/(2*length);
  const first=line.clone().multiplyScalar(h).addScaledVector(pole.addScaledVector(line,-pole.dot(line)).normalize(),Math.sqrt(Math.max(0,a*a-h*h)));
  const second=line.multiplyScalar(length).sub(first);
  const parent=chest.clone().multiply(Q(T).fromArray(d.shoulder));
  for(const [k,axis,dir] of [[j,upper,first],[j+1,lower,second]]){
    const rest=parent.clone().multiply(Q(T).fromArray(p,4*k));
    const desired=Q(T).setFromUnitVectors(axis.normalize().applyQuaternion(rest),dir.normalize()).multiply(rest);
    parent.invert().multiply(desired).normalize().toArray(p,k*4);
    parent.copy(desired);
  }
  const wrist=parent.invert().multiply(frame).normalize();
  if(roll){
    // Transfer the axial component to the forearm. Rotating about the
    // elbow-to-wrist line preserves both the wrist point and palm direction.
    const axis=V(T,...d.lower).normalize();
    const rel=wrist.clone().multiply(Q(T).fromArray(wristRest[i]).invert());
    const a=rel.x*axis.x+rel.y*axis.y+rel.z*axis.z;
    const turn=Q(T).set(axis.x*a,axis.y*a,axis.z*a,rel.w).normalize();
    Q(T).fromArray(p,(j+1)*4).multiply(turn).normalize().toArray(p,(j+1)*4);
    wrist.premultiply(turn.invert());
  }
  wrist.toArray(p,(j+2)*4);
}
export function heart(T,p,mode='half',x=.057,y=.012,z=.176,pulse=0){
  const chest=chestFrame(T,p),h=hands(p[79]);
  for(let i=0;i<2;i++){
    const side=2*i-1,d=arms[i];
    const point=mode==='half'?V(T,x+side*.083,y-.014+side*.0025,z-side*.002+pulse):
      V(T,side*.164,.025+pulse,.156);
    reach(T,p,i,chest,point,V(T,side,-1,.08),Q(T).fromArray(d[mode].frame),mode==='kyun');
  }
  p[79]=encode({l:mode==='half'?20:19,r:mode==='half'?20:19,swap:h.swap});
  return p;
}
export function heartPose(T,p,name){
  if(name==='片手の小さな愛'){
    const before=p.slice();heart(T,p,'kyun');
    p.splice(24,12,...before.slice(24,36));p[79]=encode({...hands(before[79]),l:19});
  }else if(name==='半分ハート'){
    const before=p.slice();heart(T,p);
    p.splice(24,12,...before.slice(24,36));p[79]=encode({...hands(before[79]),l:20});
  }else if(name.includes('ハート')){
    const high=/頭上|空に|エア/.test(name),low=name.includes('腰'),cheek=name.includes('ほっぺ');
    const x=high?.029:name.includes('右')?-.074:cheek?.074:.057;
    heart(T,p,'half',x,high?.146:low?-.086:cheek?.106:name.includes('斜め')?.071:.012,high?.192:name.includes('届け')?.213:cheek?.184:.17);
  }
  return p;
}
export function gesture(T,p,k,phase,amp){
  const w=Math.sin(phase*2*Math.PI)*amp;
  if(k>=45)return heart(T,p,k===45?'half':'kyun',.057,.012,.17,.023*w);
  const chest=chestFrame(T,p);
  for(let i=0;i<2;i++){
    const side=2*i-1,j=6+3*i;
    const frame=Q(T).setFromAxisAngle(V(T,0,0,1),side*.46).multiply(Q(T).fromArray(arms[i].wave));
    reach(T,p,i,chest,V(T,.196*side,.136,.095),V(T,side,-1,-.4),frame);
    const pivot=k===41?j:k===42?j+1:j+2;
    const parent=chest.clone().multiply(Q(T).fromArray(arms[i].shoulder));
    for(let n=j;n<pivot;n++)parent.multiply(Q(T).fromArray(p,n*4));
    const axis=k===44?V(T,0,1,0).applyQuaternion(frame):V(T,...forward);
    const angle=[.66,.79,.51,.84][k-41]*w;
    const turn=Q(T).setFromAxisAngle(axis.applyQuaternion(parent.invert()),angle);
    turn.multiply(Q(T).fromArray(p,pivot*4)).normalize().toArray(p,pivot*4);
  }
  p[79]=encode({...hands(p[79]),l:5,r:5});
  return p;
}

// Revue phrase 25, beats 3–4. Crossfade only the two arms and fingers.
// The editor and stage both use this correction on the built-in data.
export function prepareRevue(T,data){
  const start=17820+25*96*80;
  const a=Q(T),b=Q(T);
  for(let frame=13;frame<48;frame++){
    const at=start+80*frame;
    const u=Math.min(1,(frame-12)/12,(48-frame)/12);
    const t=u*u*(3-2*u);
    const p=heart(T,Array.from(data.subarray(at,at+80)));
    for(let j=24;j<48;j+=4)a.fromArray(data,at+j).slerp(b.fromArray(p,j),t).normalize().toArray(data,at+j);
    data[at+79]=easeHands(data[at+79],p[79],t);
  }
  return data;
}
