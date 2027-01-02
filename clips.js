/* Carry-On highlights: cuts marked parts out of a stored MP4 or MOV without re-encoding, and plays them back to back.
   A cut starts at the full picture just before the mark; "skip" is how far playback jumps to reach the mark itself. */

/* ---------- reading where every picture and sound sits in the file ---------- */
class CutError extends Error{}
const readAt=async(b,o,n)=>new Uint8Array(await b.slice(o,o+n).arrayBuffer());
async function readMovie(blob){
  let p=0,moov=null,brand='isom';const frags=[];
  while(p+8<=blob.size){const h=await readAt(blob,p,16),d=new DataView(h.buffer);let n=d.getUint32(0);const t=String.fromCharCode(...h.subarray(4,8));if(n===1)n=d.getUint32(8)*4294967296+d.getUint32(12);if(!n)n=blob.size-p;if(n<8||!/^[\w \u00a9-]{4}$/.test(t))break;
    if(t==='ftyp')brand=String.fromCharCode(...(await readAt(blob,p+8,4)));else if(t==='moov')moov=await readAt(blob,p,n);else if(t==='moof')frags.push([p,n]);p+=n}
  if(!moov)throw new CutError('Parts can only be cut from MP4 and MOV videos.');
  const init=readInit(moov),d=new DataView(moov.buffer),root={s:0,e:moov.length},mb=inside(moov,root,'moov'),mv=inside(moov,mb,'mvhd'),scale=d.getUint32(mv.s+(moov[mv.s]?20:12)),out={qt:brand==='qt  '};
  for(const k of atoms(moov,mb.s,mb.e))if(k.t==='trak'){const th=inside(moov,k,'tkhd'),id=d.getUint32(th.s+(moov[th.s]?20:12)),t=init.get(id);if(!t||out[t.type])continue;const st=inside(moov,k,'mdia','minf','stbl'),el=inside(moov,k,'edts','elst');
    t.mat=moov.slice(th.e-44,th.e-8);t.shift=0;if(el){const v=moov[el.s],n=d.getUint32(el.s+4);let q=el.s+8,wait=0;for(let i=0;i<n;i++){const dur=v?d.getUint32(q)*4294967296+d.getUint32(q+4):d.getUint32(q),hi=v?d.getInt32(q+8):d.getInt32(q+4),m=v?hi<0?-1:hi*4294967296+d.getUint32(q+12):hi;q+=v?20:12;if(m<0)wait+=dur/scale;else{t.shift=wait*t.scale-m;break}}}
    const box=n=>inside(moov,st,n),u=o=>d.getUint32(o),sz=box('stsz'),n=sz?u(sz.s+8):0;t.n=n;
    if(n){t.size=new Uint32Array(n);const fixed=u(sz.s+4);for(let i=0;i<n;i++)t.size[i]=fixed||u(sz.s+12+i*4);
      t.dts=new Float64Array(n);const ts=box('stts');let i=0,x=0;for(let e=0,c=u(ts.s+4);e<c;e++){const k2=u(ts.s+8+e*8),dd=u(ts.s+12+e*8);for(let j=0;j<k2&&i<n;j++){t.dts[i++]=x;x+=dd}t.step=dd}
      t.cts=new Int32Array(n);const ct=box('ctts');if(ct){i=0;for(let e=0,c=u(ct.s+4);e<c;e++){const k2=u(ct.s+8+e*8),o=d.getInt32(ct.s+12+e*8);for(let j=0;j<k2&&i<n;j++)t.cts[i++]=o}}
      const ss=box('stss');t.key=new Uint8Array(n);if(ss)for(let e=0,c=u(ss.s+4);e<c;e++)t.key[u(ss.s+8+e*4)-1]=1;else t.key.fill(1);
      t.off=new Float64Array(n);const co=box('stco'),c6=box('co64'),cc=co||c6,nc=u(cc.s+4),sc=box('stsc'),ns=u(sc.s+4);i=0;for(let e=0;e<ns;e++){const from=u(sc.s+8+e*12),per=u(sc.s+12+e*12),to=e+1<ns?u(sc.s+20+e*12):nc+1;for(let c=from;c<to&&i<n;c++){let o=co?u(co.s+4+c*4):u(c6.s+c*8)*4294967296+u(c6.s+4+c*8);for(let j=0;j<per&&i<n;j++){t.off[i]=o;o+=t.size[i++]}}}}
    out[t.type]=t}
  if(frags.length){const got={vide:[],soun:[]};for(const [o,n] of frags)for(const [id,list] of readFrag(await readAt(blob,o,n),init)){const t=init.get(id);if(out[t.type]===t)for(const s of list)got[t.type].push([s.abs?s.at:o+s.at,s.size,s.dts,s.pts-s.dts,s.key,s.dur])}
    for(const k of ['vide','soun']){const t=out[k],g=got[k];if(!t||!g.length)continue;t.n=g.length;t.off=Float64Array.from(g,x=>x[0]);t.size=Uint32Array.from(g,x=>x[1]);t.dts=Float64Array.from(g,x=>x[2]);t.cts=Int32Array.from(g,x=>x[3]);t.key=Uint8Array.from(g,x=>x[4]?1:0);t.step=g[g.length-1][5]}}
  if(!out.vide?.n)throw new CutError('No picture could be read from this video.');return out}

