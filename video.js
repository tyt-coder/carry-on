/* Carry-On videos: find free films and talks, keep them on the phone, watch offline.
   Loaded after the main script and shares its helpers ($, el, db, sheet, toast…).
   "videos" holds one small record per video. "vparts" holds the file in pieces, so a long film never sits in memory. */
const PART=4*1048576,VKEY=id=>IDBKeyRange.bound(id+'#',id+'#~');
const vput=v=>db(['videos'],'readwrite',t=>t.objectStore('videos').put(v)),vget=id=>db(['videos'],'readonly',t=>t.objectStore('videos').get(id));
const vdel=id=>db(['videos','vparts'],'readwrite',t=>{t.objectStore('videos').delete(id);t.objectStore('vparts').delete(VKEY(id))});
const vclear=id=>db(['vparts'],'readwrite',t=>t.objectStore('vparts').delete(VKEY(id)));
const partKey=(id,n)=>id+'#'+String(n).padStart(6,'0');
const putPart=(id,n,data)=>db(['vparts'],'readwrite',t=>t.objectStore('vparts').put({id:partKey(id,n),data}));
/* Reads one piece per request so nothing large is loaded: each piece is only a pointer to data on the phone. */
async function vblob(v){const keys=await db(['vparts'],'readonly',t=>t.objectStore('vparts').getAllKeys(VKEY(v.id))),parts=[];for(const k of keys)parts.push((await db(['vparts'],'readonly',t=>t.objectStore('vparts').get(k))).data);return new Blob(parts,{type:v.type||'video/mp4'})}
const sizeOf=n=>!n?'':n>=1e9?(n/1e9).toFixed(1)+' GB':n>=1e6?Math.round(n/1e6)+' MB':Math.max(1,Math.round(n/1e3))+' KB';
const clock=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+x:m+':'+x};
const secs=t=>{const p=String(t||'').trim();if(/^\d+(\.\d+)?$/.test(p))return +p;return /^\d+(:\d+){1,2}$/.test(p)?p.split(':').reduce((a,x)=>a*60+ +x,0):0};
const canPlay=t=>!!document.createElement('video').canPlayType(t||'video/mp4');
const roomLeft=async()=>{try{const e=await navigator.storage.estimate();return e.quota?e.quota-e.usage:null}catch{return null}};

/* ---------- sources: each search gives rows, each open() gives the videos inside ---------- */
const vjson=async(u,ms=20000)=>{const r=await fetch(u,{signal:AbortSignal.timeout?.(ms)});if(!r.ok)throw Error('Not available right now.');return r.json()};
const htmlText=h=>{const d=new DOMParser().parseFromString(String(h||''),'text/html');return d.body.textContent.replace(/\s+/g,' ').trim()};
const VFILE=/\.(mp4|m4v|mov|webm)$/i;
const typeOf=n=>/\.webm/i.test(n)?'video/webm':/\.mov/i.test(n)?'video/quicktime':'video/mp4';
/* Only collections that are looked after by volunteers or institutions. General uploads are left out: many are pirated. */
const SHELF='collection:(prelinger OR mit_ocw OR classic_cartoons OR film_noir OR scifi_horror OR comedy_films OR silent_films OR computerchronicles OR universal_newsreels)';
const ADULT=/\b(sex|sexy|nude|nudist|nudes|naked|erotic|stag|burlesque|molester|strip ?tease)\b|\bxxx\b/i;
async function iaVideos(q,page=1){
  const d=await vjson('https://archive.org/advancedsearch.php?q='+encodeURIComponent('mediatype:movies AND -access-restricted-item:true AND ('+q+')')+['identifier','title','creator','year','runtime','description'].map(f=>'&fl[]='+f).join('')+'&sort[]=downloads+desc&rows=24&page='+page+'&output=json');
  return {next:page*24<d.response.numFound?page+1:null,items:d.response.docs.filter(x=>!ADULT.test(x.title)).map(x=>({src:'ia',id:x.identifier,title:String(x.title),by:[].concat(x.creator||[])[0]||'',sub:[x.year,clockText(x.runtime)].filter(Boolean).join(' · '),about:htmlText([].concat(x.description||'')[0]).slice(0,400),img:'https://archive.org/services/img/'+x.identifier}))}}
const clockText=r=>{const t=String([].concat(r||'')[0]),s=/^\d+ *min/i.test(t)?parseInt(t)*60:secs(t.replace('.',':'));return s?longTime(Math.round(s/60)):''};
const iaWords=async q=>{const all=(await spellings(q.replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\b(AND|OR|NOT)\b/g,x=>x.toLowerCase()).trim())).map(w=>'('+w+')').join(' OR ');return 'title:('+all+') OR subject:('+all+') OR creator:('+all+')'};
async function iaOpen(x){
  const m=await vjson('https://archive.org/metadata/'+encodeURIComponent(x.id),30000),files=m.files||[];if(!files.length)throw Error('That item is not available.');
  const base=n=>n.replace(/\.[^.\/]+$/,'').replace(/(\.ia|_512kb|_edit|_archive|\.mpeg4?|\.h264)$/i,''),groups=new Map(),src=n=>'https://archive.org/cors/'+encodeURIComponent(x.id)+'/'+n.split('/').map(encodeURIComponent).join('/');
  for(const f of files){if(!/\.(mp4|m4v)$/i.test(f.name)||+f.size<50000||/_(trailer|sample)\./i.test(f.name))continue;const k=base(/\.(mp4|m4v|mov|avi|mpe?g|mkv|wmv|ogv|divx|iso|vob)$/i.test(f.original||'')?f.original:f.name);if(!groups.has(k))groups.set(k,{k,title:f.title,dur:0,options:[]});const g=groups.get(k);g.dur=Math.max(g.dur,secs(f.length));g.title||=f.title;
    if(!g.options.some(o=>o.size===+f.size))g.options.push({url:src(f.name),size:+f.size,height:+f.height||0,type:'video/mp4'})}
  const list=[...groups.values()].sort((a,b)=>a.k.localeCompare(b.k,'en',{numeric:true}));
  for(const g of list){const s=files.filter(f=>/\.(srt|vtt)$/i.test(f.name)&&+f.size>20&&(f.name.startsWith(g.k+'.')||f.name.startsWith(g.k+'_'))&&!/autogenerated/.test(f.name)).sort((a,b)=>/vtt$/i.test(a.name)-/vtt$/i.test(b.name));const seen=new Set();
    g.subs=s.map(f=>({label:langName(f.name.slice(g.k.length)),url:src(f.name)})).filter(z=>!seen.has(z.label)&&seen.add(z.label)).slice(0,8);g.title=list.length===1?x.title:(g.title&&g.title!==x.title?g.title:g.k.split('/').pop().replace(/[_]+/g,' '))}
  return {videos:list,rights:m.metadata?.licenseurl||'',link:'https://archive.org/details/'+x.id}}
const langName=s=>{const c=/[._-]([a-z]{2,3}(-[a-z]+)?)\.(srt|vtt)$/i.exec(s)?.[1];if(!c||/^(asr|ia|srt)$/i.test(c))return 'English';try{return new Intl.DisplayNames(['en'],{type:'language'}).of(c)}catch{return c}};

async function nasaVideos(q,page=1){const d=(await vjson('https://images-api.nasa.gov/search?media_type=video&page_size=20&page='+page+'&q='+encodeURIComponent(q))).collection;
  return {next:page*20<d.metadata.total_hits?page+1:null,items:d.items.map(i=>({src:'nasa',id:i.data[0].nasa_id,href:i.href,title:i.data[0].title,by:'NASA',sub:(i.data[0].date_created||'').slice(0,4),about:htmlText(i.data[0].description).slice(0,400),img:(i.links||[]).find(l=>l.render==='image'||/\.jpg/i.test(l.href))?.href?.replace('http:','https:')}))}}
async function nasaOpen(x){const list=(await vjson((x.href||'https://images-assets.nasa.gov/video/'+encodeURIComponent(x.id)+'/collection.json').replace('http:','https:'))).map(u=>encodeURI(decodeURI(u.replace('http:','https:')))),vids=list.filter(u=>/\.mp4$/i.test(u));
  const H={orig:1080,large:1080,medium:720,small:480,mobile:360,preview:0},options=(await Promise.all(vids.filter(u=>!/~preview/.test(u)).map(async u=>{const k=/~(\w+)\.mp4$/i.exec(u)?.[1]||'orig';let size=0;try{size=+(await fetch(u,{method:'HEAD',signal:AbortSignal.timeout?.(8000)})).headers.get('content-length')||0}catch{}return {url:u,height:H[k]??480,size,type:'video/mp4',orig:k==='orig'}})));
  const sub=list.find(u=>/\.vtt$/i.test(u))||list.find(u=>/\.srt$/i.test(u));return {videos:[{title:x.title,dur:0,options:options.length>1?options.filter(o=>!o.orig):options,subs:sub?[{label:'English',url:sub}]:[]}],link:'https://images.nasa.gov/details/'+encodeURIComponent(x.id)}}

