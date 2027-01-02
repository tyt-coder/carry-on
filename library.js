/* Carry-On library screen: a short home page, one filter per kind, automatic series, names and pictures.
   Loaded last; uses helpers from index.html and video.js. */

/* ---------- names: takes site names, quality tags and download codes out of a title ---------- */
const JUNK=/高清|超清|蓝光|藍光|1080|720p|2160|4k|\bhd\b|\bbd\b|web-?dl|bluray|x26[45]|h\.?26[45]|hevc|\baac\b|中字|国语|國語|粤语|完整版|无删减|未删减|在线|在線|免费|免費|观看|觀看|播放|下载|下載|全集|正版|watch|online|free|full (movie|hd)|official video/i;
const SITE=/(网|網|影院|影视|影視|视频|視頻|电影|電影|tv|\.(com|net|org|cc|tv|me|vip|top|xyz|io))$|youtube|bilibili|哔哩|嗶哩|优酷|爱奇艺|腾讯|vimeo|dailymotion/i;
function cleanTitle(t,host=''){
  const was=String(t||'').replace(/\s+/g,' ').trim(),core=host.replace(/^www\.|\.[a-z]+$/gi,'').split('.').pop().toLowerCase();let s=was.replace(/\.(mp4|m4v|mov|webm|mkv)$/i,'');
  s=s.replace(/\s*\[(?=[\w-]*\d)[\w-]{6,}\]\s*$/,'');if(!/\s/.test(s)){if(/_/.test(s))s=s.replace(/_+/g,'_');if((s.match(/\./g)||[]).length>2)s=s.replace(/\./g,' ')}
  s=s.replace(/[【\[（(《]([^】\]）)》]*)[】\]）)》]/g,(m,x)=>JUNK.test(x)?' ':m);
  let parts=s.split(/\s*[_|｜]+\s*|\s+[-–—]\s+|(?<=[\u4e00-\u9fff])\s*[-–—]+\s*(?=[\u4e00-\u9fff])/).map(x=>x.trim()).filter(Boolean);
  const bad=(x,end)=>SITE.test(x)||JUNK.test(x)&&x.replace(JUNK,'').replace(/[\s\d\W]/g,'').length<3||JUNK.test(x)&&/[\u4e00-\u9fff]/.test(x)&&x.length<9||end&&core.length>2&&x.toLowerCase().replace(/\s/g,'').includes(core);
  while(parts.length>1&&bad(parts[parts.length-1],true))parts.pop();while(parts.length>1&&bad(parts[0]))parts.shift();
  s=/_/.test(s)&&!/\s[-–—|｜]\s/.test(s)?parts.join(' '):parts.join(' - ');
  s=s.replace(/(在线观看|在線觀看|免费观看|免費觀看|高清完整版|完整版|高清版?|全集|免费在线|在线播放|正在播放)/g,' ').replace(/\b(2160p|1080p|720p|480p|web-?dl|bluray|brrip|x26[45]|h\.?26[45]|hevc|aac)\b/gi,' ').replace(/\s+/g,' ').replace(/^[\s\-–—_|·:：,，.]+|[\s\-–—_|·:：,，]+$/g,'');
  if(/^(videoplayback|index|master|playlist|video|movie|output|download|[0-9a-f-]{16,}|\d{8,})$/i.test(s))s='Video, '+new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  return s.length>1?s.slice(0,160):was||'Video'}
const tidyName=(t,host)=>prefs.tidy===false?String(t||'').trim():cleanTitle(t,host);

