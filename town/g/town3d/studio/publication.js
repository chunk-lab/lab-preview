// Compare the JSON actually served to other devices, independent of key ordering.
function canonical(k,v){
  if(!v||typeof v!=='object'||Array.isArray(v))return v;
  return Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]]));
}
export const equalPublic=(a,b)=>JSON.stringify(a,canonical)===JSON.stringify(b,canonical);
const liveFields=['shows','layers','keys','routes'];
// 比較にも送信にも、同じ2曲・同じ公開項目だけを使う。
export const liveData=b=>snapshot(Object.fromEntries(liveFields.map(k=>[
  k,b[k]===undefined?undefined:{short:b[k]?.short,long:b[k]?.long}
])));
const ownPrefix='pose/own/';
export const ownKey=id=>id.startsWith(ownPrefix)?'lib:'+id.slice(ownPrefix.length):'cat:'+id;
const types={pose:'ポーズ',step:'ステップ',iso:'アイソレ',travel:'移動',bridge:'つなぎ'};
function clean(k,v){
  if(['history','recovered','replacements','studioCatalog','library','published','trial','collections','undo','redo'].includes(k))return;
  return v;
}
const snapshot=v=>JSON.parse(JSON.stringify(v,clean));
export function entriesOf(book){
  const result=new Map();
  for(const item of book.library||[]){
    result.set('lib:'+item.id,{name:item.name,type:item.type,item});
  }
  for(const [id,edit] of Object.entries(book.studioCatalog?.items||{})){
    const key=ownKey(id);
    result.set(key,{...result.get(key),name:edit.name,type:types[edit.kind]||'辞書',edit});
  }
  return result;
}
// A revised personal pose has two representations. Publish only the previewed pose,
// never the original clip, thumbnail or old name behind the override.
function visibleEntry(entry){
  const data=snapshot(entry);
  if(data.item&&data.edit?.kind==='pose'&&data.edit.value?.p){
    const {p,ground}=data.edit.value;
    if(p.length!==80)throw Error('ポーズのデータが不足しています');
    const tracks={};
    for(let j=0;j<20;j++){
      const i=j===19?79:j*4;
      tracks[j]=[[0,p.slice(i,i+(j===19?1:j===18?7:4))]];
    }
    const {id,type,version}=data.item;
    data.item={id,type,name:data.name,version,clip:{source:'stand',duration:1,tracks,parts:[],ground}};
  }
  return data;
}
export function stateOf(local,remote){
  if(!remote)return '端末のみ';
  if(!local)return '全体公開のみ';
  return equalPublic(visibleEntry(local),snapshot(remote))?'全体公開済み':'公開版と差分あり';
}
export function publicationBook(current,local,op,revision){
  if(!current?.revision||!Array.isArray(current.library)||!current.shows)throw Error('公開先の確認に失敗しました。送信を中止しました。');
  const out=structuredClone(current);
  out.revision=revision;
  if(op?.kind==='live'){
    if(!local.shows?.short||!local.shows?.long)throw Error('振り付けを確認してください');
    const live=liveData(local);
    for(const k of liveFields){
      if(!(k in live))delete out[k];
      else out[k]=live[k];
    }
    return out;
  }
  if(!['add','update','remove'].includes(op?.kind)||typeof op.key!=='string')throw Error('公開する素材を1件選んでください');
  const key=op.key,remote=entriesOf(current).get(key),next=entriesOf(local).get(key);
  if((op.kind==='add')===!!remote||!equalPublic(remote,op.before))throw Error('公開状況が変わりました。再確認してください。');
  const remove=op.kind==='remove';
  if(!remove&&(!next||!equalPublic(next,op.after)))throw Error('選んだ素材を再確認してください。');
  const library=key.startsWith('lib:'),id=key.slice(4);
  if(!id||['__proto__','prototype','constructor'].includes(id))throw Error('素材の識別子が不正です');
  const cid=library?ownPrefix+id:id;
  if(library){
    const i=out.library.findIndex(x=>x.id===id);
    if(remove){if(i>=0)out.library.splice(i,1);}
    else{
      if(!next.item)throw Error('元の自作ポーズがありません');
      const item=visibleEntry(next).item;
      if(i>=0)out.library[i]=item;else out.library.push(item);
    }
  }
  if(!remove&&next.edit){
    const cat=out.studioCatalog??={};
    (cat.items??={})[cid]=snapshot(next.edit);
  }else if(remote?.edit){
    const cat=out.studioCatalog;
    delete cat.items[cid];
    for(const ids of Object.values(cat.order||{}))if(Array.isArray(ids)){
      const index=ids.indexOf(cid);if(index>=0)ids.splice(index,1);
    }
    if(cat.defaultBridge?.dictId===cid)delete cat.defaultBridge;
  }
  return out;
}

// A dictionary release does not remove snapshots already placed in a live show.
export function liveRefs(book){
  const ids=new Set();
  function visit(v){
    if(!v||typeof v!=='object')return;
    if(typeof v.ref==='string')ids.add('lib:'+v.ref);
    if(typeof v.dictId==='string')ids.add(ownKey(v.dictId));
    for(const child of Object.values(v))visit(child);
  }
  visit(liveData(book));
  return ids;
}
