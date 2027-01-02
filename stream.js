/* Carry-On streams: turns an unprotected HLS stream (.m3u8, many short pieces) into one ordinary MP4 on the phone.
   Nothing is re-encoded. Encrypted or copy-protected streams are refused, never unlocked. */
class StreamError extends Error{}
const attrs=s=>{const o={};for(const m of s.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g))o[m[1]]=m[2].replace(/^"|"$/g,'');return o};
function parseM3u8(text,base){
  if(!/^\s*#EXTM3U/.test(text))throw new StreamError('That stream could not be read.');
  const abs=u=>new URL(u,base).href,lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean),out={variants:[],audio:{},segs:[],live:!/#EXT-X-ENDLIST/.test(text)&&!/PLAYLIST-TYPE:VOD/.test(text),locked:false,dur:0};let inf=null,dur=0,group=0,map=null,range=null,lastEnd=0;
  const br=(s,prev)=>{const [n,o]=s.split('@').map(Number);return [o??prev,n]};
  for(const l of lines){let m;
    if(l.startsWith('#EXT-X-STREAM-INF:'))inf=attrs(l);
    else if(l.startsWith('#EXT-X-MEDIA:')){const a=attrs(l);if(a.TYPE==='AUDIO'&&a.URI){const g=out.audio[a['GROUP-ID']]||=[];g.push({url:abs(a.URI),def:a.DEFAULT==='YES'})}}
    else if(/^#EXT-X-(SESSION-)?KEY:/.test(l)){if(attrs(l).METHOD!=='NONE')out.locked=true}
    else if(l.startsWith('#EXT-X-MAP:')){const a=attrs(l);map={url:abs(a.URI),range:a.BYTERANGE?br(a.BYTERANGE,0):null}}
    else if(l==='#EXT-X-DISCONTINUITY')group++;
    else if(m=/^#EXTINF:([\d.]+)/.exec(l))dur=+m[1];
    else if(l.startsWith('#EXT-X-BYTERANGE:')){range=br(l.slice(17),lastEnd);lastEnd=range[0]+range[1]}
    else if(l[0]!=='#'){if(inf){out.variants.push({url:abs(l),bw:+(inf['AVERAGE-BANDWIDTH']||inf.BANDWIDTH)||0,height:+(inf.RESOLUTION||'').split('x')[1]||0,codecs:inf.CODECS||'',audio:inf.AUDIO});inf=null}
      else{out.segs.push({url:abs(l),dur,group,map,range});out.dur+=dur;range=null}}}
  return out}
const getText=async(u,signal)=>{const r=await fetch(u,{signal:signal||AbortSignal.timeout?.(20000)});if(!r.ok)throw Error('refused');return {text:await r.text(),url:r.url||u}};
/* What is on offer: one option per picture size. */
async function streamInfo(url){
  const g=await getText(url),m=parseM3u8(g.text,g.url);let first=m;if(m.locked)throw new StreamError('This video is copy-protected, so it cannot be saved.');
  const vs=m.variants.filter(v=>!v.codecs||/avc|hvc|hev|mp4v/i.test(v.codecs)),seen=new Set();if(vs.length){const s=await getText(vs[0].url);first=parseM3u8(s.text,s.url)}
  if(first.locked)throw new StreamError('This video is copy-protected, so it cannot be saved.');if(first.live)throw new StreamError('This is a live broadcast, which cannot be saved.');if(!first.segs.length)throw new StreamError('That stream is empty.');
  const opt=(u,bw,h,a)=>({url:u,height:h,size:Math.round(bw/8*first.dur),about:true,type:'video/mp4',hls:true,sound:a||''});
  return {dur:first.dur,options:vs.length?vs.sort((a,b)=>b.bw-a.bw).filter(v=>!seen.has(v.height||v.bw)&&seen.add(v.height||v.bw)).map(v=>{const a=m.audio[v.audio];return opt(v.url,v.bw,v.height,(a?.find(x=>x.def)||a?.[0])?.url)}):[opt(g.url,0,0)]}}

/* ---------- small writers ---------- */
const cat=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
const u32=(...n)=>{const d=new DataView(new ArrayBuffer(n.length*4));n.forEach((x,i)=>d.setUint32(i*4,x>>>0));return new Uint8Array(d.buffer)},u16=(...n)=>{const d=new DataView(new ArrayBuffer(n.length*2));n.forEach((x,i)=>d.setUint16(i*2,x&65535));return new Uint8Array(d.buffer)},u64=n=>u32(Math.floor(n/4294967296),n%4294967296),chars=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const atom=(t,...b)=>{const c=cat(...b);return cat(u32(c.length+8),chars(t),c)};
const table=list=>{const d=new DataView(new ArrayBuffer(list.length*4));list.forEach((x,i)=>d.setUint32(i*4,x>>>0));return new Uint8Array(d.buffer)};

/* ---------- MPEG-TS pieces ---------- */
function spsSize(s){const b=[];for(let i=1;i<s.length;i++)if(!(i>2&&s[i]===3&&s[i-1]===0&&s[i-2]===0))b.push(s[i]);let p=0;const bit=()=>{const r=b[p>>3]>>(7-(p&7))&1;p++;return r},bits=n=>{let r=0;while(n--)r=r*2+bit();return r},ue=()=>{let z=0;while(!bit()&&z<32)z++;return 2**z-1+bits(z)},se=()=>{const k=ue();return k&1?(k+1)/2:-k/2};
  const prof=bits(8);bits(16);ue();let ch=1;if([100,110,122,244,44,83,86,118,128].includes(prof)){ch=ue();if(ch===3)bit();ue();ue();bit();if(bit())for(let i=0;i<(ch===3?12:8);i++)if(bit()){let last=8,next=8;for(let j=0;j<(i<6?16:64);j++){if(next)next=(last+se()+256)%256;last=next||last}}}
  ue();const poc=ue();if(poc===0)ue();else if(poc===1){bit();se();se();const n=ue();for(let i=0;i<n;i++)se()}ue();bit();const w=(ue()+1)*16,hm=ue()+1,frame=bit();if(!frame)bit();bit();let c=[0,0,0,0];if(bit())c=[ue(),ue(),ue(),ue()];const cx=ch===1||ch===2?2:1,cy=(ch===1?2:1)*(2-frame);return [w-(c[0]+c[1])*cx,hm*16*(2-frame)-(c[2]+c[3])*cy]}
/* A long file is read in chunks that cut through pictures, so keep.run carries the unfinished ones to the next chunk. */
function demuxTs(u,keep){
  let o=0;while(o<u.length-376&&!(u[o]===0x47&&u[o+188]===0x47&&u[o+376]===0x47))o++;if(u[o]!==0x47)throw new StreamError('This stream uses a format the app cannot save.');
  const run=keep.run,pes=run?.pes||{},vid=[],aud=[];let left=run?.left||null;const time=(p,i)=>(p[i]>>1&7)*1073741824+(p[i+1]<<22)+((p[i+2]>>1)<<15)+(p[i+3]<<7)+(p[i+4]>>1);
  const flush=k=>{const list=pes[k];if(!list)return;pes[k]=null;const p=cat(...list);if(p[0]||p[1]||p[2]!==1)return;const f=p[7]>>6,pts=f&2?time(p,9):null,dts=f===3?time(p,14):pts,d=p.subarray(9+p[8]);if(k==='v')video(d,pts,dts);else audio(d,pts)};
  const video=(d,pts,dts)=>{const at=[];for(let i=0;i+3<d.length;i++)if(d[i]===0&&d[i+1]===0&&d[i+2]===1){at.push(i+3);i+=2}const out=[];let key=false,pic=false;
    at.forEach((s,i)=>{let e=i+1<at.length?at[i+1]-3:d.length;while(e>s&&d[e-1]===0)e--;if(e<=s)return;const n=d.subarray(s,e),t=n[0]&31;if(t===7)keep.sps||=n.slice(),vid.sps||=n.slice();else if(t===8)keep.pps||=n.slice();else if(t!==9&&t!==12){if(t===5)key=true;if(t>=1&&t<=5)pic=true;out.push(u32(n.length),n)}});
    if(pic&&pts!=null)vid.push({data:cat(...out),pts,dts,key});else if(out.length&&vid.length)vid[vid.length-1].data=cat(vid[vid.length-1].data,...out)};
  const audio=(d,pts)=>{const R=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];if(left)d=cat(left.d,d);let i=0,t=left?left.t:pts;left=null;
    while(i+7<=d.length){if(d[i]!==255||(d[i+1]&0xf6)!==0xf0){i++;continue}const len=(d[i+3]&3)<<11|d[i+4]<<3|d[i+5]>>5,h=d[i+1]&1?7:9;if(len<h){i++;continue}if(i+len>d.length){left={d:d.slice(i),t};return}
      const fi=d[i+2]>>2&15,ch=(d[i+2]&1)<<2|d[i+3]>>6;keep.aac||={type:(d[i+2]>>6)+1,fi,rate:R[fi],ch};aud.push({data:d.slice(i+h,i+len),pts:t});t+=1024*90000/keep.aac.rate;i+=len}};
  for(;o+188<=u.length;o+=188){if(u[o]!==0x47)continue;const start=u[o+1]&64,pid=(u[o+1]&31)<<8|u[o+2],af=u[o+3]>>4&3;let p=o+4;if(!(af&1))continue;if(af&2)p+=1+u[p];if(u[o+3]&0xc0)throw new StreamError('This video is copy-protected, so it cannot be saved.');if(p>=o+188)continue;
    if(pid===0){if(start)p+=1+u[p];keep.pmt=(u[p+10]&31)<<8|u[p+11]}
    else if(pid===keep.pmt){if(start)p+=1+u[p];const end=p+3+((u[p+1]&15)<<8|u[p+2])-4;let q=p+12+((u[p+10]&15)<<8|u[p+11]);while(q+5<=end&&q+5<=o+188){const t=u[q],id=(u[q+1]&31)<<8|u[q+2];if(t===0x1b&&keep.v==null)keep.v=id;else if(t===0x0f&&keep.a==null)keep.a=id;else if(t===0x24)keep.odd='HEVC';else if((t===3||t===4||t===0x81||t===0x11)&&keep.a==null)keep.oddSound=true;q+=5+((u[q+3]&15)<<8|u[q+4])}}
    else{const k=pid===keep.v?'v':pid===keep.a?'a':0;if(!k)continue;if(start){flush(k);pes[k]=[]}pes[k]?.push(u.subarray(p,o+188))}}
  if(run&&!keep.last){run.pes=pes;run.left=left}else{flush('v');flush('a')}return {vid,aud}}

/* ---------- fragmented MP4 pieces ---------- */
function* atoms(u,a=0,b=u.length){const d=new DataView(u.buffer,u.byteOffset);while(a+8<=b){let n=d.getUint32(a),h=8;const t=String.fromCharCode(...u.subarray(a+4,a+8));if(n===1){n=d.getUint32(a+8)*4294967296+d.getUint32(a+12);h=16}if(!n)n=b-a;if(n<h)return;yield {t,s:a+h,e:Math.min(b,a+n),o:a};a+=n}}
const inside=(u,box,...path)=>{let r=box;for(const t of path){r=[...atoms(u,r.s,r.e)].find(x=>x.t===t);if(!r)return null}return r};
function readInit(u){const d=new DataView(u.buffer,u.byteOffset),root={s:0,e:u.length},moov=inside(u,root,'moov'),out=new Map();if(!moov)throw new StreamError('This stream uses a format the app cannot save.');
  for(const k of atoms(u,moov.s,moov.e))if(k.t==='trak'){const th=inside(u,k,'tkhd'),mh=inside(u,k,'mdia','mdhd'),hd=inside(u,k,'mdia','hdlr'),sd=inside(u,k,'mdia','minf','stbl','stsd'),v=u[th.s],id=d.getUint32(th.s+(v?20:12)),type=String.fromCharCode(...u.subarray(hd.s+8,hd.s+12)),code=String.fromCharCode(...u.subarray(sd.s+12,sd.s+16));if(/^enc/.test(code))throw new StreamError('This video is copy-protected, so it cannot be saved.');
    if(type==='vide'||type==='soun')out.set(id,{id,type,scale:d.getUint32(mh.s+(u[mh.s]?20:12)),stsd:u.slice(sd.o,sd.e),w:d.getUint32(th.e-8)>>>16,h:d.getUint32(th.e-4)>>>16,dd:0,ds:0,df:0})}
    else if(k.t==='mvex')for(const x of atoms(u,k.s,k.e))if(x.t==='trex')out.trex=[...(out.trex||[]),[d.getUint32(x.s+4),d.getUint32(x.s+12),d.getUint32(x.s+16),d.getUint32(x.s+20)]];
  for(const [id,dd,ds,df] of out.trex||[])if(out.has(id))Object.assign(out.get(id),{dd,ds,df});return out}
function readFrag(u,init){const d=new DataView(u.buffer,u.byteOffset),got=new Map();for(const m of atoms(u))if(m.t==='moof')for(const f of atoms(u,m.s,m.e))if(f.t==='traf'){
  const h=inside(u,f,'tfhd'),fl=d.getUint32(h.s)&0xffffff,id=d.getUint32(h.s+4),tk=init.get(id);if(!tk)continue;let p=h.s+8,base=m.o,{dd,ds,df}=tk;if(fl&1){base=d.getUint32(p)*4294967296+d.getUint32(p+4);p+=8}if(fl&2)p+=4;if(fl&8){dd=d.getUint32(p);p+=4}if(fl&16){ds=d.getUint32(p);p+=4}if(fl&32)df=d.getUint32(p);
  const td=inside(u,f,'tfdt');let t=td?(u[td.s]?d.getUint32(td.s+4)*4294967296+d.getUint32(td.s+8):d.getUint32(td.s+4)):0,at=base;const list=got.get(id)||[];got.set(id,list);
  for(const r of atoms(u,f.s,f.e))if(r.t==='trun'){const rf=d.getUint32(r.s)&0xffffff,ver=u[r.s],n=d.getUint32(r.s+4);let q=r.s+8,first=null;if(rf&1){at=base+d.getInt32(q);q+=4}if(rf&4){first=d.getUint32(q);q+=4}
    for(let i=0;i<n;i++){let dur=dd,size=ds,flag=i===0&&first!=null?first:df,c=0;if(rf&0x100){dur=d.getUint32(q);q+=4}if(rf&0x200){size=d.getUint32(q);q+=4}if(rf&0x400){flag=d.getUint32(q);q+=4}if(rf&0x800){c=ver?d.getInt32(q):d.getUint32(q);q+=4}list.push({data:u.subarray(at,at+size),at,size,abs:!!(fl&1),dts:t,pts:t+c,dur,key:!(flag&0x10000)});at+=size;t+=dur}}}
  return got}

/* ---------- one ordinary MP4 out ---------- */
class Mp4{
  constructor(){this.tracks=[];this.at=40}
  track(o){const t={...o,dts:[],off:[],size:[],key:[],chunks:[],per:[],last:0};this.tracks.push(t);return t}
  /* Adds samples and returns the bytes to store. Times are in the track's own units. */
  add(t,list){if(!list.length)return [];t.chunks.push(this.at);t.per.push(list.length);for(const s of list){const z=s.data?s.data.length:s.size;t.dts.push(s.dts);t.off.push(s.pts-s.dts);t.size.push(z);if(s.key)t.key.push(t.dts.length);this.at+=z;t.last=s.dur||t.last}return list.map(s=>s.data)}
  head(brand='isom'){return cat(u32(24),chars('ftyp'+brand),u32(512),chars(brand+'mp41'),u32(1),chars('mdat'),u64(this.at-24))}
  moov(){const S=1000,tr=this.tracks.filter(t=>t.dts.length),start=Math.min(...tr.map(t=>(t.dts[0]+t.off[0])/t.scale)),boxes=[];let total=0;
    tr.forEach((t,i)=>{const n=t.dts.length,du=t.dts.map((x,k)=>k+1<n?Math.max(1,Math.round(t.dts[k+1]-x)):Math.max(1,Math.round(t.last||(n>1?x-t.dts[k-1]:1)))),low=Math.min(0,t.off.reduce((a,b)=>Math.min(a,b),0)),sum=du.reduce((a,b)=>a+b,0),wait=Math.round(((t.dts[0]+t.off[0])/t.scale-start)*S),play=Math.round(sum/t.scale*S);total=Math.max(total,wait+play);
      const run=a=>{const o=[];for(const x of a){if(o.length&&o[o.length-1]===x)o[o.length-2]++;else o.push(1,x)}return o},stts=run(du),ctts=run(t.off.map(x=>Math.round(x-low))),vid=t.type==='vide',first=Math.round(t.off[0]-low);
      const stsc=[];t.per.forEach((x,k)=>{if(!k||x!==t.per[k-1])stsc.push(k+1,x,1)});
      const stbl=atom('stbl',t.stsd,atom('stts',u32(0,stts.length/2),table(stts)),...(ctts.length>2||ctts[1]?[atom('ctts',u32(0,ctts.length/2),table(ctts))]:[]),...(vid&&t.key.length<n?[atom('stss',u32(0,t.key.length),table(t.key))]:[]),atom('stsc',u32(0,stsc.length/3),table(stsc)),atom('stsz',u32(0,0,n),table(t.size)),atom('co64',u32(0,t.chunks.length),table(t.chunks.flatMap(x=>[Math.floor(x/4294967296),x%4294967296]))));
      const mat=u32(65536,0,0,0,65536,0,0,0,0x40000000);
      boxes.push(atom('trak',atom('tkhd',u32(7,0,0,i+1,0,wait+play,0,0),u16(0,0,vid?0:256,0),t.mat||mat,u32(vid?t.w*65536:0,vid?t.h*65536:0)),atom('edts',atom('elst',u32(0,wait>0?2:1),...(wait>0?[u32(wait,0xffffffff,65536)]:[]),u32(play,first,65536))),
        atom('mdia',atom('mdhd',u32(0x01000000,0,0,0,0,t.scale),u64(sum),u16(0x55c4,0)),atom('hdlr',u32(0,0),chars(t.type),u32(0,0,0),chars('Carry-On\0')),atom('minf',vid?atom('vmhd',u32(1,0,0)):atom('smhd',u32(0,0)),atom('dinf',atom('dref',u32(0,1),atom('url ',u32(1)))),stbl))))});
    return atom('moov',atom('mvhd',u32(0,0,0,S,total,65536),u16(256,0),u32(0,0),u32(65536,0,0,0,65536,0,0,0,0x40000000),u32(0,0,0,0,0,0),u32(tr.length+1)),...boxes)}}
const avcStsd=(sps,pps,[w,h])=>atom('stsd',u32(0,1),atom('avc1',u32(0),u16(0,1),u32(0,0,0,0),u16(w,h),u32(0x480000,0x480000,0),u16(1),new Uint8Array(32),u16(24,65535),atom('avcC',Uint8Array.of(1,sps[1],sps[2],sps[3],255,225),u16(sps.length),sps,Uint8Array.of(1),u16(pps.length),pps)));
const aacStsd=a=>{const c=u16(a.type<<11|a.fi<<7|a.ch<<3),ds=cat(Uint8Array.of(5,2),c),dc=cat(Uint8Array.of(4,13+ds.length,64,21,0,0,0),u32(0,0),ds),es=cat(Uint8Array.of(3,3+dc.length+3,0,1,0),dc,Uint8Array.of(6,1,2));return atom('stsd',u32(0,1),atom('mp4a',u32(0),u16(0,1),u32(0,0),u16(a.ch||2,16,0,0),u32((a.rate&65535)*65536),atom('esds',u32(0),es)))};

/* ---------- download ---------- */
const until=(ms,signal)=>new Promise(r=>{const t=setTimeout(r,ms);signal?.addEventListener('abort',()=>{clearTimeout(t);r()},{once:true})});
async function piece(s,signal){let why;for(let i=0;i<7;i++){if(signal.aborted)throw Error('stopped');try{const r=await fetch(s.url,{signal,...(s.range?{headers:{Range:'bytes='+s.range[0]+'-'+(s.range[0]+s.range[1]-1)}}:{})});if(!r.ok)throw Error(r.status===404||r.status===403||r.status===410?'refused':'busy');let b=new Uint8Array(await r.arrayBuffer());if(s.range&&r.status===200)b=b.slice(s.range[0],s.range[0]+s.range[1]);return b}catch(e){if(signal.aborted)throw Error('stopped');why=e;if(e.message==='refused'&&i>1)break;await until(Math.min(15000,800*2**i),signal)}}throw why}
/* A saved file that holds raw stream data, whatever its name says. Returns where its packets start, or -1. */
async function tsStart(f){const u=new Uint8Array(await f.slice(0,188*40).arrayBuffer());for(let o=0;o+188*4<u.length;o++)if([0,1,2,3,4].every(k=>u[o+188*k]===0x47))return o;return -1}
function fileStream(f,start){const size=188*20000,segs=[];for(let p=start;p<f.size;p+=size)segs.push({group:0,dur:1,last:p+size>=f.size,read:async()=>new Uint8Array(await f.slice(p,p+size).arrayBuffer())});return {file:{segs}}}
/* save(bytesList) stores the next part; finish(head) stores the opening bytes, whose length is always 40. */
async function saveStream(o,{signal,save,tell}){
  const out=new Mp4(),lists=o.file?[o.file]:[],load=s=>s.read?s.read():piece(s,signal),run={};for(const u of [o.url,o.sound].filter(Boolean)){const g=await getText(u,signal),m=parseM3u8(g.text,g.url);if(m.locked)throw new StreamError('This video is copy-protected, so it cannot be saved.');if(m.live)throw new StreamError('This is a live broadcast, which cannot be saved.');lists.push(m)}
  const all=lists.reduce((n,l)=>n+l.segs.length,0);let done=0,skipped=0,zero=null;
  for(const [li,l] of lists.entries()){
    /* Advert breaks are spliced in as separate groups. The longest group is the real video; pieces that do not match its format are left out. */
    const len={};for(const s of l.segs)len[s.group]=(len[s.group]||0)+s.dur;const main=+Object.keys(len).sort((a,b)=>len[b]-len[a])[0],ref=l.segs.find(s=>s.group===main),inits=new Map(),keep={},only=li?'soun':null,tr={};let shift=null,group=-1,end=0,mark=null;
    const initOf=async s=>{const k=s.map.url+(s.map.range||'');if(!inits.has(k))inits.set(k,readInit(await piece(s.map,signal)));return inits.get(k)};
    if(ref.map){for(const [id,t] of await initOf(ref))if(!only||t.type===only)tr[t.type]??=out.track(t)}
    else{const first=await load(ref),d=demuxTs(first,keep);if(keep.odd&&keep.v==null)throw new StreamError('This stream uses a video format the app cannot save.');if(!li&&!d.vid.length)throw new StreamError('This stream uses a format the app cannot save.');if(!li&&!o.sound&&!keep.aac&&keep.oddSound)throw new StreamError('This stream uses a sound format the app cannot save.');
      if(!li){if(!keep.sps||!keep.pps)throw new StreamError('This stream uses a format the app cannot save.');const wh=spsSize(keep.sps);tr.vide=out.track({type:'vide',scale:90000,w:wh[0],h:wh[1],stsd:avcStsd(keep.sps,keep.pps,wh)});mark=String(keep.sps)}
      if(keep.aac&&(li||!o.sound))tr.soun=out.track({type:'soun',scale:keep.aac.rate,stsd:aacStsd(keep.aac)})}
    const ahead=[];let next=0;const pull=()=>{while(ahead.length<4&&next<l.segs.length){const p=load(l.segs[next++]);p.catch(()=>{});ahead.push(p)}};
    for(const s of l.segs){pull();const u=await ahead.shift();let vs=[],as=[];
      if(s.map){if(s.map.url!==ref.map?.url){skipped++;tell(++done/all);continue}const init=await initOf(s);for(const [id,list] of readFrag(u,init)){const t=init.get(id),sc=t.scale;const x=list.map(z=>({...z,dts:z.dts/sc,pts:z.pts/sc,dur:z.dur/sc}));if(t.type==='vide')vs.push(...x);else as.push(...x)}}
      else{const k=o.file?{...keep,run,last:s.last}:{...keep,v:null,a:null,pmt:null,sps:null,pps:null,aac:null},d=demuxTs(u,k);if(!o.file&&mark&&d.vid.sps&&String(d.vid.sps)!==mark){skipped++;tell(++done/all);continue}vs=d.vid.map(z=>({...z,dts:z.dts/90000,pts:z.pts/90000}));as=k.aac&&keep.aac&&k.aac.rate!==keep.aac.rate?[]:d.aud.map(z=>({data:z.data,dts:z.pts/90000,pts:z.pts/90000,key:true}))}
      if(!tr.vide)vs=[];if(!tr.soun)as=[];const t0=Math.min(vs[0]?.dts??Infinity,as[0]?.dts??Infinity);if(t0===Infinity){tell(++done/all);continue}
      /* Keep one continuous clock across breaks. */
      if(shift==null){if(zero==null)zero=t0;shift=li&&Math.abs(t0-zero)>30?-t0:-zero;group=s.group}else if(s.group!==group||Math.abs(t0+shift-end)>10){shift=end-t0;group=s.group}
      const put=[];for(const [t,x] of [[tr.vide,vs],[tr.soun,as]])if(t&&x.length){const list=[];for(const z of x){let dts=Math.round((z.dts+shift)*t.scale);const pts=Math.round((z.pts+shift)*t.scale);
          if(t.type==='soun'){const want=t.next;if(want!=null&&Math.abs(dts-want)<t.scale*.06)dts=want;if(want!=null&&dts<want)continue;t.step||=1024;t.next=dts+(z.dur?Math.round(z.dur*t.scale):t.step);list.push({data:z.data,dts,pts:dts,key:true,dur:t.next-dts})}
          else{if(t.prev!=null&&dts<=t.prev)dts=t.prev+1;t.prev=dts;list.push({data:z.data,dts,pts:Math.max(pts,z.pts<z.dts?pts:dts),key:z.key,dur:z.dur?Math.round(z.dur*t.scale):0});end=Math.max(end,dts/t.scale+(z.dur||.04))}}
        if(t.type==='soun'&&!tr.vide&&t.next)end=t.next/t.scale;put.push(...out.add(t,list))}
      if(put.length)await save(put);tell(++done/all)}}
  if(!out.tracks.some(t=>t.dts.length))throw new StreamError('That stream is empty.');
  await save([out.moov()]);return {head:out.head(),skipped,size:out.at}}
