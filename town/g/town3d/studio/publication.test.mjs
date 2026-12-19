import test from 'node:test';
import assert from 'node:assert/strict';
import {liveData,equalPublic,publicationBook,entriesOf,stateOf} from './publication.js';
const sample=()=>({revision:'one',library:[{id:'a',name:'A',clip:{duration:1}},{id:'b',name:'B'}],
  studioCatalog:{items:{'step/1':{id:'step/1',kind:'step',name:'Step',value:{amp:1}}}},
  shows:{short:[{ref:'a',item:{duration:1}}],long:[]},layers:{short:{}},keys:{short:{tracks:{}}}});
const draft=()=>{
  const b=sample();
  b.library[0].name='changed';b.library.push({id:'c',name:'A'},{id:'d',name:'PRIVATE'});
  b.studioCatalog.items['step/1'].history=[{name:'PRIVATE'}];
  b.studioCatalog.items['step/1'].value.amp=2;
  b.keys.short.equipment='none';b.trial='PRIVATE';b.keys.other='PRIVATE';
  return b;
};
const op=(publicBook,local,key,kind)=>({kind,key,before:entriesOf(publicBook).get(key),after:entriesOf(local).get(key)});
test('live release uses only public dictionary, never device drafts, deletions or history',()=>{
  const b=sample(),local=draft();local.library.splice(1,1);
  const out=publicationBook(b,local,{kind:'live'},'two');
  assert.deepEqual(out.library,b.library);assert.deepEqual(out.studioCatalog,b.studioCatalog);
  assert.equal(out.keys.short.equipment,'none');assert.ok(!JSON.stringify(out).includes('PRIVATE'));
});
test('one ID per release, even with duplicate names and concurrent unsent edits',()=>{
  const b=sample(),local=draft();
  const add=publicationBook(b,local,op(b,local,'lib:c','add'),'two');
  assert.deepEqual(add.library,[...b.library,local.library[2]]);
  const update=publicationBook(add,local,op(add,local,'lib:a','update'),'three');
  assert.equal(update.library[0].name,'changed');assert.deepEqual(update.keys,b.keys);
  const removed=publicationBook(update,local,op(update,local,'lib:a','remove'),'four');
  assert.equal(removed.library.length,2);assert.deepEqual(removed.shows,b.shows);
  assert.equal(local.library.length,4);assert.deepEqual(b,sample());
  assert.deepEqual(publicationBook(removed,local,{kind:'live'},'five').library,removed.library);
});
test('no bulk API and no stale overwrite',()=>{
  const b=sample(),local=draft(),selection=op(b,local,'lib:a','update');
  for(const bad of [null,{}, {kind:'add',key:['lib:c','lib:d']}, {kind:'remove',key:'lib:a'}])
    assert.throws(()=>publicationBook(b,local,bad,'two'));
  b.library[0].name='another device';
  assert.throws(()=>publicationBook(b,local,selection,'two'));
});
test('catalogue publishing excludes private revision history and unchanged stock items',()=>{
  const b=sample(),local=draft(),key='cat:step/1';
  const out=publicationBook(b,local,op(b,local,key,'update'),'two');
  assert.deepEqual(b.library,out.library);assert.ok(!JSON.stringify(out).includes('PRIVATE'));
  assert.equal(stateOf(entriesOf(local).get(key),entriesOf(out).get(key)),'全体公開済み');
  assert.equal(stateOf(entriesOf(local).get('lib:a'),entriesOf(out).get('lib:a')),'公開版と差分あり');
  assert.equal(stateOf(entriesOf(local).get('lib:c'),undefined),'端末のみ');
});
test('an edited personal pose never publishes the prior clip or thumbnail',()=>{
  const b=sample(),local=draft();
  local.library.push({id:'p',type:'ポーズ',name:'PRIVATE',clip:{note:'PRIVATE'},image:'PRIVATE'});
  local.studioCatalog.items['pose/own/p']={id:'pose/own/p',name:'current',kind:'pose',value:{p:Array(80).fill(0)}};
  const out=publicationBook(b,local,op(b,local,'lib:p','add'),'two');
  assert.ok(!JSON.stringify(out).includes('PRIVATE'));
  assert.equal(stateOf(entriesOf(local).get('lib:p'),entriesOf(out).get('lib:p')),'全体公開済み');
  const removed=publicationBook(out,local,op(out,local,'lib:p','remove'),'three');
  assert.deepEqual(removed.library,b.library);assert.deepEqual(removed.studioCatalog,b.studioCatalog);
});
import {liveRefs} from './publication.js';
test('show references stay visible after removing a dictionary entry',()=>{
  const b=sample();
  b.keys.short.routine={regions:[{children:[{dictId:'pose/own/local'},{dictId:'step/1'}]}]};
  const out=publicationBook(b,b,op(b,b,'lib:a','remove'),'next');
  assert.deepEqual(liveRefs(out),new Set(['lib:a','lib:local','cat:step/1']));
});

test('比較はライブの送信内容に一致し、非公開の履歴は差分にならない',()=>{
  const b=sample();
  b.shows.draft=[{ref:'private'}];
  b.keys.short.history=[1];
  const sent=publicationBook(sample(),b,{kind:'live'},'next');
  assert.equal(sent.shows.draft,undefined);
  assert.equal(sent.keys.short.history,undefined);
  assert.ok(equalPublic(liveData(sent),liveData(b)));
  b.keys.short.equipmentKeys=[{at:2,mode:'none'}];
  assert.ok(!equalPublic(liveData(sent),liveData(b)));
});
