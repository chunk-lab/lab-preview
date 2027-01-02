/* 英ラボの組み立て済み例文(core/dict/exc/*.js)の、縮めた形 → 元の形。開いた1つだけを元にもどす。
   縮めた形: 見出し:[英文, 和訳, 番号, 部品, 枠, 切りかえ]
    - 部品の英語・日本語は、英文・和訳の「何文字目から何文字」で指す(同じ文字を2回持たない)
    - 下の決まりどおりの値は書かない。決まりとちがう値だけを書く
   ★ この下の決まり(表・関数)は変えない。変えると、書いていない値が全部の例文で変わる。
     例文を足す・作り直すときは tools/exc/pack.mjs(縮める側。ここの決まりをそのまま使い、元にもどして同じになるか全部確かめる) */
export const AB = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-./:;<=>?@[]^_{}';
export const KIND = { t: 'things', v: 'verbs', p: 'people', s: 'states', l: 'places', w: 'times', m: 'manners', f: 'leads' };
// 部品の項目の短い名前
export const KEY = { a: 'past', b: 'pp', c: 's3', d: 'tail', e: 'e', f: 'fr', g: 'g', h: 'idh', i: 'idm', j: 'jt', k: 'part', l: 'lk', m: 'more', n: 'np', o: 'jtopic', p: 'pl', q: 'nq', r: 'sni', s: 'stative', t: 'ts', u: 'to', v: 'vt', w: 'jat', x: 'jn', y: 'pic', z: 'act', A: 'jaAdj', B: 'sep', C: 'clj', D: 'vcj', E: 'motion', F: 'weather', G: 'caus', H: 'causJa', I: 'cl', J: 'dt', K: 'loc', L: 'jf', M: 'idj', N: 'id' };
export const NUM = new Set(['idm', 'more', 'np', 'jtopic', 'pl', 'nq', 'sni', 'stative', 'jaAdj', 'sep', 'motion', 'weather', 'loc', 'jf']);
// 枠の項目の短い名前
export const CKEY = { s: 'subj', o: 'obj', i: 'iobj', h: 'thing', w: 'with', n: 'than', p: 'place', t: 'time', m: 'manner', a: 'padv', l: 'lead', T: 'tense', M: 'modal', P: 'poss', A: 'aord', L: 'link', N: 'neg', F: 'freq', Y: 'type', S: 'subs' };
export const REF = new Set(['subj', 'obj', 'iobj', 'thing', 'with', 'than', 'place', 'time', 'manner', 'padv', 'lead']);
// 不規則動詞: もとの形 → 過去形,過去分詞
const IRR = Object.fromEntries('arise,arose,arisen be,was,been beat,beat,beaten become,became,become beg,begged begin,began,begun bend,bent bet,bet bid,bid bind,bound bite,bit,bitten bleed,bled blow,blew,blown blur,blurred bob,bobbed break,broke,broken breed,bred bring,brought broadcast,broadcast build,built bust,bust buy,bought cast,cast catch,caught chat,chatted choose,chose,chosen chop,chopped clap,clapped clog,clogged come,came,come control,controlled,controled cop,copped cost,cost creep,crept cut,cut deal,dealt defer,deferred dig,dug dip,dipped do,did,done drag,dragged draw,drew,drawn drink,drank,drunk drip,dripped drive,drove,driven drop,dropped dwell,dwelt eat,ate,eaten excel,excelled fall,fell,fallen feed,fed feel,felt fight,fought find,found fit,fit flap,flapped flee,fled fling,flung flip,flipped flop,flopped fly,flew,flown forbid,forbade,forbidden forget,forgot,forgotten forgive,forgave,forgiven freeze,froze,frozen fret,fretted gag,gagged get,got,gotten give,gave,given go,went,gone grab,grabbed grind,ground grow,grew,grown hang,hung have,had hear,heard hide,hid,hidden hit,hit hold,held hop,hopped hum,hummed hurt,hurt infer,inferred,infered jog,jogged keep,kept kneel,knelt knit,knitted know,knew,known lag,lagged lay,laid lead,led leave,left lend,lent let,let lie,lay,lain light,lit lose,lost make,made mean,meant meet,met nag,nagged nip,nipped nod,nodded offset,offset omit,omitted,omited overcome,overcame,overcome overlap,overlapped overrun,overran,overrun pat,patted pay,paid plan,planned plug,plugged pop,popped prefer,preferred put,put quit,quit read,read refer,referred regret,regretted repel,repelled,repeled ride,rode,ridden ring,rang,rung rip,ripped rise,rose,risen rub,rubbed run,ran,run say,said scan,scanned scrub,scrubbed see,saw,seen seek,sought sell,sold send,sent set,set sew,sewed,sewn shake,shook,shaken shed,shed shine,shone shoot,shot show,showed,shown shrink,shrank,shrunk shut,shut sing,sang,sung sink,sank,sunk sit,sat skid,skidded skim,skimmed skip,skipped slam,slammed slap,slapped sleep,slept slide,slid sling,slung slip,slipped snap,snapped speak,spoke,spoken spend,spent spin,spun spit,spat split,split spread,spread stab,stabbed stand,stood steal,stole,stolen stem,stemmed step,stepped stick,stuck sting,stung stir,stirred stop,stopped strike,struck strip,stripped strive,strove,striven submit,submitted,submited sum,summed sweep,swept swim,swam,swum swing,swung take,took,taken tap,tapped teach,taught tear,tore,torn tell,told think,thought throb,throbbed throw,threw,thrown thrust,thrust tread,trod,trodden trim,trimmed tug,tugged understand,understood undertake,undertook,undertaken undo,undid,undone wake,woke,woken wear,wore,worn weave,wove,woven weep,wept win,won withdraw,withdrew,withdrawn wrap,wrapped write,wrote,written zip,zipped'.split(' ').map(x => { const [w, a, b] = x.split(','); return [w, [a, b || a]]; }));
export const s3 = w => w === 'have' ? 'has' : /(s|x|z|ch|sh|o)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
const ed = w => /e$/.test(w) ? w + 'd' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : w + 'ed';
const jt = ja => /する$/.test(ja) ? 's' : /ある$/.test(ja) ? 'aru' : /[えけげせてねべめれいきぎじちにひびみり]る$/.test(ja) ? 'i' : 'g';
// 決まりどおりの値
export function base(kind, en, ja, fr = 'tr') {
  if (kind === 'things') return { e: '📦', t: ['thing'], pl: 0 };
  if (kind === 'people') return { e: '🧑', p: 3, pl: 0, animal: 0 };
  if (kind === 'verbs') { const r = IRR[en]; return { e: '✨', tail: null, past: r ? r[0] : ed(en), pp: r ? r[1] : ed(en), fr, t: fr === 'intr' ? null : ['thing'], jt: jt(ja), an: 'bob' }; }
  if (kind === 'states') return { e: '💫', jt: 'na', vt: 'g', more: en.length > 7 || /(ful|ous|ive|ed|ing)$/.test(en) ? 1 : 0 };
  if (kind === 'places') return { e: '📍', to: en.replace(/^(in|at|on|by|near|inside) /, 'to '), jat: ja.replace(/で$/, 'へ'), jn: ja.replace(/[でにへ]$/, '') };
  if (kind === 'times') return { e: '🕒', ts: ['past', 'pres', 'fut'] };
  if (kind === 'leads') return { e: '💬', g: 'link' };
  return { e: '✨' };
}
// 英文・和訳の一部を指す2文字(~の後ろ) → 文字
const pick = (s, from) => s[0] === '~' ? from.substr(AB.indexOf(s[1]), AB.indexOf(s[2])) : s;
export const ids = (head, no) => /^h/.test(no) ? i => no + '_' + i : i => 'x' + (+no + i) + '_' + head.replace(/[^a-z0-9]/gi, '').slice(0, 12);
export function unpack(head, [en, ja, no, parts, c, v]) {
  const id = ids(head, no), w = parts ? parts.split('\n').map((line, i) => {
    const [a, b, ...opt] = line.split('|'), kind = KIND[a[0]], E = pick(a.slice(1), en), J = pick(b, ja), o = {};
    for (const x of opt) { if (x === 'O') { o.cl = 1; continue; } const k = KEY[x[0]], y = x.slice(1); o[k] = k === 'ts' ? y.split(',') : NUM.has(k) ? (y === '' ? 1 : +y) : k === 's3' && !y ? s3(E) : k === 'idh' && !y ? head : y; }
    return Object.assign({ kind, id: id(i), en: E, ja: J }, base(kind, E, J, o.fr), o);
  }) : [];
  const ref = i => (w[i].kind === 'people' ? 'p:' : w[i].kind === 'things' ? 't:' : '') + w[i].id;
  const frame = z => {
    const o = {};
    for (const k in z) {
      if (k === 'v' || k === 'a_') o.pred = { k: k === 'v' ? 'v' : 's', id: typeof z[k] === 'number' ? w[z[k]].id : z[k] };
      else { const n = CKEY[k] || k, x = z[k]; o[n] = REF.has(n) && typeof x === 'number' ? ref(x) : n === 'subs' ? Object.fromEntries(Object.entries(x).map(([s, y]) => [s, y && y.c ? { ...y, c: frame(y.c) } : y])) : x; }
    }
    if (o.obj && o.useObj === undefined) o.useObj = true;
    return o;
  };
  const r = { en, ja, w, c: frame(c) };
  if (v) { const [s, t, nq] = v.split('/'); r.v = { ...(s && { s: s.split('').map(x => 'p:' + { i: 'i', y: 'you', h: 'he', s: 'she', w: 'we', t: 'they' }[x]) }), ...(t && { t: t.split('').map(x => ({ n: 'pres', p: 'past', f: 'fut', g: 'prog', k: 'perf' }[x])) }), ...(/n/.test(nq) && { n: 1 }), ...(/q/.test(nq) && { q: 1 }) }; }
  return r;
}