const COMMONS='https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&prop=videoinfo&viprop=url%7Csize%7Cderivatives%7Cextmetadata&viurlwidth=320';
const commonsRow=p=>{const i=p.videoinfo?.[0];if(!i||!i.duration)return null;const e=i.extmetadata||{};return {src:'commons',id:p.title,title:p.title.replace(/^File:/,'').replace(/\.\w+$/,'').replace(/_/g,' '),by:htmlText(e.Artist?.value).slice(0,80),sub:[clock(i.duration),e.LicenseShortName?.value].filter(Boolean).join(' · '),about:htmlText(e.ImageDescription?.value).slice(0,400),img:i.thumburl,info:i}};
async function commonsVideos(q,at=0){const d=await vjson(COMMONS+'&generator=search&gsrnamespace=6&gsrlimit=20&gsroffset='+at+'&gsrsearch='+encodeURIComponent('filetype:video '+q));
  return {next:d.continue?.gsroffset||null,items:(d.query?.pages||[]).sort((a,b)=>a.index-b.index).map(commonsRow).filter(Boolean)}}
async function commonsOpen(x){const row=x.info?x:commonsRow((await vjson(COMMONS+'&titles='+encodeURIComponent(x.id))).query.pages[0]);if(!row)throw Error('That video could not be found.');const i=row.info,bare=u=>u.split('?')[0];
  const all=[...(i.derivatives||[]).map(d=>({url:bare(d.src),height:d.height,type:d.type,size:Math.round((d.bandwidth||0)/8*i.duration),about:true})),{url:bare(i.url),height:i.height,size:i.size,type:typeOf(i.url)}],seen=new Set();
  const ok=all.filter(o=>!/mpegurl|dash/i.test(o.type)&&canPlay(o.type)&&!seen.has(o.url)&&seen.add(o.url));
  return {videos:[{title:row.title,dur:i.duration,options:ok.map(o=>({...o,type:o.type.split(';')[0]})),subs:[]}],link:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(row.id)}}

/* PeerTube: independent video sites. Searching covers a few well-run ones; a pasted link works for any of them. */
const TUBES=['tilvids.com','makertube.net','video.blender.org'];
const tubeRow=(v,h)=>({src:'tube',host:h,id:v.uuid,title:v.name,by:(v.channel?.displayName||v.account?.displayName||'')+' · '+h,sub:clock(v.duration),about:htmlText(v.truncatedDescription||v.description).slice(0,400),img:v.thumbnails?.[0]?.fileUrl||(v.previewPath||v.thumbnailPath?'https://'+h+(v.thumbnailPath||v.previewPath):v.thumbnailUrl)});
async function tubeVideos(q,at=0,hosts=TUBES){const got=await Promise.allSettled(hosts.map(async h=>{const d=await vjson('https://'+h+'/api/v1/'+(q?'search/videos?searchTarget=local&search='+encodeURIComponent(q)+'&':'videos?isLocal=true&sort=-likes&')+'nsfw=false&count=8&start='+at,12000);return {rows:d.data.filter(v=>v.downloadEnabled!==false&&!v.isLive).map(v=>tubeRow(v,h)),more:d.total>at+8}})),ok=got.filter(g=>g.status==='fulfilled').map(g=>g.value);
  if(!ok.length)throw Error('Not available right now.');const items=[];for(let i=0;i<8;i++)for(const o of ok)if(o.rows[i])items.push(o.rows[i]);return {items,next:ok.some(o=>o.more)?at+8:null}}
async function tubeOpen(x){const o='https://'+x.host,v=await vjson(o+'/api/v1/videos/'+x.id);if(v.downloadEnabled===false)throw Error('The maker of this video has turned downloads off.');
  const web=v.files||[],hls=(v.streamingPlaylists||[]).flatMap(p=>p.files||[]),fit=l=>l.filter(f=>f.resolution.id>0&&f.hasAudio!==false&&f.hasVideo!==false),files=fit(web).length?fit(web):fit(hls);if(!files.length)throw Error('This video has no downloadable file.');
  let subs=[];try{subs=(await vjson(o+'/api/v1/videos/'+x.id+'/captions',8000)).data.map(c=>({label:c.language.label,url:c.fileUrl||o+c.captionPath}))}catch{}
  return {title:v.name,videos:[{title:v.name,dur:v.duration,options:files.map(f=>({url:f.fileDownloadUrl||f.fileUrl,alt:f.fileUrl,size:f.size,height:f.resolution.id,type:'video/mp4'})),subs}],by:(v.channel?.displayName||'')+' · '+x.host,img:v.thumbnailPath&&o+v.thumbnailPath,rights:v.licence?.label||'',link:o+'/w/'+x.id}}
const OPEN={page:async x=>x.data,ia:iaOpen,nasa:nasaOpen,commons:commonsOpen,tube:tubeOpen,file:async x=>({videos:[{title:x.title,dur:0,subs:[],options:[{url:x.url,size:x.size||0,height:0,type:typeOf(x.url)}]}],link:x.url})};
const VSOURCES={'Internet Archive':['Classic films, cartoons, newsreels and MIT lectures.',async(q,p)=>iaVideos(SHELF+' AND ('+await iaWords(q)+')',p)],'Independent creators':['Talks, science and how-to from PeerTube sites.',tubeVideos],NASA:['Space missions and science. Free to use.',nasaVideos],'Wikimedia Commons':['Short documentary clips under free licences.',commonsVideos]};
const coll=c=>p=>iaVideos('collection:'+c,p);
const VTOPICS={'Classic cartoons':coll('classic_cartoons'),'Comedies':coll('comedy_films'),'Film noir':coll('film_noir'),'Sci-fi and horror':coll('scifi_horror'),'Silent films':coll('silent_films'),'老上海电影 1930s':p=>iaVideos('language:(chi OR zho OR chinese OR mandarin) AND year:[1920 TO 1945]',p),'Blender films':p=>tubeVideos('open movie',p,['video.blender.org']),'Independent creators':p=>tubeVideos('',p,['tilvids.com','makertube.net']),'Space':p=>nasaVideos('documentary',p),'MIT lectures':coll('mit_ocw'),'1980s computers':coll('computerchronicles'),'Vintage ads and lessons':coll('prelinger')};

/* Handpicked, each checked to exist and marked as public domain or Creative Commons. */
const PICKS='Sintel street_angel his_girl_friday CosmosLaundromatFirstCycle TheGeneral princess_iron_fan CarnivalofSouls Tears-of-Steel superman_1941 ThePhantomoftheOpera house_on_haunted_hill_ipod gullivers_travels1939 DasKabinettdesDoktorCaligariTheCabinetofDrCaligari TheStranger_0 Detour MIT6.00SCS11'.split(' ');
const picks=async()=>{const r=await iaVideos('identifier:('+PICKS.join(' OR ')+')');return {next:null,items:r.items.sort((a,b)=>PICKS.indexOf(a.id)-PICKS.indexOf(b.id))}};

