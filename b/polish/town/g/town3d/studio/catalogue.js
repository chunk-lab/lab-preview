import {fitBand} from './bands.js';
import {checkSpan} from './pace.js';
export const kinds={pose:'ポーズ',step:'ステップ',iso:'アイソレ',travel:'移動',bridge:'つなぎ'};
const clone=structuredClone;
export function entries(catalog={},kind,base,hidden=false){
  const meta=catalog.items||{},order=catalog.order?.[kind]||[];
  const ids=new Set(base.map(x=>x.id));
  const rows=base.concat(Object.values(meta).filter(v=>v.kind===kind&&v.custom&&!ids.has(v.id)));
  const ranks=new Map(order.map((id,i)=>[id,i]));
  return rows.map(v=>({...v,...meta[v.id],kind})).filter(v=>hidden||!v.hidden)
    .sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
}
export function revise(catalog,row,change){
  const items=catalog.items??={};
  const before=items[row.id]||{id:row.id,kind:row.kind,name:row.firstName??row.name,category:row.firstCategory??row.category};
  const {history=[],...old}=before;
  const next={...old,...change,id:row.id,kind:row.kind,version:(old.version||0)+1,date:Date.now()};
  next.history=row.fresh?[]:[clone(old),...history];
  items[row.id]=next;
  return next;
}
export function picked(row,value){
  return {...value,name:row.name,dictId:row.id,dictVersion:row.version||0};
}
export function materialize(row,base){
  const v=row.value?clone(row.value):base;
  if(row.kind==='bridge')return picked(row,v);
  const out=row.value?fitBand(v,base.at,base.length):v;
  return picked(row,out);
}
function match(v,row,legacy){
  if(v.dictId)return v.dictId===row.id;
  if(row.custom||v.snap||v.manual||v.children)return false;
  if(legacy)return row.kind===legacy&&row.id===legacy+'/'+(legacy==='step'?v.item?.step??v.step:v.kind);
  if(row.kind==='step')return v.type==='step'&&row.id==='step/'+(v.step??v.item?.step);
  if(row.kind==='iso'||row.kind==='travel')return v.type===row.kind&&row.id===row.kind+'/'+v.kind;
  if(row.kind!=='pose'||!v.p||v.type&&v.type!=='pose')return false;
  if(typeof v.thumb==='number')return row.id==='pose/'+v.thumb;
  const original=row.original?.().p;
  return original&&v.p.length===80&&v.p.slice(0,75).every((x,i)=>Math.abs(x-original[i])<.000001)&&v.p[79]===original[79];
}
// A placement is a snapshot. Resolve references only during an explicit migration.
export function migrateUses(root,row,source,apply=false){
  let count=0;
  const visit=(v,list)=>{
    if(!v)return;
    // Old routine rows lack a type. Infer it only inside their own arrays.
    const legacy=v.type==null&&(list==='steps'?'step':list==='isolations'?'iso':null);
    if(match(v,row,legacy)){
      count++;
      if(apply){
        if(legacy){
          // Keep the old player's flat jump, boundary poses, timing and base.
          const motion=clone(source);
          if(legacy==='step'){
            if(motion.item)v.item=motion.item;
            if(v.jump&&motion.jump){
              for(const k of ['cm','turn','item'])if(motion.jump[k]!=null)v[k]=motion.jump[k];
            }
            if(motion.speed!=null)v.rate=motion.speed;
          }else if(motion.kind!=null)v.kind=motion.kind;
          for(const k of ['amp','reverse','leftDeg','rightDeg','count'])if(motion[k]!=null)v[k]=motion[k];
          Object.assign(v,picked(row,{}));
        }else if(row.kind==='pose'){
          Object.assign(v,picked(row,{p:source.p.slice(),ground:source.ground,thumb:source.thumb}));
        }else if(row.kind==='bridge'){
          for(const k of Object.keys(v))delete v[k];
          Object.assign(v,picked(row,clone(source)));
        }else{
          const out=materialize({...row,value:source},v);
          for(const k of ['ids','ends','offset','enter','leave','bridge','followStep','mixIds','mixKey','ratio','orderInMix','isolation','landing','customLength','separated'])
            if(v[k]!==undefined)out[k]=v[k];
          checkSpan(out);
          for(const k of Object.keys(v))delete v[k];
          Object.assign(v,out);
        }
      }
    }
    for(const x of v.children||[])visit(x);
    for(const x of v.overrides||[])visit(x);
    for(const x of Object.values(v.ends||{}))visit(x);
    if(v.bridge)visit(v.bridge);
    if(v.jump&&typeof v.jump==='object')visit(v.jump);
    for(const k of ['entry','peak','exit'])if(v[k]?.p)visit(v[k]);
    for(const k of ['regions','poses','steps','isolations','connections'])if(Array.isArray(v[k]))v[k].forEach(x=>visit(x,k));
    if(v.routine)visit(v.routine);
    if(v.keys&&typeof v.keys==='object')visit(v.keys);
  };
  visit(root);return count;
}

// Original songs are baked frames. Keep substitutions below user layers, keyed
// by the schedule ID rather than the displayed name or the current card order.
export function scheduled(row,cues,parts=[],routine){
  if(routine?.blank||row.custom||!['step','pose'].includes(row.kind))return [];
  const pose=row.kind==='pose';
  return (pose?cues.poses:cues.steps).filter(v=>row.id===row.kind+'/'+(pose?v.id:v.step)&&
    !parts.some(k=>k.at<=v.at&&k.at+k.length>=v.at+v.length)&&
    !routine?.muted?.some(k=>k.at<=v.at&&k.at+k.length>=v.at+v.length));
}
export function patchSchedule(keys,row,source,cues,original){
  const map=keys.nativeMap??={};
  const mask=source.ids.filter(j=>{
    if(row.kind!=='pose')return true;
    if(j>=19)return original.p[79]!==source.p[79];
    const i=4*j;return source.p.slice(i,i+(j===18?7:4)).some((x,k)=>Math.abs(x-original.p[i+k])>1e-6);
  });
  if(!mask.length){delete map[row.id];return;}
  const data=clone(source);
  data.ids=mask;delete data.thumb;
  map[row.id]={data,spans:cues.map(({at,length})=>({at,length}))};
}