/* Plans a cut from a to b seconds. Returns the new file's pieces as places in the old one. */
function planCut(m,a,b){
  const v=m.vide,s=m.soun?.n?m.soun:null,at=(t,i)=>(t.dts[i]+t.cts[i]+t.shift)/t.scale,due=(t,i)=>(t.dts[i]+t.shift)/t.scale;
  let i0=0;for(let i=0;i<v.n;i++)if(v.key[i]){if(at(v,i)>a+.02)break;i0=i}let i1=i0+1;while(i1<v.n&&due(v,i1)<b)i1++;
  const t0=at(v,i0),out=new Mp4(),vt=out.track({type:'vide',scale:v.scale,stsd:v.stsd,w:v.w,h:v.h,mat:v.mat});let j0=0,j1=0,st=null;if(s){while(j0<s.n&&at(s,j0)<t0-.03)j0++;j1=j0;while(j1<s.n&&at(s,j1)<b)j1++;if(j1>j0)st=out.track({type:'soun',scale:s.scale,stsd:s.stsd,w:0,h:0})}
  const spots=[],put=(t,src,from,to)=>{if(to<=from)return;const list=[];for(let i=from;i<to;i++){const dts=Math.round(src.dts[i]+src.shift-t0*src.scale);list.push({size:src.size[i],dts,pts:dts+src.cts[i],key:!!src.key[i],dur:i+1<src.n?src.dts[i+1]-src.dts[i]:src.step});const l=spots[spots.length-1];if(l&&l[0]+l[1]===src.off[i])l[1]+=src.size[i];else spots.push([src.off[i],src.size[i]])}out.add(t,list)};
  let i=i0,j=j0;for(let t=t0+1;i<i1||st&&j<j1;t++){let e=i;while(e<i1&&due(v,e)<t)e++;put(vt,v,i,e);i=e;if(st){e=j;while(e<j1&&at(s,e)<t)e++;put(st,s,j,e);j=e}}
  return {head:out.head(m.qt?'qt  ':'isom'),spots,tail:out.moov(),skip:Math.max(0,a-t0),size:out.at,type:m.qt?'video/quicktime':'video/mp4'}}
/* Copies the pieces across a few megabytes at a time. Neighbouring pieces are read in one go: phones are slow at thousands of tiny reads. */
async function runCut(blob,plan,save,tell){await save(plan.head);const all=plan.spots.reduce((n,x)=>n+x[1],0);let done=0;
  for(let i=0;i<plan.spots.length;){const batch=[];let n=0;while(i<plan.spots.length&&(!n||n+plan.spots[i][1]<=PART)){batch.push([...plan.spots[i],n]);n+=plan.spots[i++][1]}
    const out=new Uint8Array(n);batch.sort((x,y)=>x[0]-y[0]);for(let j=0;j<batch.length;){const from=batch[j][0];let k=j,end=from;while(k<batch.length&&batch[k][0]-end<262144&&(k===j||batch[k][0]+batch[k][1]-from<=PART*2)){end=Math.max(end,batch[k][0]+batch[k][1]);k++}
      const u=await readAt(blob,from,end-from);if(u.length<end-from)throw new CutError('This video’s file is incomplete.');for(;j<k;j++)out.set(u.subarray(batch[j][0]-from,batch[j][0]-from+batch[j][1]),batch[j][2])}
    await save(out);done+=n;tell?.(done/all)}await save(plan.tail)}