/* ---------- a video behind a play button on any public page ---------- */
const VLINK=/\.(m3u8|mp4|m4v|mov|webm)(?=$|[?#&])/i,ADHOST=/doubleclick|googlesyndication|adservice|\/(ads?|adverts?|preroll|vast)[\/_.-]/i;
function linksIn(text,base){
  const found=new Map(),add=(u,w)=>{try{u=String(u).replace(/&amp;/g,'&').trim();if(/^https?%3a/i.test(u))u=decodeURIComponent(u);const x=new URL(u,base);if(!/^https?:$/.test(x.protocol)||!VLINK.test(x.pathname+x.search)||ADHOST.test(x.href))return;if(x.protocol==='http:')x.protocol='https:';found.set(x.href,Math.max(found.get(x.href)||0,w))}catch{}};
  const doc=parseWeb(text),meta=k=>doc.querySelector('meta[property="'+k+'"],meta[name="'+k+'"],meta[itemprop="'+k+'"]')?.content;
  doc.querySelectorAll('video[src],video source[src],source[type^="video"][src]').forEach(n=>add(n.getAttribute('src'),5));
  for(const k of ['og:video','og:video:url','og:video:secure_url','twitter:player:stream','contentUrl'])add(meta(k)||'',4);
  doc.querySelectorAll('a[href]').forEach(n=>{if(VLINK.test(n.getAttribute('href')))add(n.getAttribute('href'),2)});
  doc.querySelectorAll('*').forEach(n=>{for(const a of n.attributes)if(/^data-|^(file|stream|hls|mp4)/i.test(a.name)&&VLINK.test(a.value)&&a.value.length<2000&&!/[{<]/.test(a.value))add(a.value,3)});
  /* Addresses written inside the page's scripts */
  const raw=text.replace(/\\u002f/gi,'/').replace(/\\u0026/gi,'&').replace(/\\\//g,'/');
  for(const m of raw.matchAll(/["'`]((?:https?:)?\/\/[^"'`\s<>\\]+|[^"'`\s<>\\{}()]{1,300}?\.(?:m3u8|mp4|m4v|mov)(?:\?[^"'`\s<>\\]*)?)["'`]/gi))if(VLINK.test(m[1])||/^https?%3a/i.test(m[1]))add(m[1],3);
  for(const m of raw.matchAll(/https?%3A%2F%2F[^"'&\s<>]+?\.(?:m3u8|mp4)[^"'&\s<>]*/gi))add(m[0],3);
  const frames=[...doc.querySelectorAll('iframe')].map(f=>{try{return new URL(f.getAttribute('src')||f.getAttribute('data-src')||'',base)}catch{return null}}).filter(u=>u&&/^https?:$/.test(u.protocol)&&u.href!==base&&!ADHOST.test(u.href));
  return {found,frames,blob:/src=["']blob:/.test(text),title:(meta('og:title')||doc.querySelector('h1')?.textContent||doc.title||'').replace(/\s+/g,' ').trim().slice(0,160),img:meta('og:image')||doc.querySelector('video[poster]')?.getAttribute('poster')||''}}
async function findOnPage(url,say){
  const first=linksIn(await webGet(url,say),url),all=new Map(first.found);let locked='',tube=null;
  /* Nothing in the plain page: ask the reader, which runs the page's scripts first. */
  const again=async u=>{const t=await readRendered(u,say);return linksIn(t,u)};
  let here=first;if(!all.size&&!viaReader)try{here=await again(url);for(const [u,w] of here.found)all.set(u,w)}catch(e){if(e instanceof NeedReader)throw e}
  const look=async(frames,depth)=>{for(const f of frames.slice(0,4)){if(LOCKED.test(f.hostname)||/youtube-nocookie\.com$/.test(f.hostname)){locked||=f.hostname.replace(/^www\./,'');continue}if(/^\/videos\/embed\//.test(f.pathname)){tube=f;return}
    for(const k of linksIn('"'+f.href+'"',f.href).found.keys())if(k!==f.href)all.set(k,4);if(all.size)return;
    say('Looking inside the player…');try{const t=await webGet(f.href,say),g=linksIn(t,f.href);for(const [u,w] of g.found)all.set(u,w);if(!all.size&&depth<2)await look(g.frames,depth+1)}catch(e){if(e instanceof NeedReader)throw e}if(all.size)return}};
  if(!all.size)await look(here.frames.length?here.frames:first.frames,1);
  return {list:[...all].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).slice(0,12),locked,tube,title:here.title||first.title,img:here.img||first.img,blob:here.blob}}
async function readRendered(url,say){if(!prefs.reader)throw new NeedReader();const was=viaReader,gap=lastRead+3100-Date.now();if(gap>0)await sleep(gap);lastRead=Date.now();say('Letting the page load…');const r=await fetch('https://r.jina.ai/'+url,{headers:{'x-return-format':'html'},signal:AbortSignal.timeout?.(60000)});viaReader=was;if(!r.ok)throw Error('That page could not be read.');return r.text()}
/* Can the app itself fetch this file? Many sites only allow their own pages to. */
async function tryFile(u){const stream=async()=>{const i=await streamInfo(u);return {dur:i.dur,options:i.options}};if(/\.m3u8/i.test(u))return stream();
  const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);try{const r=await fetch(u,{signal:c.signal});if(/mpegurl/i.test(r.headers.get('content-type')||''))return await stream();if(!r.ok||/text\/|json/.test(r.headers.get('content-type')||''))throw Error('refused');return {dur:0,options:[{url:u,size:+r.headers.get('content-length')||0,height:0,type:typeOf(u)}]}}finally{clearTimeout(t);c.abort()}}
function saveByHand(list){const ol=el('ol'),out=[el('p','Found it, but this site does not let other apps download the file directly. You can still save it yourself:'),ol];for(const t of ['Open the video with the button below.','Tap Share, then Save to Files.','Come back, tap + and choose Video file.'])ol.append(el('li',t));
  list.slice(0,3).forEach((u,i)=>{const a=el('a',list.length>1?'Open video '+(i+1):'Open the video','main linkbtn');a.href=u;a.target='_blank';a.rel='noopener noreferrer';out.push(a)});return out}
/* An address that is known to be the video itself. */
async function directVideo(u,title){const box=el('div'),host=new URL(u).hostname.replace(/^www\./,'');title||='Video from '+host;box.append(el('p',host,'sub'),el('div',null,'working'),el('p','Checking the video…','hint'));sheet(title,box);
  try{const x=await tryFile(u);if(box.isConnected)videoSheet({src:'page',id:u,title,by:host,data:{link:u,videos:[{title,dur:x.dur,options:x.options,subs:[]}]}})}
  catch(e){if(box.isConnected)box.replaceChildren(...(e instanceof StreamError?[el('p',e.message)]:/\.m3u8/i.test(u)?[el('p','Found the video, but this site only lets its own page play it, so it cannot be saved here.')]:saveByHand([u])),retry(u))}}

/* ---------- a Safari bookmark that reads the video's hidden address after the person presses play ----------
   Runs only when tapped, only on the page being viewed, and sends nothing anywhere. */
function finder(){
  const old=document.getElementById('carryon-box');if(old)old.remove();
  const found=new Map(),put=(u,w)=>{try{const x=new URL(u,location.href);if(/^https?:$/.test(x.protocol)&&!/doubleclick|googlesyndication|\/ads?[\/_.-]/i.test(x.href))found.set(x.href,Math.max(found.get(x.href)||0,w))}catch(e){}};let locked=false,playing=false;
  const scan=(d,w)=>{d.querySelectorAll('video').forEach(v=>{playing=true;if(v.mediaKeys||v.webkitKeys)locked=true;put(v.currentSrc||v.src||'x:',5);v.querySelectorAll('source').forEach(s=>put(s.src,4))});w.performance.getEntriesByType('resource').forEach(e=>{if(/\.(m3u8|mp4|m4v|mov)(?=$|[?#&])/i.test(e.name))put(e.name,/m3u8/i.test(e.name)?4:3)})};
  const frames=[];scan(document,window);document.querySelectorAll('iframe').forEach(f=>{try{if(!f.contentDocument)throw 0;scan(f.contentDocument,f.contentWindow)}catch(e){const r=f.getBoundingClientRect();if(/^http/.test(f.src)&&r.width>200&&r.height>100)frames.push(f.src)}});
  const mk=(t,x,c)=>{const e=document.createElement(t);if(x)e.textContent=x;e.style.cssText=c||'';return e},B='display:block;width:100%;box-sizing:border-box;margin:12px 0 0;padding:13px;border:0;border-radius:24px;background:#bf321e;color:#fff;font:600 16px system-ui;text-align:center;text-decoration:none',box=mk('div','','position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#fff;color:#15202e;padding:18px 20px 30px;border-radius:20px 20px 0 0;box-shadow:0 -4px 30px #0008;font:16px/1.45 system-ui;text-align:left;max-height:70vh;overflow:auto');box.id='carryon-box';
  const list=[...found].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).slice(0,4);
  const copy=(u,b)=>{const t=u.split('#')[0]+'#carryon='+encodeURIComponent(document.title.slice(0,120));const ok=()=>{b.textContent='Copied. Now paste it in Carry-On'};try{navigator.clipboard.writeText(t).then(ok,()=>prompt('Copy this address',t))}catch(e){prompt('Copy this address',t)}};
  if(locked)box.append(mk('b','This video is copy-protected, so it cannot be saved.'));
  else if(list.length){box.append(mk('b','Found the video'));list.forEach((u,i)=>{const b=mk('button',list.length>1?'Copy '+(i+1)+': '+new URL(u).pathname.split('/').pop().slice(0,28):'Copy video address',B);b.onclick=()=>copy(u,b);box.append(b)})}
  else if(frames.length){box.append(mk('b','The player is on another page'),mk('div','Open it, press play there, then tap this bookmark again.'));frames.slice(0,3).forEach((u,i)=>{const a=mk('a','Open the player'+(frames.length>1?' '+(i+1):''),B);a.href=u;box.append(a)})}
  else box.append(mk('b',playing?'The video hides its address':'No video yet'),mk('div',playing?'This page does not show where its video comes from, so it cannot be saved this way.':'Press play first. When it starts, leave full screen and tap this bookmark again.'));
  const x=mk('button','Close','display:block;width:100%;margin-top:8px;padding:12px;border:0;background:none;color:#5a6677;font:16px system-ui');x.onclick=()=>box.remove();box.append(x);document.body.append(box)}
const bookmark=()=>'javascript:'+encodeURIComponent('('+finder.toString().replace(/\n\s*/g,' ')+')()');
function tapHelp(){const c=el('button','Copy the bookmark code','main'),ol=(...t)=>{const o=el('ol');for(const x of t)o.append(el('li',x));return o};
  c.onclick=async()=>{try{await navigator.clipboard.writeText(bookmark());c.textContent='Copied'}catch{toast('Copying was blocked. Try again.')}};
  sheet('Videos that load after a tap',el('p','Some pages reveal the video only once you press play. A small Safari bookmark can read its address at that moment. It runs only when you tap it and sends nothing anywhere.'),el('h3','Set up once'),c,ol('In Safari, open any page. Tap Share, then Add Bookmark. Name it Find video and save.','Open your bookmarks, tap Edit, then Find video.','Delete its address, paste the code, and tap Done.'),el('h3','Each time'),ol('Open the page in Safari and press play.','When it starts, leave full screen.','Open your bookmarks and tap Find video.','Tap Copy video address, come back here, tap + and paste it in the link box.'))}
async function pageVideo(url){
  const box=el('div'),note=el('p','Looking for the video on that page…','hint');note.setAttribute('role','status');box.append(el('p',hostOf(url),'sub'),el('div',null,'working'),note);sheet('Finding the video',box);const say=m=>note.textContent=m;let d;
  try{d=await findOnPage(url,say)}catch(e){if(!box.isConnected)return;if(e instanceof NeedReader){const ok=el('button','Allow and continue','main');ok.onclick=()=>{prefs.reader=true;applyPrefs();pageVideo(url)};return box.replaceChildren(el('p','Most sites stop apps from reading their pages directly. Carry-On can use Jina Reader, a free outside service, to open the page for you. It sees the page address, but not your library. Avoid private or login-only links.'),ok)}box.replaceChildren(el('p',navigator.onLine?'That page could not be opened. It may need a login, or block outside readers.':'You are offline.'),retry(url));return}
  if(!box.isConnected)return;if(d.tube)return openVideoLink(d.tube.href);
  const ready=[],blocked=[];let why='';for(const u of d.list){if(!box.isConnected)return;say('Checking the video…');try{const x=await tryFile(u);if(!ready.some(r=>Math.abs(r.dur-x.dur)<1&&x.dur&&/m3u8/.test(u)))ready.push({...x,u})}catch(e){if(e instanceof StreamError)why=e.message;else blocked.push(u)}if(ready.length>=6)break}
  if(!box.isConnected)return;
  if(ready.length){let host=new URL(url).hostname.replace(/^www\./,''),name=d.title||host,img='';try{img=d.img&&new URL(d.img,url).href}catch{}return videoSheet({src:'page',id:url,title:name,by:host,img,data:{link:url,videos:ready.map((r,i)=>({title:ready.length>1?'Video '+(i+1)+(r.dur?'':' · '+decodeURIComponent(r.u.split(/[?#]/)[0].split('/').pop()).slice(0,60)):name,dur:r.dur,subs:[],options:r.options}))}})}
  const nodes=[];const plain=blocked.filter(u=>!/\.m3u8/i.test(u));
  if(plain.length)nodes.push(...saveByHand(plain));
  else nodes.push(el('p',why||(blocked.length?'Found the video, but this site only lets its own page play it, so it cannot be saved here.':d.locked?'The video on that page comes from '+d.locked+', which does not let other apps download it. Use the download button in its own app.':'No video address could be found on that page. It may need a login, be copy-protected, or only load after a tap.')));
  if(!plain.length&&!why&&!d.locked&&!blocked.length)nodes.push(el('p','If the page has several videos, open the one you want first and copy that address.'));
  if(!d.locked&&!plain.length&&!why){const b=el('button','It only loads after a tap','main');b.style.marginTop='14px';b.onclick=tapHelp;nodes.push(b)}
  const again=retry(url);if(nodes[nodes.length-1].tagName==='BUTTON')nodes[nodes.length-1].style.marginRight='10px';nodes.push(again);$('dt').textContent='Video from a page';box.replaceChildren(...nodes)}

/* ---------- links ---------- */
const LOCKED=/(^|\.)(youtube\.com|youtu\.be|netflix\.com|bilibili\.com|b23\.tv|iq(iyi)?\.com|youku\.com|v\.qq\.com|disneyplus\.com|primevideo\.com|tiktok\.com|douyin\.com|instagram\.com|facebook\.com|vimeo\.com|viu\.com)$/i;
const isVideoLink=t=>{try{const u=new URL(t);return /\.(m3u8|mp4|m4v|mov|webm)$/i.test(u.pathname)||/^#carryon=/.test(u.hash)||/^\/(w|videos\/(watch|embed))\/[\w-]{20,}/.test(u.pathname)||/images\.nasa\.gov$/.test(u.hostname)||LOCKED.test(u.hostname)}catch{return false}};
/* When something goes wrong, the address stays in the box so it can be fixed. */
const retry=u=>{const b=el('button','Try another link','ghost');b.style.marginTop='14px';b.onclick=()=>addSheet(u);return b};
async function openVideoLink(text){
  let u;try{u=new URL(linkIn(text)||text)}catch{return toast('That does not look like a web address.')}let m;
  if(LOCKED.test(u.hostname))return sheet('This site doesn’t allow it',el('p',u.hostname.replace(/^www\./,'')+' does not let other apps download its videos. For flights, use the download button in its own app.'),el('p','If you already have the video as a file, add it from Library with the + button.'),retry(text));
  if(m=/^#carryon=(.*)$/.exec(u.hash)){u.hash='';let t='';try{t=decodeURIComponent(m[1]).trim()}catch{}return directVideo(u.href,t)}
  if(/archive\.org$/.test(u.hostname)&&(m=/\/(?:details|download|embed)\/([^\/?#]+)/.exec(u.pathname)))return videoSheet({src:'ia',id:decodeURIComponent(m[1]),title:decodeURIComponent(m[1]),img:'https://archive.org/services/img/'+m[1]});
  if(/images\.nasa\.gov$/.test(u.hostname)&&(m=/\/details[\/-]([^?#]+)/.exec(u.pathname)))return videoSheet({src:'nasa',id:decodeURIComponent(m[1]),title:decodeURIComponent(m[1]),by:'NASA'});
  if(/(wikimedia|wikipedia)\.org$/.test(u.hostname)&&(m=/\/wiki\/(File:[^?#]+)/.exec(u.pathname)))return videoSheet({src:'commons',id:decodeURIComponent(m[1]).replace(/_/g,' '),title:decodeURIComponent(m[1]).slice(5).replace(/_/g,' ')});
  if(/\.m3u8$/i.test(u.pathname))return directVideo(u.href);
  if(VFILE.test(u.pathname))return directVideo(u.href,decodeURIComponent(u.pathname.split('/').pop()).replace(VFILE,'').replace(/[_]+/g,' '));
  if(m=/^\/(?:w|videos\/watch|videos\/embed)\/([\w-]{20,})/.exec(u.pathname))return videoSheet({src:'tube',host:u.host,id:m[1],title:'Video',by:u.host});
  return pageVideo(u.href)}

/* ---------- discover ---------- */
function videoRow(x){const li=el('li'),pic=thumb(x.img),m=el('div',null,'meta'),b=el('button','Details','ghost');const name=el('b',x.title);name.onclick=()=>videoSheet(x);name.style.cursor='pointer';m.append(name);if(x.by||x.sub)m.append(el('span',[x.by,x.sub].filter(Boolean).join(' · '),'sub'));const a=el('div',null,'acts');b.onclick=()=>videoSheet(x);pic.onclick=()=>videoSheet(x);a.append(b);m.append(a);li.append(pic,m);return li}
function thumb(src){const d=el('div',null,'still');if(src){const i=el('img');i.alt='';i.loading='lazy';i.src=src;i.onerror=()=>i.remove();d.append(i)}return d}
async function videoPages(box,note,load){const p=el('p','Searching…','hint'),ul=el('ul',null,'find'),more=el('button','Show more','ghost'),seen=new Set();let at,n=0;p.setAttribute('role','status');more.hidden=true;more.style.marginTop='16px';box.append(p,ul,more);
  const run=async()=>{more.disabled=true;try{const r=await load(at);at=r.next;const f=r.items.filter(x=>!seen.has(x.id)&&seen.add(x.id));n+=f.length;ul.append(...f.map(videoRow));p.textContent=n?note:'Nothing found here.';more.hidden=!at;more.textContent='Show more'}catch(e){n?toast('Could not load more.'):p.textContent=navigator.onLine?'Not available right now.':'You are offline.';more.hidden=false;more.textContent='Try again'}more.disabled=false};
  more.onclick=run;await run()}
let vmode=false,vasked='';
function videoSearch(){const q=$('vq').value.trim();if(!q)return drawVideoHome();if(linkIn(q)&&/https?:|^\S+\.\S+\//i.test(q))return openVideoLink(linkIn(q));vasked=q;const box=$('vout');box.replaceChildren();
  for(const [n,[note,f]] of Object.entries(VSOURCES)){const d=el('div');d.append(el('h2',n));box.append(d);videoPages(d,note,at=>f(q,at))}}
function drawVideoHome(){vasked='';const g=el('div',null,'cloud'),out=el('div');for(const [n,f] of Object.entries(VTOPICS)){const b=el('button',n,'ghost');b.onclick=()=>{const d=el('div');sheet(n,d);videoPages(d,'Most watched first.',f)};g.append(b)}
  out.append(el('h2','Browse free videos'),el('p','Search above, or start with one of these. Needs a connection.','hint'),g,el('h2','Worth a look'));const d=el('div');out.append(d);$('vout').replaceChildren(out);
  videoPages(d,'Good films that are free to keep.',picks)}
const modeAt={};
function setMode(v){if(v===vmode)return;modeAt[vmode]=scrollY;vmode=v;$('modes').classList.toggle('right',v);$('bookside').hidden=v;$('videoside').hidden=!v;$('mBooks').setAttribute('aria-pressed',!v);$('mVideos').setAttribute('aria-pressed',v);$('script').style.display=v?'none':'';if(v&&!$('vout').childElementCount)drawVideoHome();if(here()==='D'){scrollTo(0,modeAt[v]||0);slideIn($(v?'videoside':'bookside'),v?'from-r':'from-l')}}
$('mBooks').onclick=()=>setMode(false);$('mVideos').onclick=()=>setMode(true);
$('vq').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();videoSearch()}};$('vgo').onclick=()=>{$('vq').blur();videoSearch()};$('vq').oninput=()=>{if(!$('vq').value&&vasked)drawVideoHome()};

/* ---------- choosing what to download ---------- */
async function videoSheet(x){
  const box=el('div'),note=el('p','Loading…','hint'),wait=el('div',null,'working');box.append(wait,note);sheet(x.title,box);let d;
  try{d=await OPEN[x.src](x)}catch(e){wait.remove();if(box.isConnected)note.textContent=!navigator.onLine?'You are offline.':/^(That|The|This) /.test(e.message)?e.message:'This video is not available right now.';return}
  if(!box.isConnected)return;if(d.title)$('dt').textContent=x.title=d.title;if(d.by)x.by=d.by;if(d.img)x.img=d.img;
  const vids=d.videos.filter(v=>v.options.length);if(!vids.length){wait.remove();note.textContent='There is no file here that this phone can play.';return}
  const room=await roomLeft(),chosen=new Set(vids.length===1?[0]:[]),go=el('button','','main'),lab=el('p','','hint'),rows=[];let better=prefs.video==='better';
  /* Small: the lightest file. Better: the sharpest up to 1080p that is not enormous. */
  const pickOf=v=>{const o=[...v.options].sort((a,b)=>(a.size||a.height*1e6)-(b.size||b.height*1e6));if(!better)return o.find(z=>z.height>=300)||o[0];return [...o].reverse().find(z=>z.height<=1080&&z.size<2.5e9)||o[0]};
  const lineOf=v=>{const o=pickOf(v);return [v.dur?clock(v.dur):'',o.height?o.height+'p':'',o.size?(o.about?'about ':'')+sizeOf(o.size):''].filter(Boolean).join(' · ')};
  const upd=()=>{const sum=[...chosen].reduce((n,i)=>n+(pickOf(vids[i]).size||0),0),full=room!=null&&sum>room*.97;rows.forEach((r,i)=>r.textContent=lineOf(vids[i]));
    go.textContent=vids.length===1?'Download':chosen.size?'Download '+chosen.size:'Choose videos';go.disabled=!chosen.size||full;
    lab.textContent=full?'Not enough space: this needs '+sizeOf(sum)+' and about '+sizeOf(room)+' is free for this app.':[sum?sizeOf(sum)+' to download':'Size not known',room!=null?sizeOf(room)+' free':''].filter(Boolean).join(' · ')};
  const seg=el('div',null,'seg'),segs=[['Smaller file',false],['Better picture',true]].map(([t,v])=>{const b=el('button',t);b.onclick=()=>{better=v;prefs.video=v?'better':'small';applyPrefs();segs.forEach((z,i)=>z.setAttribute('aria-pressed',!!i===better));upd()};b.setAttribute('aria-pressed',v===better);return b});seg.append(...segs);
  const top=el('div',null,'about');top.append(thumb(x.img));const tx=el('div');tx.append(el('p',[x.by,x.sub].filter(Boolean).join(' · '),'sub'));if(vids.length===1){const r=el('p','','sub');rows.push(r);tx.append(r)}top.append(tx);
  const nodes=[top];if(x.about)nodes.push(el('p',x.about));
  /* Pages often have long or messy titles, so the name can be changed before saving. */
  const name=el('input');if(x.src==='page'&&vids.length===1){const l=el('label','Name','hint');name.className='field';name.type='text';name.maxLength=200;name.autocomplete='off';name.value=tidyName(vids[0].title,x.by);l.append(name);nodes.push(l)}
  if(vids.some(v=>v.options.length>1))nodes.push(seg);
  if(vids.length>1){const list=el('div',null,'picks'),all=el('button','Select all','ghost'),cs=[];vids.forEach((v,i)=>{const l=el('label',null,'pick'),c=el('input'),s=el('span',v.title),r=el('small','','sub');r.style.display='block';s.append(r);rows.push(r);c.type='checkbox';c.onchange=()=>{c.checked?chosen.add(i):chosen.delete(i);all.textContent=chosen.size===vids.length?'Clear all':'Select all';upd()};cs.push(c);l.append(c,s);list.append(l)});
    all.onclick=()=>{const on=chosen.size<vids.length;cs.forEach(c=>{if(c.checked!==on){c.checked=on;c.onchange()}})};all.style.marginTop='14px';nodes.push(el('p',vids.length+' videos','hint'),all,list)}
  go.style.marginTop='16px';lab.style.marginTop='16px';
  go.onclick=async()=>{go.disabled=true;const now=Date.now();let k=0;for(const i of [...chosen].sort((a,b)=>a-b)){const v=vids[i],o=pickOf(v);await queueVideo({id:'v'+now+'-'+String(k).padStart(3,'0'),title:vids.length>1?x.title+' · '+v.title:name.value.trim()||v.title,by:x.by||'',series:vids.length>1?x.title:'',link:d.link,rights:d.rights||'',url:o.url,alt:o.alt,hls:o.hls||false,sound:o.sound||'',size:o.about?0:o.size,guess:o.size||0,type:o.type,dur:v.dur||0,img:vids.length===1?x.img:'',want:v.subs||[],subs:[],pos:0,added:now-k,opened:now-k,state:'wait',got:0});k++}
    $('dlg').close();tab('L').then(()=>$('vids').scrollIntoView({block:'nearest',behavior:'smooth'}));toast(k===1?'Downloading. Keep Carry-On open until it finishes.':'Downloading '+k+' videos. Keep Carry-On open until they finish.')};
  nodes.push(lab,go);if(d.link){const a=el('a',d.rights&&!/^http/.test(d.rights)?'Source page · '+d.rights:'Source page');a.href=d.link;a.target='_blank';a.rel='noopener';a.style.cssText='display:block;margin-top:18px;color:var(--accent)';nodes.push(a)}
  box.replaceChildren(...nodes);upd()}

/* ---------- downloads: one at a time, written to the phone in pieces ---------- */
const jobs=new Map();let working=null,lock=null;
async function queueVideo(v){jobs.set(v.id,{v,stop:null});await vput(v);pump()}
async function pump(){if(working)return;const next=[...jobs.values()][0];if(!next){lock?.release?.().catch(()=>{});lock=null;return}
  working=next;if(!lock)try{lock=await navigator.wakeLock?.request('screen');lock?.addEventListener('release',()=>lock=null)}catch{}
  const v=next.v;try{await pullVideo(next);toast('Ready to watch offline: '+v.title)}
  catch(e){if(!next.gone){v.state='stopped';v.why=e.name==='QuotaExceededError'?'Not enough space':e.message==='stopped'?'Paused':e instanceof StreamError?'Cannot be saved':navigator.onLine?'Interrupted':'Offline';await vput(v).catch(()=>{});if(v.why!=='Paused')toast(e instanceof StreamError?e.message:v.why==='Not enough space'?'Not enough space on this phone for that video.':'A download was interrupted. Tap it to continue.')}}
  if(next.gone)await vdel(v.id).catch(()=>{});jobs.delete(v.id);working=null;drawVideos();pump()}
async function pullVideo(job){
  const v=job.v,ctl=job.ctl=new AbortController();v.state='get';delete v.why;let n=0;navigator.storage?.persist?.().catch(()=>{});
  if(v.hls){await vclear(v.id);v.got=0;v.size=0;await vput(v);drawVideos();n=1;let hold=[],held=0;const write=async()=>{if(!held)return;await putPart(v.id,n++,new Blob(hold));v.got+=held;hold=[];held=0;if(job.gone)throw Error('stopped')};
    const r=await saveStream({url:v.url,sound:v.sound},{signal:ctl.signal,save:async list=>{for(const x of list){hold.push(x);held+=x.length}if(held>=PART)await write()},tell:f=>{job.frac=f;job.now=v.got+held;progress(job)}});
    await write();await putPart(v.id,0,new Blob([r.head]));v.got+=r.head.length;v.size=v.got;return finishVideo(job)}
  let r=null;const keep=Math.floor((v.got||0)/PART)*PART;
  /* Carry on from the last saved piece if the site allows it. Internet Archive does not, so those start again. */
  if(keep>0&&!/archive\.org/.test(v.url))try{r=await fetch(v.url,{headers:{Range:'bytes='+keep+'-'},signal:ctl.signal});if(r.status===206){n=keep/PART;v.got=keep}else{r.body?.cancel();r=null}}catch(e){if(ctl.signal.aborted)throw Error('stopped');r=null}
  if(!r){await vclear(v.id);v.got=0;for(const u of [v.url,v.alt].filter(Boolean))try{r=await fetch(u,{signal:ctl.signal});if(r.ok)break;r=null}catch(e){if(ctl.signal.aborted)throw Error('stopped');r=null}if(!r)throw Error('refused')}
  const len=+r.headers.get('content-length')||0;if(len)v.size=v.got+len;if(/text\/html|json/.test(r.headers.get('content-type')||''))throw Error('refused');await vput(v);drawVideos();
  const rd=r.body.getReader();let hold=[],held=0,last=0;
  const write=async()=>{await putPart(v.id,n++,new Blob(hold));if(job.gone)return;v.got+=held;hold=[];held=0;await vput(v)};
  try{for(;;){const x=await rd.read();if(x.done)break;let c=x.value;while(held+c.length>=PART){const k=PART-held;hold.push(c.subarray(0,k));held=PART;await write();c=c.subarray(k);if(job.gone)throw Error('stopped')}if(c.length){hold.push(c);held+=c.length}
      if(Date.now()-last>400){last=Date.now();job.now=v.got+held;progress(job)}}}
  catch(e){if(ctl.signal.aborted)throw Error('stopped');throw e}
  if(held)await write();if(len&&v.got<v.size)throw Error('short');v.size=v.got;return finishVideo(job)}
async function finishVideo(job){const v=job.v;
  for(const s of v.want||[])try{const t=await (await fetch(s.url,{signal:AbortSignal.timeout?.(15000)})).text();if(t.includes('-->'))v.subs.push({label:s.label,vtt:toVtt(t)})}catch{}
  const f=await still(await vblob(v));if(f.bad)v.bad=true;if(f.dur)v.dur=f.dur;if(f.img)v.poster=f.img;else if(v.img)try{v.poster=await dataUrl(await (await fetch(v.img)).blob())}catch{}
  if(job.gone)return vdel(v.id);v.state='done';delete v.want;delete v.alt;await vput(v)}
function progress(job){const t=document.querySelector('[data-video="'+job.v.id+'"]');if(!t)return;if(job.v.hls){t.querySelector('.bar i').style.width=(job.frac||0)*100+'%';t.querySelector('span').textContent=Math.min(99,Math.floor((job.frac||0)*100))+'% · '+sizeOf(job.now);return}const all=job.v.size||job.v.guess;t.querySelector('.bar i').style.width=(all?Math.min(100,job.now/all*100):0)+'%';t.querySelector('span').textContent=all?Math.min(99,Math.floor(job.now/all*100))+'% of '+sizeOf(all):sizeOf(job.now)}
const dataUrl=b=>new Promise((ok,no)=>{if(!/^image/.test(b.type))return no();const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
const toVtt=t=>{t=t.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();return /^WEBVTT/.test(t)?t:'WEBVTT\n\n'+t.replace(/(\d\d:\d\d:\d\d),(\d{1,3})/g,'$1.$2')};
/* A still from the video, used as its picture in the library. Also tells whether the phone can play the file. */
function still(blob){return new Promise(ok=>{const v=document.createElement('video'),u=URL.createObjectURL(blob),out={};let over=false;const end=()=>{if(over)return;over=true;clearTimeout(t);v.removeAttribute('src');v.load();URL.revokeObjectURL(u);ok(out)},t=setTimeout(end,9000);
  v.muted=v.playsInline=true;v.preload='auto';v.onerror=()=>{out.bad=!out.dur;end()};v.onloadedmetadata=()=>{if(isFinite(v.duration))out.dur=v.duration;v.currentTime=Math.min(20,(out.dur||10)*.15)};
  v.onseeked=()=>{out.img=grab(v);end()};v.src=u;v.load()})}
function grab(v){try{if(!v.videoWidth)return null;const c=document.createElement('canvas');c.width=480;c.height=Math.round(480*v.videoHeight/v.videoWidth);c.getContext('2d').drawImage(v,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.72)}catch{return null}}

/* ---------- own files ---------- */
async function addVideoFile(f){
  const look=await still(f);if(look.bad)throw Error('this phone cannot play that format. MP4 and MOV work best.');
  const room=await roomLeft();if(room!=null&&f.size>room*.97)throw Error('not enough space on this phone.');
  const id='v'+Date.now()+'-'+Math.random().toString(36).slice(2,6);try{for(let i=0,n=0;i<f.size;i+=PART*4,n++)await putPart(id,n,f.slice(i,i+PART*4))}catch(e){await vclear(id).catch(()=>{});throw e}
  const now=Date.now();await vput({id,title:tidyName(f.name.replace(/\.[^.]+$/,'')),by:'',type:f.type||typeOf(f.name),size:f.size,got:f.size,dur:look.dur||0,poster:look.img||'',subs:[],pos:0,added:now,opened:now,state:'done'})}
$('vfile').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(!files.length)return;toast('Adding…');let n=0;navigator.storage?.persist?.().catch(()=>{});for(const f of files)try{await addVideoFile(f);n++}catch(err){toast(f.name+': '+(err.name==='QuotaExceededError'?'not enough space on this phone.':err.message||'could not be added.'))}if(n===files.length)toast(n===1?'Video added':n+' videos added');showLibrary()};

/* ---------- thumbnails: an emoji, a short word or a simple icon instead of a scene ---------- */
const EMOJI=[...'🎬🍿🎥📺🎞️🎭😂😱😍🥷🕵️👻🚀🌍✈️🏔️🏝️🏛️📚🎓🧠🔬💻🎵⚽🏎️🍜🐱🐼🌸⭐❤️'.matchAll(/\p{Extended_Pictographic}\ufe0f?/gu)].map(m=>m[0]);
const ICONS={play:'<path d="M8 5v14l11-7z"/>',film:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 10h5M3 14h5M16 10h5M16 14h5"/>',star:'<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.200 9.400l6.100-.8z"/>',heart:'<path d="M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20z"/>',book:'<path d="M12 6c-2-1.500-5-2-8-1.500v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-13c-3-.5-6 0-8 1.500zM12 6v13"/>',music:'<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',bulb:'<path d="M9 18h6M10 21h4M8.500 15A6 6 0 1 1 15.500 15c-.6.600-.9 1.500-1 3h-5c-.1-1.500-.4-2.400-1-3z"/>'};
const TINTS=['#26436e','#1f3350','#2c4f52','#3f6b3a','#8a5a1a','#a33a24','#7a2b4b','#433a63','#3a3f47'];
const isEmoji=t=>/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(t);
const shortMark=t=>{t=t.trim();const g=window.Intl?.Segmenter?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(t)].map(x=>x.segment):[...t];return g[0]&&isEmoji(g[0])?g[0]:g.slice(0,4).join('')};
function art(i){const d=el('div',null,'art');d.style.background=i.c;if(i.k==='icon')d.innerHTML='<svg viewBox="0 0 24 24">'+(ICONS[i.v]||ICONS.play)+'</svg>';else{d.textContent=i.v;if(!isEmoji(i.v)&&[...i.v].length>2)d.classList.add('long')}return d}
async function editThumb(id){
  const job=jobs.get(id),v=job?.v||await vget(id);if(!v)return;let now={...(v.icon&&v.icon.k!=='scene'?v.icon:autoIcon(v))};
  const look=el('div',null,'still thumbnow'),em=el('div',null,'emos'),ic=el('div',null,'emos'),dabs=el('div',null,'dabs'),own=el('input'),save=el('button','Save','main'),back=el('button','Use the video scene','ghost'),auto=el('button','Automatic','ghost'),acts=el('div',null,'acts thumbacts'),all=[];
  own.className='field';own.type='text';own.autocomplete='off';own.placeholder='Any emoji, or up to 4 letters';own.setAttribute('aria-label','Your own emoji or letters');if(v.icon?.k==='text'&&!EMOJI.includes(v.icon.v))own.value=v.icon.v;
  const draw=()=>{look.replaceChildren(art(now));for(const [b,k,x] of all)b.setAttribute('aria-pressed',k==='c'?now.c===x:now.k===k&&now.v===x)};
  const add=(box,k,x,label,fill)=>{const b=el('button');fill(b);b.setAttribute('aria-label',label);b.onclick=()=>{if(k==='c')now.c=x;else{now.k=k;now.v=x;own.value=''}draw()};all.push([b,k,x]);box.append(b)};
  for(const x of EMOJI)add(em,'text',x,x,b=>b.textContent=x);for(const x in ICONS)add(ic,'icon',x,x+' icon',b=>b.innerHTML='<svg viewBox="0 0 24 24">'+ICONS[x]+'</svg>');
  TINTS.forEach((x,n)=>add(dabs,'c',x,'Background '+(n+1),b=>b.style.backgroundColor=x));
  own.oninput=()=>{const t=shortMark(own.value);if(t){now.k='text';now.v=t;draw()}};
  const keep=async icon=>{const live=jobs.get(id)?.v||await vget(id);if(!live)return;if(icon)live.icon=icon;else delete live.icon;try{await vput(live)}catch{return toast('The thumbnail could not be saved.')}$('dlg').close();await drawVideos();toast('Thumbnail changed')};
  save.onclick=()=>keep(now);back.onclick=()=>keep({k:'scene'});auto.onclick=()=>keep(null);acts.append(save,...(iconOf(v)?[back]:[]),...(v.icon?[auto]:[]));
  sheet('Thumbnail',look,el('p','Emoji','hint'),em,el('p','Your own','hint'),own,el('p','Icons','hint'),ic,el('p','Background','hint'),dabs,acts);draw()}
/* The lock screen shows the chosen picture too, never the scene it replaced. */
function artUrl(i){try{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle=i.c;x.fillRect(0,0,256,256);if(i.k!=='icon'){x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='600 '+(isEmoji(i.v)?130:Math.min(120,210/[...i.v].length))+'px system-ui';x.fillText(i.v,128,136)}return c.toDataURL()}catch{return ''}}

/* ---------- library ---------- */
const drawVideos=async()=>window.renderLibrary?.();
const videoSig=v=>JSON.stringify([v.title,v.state,v.why,v.seen,Math.round(v.pos),v.dur,iconOf(v),v.poster?.length,v.img,jobs.has(v.id),working===jobs.get(v.id),v.state==='done'||v.got]);
function stillOf(v){const p=el('div',null,'still'),k=iconOf(v);if(k)p.append(art(k));else if(v.poster||(v.state!=='done'&&v.img)){const i=el('img');i.alt='';i.src=v.poster||v.img;i.onerror=()=>i.remove();p.append(i)}return p}
function videoTile(v){const li=el('li'),t=el('button',null,'tile vtile'),p=stillOf(v),x=el('button',null,'dots'),d=el('span'),job=jobs.get(v.id),busy=!!job,done=v.state==='done';t.dataset.video=v.id;
    if(done&&v.dur)p.append(el('em',clock(v.dur)));
    const all=v.size||v.guess,now=busy&&job.now||v.got||0,pct=done?(v.dur?v.pos/v.dur:0):v.hls?job?.frac||0:all?now/all:0;
    t.append(p,el('b',v.title),el('span',(v.reel?v.reel.length+(v.reel.length===1?' part · ':' parts · '):'')+(done?(v.seen?'Watched':v.pos>5?clock(Math.max(0,v.dur-v.pos))+' left':'New'):busy?(working===job?(v.hls?Math.floor(pct*100)+'%':all?Math.floor(pct*100)+'% of '+sizeOf(all):'Downloading'):'Waiting'):(v.why||'Interrupted')+' · tap to continue')));
    if(!done||pct>.01){const r=el('div',null,'bar'),i=el('i');i.style.width=Math.min(100,pct*100)+'%';r.append(i);t.append(r)}
    d.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 12h0M12 12h0M18 12h0"/></svg>';x.append(d);x.setAttribute('aria-label','Options for '+v.title);x.onclick=()=>manageVideo(v.id);
    t.onclick=()=>done?playVideo(v.id):busy?manageVideo(v.id):resumeVideo(v);li.append(t,x);return li}
function resumeVideo(v){if(!navigator.onLine)return toast('You are offline. Connect to finish this download.');v.state='wait';queueVideo(v).then(drawVideos)}
async function manageVideo(id){const job=jobs.get(id),v=job?.v||await vget(id);if(!v)return;const nodes=[],add=(t,f)=>{const b=el('button',t,'item');b.onclick=f;nodes.push(b)};
  nodes.push(el('p',[v.by,v.dur?clock(v.dur):'',sizeOf(v.size||v.guess)].filter(Boolean).join(' · '),'hint'));
  if(job)add('Pause download',()=>{$('dlg').close();if(working===job)job.ctl?.abort();else{jobs.delete(id);v.state='stopped';v.why='Paused';vput(v).then(drawVideos)}});
  else if(v.state!=='done')add('Continue download',()=>{$('dlg').close();resumeVideo(v)});
  add('Change thumbnail',()=>editThumb(id));
  if(v.state==='done'){add('Rename',()=>rename(v,'videos'));if(v.reel)add('Edit parts',()=>reelSheet(id));else{if(v.marks?.length)add('Marked parts ('+v.marks.length+')',()=>partsSheet(id));add('Add subtitles (SRT or VTT)',()=>{subsFor=id;$('sfile').click()})}
    if(v.pos>5||v.seen)add('Start from the beginning',async()=>{$('dlg').close();v.pos=0;v.seen=false;await vput(v);playVideo(id)});
    add('Save a copy to Files',async()=>{try{const fileOf=(b,t,type)=>new File([b],t.replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,80)+({'video/webm':'.webm','video/quicktime':'.mov'}[type]||'.mp4'),{type}),files=[];if(v.reel)for(const [i,c] of v.reel.entries())files.push(fileOf(await clipBlob(id,c),v.title+' '+(i+1)+' '+c.title,c.type));else files.push(fileOf(await vblob(v),v.title,v.type));if(navigator.canShare?.({files}))await navigator.share({files});else for(const f of files){const a=el('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}}catch(e){if(e.name!=='AbortError')toast('The copy could not be saved.')}})}
  if(v.link&&/^https:/.test(v.link))add('Open source page',()=>open(v.link,'_blank','noopener'));
  add('Remove from this device',()=>{const y=el('button','Remove video','main');y.onclick=async()=>{await dropVideo(id);$('dlg').close();showLibrary()};sheet('Remove “'+v.title+'”?',el('p','This frees '+(sizeOf(v.got)||'its space')+' on your phone.'),y)});
  sheet(v.title,...nodes)}
let subsFor=null;
$('sfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!subsFor)return;const t=decodeText(await f.arrayBuffer());if(!t.includes('-->'))return toast('That is not a subtitle file. Use SRT or VTT.');const v=await vget(subsFor);v.subs=[{label:f.name.replace(/\.[^.]+$/,'').slice(0,40),vtt:toVtt(t)},...(v.subs||[])];v.cc=0;await vput(v);$('dlg').close();toast('Subtitles added')};

/* ---------- storage ---------- */
async function dropVideo(id){const j=jobs.get(id);if(j){j.gone=true;j.ctl?.abort();if(working!==j)jobs.delete(id)}await vdel(id)}
const dropBook=id=>db(['books','state','files'],'readwrite',t=>{for(const n of ['books','state','files'])t.objectStore(n).delete(id)});
const bytesOf=x=>x?.byteLength??x?.size??0;
/* Books are measured one at a time, so a big library does not fill the memory. */
async function bookSize(s){const b=await db(['books'],'readonly',t=>t.objectStore('books').get(s.id)),f=await db(['files'],'readonly',t=>t.objectStore('files').get(s.id));
  return (b?.chapters||[]).reduce((n,c)=>n+new Blob([c.html]).size,0)+Object.values(b?.images||{}).reduce((n,x)=>n+bytesOf(x),0)+bytesOf(f?.data)+bytesOf(s.cover?.data)}
/* Pieces left behind by a download whose record is gone */
async function strays(){const ids=new Set(await db(['videos'],'readonly',t=>t.objectStore('videos').getAllKeys())),keys=await db(['vparts'],'readonly',t=>t.objectStore('vparts').getAllKeys());return [...new Set(keys.map(k=>k.split('#')[0]))].filter(i=>!ids.has(i)&&!jobs.has(i))}
async function storageSheet(){
  const box=el('div'),sum=el('p','Measuring…','usedsum'),free=el('p','','hint'),meter=el('div',null,'meter'),list=el('div',null,'stores'),foot=el('div',null,'cleanup');sum.setAttribute('role','status');box.append(sum,meter,free,foot,list);sheet('Storage',box);
  let items=[];try{for(const i of await strays())await vclear(i);
    const vids=await db(['videos'],'readonly',t=>t.objectStore('videos').getAll());items=vids.map(v=>({id:v.id,video:v,title:v.title,size:v.got||0,note:v.state!=='done'?(jobs.has(v.id)?'Downloading':'Unfinished download'):v.seen?'Watched':v.pos>5?'Partly watched':'Not watched'}));
    for(const s of await states()){if(!box.isConnected)return;items.push({id:s.id,book:s,title:T(s.title),size:await bookSize(s),note:s.pct>=.97?'Finished':s.pct>0?Math.round(s.pct*100)+'% read':'Not started'})}}
  catch{sum.textContent='The storage could not be measured.';return}
  const draw=async()=>{if(!box.isConnected)return;items.sort((a,b)=>b.size-a.size);const of=k=>items.filter(i=>i[k]).reduce((n,i)=>n+i.size,0),v=of('video'),b=of('book'),room=await roomLeft();
    sum.textContent=items.length?sizeOf(v+b)+' used':'Nothing saved yet';const bar=(n,c)=>{const i=el('i');i.style.flexGrow=n;i.className=c;return i};meter.hidden=!items.length;meter.replaceChildren(...(v?[bar(v,'v')]:[]),...(b?[bar(b,'b')]:[]));
    free.textContent=[v?'Videos '+sizeOf(v):'',b?'Books and blogs '+sizeOf(b):'',room!=null?'About '+sizeOf(room)+' free for this app':''].filter(Boolean).join(' · ');
    const seen=items.filter(i=>i.video?.seen&&i.video.state==='done');foot.replaceChildren();if(seen.length>1)foot.append(sure('Delete '+seen.length+' watched videos ('+sizeOf(seen.reduce((n,i)=>n+i.size,0))+')','ghost',async()=>{for(const i of seen)await dropVideo(i.id);items=items.filter(i=>!seen.includes(i))}));
    list.replaceChildren(...items.map(i=>{const row=el('div',null,'store'),t=el('div');t.append(el('b',i.title),el('span',(i.video?'Video':'Book')+' · '+i.note,'sub'));const d=sure('Delete','del',async()=>{await(i.video?dropVideo(i.id):dropBook(i.id));items=items.filter(x=>x!==i)},i.book?.quotes?.length?'Delete with '+i.book.quotes.length+(i.book.quotes.length===1?' quote?':' quotes?'):'Sure?');d.setAttribute('aria-label','Delete '+i.title);row.append(t,el('span',sizeOf(i.size)||'0 KB','size'),d);return row}))};
  /* Needs a second tap, and goes back to normal if none comes. */
  const sure=(label,cls,act,ask='Tap again to delete')=>{const b=el('button',label,cls);let armed=0;b.onclick=async()=>{if(!armed){b.textContent=ask;b.classList.add('armed');armed=setTimeout(()=>{armed=0;b.textContent=label;b.classList.remove('armed')},4000);return}clearTimeout(armed);b.disabled=true;try{await act()}catch{toast('That could not be deleted.')}await draw();showLibrary()};return b};
  await draw()}

/* ---------- player ---------- */
let pv=null,pvUrl='',trackUrls=[],lastSave=0;const V=$('movie');
function setSource(b,subs,v){for(const u of [pvUrl,...trackUrls])if(u)URL.revokeObjectURL(u);trackUrls=[];
  pvUrl=URL.createObjectURL(b);V.replaceChildren(...subs.map(s=>{const t=el('track'),u=URL.createObjectURL(new Blob([s.vtt],{type:'text/vtt'}));trackUrls.push(u);t.kind='subtitles';t.label=s.label;t.src=u;return t}));
  V.src=pvUrl;V.load();V.playbackRate=V.defaultPlaybackRate=v.rate||1;setCc(v.cc??-1);$('cc').hidden=!subs.length;V.play().catch(()=>{})}
async function playVideo(id){
  const v=await vget(id);if(!v)return;if($('dlg').open)$('dlg').close();pv=v;v.opened=Date.now();$('vtitle').textContent=v.title;$('vnote').textContent='';
  remember();for(const n of ['library','discover','tabs'])$(n).hidden=true;$('player').hidden=false;slideIn($('player'),'rise');scrollTo(0,0);document.documentElement.classList.add('cinema');
  stopAt=null;drawMark();drawReel();V.playbackRate=V.defaultPlaybackRate=v.rate||1;$('rate').textContent=(v.rate||1)+'×';
  if(v.reel){if(v.seen){v.seen=false;v.pos=0}let t=v.pos||0,i=0;while(i<v.reel.length-1&&t>=v.reel[i].len){t-=v.reel[i].len;i++}await loadPart(i,Math.max(0,t-1))}
  else{let b;try{b=await vblob(v)}catch{}if(pv!==v)return;if(!b?.size){$('vnote').textContent='This video’s file is missing. Remove it and download it again.';return}setSource(b,v.subs||[],v)}
  try{navigator.mediaSession.metadata=new MediaMetadata({title:v.title,artist:v.by||'Carry-On',artwork:iconOf(v)?[{src:artUrl(iconOf(v))}]:v.poster?[{src:v.poster}]:[]})}catch{}vput(v)}
V.onloadedmetadata=()=>{if(!pv)return;if(pv.reel){const t=pv.reel[part].skip+partAt;if(t>.01){V.addEventListener('seeked',()=>moving=false,{once:true});V.currentTime=t}else moving=false;return}if(isFinite(V.duration))pv.dur=V.duration;if(pv.seen){pv.pos=0;pv.seen=false}if(pv.pos>5&&pv.pos<V.duration-5)V.currentTime=Math.max(0,pv.pos-3)};
const keepPlace=()=>{if(!pv||!V.currentTime)return;pv.pos=pv.reel?reelTime():V.currentTime;if(pv.dur&&pv.pos>pv.dur*.96)pv.seen=true;lastSave=Date.now();if(!pv.poster){const g=grab(V);if(g)pv.poster=g}return vput(pv).catch(()=>{})};
V.ontimeupdate=()=>{if(pv?.reel){if(!V.seeking&&!moving&&V.currentTime>=pv.reel[part].skip+pv.reel[part].len-.02)return nextPart();drawReel()}else if(pv?.markAt!=null)drawMark();if(stopAt!=null&&V.currentTime>=stopAt){stopAt=null;V.pause()}if(Date.now()-lastSave>5000)keepPlace()};V.onpause=keepPlace;V.onended=()=>{if(pv?.reel)nextPart();else keepPlace()};
V.onerror=()=>{if(pv&&V.src)$('vnote').textContent='This phone cannot play this file. Try “Smaller file” or another source.'};
document.addEventListener('visibilitychange',()=>{if(document.hidden)keepPlace();else if(working&&!lock)navigator.wakeLock?.request('screen').then(l=>{lock=l;l.addEventListener('release',()=>lock=null)}).catch(()=>{})});addEventListener('pagehide',keepPlace);
async function closePlayer(){V.pause();await keepPlace();pv=null;V.removeAttribute('src');V.replaceChildren();V.load();for(const u of [pvUrl,...trackUrls])if(u)URL.revokeObjectURL(u);pvUrl='';trackUrls=[];$('player').hidden=true;document.documentElement.classList.remove('cinema');tab('L')}
$('vback').onclick=closePlayer;$('back15').onclick=()=>pv?.reel?seekReel(reelTime()-15):V.currentTime=Math.max(0,V.currentTime-15);$('fwd15').onclick=()=>pv?.reel?seekReel(reelTime()+15):V.currentTime=Math.min(V.duration||1e9,V.currentTime+15);
const RATES=[1,1.25,1.5,1.75,2,.75];$('rate').onclick=()=>{const r=RATES[(RATES.indexOf(V.playbackRate)+1)%RATES.length];V.playbackRate=V.defaultPlaybackRate=r;$('rate').textContent=r+'×';if(pv){pv.rate=r;vput(pv)}};
function setCc(i){const t=[...V.textTracks];t.forEach((x,n)=>x.mode=n===i?'showing':'disabled');$('cc').textContent=t[i]?'Subtitles: '+t[i].label:'Subtitles off'}
$('cc').onclick=()=>{const n=V.textTracks.length,i=(pv.cc??-1)+1>=n?-1:(pv.cc??-1)+1;pv.cc=i;setCc(i);vput(pv)};
addEventListener('keydown',e=>{if(!pv||$('dlg').open)return;if(e.key==='Escape'&&!document.fullscreenElement)closePlayer()});

/* Anything still marked as downloading was cut off when the app closed. */
(async()=>{try{const a=await db(['videos'],'readonly',t=>t.objectStore('videos').getAll());for(const v of a)if(v.state!=='done'&&v.state!=='stopped'&&!jobs.has(v.id)){v.state='stopped';v.why='Interrupted';await vput(v)}}catch{}drawVideos()?.catch?.(()=>{})})();