/* ---------- pictures chosen from the title ---------- */
const HINTS=[[/恐怖|惊悚|驚悚|鬼|灵异|靈異|僵尸|丧尸|horror|ghost|haunt|zombie|vampire/i,'👻'],[/悬疑|懸疑|侦探|偵探|推理|谋杀|探案|detective|myster|crime|murder|noir/i,'🕵️'],[/爱情|愛情|恋|戀|love|romance|wedding/i,'💕'],[/喜剧|喜劇|搞笑|脱口秀|相声|comed|funny|stand-?up/i,'😂'],[/武侠|武俠|功夫|江湖|剑|劍|kung ?fu|samurai|ninja|martial/i,'⚔️'],[/战争|戰爭|军|軍|\bwar\b|battle|army/i,'🪖'],[/太空|宇宙|星际|星際|火星|月球|space|nasa|moon|mars|orbit|rocket|apollo|star ?(wars|trek)/i,'🚀'],[/科幻|机器人|機器人|sci-?fi|robot|alien/i,'🤖'],[/动画|動畫|动漫|動漫|卡通|cartoon|anime|animat/i,'🎨'],[/美食|料理|做菜|烹|食谱|吃|cook|recipe|food|kitchen|bak(e|ing)/i,'🍜'],[/旅行|旅游|旅遊|游记|遊記|自驾|travel|trip|tour\b|vlog/i,'✈️'],[/音乐|音樂|演唱会|演唱會|歌|钢琴|music|concert|song|piano|guitar|live at/i,'🎵'],[/足球|篮球|籃球|比赛|比賽|体育|football|soccer|basketball|\bnba\b|match|sport/i,'⚽'],[/赛车|賽車|汽车|汽車|\bcars?\b|racing|formula/i,'🏎️'],[/编程|編程|代码|软件|程序|programming|coding|python|javascript|software|computer|linux/i,'💻'],[/数学|數學|微积分|代数|algebra|calculus|math/i,'📐'],[/物理|化学|化學|生物|科学|科學|physics|chemistry|biology|science/i,'🔬'],[/课|課|讲座|講座|教程|教学|教學|公开课|lecture|course|lesson|tutorial|how to|\bmit\b/i,'🎓'],[/历史|歷史|古代|王朝|history|ancient|empire/i,'🏛️'],[/自然|动物|動物|海洋|野生|nature|animal|wildlife|ocean|\bsea\b|forest/i,'🌿'],[/猫|貓|\bcats?\b|kitten/i,'🐱'],[/狗|犬|\bdogs?\b|puppy/i,'🐶'],[/新闻|新聞|news|newsreel/i,'📰'],[/游戏|遊戲|电竞|\bgam(e|ing)/i,'🎮'],[/瑜伽|健身|运动|yoga|workout|fitness/i,'🏋️'],[/纪录片|紀錄片|documentary/i,'🎥']];
const pickOf=(s,n)=>[...String(s)].reduce((a,c)=>(a*33+c.codePointAt(0))>>>0,11)%n;
function autoIcon(v){const t=cleanTitle(v.title||''),c=TINTS[pickOf(v.series||seriesOf(t)||t,TINTS.length)],ep=/第\s*(\d+)\s*[集话話期回讲講课課]/.exec(t)||/\b(?:s\d+\s*e|ep?(?:isode)?\.?\s*|lec(?:ture)?\.?\s*|part\s*)(\d+)\b/i.exec(t)||v.series&&/(\d+)\D*$/.exec(t),hit=HINTS.find(h=>h[0].test(t+' '+(v.series||'')));if(ep)return {k:'text',v:String(+ep[1]),c};if(hit)return {k:'text',v:hit[1],c};
  if(v.reel)return {k:'text',v:'✨',c};
  if(/^(Video(, .*)?|IMG[ _]?\d*)$/i.test(t))return {k:'icon',v:'play',c};
  const zh=t.replace(/第[\d一二三四五六七八九十百零]+[集话話期回讲講课課季]/g,'').match(/[\u4e00-\u9fff]{1,2}/);if(zh)return {k:'text',v:zh[0],c};
  const w=(t.match(/[\p{L}]+/gu)||[]).filter(x=>!/^(the|a|an|of|and|to|in|on|for)$/i.test(x));return w.length?{k:'text',v:(w[0][0]+(w[1]?.[0]||'')).toUpperCase(),c}:{k:'icon',v:'play',c}}
