// Offline suggestion pass over the editor's current audio. No microphone,
// upload or live signal processing. A frame is 1/30 s on both timelines.
const N=1024,B=300,rate=12000;
const clamp=x=>Math.max(0,Math.min(1,x));
const pause=()=>new Promise(done=>setTimeout(done,0));

// Pack mid and side into one complex FFT. Keep narrow, centred peaks in
// the vocal band and discount the stereo backing. Discard phase immediately.
function analyser(pcm){
  const left=pcm.getChannelData(0),right=pcm.numberOfChannels>1?pcm.getChannelData(1):left;
  const real=new Float32Array(N),imag=new Float32Array(N),reverse=new Uint16Array(N);
  const win=new Float32Array(N),cos=new Float32Array(N),sin=new Float32Array(N);
  for(let i=0;i<N;i++){
    reverse[i]=(reverse[i>>1]>>1)|((i&1)<<9);
    const a=i*2*Math.PI/N;
    win[i]=.5-.5*Math.cos(a);cos[i]=Math.cos(a);sin[i]=-Math.sin(a);
  }
  return (center,spectrum)=>{
    for(let i=0;i<N;i++){
      const j=reverse[i],k=center+i-N/2,l=left[k]||0,r=right[k]||0;
      real[j]=(l+r)*win[i];imag[j]=(l-r)*win[i];
    }
    for(let size=2;size<=N;size*=2){
      const half=size>>1,step=N/size;
      for(let base=0;base<N;base+=size)for(let j=0;j<half;j++){
        const u=base+j,v=u+half,k=j*step;
        const x=cos[k]*real[v]-sin[k]*imag[v],y=sin[k]*real[v]+cos[k]*imag[v];
        real[v]=real[u]-x;imag[v]=imag[u]-y;real[u]+=x;imag[u]+=y;
      }
    }
    let central=0,all=0;
    for(let j=10;j<B;j++){
      const mid=Math.hypot(real[j]+real[N-j],imag[j]-imag[N-j]);
      const side=Math.hypot(real[j]-real[N-j],imag[j]+imag[N-j]);
      spectrum[j]=Math.max(0,mid-1.35*side);
      if(j>=21){central+=spectrum[j];all+=mid+side;}
    }
    return central/(all+.0001);
  };
}

// Harmonic support rejects many drum transients and isolated single tones.
// The five mouth shapes approximate resonance, not a transcription of words.
export function voiceFrame(bins,center){
  let energy=0,total=0,low=0,mid=0,high=0;
  for(let i=14;i<B;i++){
    const x=bins[i];energy+=x*x;total+=x;
    if(i<45)low+=x;else if(i<100)mid+=x;else high+=x;
  }
  if(energy<.0001)return [0,0,0,0];
  let best=0,pitch=0;
  for(let f=11;f<73;f+=.5){
    let sum=0,peak=0;
    for(let h=1;h<=8&&h*f<B-2;h++){
      const k=Math.round(f*h),v=Math.max(bins[k-1],bins[k],bins[k+1]);
      sum+=v;peak=Math.max(v,peak);
    }
    const score=(sum-.76*peak)/Math.sqrt(energy);
    if(score>best){best=score;pitch=f;}
  }
  const tonality=clamp((Math.sqrt(energy)/total-.085)*9);
  const confidence=clamp((best-.52)/.8)*(.58+.42*tonality)*(.68+.32*clamp(center*1.8));
  const vowel=high>mid*1.28?(low>mid?1:3):low>mid*1.85?2:mid>low*1.08?0:4;
  return [confidence,Math.sqrt(energy),pitch,vowel];
}
export async function scanVoice(blob,duration,progress,cancelled){
  const ctx=new OfflineAudioContext(2,1,rate);
  const pcm=await ctx.decodeAudioData(await blob.arrayBuffer());
  const read=analyser(pcm),count=Math.floor(Math.min(duration,pcm.duration)*30),rows=[];
  const bins=new Float32Array(B);
  let last=performance.now();
  for(let i=0;i<count;i++){
    const center=read(i*400,bins);
    rows.push(voiceFrame(bins,center));
    if((i&15)===0&&performance.now()-last>16){
      if(cancelled())throw Error('解析を中止しました');
      progress(Math.floor(100*i/count));await pause();last=performance.now();
    }
  }
  return rows;
}
function percentile(list,q){
  list.sort((a,b)=>a-b);
  return list[Math.floor(q*list.length)]||0;
}
const seconds=frame=>Math.round(frame*1000/30)/1000;

// Split on an energy trough or a sustained change of pitch or resonance.
// A continuous vowel stays open, including across a long note with vibrato.
function phrase(rows,at,end){
  const notes=[];
  let start=at;
  function emit(to){
    const count=[0,0,0,0,0];
    for(let i=start;i<to;i++)count[rows[i][3]]+=rows[i][1];
    notes.push([count.indexOf(Math.max(...count)),to-start,3,to-start>=10?1:0]);
    start=to;
  }
  let lastPeak=0;
  for(let j=at;j<end;j++){
    const [,power,pitch,vowel]=rows[j];
    lastPeak=Math.max(lastPeak,power);
    if(j-start<4||end-j<3)continue;
    const prev=rows[j-2],next=rows[j+1];
    const change=Math.abs(pitch-prev[2])>prev[2]*.12&&Math.abs(next[2]-pitch)<pitch*.1;
    const dip=power<lastPeak*.57&&rows[j+2][1]>power*1.35;
    if(dip||change||vowel!==prev[3]&&vowel===next[3]&&vowel===rows[j+2][3]){
      emit(j);lastPeak=0;
    }
  }
  emit(end);
  return {at:seconds(at),end:seconds(end),level:3,auto:true,notes};
}

export function suggest(rows,manual=[],sensitivity=1){
  const peak=percentile(rows.map(r=>r[1]).filter(p=>p>0),.93);
  if(!peak)return [];
  const scores=rows.map(([c,p])=>c*clamp(p/(peak*.45)));
  const threshold=Math.max(.19,percentile(scores.slice(),.83)*.68)*[1.22,1,.72][sensitivity];
  const active=new Uint8Array(rows.length);
  let last=-10;
  for(let i=2;i<rows.length-2;i++){
    const sum=scores[i-2]+scores[i-1]+scores[i]+scores[i+1]+scores[i+2];
    if(sum<5*threshold||rows[i][1]<peak*.045)continue;
    if(i-last<=4)active.fill(1,last,i);
    active[i]=1;last=i;
  }
  // Never overwrite a hand-authored cue, even at sub-frame boundaries.
  for(const v of manual)active.fill(0,Math.floor(v.at*30),Math.ceil(v.end*30));
  const out=[];
  for(let i=0;i<active.length;){
    if(!active[i]){i++;continue;}
    const at=i;
    while(i<active.length&&active[i]&&i-at<360)i++;
    if(i-at>=6)out.push(phrase(rows,at,i));
  }
  return out;
}