/* ---------- storage: a highlights video is one record, its parts live under its own id ---------- */
const clipKey=(id,c,n)=>id+'#c'+c+'-'+String(n).padStart(6,'0'),clipRange=(id,c)=>IDBKeyRange.bound(id+'#c'+c+'-',id+'#c'+c+'-~');
async function clipBlob(id,c){const keys=await db(['vparts'],'readonly',t=>t.objectStore('vparts').getAllKeys(clipRange(id,c.cid))),parts=[];for(const k of keys)parts.push((await db(['vparts'],'readonly',t=>t.objectStore('vparts').get(k))).data);return new Blob(parts,{type:c.type})}
const dropClip=(id,cid)=>db(['vparts'],'readwrite',t=>t.objectStore('vparts').delete(clipRange(id,cid)));
const sumUp=r=>{r.dur=r.reel.reduce((n,c)=>n+c.len,0);r.size=r.got=r.reel.reduce((n,c)=>n+c.size,0);return r};
const recOf=async id=>pv?.id===id?pv:jobs.get(id)?.v||await vget(id);
/* Subtitle lines inside the part, moved to its own clock */
function cutSubs(vtt,a,b,skip){const S=x=>x.split(':').reduce((n,y)=>n*60+parseFloat(y),0),F=s=>{const m=Math.floor(s/60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+':'+(s%60).toFixed(3).padStart(6,'0')},out=['WEBVTT'];
  for(const block of vtt.replace(/\r/g,'').split(/\n{2,}/)){const m=/((?:\d+:)?\d\d:\d\d\.\d+)\s*-->\s*((?:\d+:)?\d\d:\d\d\.\d+)[^\n]*\n([\s\S]+)/.exec(block);if(!m)continue;const x=S(m[1]),y=S(m[2]);if(y<=a||x>=b)continue;out.push(F(Math.max(x,a)-a+skip)+' --> '+F(Math.min(y,b)-a+skip)+'\n'+m[3].trim())}return out.length>1?out.join('\n\n'):''}

/* ---------- marking while watching ---------- */
const spanOf=m=>clock(m.a)+' to '+clock(m.b)+' · '+clock(m.b-m.a);
function drawMark(){if(!pv)return;const on=!pv.reel;$('clipacts').hidden=!on;if(!on)return;const n=pv.marks?.length||0,a=pv.markAt;$('mark').textContent=a==null?'Mark start':'Mark end · '+clock(Math.max(0,V.currentTime-a));$('mark').classList.toggle('on',a!=null);$('marks').hidden=!n;$('marks').textContent=n===1?'1 part':n+' parts';$('cliptip').hidden=!!prefs.clipTip||a!=null||n>0}
$('mark').onclick=()=>{if(!pv)return;const t=V.currentTime;
  if(pv.markAt==null){pv.markAt=t;toast('Start marked at '+clock(t)+'. Tap again where the part ends.')}
  else if(t-pv.markAt<1){pv.markAt=t;toast('The start is now '+clock(t)+'.')}
  else{const m={a:pv.markAt,b:t};(pv.marks||=[]).push(m);pv.markAt=null;if(!prefs.clipTip){prefs.clipTip=true;applyPrefs()}toast('Part '+pv.marks.length+' marked, '+clock(m.b-m.a)+' long.')}
  vput(pv);drawMark()};
$('marks').onclick=()=>{V.pause();partsSheet(pv.id)};
let stopAt=null;
async function partsSheet(id){
  const v=await recOf(id);if(!v)return;const list=el('div',null,'stores'),go=el('button','Save to highlights','main'),marks=v.marks||=[];
  const draw=()=>{if(!marks.length){$('dlg').close();drawMark();return}list.replaceChildren(...marks.map((m,i)=>{const row=el('div',null,'store'),t=el('button',null,'partname'),play=el('button','Play','del'),x=el('button','✕','del');t.append(el('b',m.name||'Part '+(i+1)),el('span',spanOf(m),'sub'));t.onclick=()=>trimSheet(id,i);t.setAttribute('aria-label','Adjust part '+(i+1));
    play.onclick=async()=>{$('dlg').close();if(pv?.id!==id)await playVideo(id);const go2=()=>{V.currentTime=m.a;stopAt=m.b;V.play().catch(()=>{})};V.readyState?go2():V.addEventListener('loadeddata',go2,{once:true})};x.setAttribute('aria-label','Remove part '+(i+1));x.onclick=()=>{marks.splice(i,1);vput(v);drawMark();draw()};row.append(t,play,x);return row}))};
  go.style.marginTop='18px';go.onclick=()=>whereSheet(id);sheet('Marked parts',el('p','Tap a part to adjust or name it.','hint'),list,go);draw()}
async function trimSheet(id,i){
  const v=await recOf(id),m=v.marks[i],look=el('video'),url=URL.createObjectURL(await vblob(v)),name=el('input'),lab=el('label','Name','hint'),len=el('p','','hint'),ok=el('button','Back to parts','main'),max=v.dur||1e9;
  look.muted=look.playsInline=true;look.preload='auto';look.className='trimlook';look.src=url;$('dlg').addEventListener('close',()=>{look.removeAttribute('src');look.load();URL.revokeObjectURL(url)},{once:true});
  const side=(k,title)=>{const d=el('div',null,'trim'),now=el('b'),b=s=>{const x=el('button',(s>0?'+':'−')+Math.abs(s)+' s','ghost');x.onclick=()=>{const t=Math.min(max,Math.max(0,m[k]+s));if(k==='a'?m.b-t<1:t-m.a<1)return toast('A part must be at least 1 second long.');m[k]=t;vput(v);draw(k)};return x};d.append(el('span',title,'sub'),now,el('div',null,'nudges'));d.lastChild.append(b(-5),b(-1),b(1),b(5));d.now=now;return d},A=side('a','Starts at'),B=side('b','Ends at');
  const draw=k=>{A.now.textContent=clock(m.a);B.now.textContent=clock(m.b);len.textContent=clock(m.b-m.a)+' long';if(k)look.currentTime=m[k]};look.onloadedmetadata=()=>look.currentTime=m.a;
  name.className='field';name.type='text';name.maxLength=80;name.value=m.name||'';name.placeholder='Part '+(i+1);lab.append(name);len.className='hint partlen';name.oninput=()=>{m.name=name.value.trim();vput(v)};ok.onclick=()=>partsSheet(id);sheet('Adjust part',look,A,B,len,lab,ok);draw()}

/* ---------- saving parts ---------- */
async function whereSheet(id){
  const v=await recOf(id),reels=(await allVideos()).filter(x=>x.reel).sort((a,b)=>b.opened-a.opened),f=el('form'),n=el('input'),l=el('label','Name','hint'),ok=el('button','Create','main');n.className='field';n.type='text';n.maxLength=120;n.value='Highlights'+(reels.length?' '+(reels.length+1):'');l.append(n);f.append(l,ok);
  f.onsubmit=e=>{e.preventDefault();cutSheet(id,null,n.value.trim()||'Highlights')};
  sheet('Save '+(v.marks.length===1?'1 part':v.marks.length+' parts'),...(reels.length?[el('h3','Add to'),...reels.map(r=>{const b=el('button',r.title+' · '+r.reel.length+(r.reel.length===1?' part':' parts'),'item');b.onclick=()=>cutSheet(id,r.id);return b}),el('h3','Or start a new one')]:[]),f)}
async function cutSheet(id,to,title){
  const v=await recOf(id),marks=[...v.marks],box=el('div'),note=el('p','Reading the video…','hint'),bar=el('div',null,'bar'),fill=el('i');note.setAttribute('role','status');fill.style.width='0';bar.append(fill);box.append(bar,note);sheet('Saving parts',box);
  const now=Date.now(),r=to?await vget(to):{id:'v'+now+'-reel',title,by:'',type:'video/mp4',reel:[],subs:[],pos:0,state:'done',opened:now,added:now},made=[];
  try{const blob=await vblob(v);if(!blob.size)throw new CutError('This video’s file is missing.');const m=await readMovie(blob),plans=marks.map(k=>planCut(m,k.a,k.b)),room=await roomLeft(),need=plans.reduce((n,p)=>n+p.size,0);if(room!=null&&need>room*.97)throw new CutError('Not enough space: this needs '+sizeOf(need)+'.');
    for(const [i,p] of plans.entries()){note.textContent='Saving part '+(i+1)+' of '+plans.length+'…';const k=marks[i],c={cid:Math.random().toString(36).slice(2,8).padEnd(6,'0'),title:k.name||v.title,from:v.title,a:k.a,len:k.b-k.a,skip:p.skip,type:p.type,size:0,subs:[]};made.push(c);let n=0;
      await runCut(blob,p,async u=>{c.size+=u.length;await db(['vparts'],'readwrite',t=>t.objectStore('vparts').put({id:clipKey(r.id,c.cid,n++),data:new Blob([u])}))},f=>fill.style.width=(i+f)/plans.length*100+'%');
      for(const s of v.subs||[]){const x=cutSubs(s.vtt,k.a,k.b,p.skip);if(x)c.subs.push({label:s.label,vtt:x})}
      /* Only trust a part that really opens, because the original may be deleted next. */
      const seen=await still(await clipBlob(r.id,c));if(seen.bad||!(seen.dur>c.len*.7))throw new CutError('This phone could not open the cut part, so nothing was changed.');r.poster||=seen.img||v.poster||''}
    r.reel.push(...made);r.seen=false;r.opened=Date.now();await vput(sumUp(r));const live=await recOf(id);live.marks=(live.marks||[]).filter(x=>!marks.includes(x)&&!marks.some(y=>y.a===x.a&&y.b===x.b));await vput(live);drawMark()}
  catch(e){for(const c of made)await dropClip(r.id,c.cid).catch(()=>{});if(!box.isConnected)return toast(e instanceof CutError||e instanceof StreamError?e.message:'The parts could not be saved.');box.replaceChildren(el('p',e instanceof CutError||e instanceof StreamError?e.message:e.name==='QuotaExceededError'?'Not enough space on this phone.':'The parts could not be saved. Your video and marks are unchanged.'));$('dt').textContent='Not saved';return}
  showLibrary();if(!box.isConnected)return toast('Parts saved to “'+r.title+'”.');
  const size=made.reduce((n,c)=>n+c.size,0),del=el('button','Delete the original ('+sizeOf(v.got||v.size)+')','main'),keepIt=el('button','Keep it','ghost'),see=el('button','Watch highlights','item'),acts=el('div',null,'acts');
  del.onclick=async()=>{del.disabled=true;if(pv?.id===id)await closePlayer();await dropVideo(id);$('dlg').close();await showLibrary();toast('Original deleted. Your parts are safe.')};keepIt.onclick=()=>$('dlg').close();see.onclick=async()=>{if(pv)await closePlayer();playVideo(r.id)};
  acts.append(del,keepIt);$('dt').textContent='Parts saved';box.replaceChildren(el('p',(made.length===1?'1 part':made.length+' parts')+' saved to “'+r.title+'” ('+sizeOf(size)+'). They no longer need the original video.'),acts,see)}

/* ---------- editing a highlights video ---------- */
async function reelSheet(id){
  const r=await vget(id);if(!r?.reel)return;const list=el('div',null,'stores');
  const keep=async()=>{r.pos=0;r.seen=false;await vput(sumUp(r));showLibrary()};
  const draw=()=>list.replaceChildren(...r.reel.map((c,i)=>{const row=el('div',null,'store'),t=el('button',null,'partname'),up=el('button','↑','del'),dn=el('button','↓','del'),x=el('button','✕','del');t.append(el('b',(i+1)+'. '+c.title),el('span',clock(c.len)+' · '+c.from,'sub'));
    t.onclick=()=>{const f=el('form'),n=el('input'),l=el('label','Name','hint'),ok=el('button','Save','main');n.className='field';n.type='text';n.maxLength=120;n.value=c.title;l.append(n);f.append(l,ok);f.onsubmit=async e=>{e.preventDefault();c.title=n.value.trim()||c.title;await vput(r);reelSheet(id)};sheet('Rename part',f)};
    up.disabled=!i;dn.disabled=i===r.reel.length-1;up.setAttribute('aria-label','Move up');dn.setAttribute('aria-label','Move down');x.setAttribute('aria-label','Delete part '+(i+1));const move=async d=>{r.reel.splice(i+d,0,...r.reel.splice(i,1));await keep();draw()};up.onclick=()=>move(-1);dn.onclick=()=>move(1);let sure=false;
    x.onclick=async()=>{if(!sure){sure=true;x.textContent='Sure?';x.classList.add('armed');setTimeout(()=>{sure=false;x.textContent='✕';x.classList.remove('armed')},4000);return}r.reel.splice(i,1);await dropClip(id,c.cid);if(!r.reel.length){await dropVideo(id);$('dlg').close();showLibrary();return}await keep();draw()};row.append(t,up,dn,x);return row}));
  sheet('Parts',el('p','Tap a part to rename it. Deleting a part is permanent.','hint'),list);draw()}

/* ---------- playing parts back to back ---------- */
/* "moving" is true from leaving one part until the next one has reached its mark; late events from the old part are ignored. */
let part=0,partAt=0,moving=false;
const before=i=>pv.reel.slice(0,i).reduce((n,c)=>n+c.len,0),inPart=()=>Math.min(pv.reel[part].len,Math.max(0,V.currentTime-pv.reel[part].skip)),reelTime=()=>V.readyState&&!moving?before(part)+inPart():before(part)+partAt;
async function loadPart(i,at=0){const r=pv,c=r.reel[i];part=i;partAt=at;moving=true;drawReel();const b=await clipBlob(r.id,c);if(pv!==r||part!==i)return;if(!b.size){$('vnote').textContent='This part is missing.';return}setSource(b,c.subs||[],r)}
function nextPart(){if(!pv?.reel||moving)return;if(part+1<pv.reel.length)loadPart(part+1);else{V.pause();pv.pos=pv.dur;pv.seen=true;vput(pv)}}
function seekReel(t){t=Math.min(pv.dur-.2,Math.max(0,t));let i=0;while(i<pv.reel.length-1&&t>=pv.reel[i].len){t-=pv.reel[i].len;i++}if(i===part&&V.readyState&&!moving){V.currentTime=pv.reel[i].skip+t;drawReel()}else loadPart(i,t)}
function drawReel(){const on=!!pv?.reel;$('reelbar').hidden=!on;if(!on)return;const c=pv.reel[part],box=$('segs');if(box.childElementCount!==pv.reel.length||box._id!==pv.id){box._id=pv.id;box.replaceChildren(...pv.reel.map((x,i)=>{const b=el('button'),f=el('i');b.style.flexGrow=Math.max(1,x.len);b.setAttribute('aria-label','Part '+(i+1)+': '+x.title);b.append(f);b.onclick=()=>loadPart(i);return b}))}
  [...box.children].forEach((b,i)=>b.firstChild.style.width=(i<part?100:i>part?0:V.readyState&&!moving?inPart()/c.len*100:partAt/c.len*100)+'%');$('segname').textContent=(part+1)+' of '+pv.reel.length+' · '+c.title}
$('segprev').onclick=()=>!moving&&inPart()>3||!part?loadPart(part):loadPart(part-1);$('segnext').onclick=()=>part+1<pv.reel.length&&loadPart(part+1);
