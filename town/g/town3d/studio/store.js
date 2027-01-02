import {publicationBook} from './publication.js';
import {id} from './animation.js';
export async function drafts(){
  const db=await new Promise((ok,fail)=>{
    const r=indexedDB.open('town-motion-v1',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('sessions');
    r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
  });
  function run(value,key="active"){
    return new Promise((ok,fail)=>{
      const t=db.transaction('sessions',value?'readwrite':'readonly'),s=t.objectStore('sessions');
      const req=value?s.put(value,key):s.get(key);
      t.oncomplete=()=>ok(req.result);t.onabort=()=>fail(t.error);
    });
  }
  return {read:()=>run(),write:run,collection:v=>run(v,"collections"),close:()=>db.close()};
}
const branch='polish',bookPath='town3d/assets/studio/book.json',dataPath='town3d/assets/paid/take.bin';
function b64(bytes){
  let text='';
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
}
export async function publish(api,token,book,take,progress=()=>{},op={kind:'live'}){
  if(!api.admin()||!token)throw Error('運営用のGitHubキーが必要です');
  async function gh(stage,path,body,method=body?'POST':'GET',raw=false){
    if(!api.admin())throw Error('運営権限を確認してください');
    progress(stage);
    const controller=new AbortController(),stop=()=>controller.abort();
    if(api.signal?.aborted)stop();
    api.signal?.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(stop,60000);
    try{
      const r=await fetch('https://api.github.com/repos/chunk-lab/lab/'+path,{
        method,cache:'no-store',redirect:'error',signal:controller.signal,
        headers:{Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined
      });
      if(!r.ok){
        const reason=({
          401:'GitHubキーを確認してください。別のキーで再試行できます。',
          403:'書き込み権限、組織の承認、通信回数の制限を確認してください。',
          404:'対象のリポジトリ、ブランチ、ファイルにアクセスできません。',
          409:'公開中に別の更新がありました。',
          413:'送信データのサイズが上限を超えました。',
          422:'GitHubが更新を受け付けませんでした。ブランチの状態と送信内容を確認してください。',
          429:'アクセスが集中しています。時間をおいて再試行してください。'
        })[r.status]||'GitHubに接続できませんでした。';
        throw Object.assign(Error(stage+'（'+r.status+'）'+reason),{status:r.status});
      }
      return await r.json();
    }catch(err){
      if(err.status)throw err;
      const hint=method==='PATCH'?'送信結果が不明です。公開状況を確認してください。':'下書きはそのままです。';
      throw Error(stage+'：'+(controller.signal.aborted?'通信が中断されました。':'応答を確認できませんでした。')+hint);
    }finally{
      clearTimeout(timer);api.signal?.removeEventListener('abort',stop);
    }
  }
  const ref='heads/'+branch;
  const tip=async()=> (await gh('公開先を確認中','git/ref/'+ref)).object.sha;
  const revision=id();
  let outgoing;
  const check=async parent=>{
    const current=await gh('振り付けの版を確認中','contents/'+bookPath+'?ref='+parent,null,'GET',true);
    if(!current.revision||current.revision!==(op.kind==='live'?book.revision:op.revision))
      throw Error('公開版と下書きの版が違います。上書きを止めました。下書きは端末に残っています。');
    const candidate=publicationBook(current,book,op,revision);
    if(outgoing&&JSON.stringify(outgoing)!==JSON.stringify(candidate))throw Error('公開データが更新されました。送信を止めました。');
    outgoing=candidate;
    return (await gh('更新元を確認中','git/commits/'+parent)).tree.sha;
  };
  let parent=await tip(),base=await check(parent);
  const files=[[bookPath,new TextEncoder().encode(JSON.stringify(outgoing))]];
  if(op.kind==='live')files.push([dataPath,new Uint8Array(take.buffer,take.byteOffset,take.byteLength)]);
  const tree=[];
  for(const [path,data] of files){
    const obj=await gh(path===bookPath?(op.kind==='live'?'振り付けを送信中':'辞書の1件を反映中'):'ライブデータを送信中','git/blobs',{content:b64(data),encoding:'base64'});
    tree.push({path,mode:'100644',type:'blob',sha:obj.sha});
  }
  for(let attempt=0;attempt<2;attempt++){
    const root=await gh('変更をまとめています','git/trees',{base_tree:base,tree});
    const c=await gh('変更を記録中','git/commits',{message:op.kind==='live'?'ライブ振付を公開':op.kind==='remove'?'辞書の1件を公開解除':'辞書の1件を公開・更新',tree:root.sha,parents:[parent]});
    try{
      await gh('polish に反映中','git/refs/'+ref,{sha:c.sha,force:false},'PATCH');
      return {outgoing,revision,commit:c.sha.slice(0,7)};
    }catch(err){
      if(attempt||![409,422].includes(err.status))throw err;
      const next=await tip();
      if(next===parent)throw err;
      // Retry only when a concurrent update left both published assets untouched.
      const nextBase=await check(next);
      const takeAt=async sha=>(await gh('ライブの版を確認中','contents/'+dataPath+'?ref='+sha)).sha;
      const before=await takeAt(parent);
      if(!before||before!==await takeAt(next))throw Error('ライブが更新されたため上書きを止めました。');
      parent=next;base=nextBase;
    }
  }
}