const iconOf=v=>v.icon?.k==='scene'?null:v.icon||(prefs.art==='scene'?null:autoIcon(v));

/* ---------- series: three or more titles that differ only by their number ---------- */
const seriesOf=t=>String(t||'').replace(/第\s*[\d一二三四五六七八九十百零〇两]+\s*[集话話期回讲講课課部章辑輯].*$/,'').replace(/\b(s\d+\s*e\d+|ep?(isode)?\.?\s*\d+|part\s*\d+|lec(ture)?\.?\s*\d+|vol(ume)?\.?\s*\d+)\b.*$/i,'').replace(/[\s·\-_.#(（:：,，]*\d+\s*[)）]?\s*$/,'').replace(/[\s·\-–_.#(（:：,，]+$/,'').trim();

/* ---------- drawing ---------- */
const lib={kind:'all',q:'',find:false},KINDS={video:['Videos','video','videos','watched'],book:['Books','book','books','finished'],blog:['Blogs','blog','blogs','finished']};
const DOTS='<svg viewBox="0 0 24 24"><path d="M6 12h0M12 12h0M18 12h0"/></svg>';
const dots=(label,f)=>{const x=el('button',null,'dots'),d=el('span');d.innerHTML=DOTS;x.append(d);x.setAttribute('aria-label','Options for '+label);x.onclick=f;return x};
function entry(x,video){return video?{type:'video',id:x.id,x,title:x.title,opened:x.opened||0,added:x.added||0,begun:x.pos>5&&!x.seen,done:!!x.seen,ready:x.state==='done',series:x.reel?'':x.series||seriesOf(x.title)}
  :{type:/^web:/.test(x.cat||'')?'blog':'book',id:x.id,x,title:T(x.title),opened:x.opened||0,added:parseInt(x.id)||0,begun:x.pct>0&&x.pct<.97,done:x.pct>=.97,ready:true,series:seriesOf(T(x.title))}}
const sigOf=i=>i.members?i.members.map(sigOf).join('~'):i.type==='video'?videoSig(i.x):[i.id,i.x.title,i.x.author,Math.round(i.x.pct*100),prefs.hans,i.x.cover?.data?.byteLength,i.x.ext].join('|');
function tileOf(i){const li=el('li');if(i.members){const t=tileOf(i.members.find(m=>!m.done)||i.members[0]).querySelector('.tile'),K=KINDS[i.type],b=el('button',null,'tile stack'+(i.type==='video'?' vstack':'')),seen=i.members.filter(m=>m.done).length;
    const face=i.members.find(m=>m.x.icon&&m.x.icon.k!=='scene'),pic=i.type==='video'&&prefs.art!=='scene'&&!face?stillOf({title:i.title,series:i.series}):t.firstElementChild;pic.querySelector?.('em')?.remove();b.append(pic,el('b',i.title),el('span',i.members.length+' '+K[2]+(seen?' · '+seen+' '+K[3]:'')));b.onclick=()=>openSeries(i);li.append(b);return li}
  if(i.type==='video')return videoTile(i.x);const s=i.x,pct=Math.round(s.pct*100);li.append(tile(s,pct>=97?'Finished':pct?pct+'%':'New',()=>openBook(s.id),s.pct<.97?s.pct:0),dots(s.title,()=>manage(s)));return li}
function openSeries(g){const ul=el('ul',null,'grid rows');ul.append(...[...g.members].sort((a,b)=>a.title.localeCompare(b.title,'zh',{numeric:true})).map(tileOf));sheet(g.title,ul)}
/* A series takes the place of its most recently opened member. */
function grouped(list){const by=new Map();for(const i of list)if(i.series.length>1){const k=i.type+'|'+i.series.toLowerCase();by.set(k,[...(by.get(k)||[]),i])}
  const out=[],used=new Set();for(const i of list){const k=i.type+'|'+i.series.toLowerCase(),m=by.get(k);if(!m||m.length<3){out.push(i);continue}if(used.has(k))continue;used.add(k);out.push({id:'g:'+k,type:i.type,title:i.type==='video'?cleanTitle(i.series):i.series,members:m,opened:Math.max(...m.map(x=>x.opened)),added:Math.max(...m.map(x=>x.added)),done:m.every(x=>x.done)})}return out}
const ORDER={recent:['Last opened',(a,b)=>b.opened-a.opened],added:['Newest',(a,b)=>b.added-a.added],name:['Name',(a,b)=>a.title.localeCompare(b.title,'zh',{numeric:true})]};
const fill=(box,list)=>keyed(box,list,i=>i.id,sigOf,tileOf);

/* The spot at the top: whatever was opened last and not finished, book or video. */
function drawNow(all){
  const open=all.filter(i=>i.ready&&!i.done&&!((i.x.hide||0)>=i.opened)),i=open.filter(x=>x.begun).sort((a,b)=>b.opened-a.opened)[0]||open.filter(x=>!x.begun).sort((a,b)=>b.added-a.added)[0],n=$('now');$('nowwrap').hidden=n.hidden=!i;if(!i)return;
  const s=i.type+sigOf(i);$('nowx').onclick=async()=>{const w=i.type==='video'?'videos':'state',f=await db([w],'readonly',t=>t.objectStore(w).get(i.id));if(f)await db([w],'readwrite',t=>t.objectStore(w).put({...f,hide:Math.max(Date.now(),f.opened||0)}));toast('Hidden here until you open it again.');showLibrary()};
  if(n._s===s)return;const old=n._u||[],hold=coverUrls;coverUrls=[];const v=i.type==='video',x=i.x,pct=v?(x.dur&&x.pos>5?x.pos/x.dur:0):x.pct,m=el('div'),bar=el('div',null,'bar'),f=el('i');f.style.width=pct*100+'%';bar.append(f);n.style.setProperty('--c',v?iconOf(x)?.c||'#1f3350':tone(x.title));
  const left=v?(x.dur?clock(Math.max(0,x.dur-(x.pos||0)))+(pct?' left':''):''):x.len?longTime(Math.round(x.len*(1-pct)/perMin(x.zh)))+' left':'';
  m.append(el('span',i.begun?v?'Continue watching':'Continue reading':'Ready to start'),el('b',i.title),el('span',[v?'':T(x.author),!v&&Math.round(pct*100)?Math.round(pct*100)+'%':'',left].filter(Boolean).join(' · ')));if(i.begun)m.append(bar);m.append(el('span',i.begun?'Continue':'Start','go'));
  n.replaceChildren(v?stillOf(x):coverOf(x),m);n.onclick=()=>v?playVideo(i.id):openBook(i.id);n._s=s;n._u=coverUrls;coverUrls=hold;old.forEach(URL.revokeObjectURL)}
async function paint(){
  const [b,v]=await Promise.all([states(),db(['videos'],'readonly',t=>t.objectStore('videos').getAll())]),all=[...b.map(x=>entry(x)),...v.map(x=>entry(x,true))].sort((a,z)=>z.opened-a.opened),of=k=>all.filter(i=>i.type===k),have=Object.keys(KINDS).filter(k=>of(k).length);
  $('empty').hidden=!!all.length;if(!all.length&&!$('fan').childElementCount)$('fan').replaceChildren(...[{title:'浮生六記',author:'沈復'},{id:'jules-verne_around-the-world-in-eighty-days_george-makepeace-towle',title:'Around the World in Eighty Days',author:'Jules Verne',lang:'en'},{title:'西遊記',author:'吳承恩'}].map(coverOf));
  if(lib.kind!=='all'&&!have.includes(lib.kind))lib.kind='all';$('lfind').hidden=!all.length;const q=fold(lib.q.trim()),home=lib.kind==='all'&&!q;
  $('kinds').hidden=lib.kind==='all'&&have.length<2&&all.length<7;const keys=['all',...have],ks=keys.map(k=>k+(k==='all'?'':of(k).length)+(k===lib.kind)).join();
  if($('kinds')._s!==ks){$('kinds')._s=ks;$('kinds').replaceChildren(...keys.map(k=>{const c=el('button',k==='all'?'All':KINDS[k][0]+' '+of(k).length);c.setAttribute('aria-pressed',k===lib.kind);c.onclick=()=>{lib.kind=k;if(scrollY>90)scrollTo(0,0);showLibrary();slideIn($('shelfarea'),'rise')};return c}))}
  drawNow(all);if(!home)$('nowwrap').hidden=true;drawWeek();if(!home)$('week').hidden=true;
  for(const [k,wrap,grid] of [['video','vids','vgrid'],['book','bookwrap','books'],['blog','blogwrap','blogs']]){const mine=of(k);$(wrap).hidden=!home||!mine.length;if(!home||!mine.length){if(!mine.length)fill($(grid),[]);continue}
    const g=grouped(mine),few=prefs.compact?5:k==='video'?4:6,rail=g.length>few,list=[...g.filter(i=>!i.done),...g.filter(i=>i.done)].slice(0,prefs.compact?5:12);$(grid).classList.toggle('rail',rail&&!prefs.compact);fill($(grid),list);
    $(wrap).querySelector('.sec button').hidden=!rail&&g.length===mine.length;$(wrap).querySelector('.sec button').onclick=()=>{lib.kind=k;scrollTo(0,0);showLibrary();slideIn($('shelfarea'),'from-r')}}
  $('full').hidden=home;if(!home){const found=(lib.kind==='all'?all:of(lib.kind)).filter(i=>!q||q.split(/\s+/).every(w=>fold(i.title+' '+(i.x.author||i.x.by||'')+' '+(i.x.series||'')).includes(w))),list=(q?found:grouped(found)).sort(ORDER[prefs.order||'recent'][1]),live=q?list:list.filter(i=>!i.done),done=q?[]:list.filter(i=>i.done);
    const rows=!!q||!!prefs.rows;for(const n of ['fullgrid','fulldone']){$(n).classList.toggle('rows',rows);$(n).classList.toggle('wide',lib.kind==='video')}
    fill($('fullgrid'),live);fill($('fulldone'),done);$('donebox').hidden=!done.length;$('donebox').firstElementChild.textContent=(lib.kind==='video'?'Watched':'Finished')+' · '+done.length;if(!live.length&&done.length)$('donebox').open=true;
    $('fullnote').textContent=q?list.length?list.length+(list.length===1?' result':' results'):'Nothing in your library matches.':'';$('tools').hidden=!!q;$('asrows').hidden=!!prefs.compact;$('asrows').textContent=prefs.rows?'Show as grid':'Show as list';$('order').value=prefs.order||'recent'}}
/* One redraw at a time; extra requests while one runs become a single follow-up. */
let painting=null,queued=null;
function renderLibrary(){return queued||(queued=(painting||Promise.resolve()).catch(()=>{}).then(()=>{painting=queued;queued=null;return paint()}))}

/* ---------- controls ---------- */
$('order').append(...Object.keys(ORDER).map(k=>{const o=el('option',ORDER[k][0]);o.value=k;return o}));$('order').onchange=()=>{prefs.order=$('order').value;applyPrefs();showLibrary()};
$('asrows').onclick=()=>{prefs.rows=!prefs.rows;applyPrefs();showLibrary()};
$('lfind').onclick=()=>{lib.find=!lib.find;$('lbox').hidden=!lib.find;$('lfind').setAttribute('aria-pressed',lib.find);if(lib.find)$('lq').focus();else{$('lq').value=lib.q='';showLibrary()}};
$('lq').oninput=()=>{lib.q=$('lq').value;showLibrary()};$('lq').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
const setView=()=>document.documentElement.classList.toggle('compact',!!prefs.compact);setView();
$('lmore').onclick=()=>{const a=el('button','Names and thumbnails','item'),b=el('button','Storage','item');a.onclick=()=>lookSheet();b.onclick=()=>storageSheet();const n=el('button','Version '+VERSION,'item');n.append(el('span',updateReady?'Version '+updateReady.version+' is ready':'What’s new, and updates','sub'));n.onclick=()=>versionSheet();const v=two([['Comfortable',false],['Compact',true]],!!prefs.compact,x=>{prefs.compact=x;applyPrefs();setView();showLibrary()});v.setAttribute('role','group');v.setAttribute('aria-label','Library view');v.style.margin='6px 0 12px';sheet('Library options',el('h3','View'),v,a,b,n)};
const allVideos=()=>db(['videos'],'readonly',t=>t.objectStore('videos').getAll());
const two=(opts,now,set)=>{const s=el('div',null,'seg'),bs=opts.map(([t,v])=>{const b=el('button',t);b.setAttribute('aria-pressed',v===now);b.onclick=()=>{set(v);bs.forEach((x,i)=>x.setAttribute('aria-pressed',opts[i][1]===v))};return b});s.append(...bs);return s};
async function lookSheet(){
  const go=el('button','Tidy the names I have now','main'),back=el('button','Put back the old names','ghost'),acts=el('div',null,'acts'),vs=await allVideos();acts.style.marginTop='18px';back.hidden=!vs.some(v=>v.was);acts.append(go,back);
  go.onclick=()=>tidySheet();back.onclick=async()=>{for(const v of await allVideos())if(v.was){const {was,...x}=v;const j=jobs.get(v.id)?.v;if(j){j.title=was;delete j.was}await vput({...x,title:was})}$('dlg').close();showLibrary();toast('Old names are back')};
  sheet('Names and thumbnails',el('h3','Thumbnails'),el('p','Automatic picks an emoji or initials from the title. Ones you set yourself stay as they are.','hint'),two([['Automatic','auto'],['Video scene','scene']],prefs.art==='scene'?'scene':'auto',v=>{prefs.art=v;applyPrefs();showLibrary()}),
    el('h3','Names of new videos'),el('p','Takes out site names, quality tags and download codes.','hint'),two([['Tidy for me',true],['Leave as is',false]],prefs.tidy!==false,v=>{prefs.tidy=v;applyPrefs()}),acts)}
async function tidySheet(){
  const list=(await allVideos()).map(v=>({v,to:cleanTitle(v.title,(()=>{try{return new URL(v.link).hostname}catch{return ''}})())})).filter(x=>x.to!==x.v.title);if(!list.length)return sheet('Tidy names',el('p','Your video names already look tidy.'));
  const box=el('div',null,'picks'),go=el('button','','main'),picks=list.map(x=>{const l=el('label',null,'pick'),c=el('input'),s=el('span',x.to),o=el('small',x.v.title,'sub');o.style.cssText='display:block;text-decoration:line-through';c.type='checkbox';c.checked=true;c.onchange=count;s.append(o);l.append(c,s);box.append(l);return {...x,c}});
  function count(){const n=picks.filter(p=>p.c.checked).length;go.textContent=n?'Change '+n+(n===1?' name':' names'):'Choose names';go.disabled=!n}count();
  go.onclick=async()=>{go.disabled=true;let n=0;for(const p of picks)if(p.c.checked){const f=await vget(p.v.id);if(!f)continue;const j=jobs.get(f.id)?.v;if(j){j.was??=j.title;j.title=p.to}await vput({...f,was:f.was??f.title,title:p.to});n++}$('dlg').close();showLibrary();toast(n+(n===1?' name':' names')+' tidied')};
  sheet('Tidy names',el('p','Untick any you want to keep.','hint'),box,go)}
showLibrary().catch(()=>toast('Storage is unavailable. Private browsing can cause this.'));
