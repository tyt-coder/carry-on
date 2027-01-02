/* Carry-On blogs: lists every post of a blog fast, searches it as you type, and saves the chosen posts as a book.
   Blogger and WordPress publish their posts as data, so a whole blog takes seconds. Other sites are read page by page,
   several at a time, helped by the site's own map. Only public pages; no cookies or logins are sent. */

/* ---------- Blogger data comes as a script, so it runs in a sealed frame that cannot touch this app ---------- */
function sealed(url,ms=15000){return new Promise((ok,no)=>{const f=document.createElement('iframe');f.sandbox='allow-scripts';f.hidden=true;
  const end=(g,x)=>{clearTimeout(t);removeEventListener('message',hear);f.remove();g(x)},hear=e=>{if(e.source!==f.contentWindow)return;e.data?.ok?end(ok,e.data.ok):end(no,Error('That page could not be read.'))},t=setTimeout(()=>end(no,Error('That site did not respond.')),ms);addEventListener('message',hear);
  f.srcdoc='<script>function cb(x){parent.postMessage({ok:x},"*")}<\/script><script src="'+esc(url).replace(/"/g,'&quot;')+'" onerror="parent.postMessage({no:1},\'*\')"><\/script><script>parent.postMessage({no:1},"*")<\/script>';document.body.append(f)})}
/* Runs jobs a few at a time and keeps going while "alive" says so. */
async function several(list,n,job,alive=()=>true){let i=0;await Promise.all([...Array(Math.min(n,list.length))].map(async()=>{while(i<list.length&&alive()){const k=i++;await job(list[k],k)}}))}
/* Busy servers refuse now and then, so wait a little longer each time before giving up. */
const twice=async f=>{for(const ms of [600,2000,5000])try{return await f()}catch{await sleep(ms+Math.random()*400)}return f()};
const urlDate=u=>{const m=/\/((?:19|20)\d\d)[\/-](0?[1-9]|1[0-2])(?:[\/-](0?[1-9]|[12]\d|3[01])(?=[\/-]))?(?=\D|$)/.exec(u);return m?m[1]+'-'+m[2].padStart(2,'0')+(m[3]?'-'+m[3].padStart(2,'0'):''):''};
const fromHtml=(title,date,html,url)=>{const a=readArticle('<title>'+esc(title)+'</title><article class="content">'+html+'</article>',url);return a.len>=40?chapter(title,date,a.html,url,a.len):null};

/* ---------- sources: each can list(), find(words) and read(posts) ---------- */
async function bloggerSource(u){
  const base=u.origin.replace('http:','https:')+'/feeds/posts/',get=(kind,more)=>sealed(base+kind+'?alt=json-in-script&callback=cb'+more).then(d=>{if(!d?.feed&&!d?.entry)throw Error('That page could not be read.');return d});
  const post=e=>{const l=(e.link||[]).find(x=>x.rel==='alternate');return l&&{id:/post-(\d+)$/.exec(e.id.$t)?.[1],title:(e.title?.$t||'').trim()||l.title||'Untitled',url:l.href.replace(/^http:/,'https:'),date:(e.published?.$t||'').slice(0,10),tags:(e.category||[]).map(c=>c.term),sum:e.summary?.$t||''}},posts=(d,at)=>(d.feed.entry||[]).map((e,i)=>{const p=post(e);if(p&&at)p.pos=at+i;return p}).filter(Boolean);
  const page=i=>get('summary','&orderby=published&max-results=150&start-index='+i),d=await(/(^|\.)blogspot\./.test(u.hostname)?twice(()=>page(1)):page(1)),total=+d.feed.openSearch$totalResults.$t,label=/\/search\/label\/([^\/?]+)/.exec(u.pathname)?.[1];
  return {name:d.feed.title?.$t||u.hostname,total,topic:label&&decodeURIComponent(label.replace(/\+/g,' ')),max:1000,deep:true,
    async list(emit,alive){const first=posts(d,1);emit(first);const at=[];for(let i=first.length+1;i<=total&&first.length;i+=150)at.push(i);let lost=0;await several(at,5,async i=>{try{emit(posts(await twice(()=>page(i)),i))}catch{lost+=150}},alive);return {lost}},
    async find(q){const out=[];for(let i=1;i<2000;){const r=await get('summary','&max-results=500&start-index='+i+'&q='+encodeURIComponent(q)),p=posts(r);out.push(...p);i+=p.length;if(!p.length||i>+r.feed.openSearch$totalResults.$t)break}return out},
    /* Full posts come 50 at a time by their place in the blog. Lone ones, and any that moved, are fetched by number. */
    async read(list,got,alive){const left=new Map(list.map((p,k)=>[p.id,k])),groups=new Map(),give=(e,k)=>{const p=list[k];left.delete(p.id);got(k,fromHtml(p.title,p.date,e.content?.$t||e.summary?.$t||'',p.url))};for(const p of list)if(p.pos){const g=Math.floor((p.pos-1)/50);groups.set(g,(groups.get(g)||0)+1)}
      await several([...groups].filter(g=>g[1]>2).map(g=>g[0]),3,async g=>{try{const r=await twice(()=>get('default','&orderby=published&max-results=50&start-index='+(g*50+1)));for(const e of r.feed.entry||[]){const k=left.get(/post-(\d+)$/.exec(e.id.$t)?.[1]);if(k!=null)give(e,k)}}catch{}},alive);
      await several([...left.values()],3,async k=>{try{give((await twice(()=>get('default/'+list[k].id,''))).entry,k)}catch{got(k,null)}},alive)}}}
async function wpSource(u){
  const seg=u.pathname.split('/').filter(Boolean)[0],bases=[u.origin,...(seg&&!/\./.test(seg)?[u.origin+'/'+seg]:[])],F='&_fields=id,title,link,date,categories';
  const ask=(b,q)=>fetch(b+'/wp-json/wp/v2/'+q,{credentials:'omit',signal:AbortSignal.timeout?.(20000)});
  const [b,r,first]=await Promise.any(bases.map(async b=>{const r=await fetch(b+'/wp-json/wp/v2/posts?per_page=100&page=1'+F,{credentials:'omit',signal:AbortSignal.timeout?.(8000)}),j=await r.json();if(!r.ok||!Array.isArray(j)||!j.length)throw Error();return [b,r,j]}));
  const total=+r.headers.get('x-wp-total')||0,cats=new Map();let topic='';const kinds=ask(b,'categories?per_page=100&orderby=count&order=desc&_fields=id,name,slug').then(r=>r.json()).then(j=>{for(const c of j){cats.set(c.id,wpText(c.name));if(u.pathname.split('/').includes(c.slug)&&/\/category\//.test(u.pathname))topic=cats.get(c.id)}}).catch(()=>{});await kinds;
  const post=p=>({id:p.id,title:wpText(p.title?.rendered)||'Untitled',url:p.link,date:(p.date||'').slice(0,10),tags:(p.categories||[]).map(i=>cats.get(i)).filter(Boolean)}),page=async(n,q='')=>{const r=await ask(b,'posts?per_page=100&page='+n+F+q);if(r.status===400)return [];if(!r.ok)throw Error('That page could not be read.');return (await r.json()).map(post)};
  const site=ask(b,'../../?_fields=name').then(r=>r.json()).then(j=>wpText(j.name)).catch(()=>'');
  return {name:await site||hostOf(u.href),total,topic,max:1000,deep:true,
    async list(emit,alive){emit(first.map(post));let lost=0;if(total){const at=[];for(let n=2;n<=Math.ceil(total/100);n++)at.push(n);await several(at,4,async n=>{try{emit(await twice(()=>page(n)))}catch{lost+=100}},alive)}else for(let n=2;first.length===100&&alive();n++){const p=await page(n);emit(p);if(p.length<100)break}return {lost}},
    async find(q){const out=[];for(let n=1;n<=5;n++){const p=await page(n,'&search='+encodeURIComponent(q));out.push(...p);if(p.length<100)break}return out},
    async read(list,got,alive){const parts=[];for(let i=0;i<list.length;i+=20)parts.push(i);await several(parts,3,async i=>{const part=list.slice(i,i+20);let by=new Map();try{const j=await twice(async()=>{const r=await ask(b,'posts?per_page=20&include='+part.map(p=>p.id).join(',')+'&_fields=id,content');if(!r.ok)throw Error();return r.json()});by=new Map(j.map(p=>[p.id,p.content?.rendered||'']))}catch{}part.forEach((p,k)=>got(i+k,by.has(p.id)?fromHtml(p.title,p.date,by.get(p.id),p.url):null))},alive)}}}
/* Blogs hosted by WordPress.com answer at a shared address instead. */
async function wpcomSource(u){
  const base='https://public-api.wordpress.com/rest/v1.1/sites/'+u.hostname,get=async(q,ms=20000)=>{const r=await fetch(base+q,{credentials:'omit',signal:AbortSignal.timeout?.(ms)});if(!r.ok)throw Error('That page could not be read.');return r.json()},F='&fields=ID,title,URL,date,categories';
  const post=p=>({id:p.ID,title:wpText(p.title)||'Untitled',url:p.URL.replace(/^http:/,'https:'),date:(p.date||'').slice(0,10),tags:Object.keys(p.categories||{}).map(wpText)}),d=await get('/posts/?number=100'+F,8000);if(!d.posts?.length)throw Error();const info=await get('?fields=name',8000).catch(()=>({}));
  return {name:wpText(info.name)||hostOf(u.href),total:d.found,max:1000,deep:true,
    async list(emit,alive){emit(d.posts.map(post));const at=[];for(let i=100;i<d.found;i+=100)at.push(i);let lost=0;await several(at,6,async i=>{try{emit((await twice(()=>get('/posts/?number=100&offset='+i+F))).posts.map(post))}catch{lost+=100}},alive);return {lost}},
    async find(q){const out=[];for(let i=0;i<500;i+=100){const r=await get('/posts/?number=100&offset='+i+'&search='+encodeURIComponent(q)+F);out.push(...r.posts.map(post));if(r.posts.length<100)break}return out},
    read:(list,got,alive)=>several(list,6,async(p,k)=>{let c=null;try{c=fromHtml(p.title,p.date,(await twice(()=>get('/posts/'+p.id+'?fields=ID,content'))).content||'',p.url)}catch{}got(k,c)},alive)}}

/* ---------- any other site ---------- */
/* A readable name from an address such as /2024/05/my-first-trip, for posts only known from the site map */
function slugTitle(u){let s=new URL(u).pathname.split('/').filter(Boolean).pop()||'';try{s=decodeURIComponent(s)}catch{}s=s.replace(/\.\w{2,5}$/,'').replace(/[-_+]+/g,' ').replace(/\b(?=\w*\d)[0-9a-f]{8,}\b|^\d+ |(?<= )\d{5,}$/gi,' ').replace(/\s+/g,' ').trim();
  return /[\u3040-\u9fff]{2,}/.test(s)||(s.match(/[\p{L}]{2,}/gu)||[]).length>1?s[0].toUpperCase()+s.slice(1):''}
async function siteMap(origin,shape,alive){
  const locs=t=>{const d=xml(t);return {index:tags(d,'sitemap').length>0,list:tags(d,'loc').map(n=>n.textContent.trim())}},read=u=>webGet(u,undefined,{alive}).then(t=>locs(t.slice(Math.max(0,t.search(/<(\?xml|urlset|sitemapindex)/i)))));
  let m=await read(origin+'/sitemap.xml'),urls=m.list;if(m.index){const good=urls.filter(u=>/post|article|blog|entr|news|essay|story/i.test(u.split('/').pop())&&!/tag|categor|author|page-|image|video/i.test(u.split('/').pop())),pick=(good.length?good:urls).slice(-8);urls=[];await several(pick,4,async u=>{try{urls.push(...(await read(u)).list)}catch{}},alive)}
  return urls.map(u=>{try{const x=new URL(u);x.hash='';return shapeOf(x)===shape&&hostOf(x.href)===hostOf(origin)?x.href:''}catch{return ''}}).filter(Boolean)}
/* Turns ".../page/2" into a maker of ".../page/N", so pages can be fetched side by side instead of one after another */
function pageMaker(next,here){const m=/^(.*(?:page|paged|pg|index|list|[?&]p)[\/=_-]?)(\d+)(\D*)$/i.exec(next);if(!m)return null;const n=+m[2],c=here.startsWith(m[1])&&/^\d+/.exec(here.slice(m[1].length));if(n!==(c?+c[0]+1:2))return null;return {from:n,of:k=>m[1]+k+m[3],num:u=>u.startsWith(m[1])&&u.endsWith(m[3])&&/^\d+$/.test(u.slice(m[1].length,u.length-m[3].length||undefined))?+u.slice(m[1].length,u.length-m[3].length||undefined):0}}
async function pageSource(u,say,alive){
  const text=await webGet(u.href,say,{alive,first:true});let idx=readIndex(text,u.href),page=null;
  if(!/^\s*<(\?xml|rss|feed)/i.test(text)){const a=readArticle(text,u.href);if(a.len>300)page={...a,url:u.href}}
  if(idx.posts.length<3&&idx.feed)try{const f=readIndex(await webGet(idx.feed,say,{alive,first:true}),u.href);if(f.posts.length>idx.posts.length)idx={...idx,...f,name:idx.name,next:idx.next,dates:idx.dates||[],hrefs:idx.hrefs||[]}}catch{}
  const front=new Set(idx.posts.map(p=>p.url)),done=new Set([u.href]),known=new Set(front),todo=[],want=x=>{if(x&&!done.has(x)){done.add(x);todo.push(x)}},mark=p=>({...p,date:p.date||urlDate(p.url),tags:[]});
  let mapped=false,full=false,maker=!idx.archive&&idx.next?pageMaker(idx.next,u.href):null,k=maker?.from||0,last=0,dry=0,stop=Infinity;
  if(maker)for(const h of idx.hrefs||[])last=Math.max(last,maker.num(h));
  want(idx.archive);for(const d of idx.dates||[])want(d);if(!maker&&!todo.length)want(idx.next);
  const paging=()=>!!maker&&!full&&dry<2&&k<=stop&&!(last&&k>last&&dry),nextUrl=()=>{if(todo.length)return todo.shift();if(paging()){const x=maker.of(k++);done.add(x);return x}return null},left=()=>!mapped&&(todo.length>0||paging());
  const src={name:idx.name,page,total:0,max:200,deep:!!idx.box,slow:true,
    /* One round reads up to 40 list pages, six at a time. */
    async list(emit,alive){
      if(!src.map){emit(idx.posts.map(mark));src.map=Promise.resolve();if(idx.shape&&(left()||idx.posts.length>7)&&!/\?/.test(idx.shape.replace(/\?$/,'')))src.map=siteMap(u.origin,idx.shape,alive).then(list=>{const named=list.map(x=>({title:slugTitle(x),url:x})).filter(p=>p.title);if(list.length>=front.size&&named.length>list.length*.8){mapped=true;emit(named.map(p=>({...mark(p),guess:true})));src.total=new Set([...known,...list]).size}}).catch(()=>{}).then(()=>{if(!alive())src.map=null})}
      let budget=40,bad=0;const worker=async()=>{while(budget>0&&alive()&&!mapped){const x=nextUrl();if(!x)return;budget--;
          try{const i=readIndex(await webGet(x,undefined,{alive}),x),fresh=i.posts.filter(p=>!known.has(p.url));for(const p of fresh)known.add(p.url);emit(i.posts.map(mark));
            if(x===idx.archive&&i.posts.length>front.size){todo.length=0;maker=null;if(i.next)want(i.next);else full=true}for(const d of i.dates||[])if(x===idx.archive||maker===null)want(d);if(maker){if(!fresh.length)dry++;if(!i.next)stop=Math.min(stop,maker.num(x));for(const h of i.hrefs||[])last=Math.max(last,maker.num(h))}else want(i.next)}
          catch(e){if(!alive()){todo.unshift(x);return}if(e instanceof NeedReader)throw e;if(maker&&maker.num(x))dry++;if(++bad>4)return}}};
      /* Workers can run dry while another is about to find more pages, so go round again until nothing is left. */
      let before;do{before=budget;await Promise.all([...Array(6)].map(worker))}while(budget>0&&budget<before&&bad<5&&alive()&&left());await src.map;return {more:left()&&alive()}},
    async find(q,alive){const a=idx.box(q),i=readIndex(await webGet(a,undefined,{alive,first:true}),a);return i.posts.every(p=>front.has(p.url))?[]:i.posts.map(mark)},
    read:(list,got,alive)=>several(list,6,async(p,n)=>{let c=null;try{const a=await wholeArticle(p.url,()=>{},{alive});if(a.len>=40)c=chapter(!p.guess&&p.title.length>a.title.length&&p.title.includes(a.title)?p.title:a.title,a.date||p.date,a.html,p.url,a.len)}catch(e){if(e instanceof NeedReader)throw e;if(!alive())return}got(n,c)},alive)};
  return src}

/* Blogs opened since the app was started stay ready in memory, so going back to one is instant. Nothing is written down. */
const opened=new Map();
async function findSource(href,say,alive){
  const u=new URL(href),tries=/(^|\.)blogspot\./.test(u.hostname)?[bloggerSource]:/\.wordpress\.com$/.test(u.hostname)?[wpcomSource]:[wpSource,wpcomSource,bloggerSource];
  try{return await Promise.any(tries.map(f=>f(u)))}catch{}
  return pageSource(u,say,alive)}

/* ---------- the screen ---------- */
function webSheet(start=''){
  const box=el('div'),form=el('form'),url=el('input'),go=el('button','Open','main'),out=el('div');let run=0,watch=null;const live=me=>()=>me===run&&box.isConnected&&$('dlg').open;
  form.noValidate=true;url.type='url';url.placeholder='https://example.com/blog';url.value=start;url.setAttribute('aria-label','Blog or page address');url.autocapitalize='off';url.autocomplete='off';url.className='field';form.className='linkrow';form.append(url,go);
  box.append(el('p','Paste a blog, a list of posts or a single page. You get the writing without adverts, menus or pop-ups.','hint'),form,out);
  const fail=(e,retry)=>{if(e instanceof NeedReader){const ok=el('button','Allow and continue','main');ok.onclick=()=>{prefs.reader=true;applyPrefs();retry()};
      out.replaceChildren(el('h3','This site needs a helper'),el('p','Most sites stop apps from reading their pages directly. Carry-On can use Jina Reader, a free outside service, to fetch them. It sees the addresses of pages you save, but not your library. Avoid private or login-only links.'),ok)}
    else out.replaceChildren(el('p',/^(You|That|The) /.test(e.message)?e.message:'That page could not be read.'))};
  async function open(){
    let u=url.value.trim();if(!u)return;if(!/^https?:\/\//i.test(u))u='https://'+u;try{u=new URL(u).href}catch{out.replaceChildren(el('p','That does not look like a web address.'));return}
    const me=++run,say=m=>{if(me===run)out.replaceChildren(el('div',null,'working'),el('p',m,'hint'))};go.disabled=true;say('Opening…');
    try{const key=u.split('#')[0];let s=opened.get(key);if(!s){s=await findSource(u,say,live(me));s.all=new Map();s.hits=new Map();s.picked=new Set();if(me!==run)return;opened.set(key,s);if(opened.size>6)opened.delete(opened.keys().next().value)}
      if(me===run)show(u,s)}
    catch(e){if(me===run)fail(e,open)}finally{go.disabled=false}}
  /* One page on its own, or the page the link pointed at inside a blog */
  function pageCard(u,pg,s){const d=el('div',null,'onepage'),b=el('button','Save this page','main');d.append(el('h3',pg.title),...(pg.len?[el('p',(isZh(pg.title)?pg.len.toLocaleString('en')+' 字':longTime(Math.round(pg.len/1100)))+' on this page','hint')]:[]),b);
    b.onclick=async()=>{b.disabled=true;b.textContent='Saving…';try{let c=null;if(pg.post){await s.read([pg.post],(k,x)=>c=x);if(!c)throw Error('That page could not be read.')}else{const a=pg.next?await wholeArticle(u,()=>{}):pg;c=chapter(a.title,a.date,a.html,u,a.len)}
        const id=await keep({id:'web:'+u+':'+Date.now(),title:pg.title,author:hostOf(u)},asBook([c]),u);$('dlg').close();await openBook(id)}catch(e){fail(e,()=>show(u,s))}};return d}
  function show(u,s){
    const me=++run,alive=live(me);watch?.disconnect();const top=el('div'),count=el('p','','hint blogcount'),bar=el('div',null,'bar thin'),fill=el('i'),look=el('div',null,'bloglook'),q=el('input'),note=el('p','','hint blognote'),tools=el('div',null,'chips'),topic=el('select'),year=el('select'),order=el('select'),list=el('div',null,'picks bloglist'),end=el('div'),more=el('button','Load older posts','ghost'),foot=el('div',null,'blogfoot'),all=el('button','Select all','ghost'),save=el('button','','main');
    q.type='search';q.className='field';q.placeholder='Search posts';q.setAttribute('aria-label','Search posts');q.autocomplete='off';q.enterKeyHint='search';note.setAttribute('role','status');fill.style.width='0';bar.append(fill);more.hidden=true;topic.setAttribute('aria-label','Topic');year.setAttribute('aria-label','Year');order.setAttribute('aria-label','Order');order.append(new Option('Newest first','new'),new Option('Oldest first','old'));
    tools.append(topic,year,order);look.append(q,tools);foot.append(all,save);
    let busy=false,hunting='',unread='',shown=60,now=[],sig='',timer,facets='',want=s.topic||'',lost=0,older=false;const rows=new Map(),path=new URL(u).pathname;
    const add=ps=>{for(const p of ps){if(!p.url)continue;const had=s.all.get(p.url);if(had){if(had.guess&&!p.guess){had.title=p.title;had.guess=false;had.low=fold(p.title);rows.delete(p.url)}continue}p.n=s.all.size;p.low=fold(p.title+' '+(p.tags||[]).join(' '));p.in=p.sum?fold(p.sum):'';s.all.set(p.url,p)}soon()};
    const words=()=>fold(q.value.trim()).split(/\s+/).filter(Boolean),key=()=>fold(q.value.trim());
    const fits=p=>(!topic.value||p.tags.includes(topic.value))&&(!year.value||p.date.startsWith(year.value));
    const match=()=>{const w=words(),hit=s.hits.get(key()),l=[];for(const p of s.all.values()){if(!fits(p))continue;const t=!w.length||w.every(x=>p.low.includes(x));if(t||hit?.has(p.url)||p.in&&w.every(x=>p.low.includes(x)||p.in.includes(x)))l.push([p,t])}
      const d=order.value==='old'?-1:1;return l.sort(([a],[b])=>a.date&&b.date&&a.date!==b.date?(a.date<b.date?d:-d):(a.n-b.n)*d)};
    const row=(p,t)=>{let r=rows.get(p.url);if(!r){r=el('label',null,'pick');r.c=el('input');r.c.type='checkbox';r.c.onchange=()=>{r.c.checked?s.picked.add(p.url):s.picked.delete(p.url);tally()};r.t=el('span');r.append(r.c,r.t);rows.set(p.url,r)}
      const w=words(),k=w.join(' ')+t;if(r.k!==k){r.k=k;const b=el('span');let low=fold(p.title),at=0;const cuts=low.length===p.title.length?w.flatMap(x=>{const o=[];for(let i=low.indexOf(x);i>=0;i=low.indexOf(x,i+x.length))o.push([i,i+x.length]);return o}).sort((a,b)=>a[0]-b[0]):[];for(const [i,j] of cuts){if(i<at)continue;b.append(p.title.slice(at,i),el('mark',p.title.slice(i,j)));at=j}b.append(p.title.slice(at));
        r.t.replaceChildren(b,el('small',[p.date,(p.tags||[]).slice(0,2).join(', '),t?'':'Found in the text'].filter(Boolean).join(' · '),'sub'))}r.c.checked=s.picked.has(p.url);return r};
    const tally=()=>{const n=s.picked.size,vis=now.length,on=vis&&now.every(([p])=>s.picked.has(p.url));all.hidden=!vis;all.textContent=on?'Clear '+(vis===1?'it':'all '+vis.toLocaleString('en')):'Select '+(vis===1?'it':'all '+vis.toLocaleString('en'));save.textContent=n>s.max?'Choose up to '+s.max.toLocaleString('en'):n?'Save '+n.toLocaleString('en')+(n===1?' post':' posts'):'Choose posts';save.disabled=!n||n>s.max};
    const filters=()=>{const t=new Map(),y=new Map();for(const p of s.all.values()){for(const x of p.tags||[])t.set(x,(t.get(x)||0)+1);const a=p.date.slice(0,4);if(a)y.set(a,(y.get(a)||0)+1)}const k=t.size+'|'+y.size+'|'+s.all.size;if(k===facets||document.activeElement===topic||document.activeElement===year)return;facets=k;
      const set=(x,first,o)=>{const was=x.value||(x===topic?want:'');x.replaceChildren(new Option(first,''),...o.map(([v,n])=>new Option(v+' ('+n.toLocaleString('en')+')',v)));if([...x.options].some(z=>z.value===was))x.value=was;x.hidden=o.length<2&&!x.value};
      set(topic,'All topics',[...t].sort((a,b)=>b[1]-a[1]).slice(0,80));set(year,'Any year',[...y].sort((a,b)=>b[0].localeCompare(a[0])))};
    /* Draws only the rows near the screen, so ten thousand posts filter as fast as ten. */
    const draw=()=>{clearTimeout(timer);timer=0;if(!box.isConnected)return;filters();now=match();const part=now.slice(0,shown),k=part.map(([p,t])=>p.url+t+p.guess).join()+key()+[...s.picked].length;if(k!==sig){sig=k;list.replaceChildren(...part.map(([p,t])=>row(p,t)))}
      const n=s.all.size,total=Math.max(n,s.total||0),c=x=>x.toLocaleString('en'),ys=[...year.options].map(o=>o.value).filter(Boolean);count.textContent=busy?s.total?'Loading '+c(n)+' of '+c(total)+' posts…':'Loading, '+c(n)+' posts so far…':c(n)+(n===1?' post':' posts')+(ys.length>1?' · '+ys[ys.length-1]+' to '+ys[0]:'')+(lost?' · about '+c(lost)+' did not load':'')+(older?' · older ones not loaded yet':'');
      bar.classList.toggle('idle',!busy);fill.style.width=busy?s.total?n/total*100+'%':'35%':'100%';more.hidden=busy||!older;const w=key(),bodies=now.filter(x=>!x[1]).length;note.textContent=!w&&!topic.value&&!year.value?'':c(now.length)+(now.length===1?' match':' matches')+(bodies?', '+c(bodies)+' inside the text':'')+(hunting&&hunting===w?' · searching inside posts…':busy?' so far':'')+(!w||hunting||busy?'':unread===w?' · could not search inside the posts':s.deep?'':' · by title only');tally()};
    const soon=()=>{timer||=setTimeout(draw,120)};
    /* As you type: titles at once, then inside every post through the blog's own search. */
    let typing=0;const hunt=async()=>{const k=key(),raw=q.value.trim();if(!s.deep||!k||s.hits.has(k)||k.length<(/[\u3040-\u9fff]/.test(k)?1:3))return;hunting=k;draw();try{const got=new Set();for(const w of await spellings(raw)){const r=await s.find(w,alive);add(r);for(const p of r)got.add(p.url)}s.hits.set(k,got);unread=''}catch(e){if(!alive())return;if(e instanceof NeedReader)return fail(e,()=>show(u,s));unread=k}if(hunting===k)hunting='';if(alive())draw()};
    q.oninput=()=>{shown=60;draw();clearTimeout(typing);typing=setTimeout(hunt,s.slow?900:350)};q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();q.blur();clearTimeout(typing);hunt()}};
    topic.onchange=year.onchange=order.onchange=()=>{want='';shown=60;draw()};
    all.onclick=()=>{const on=now.every(([p])=>s.picked.has(p.url));for(const [p] of now)on?s.picked.delete(p.url):s.picked.add(p.url);for(const [v,r] of rows)r.c.checked=s.picked.has(v);tally()};
    save.onclick=()=>{const chosen=[...s.all.values()].filter(p=>s.picked.has(p.url)),d=order.value==='old'?-1:1;chosen.sort((a,b)=>a.date&&b.date&&a.date!==b.date?(a.date<b.date?d:-d):(a.n-b.n)*d);nameStep(u,s,chosen,order.value)};
    const load=async()=>{busy=true;older=false;draw();try{const r=await s.list(add,alive);lost+=r?.lost||0;older=!!r?.more;if(alive())s.ready=!older}catch(e){if(e instanceof NeedReader&&alive())return fail(e,()=>show(u,s))}busy=false;if(!alive())return;
      const p=[...s.all.values()].find(p=>p.url&&path.length>1&&new URL(p.url).pathname===path);if(p&&!s.page){s.page={title:p.title,post:p};top.replaceChildren(pageCard(u,s.page,s))}
      if(!s.all.size||s.slow&&s.page&&s.all.size<2){look.hidden=list.hidden=foot.hidden=count.hidden=bar.hidden=true;if(!s.page)top.replaceChildren(el('p','No readable text or posts were found there. The page may need a login, or build itself with scripts.'))}draw()};
    more.onclick=load;if(s.page)top.append(pageCard(u,s.page,s));$('dt').textContent=s.name.slice(0,60);
    out.replaceChildren(top,count,bar,look,note,list,end,more,foot);watch=new IntersectionObserver(e=>{if(e[0].isIntersecting&&now.length>shown){shown+=80;draw()}},{root:$('dlg'),rootMargin:'900px'});watch.observe(end);
    look.style.top=$('dlg').querySelector('.head').offsetHeight-1+'px';if(s.ready){draw()}else load()}
  function nameStep(u,s,chosen,order){
    const f=el('form'),n=el('input'),l=el('label','Book title','hint'),ok=el('button','Save as a book','main'),back=el('button','Back to the list','ghost'),acts=el('div',null,'acts'),years=chosen.map(p=>p.date.slice(0,4)).filter(Boolean).sort();run++;watch?.disconnect();
    n.className='field';n.type='text';n.maxLength=120;n.value=s.name.slice(0,80);n.setAttribute('aria-label','Book title');l.append(n);back.type='button';back.onclick=()=>show(u,s);acts.append(ok,back);f.append(l,acts);f.onsubmit=e=>{e.preventDefault();collect(u,s,chosen,n.value.trim()||s.name)};
    const wait=s.slow&&viaReader(chosen[0].url)?Math.ceil(Math.max(0,chosen.length-15)/18):0;
    out.replaceChildren(el('h3',chosen.length===1?'1 post':chosen.length.toLocaleString('en')+' posts'),el('p',[years.length?years[0]===years[years.length-1]?years[0]:years[0]+' to '+years[years.length-1]:'',order==='old'?'oldest first':'newest first',wait?'about '+wait+' min to save':''].filter(Boolean).join(' · '),'hint'),f);$('dlg').scrollTop=0}
  async function collect(u,s,posts,title){
    const me=++run,p=el('p','','hint'),bar=el('div',null,'bar'),i=el('i'),stop=el('button','Stop and keep what’s done','ghost');let halt=false,lock,done=0,skipped=0;bar.append(i);stop.style.marginTop='18px';stop.onclick=()=>{halt=true;stop.disabled=true;stop.textContent='Stopping…'};p.setAttribute('role','status');
    out.replaceChildren(el('h3','Saving “'+title+'”'),p,bar,stop,el('p','Keep this screen open until it finishes.','hint'));try{lock=await navigator.wakeLock?.request('screen')}catch{}
    const ch=Array(posts.length),alive=()=>!halt&&me===run&&box.isConnected,tell=()=>{i.style.width=done/posts.length*100+'%';const left=s.slow&&viaReader(posts[0].url)?Math.ceil(Math.max(0,posts.length-done-6)/18):0;p.textContent=done.toLocaleString('en')+' of '+posts.length.toLocaleString('en')+(left?' · about '+left+' min left':'')};tell();
    try{await s.read(posts,(k,c)=>{done++;if(c)ch[k]=c;else skipped++;tell()},alive);if(me!==run)return;const missed=posts.map((_,k)=>k).filter(k=>!ch[k]);
      /* One more pass, after a rest, for any that were refused */
      if(missed.length&&alive()&&!s.slow){p.textContent='Trying '+missed.length+' again…';await sleep(2500);await s.read(missed.map(k=>posts[k]),(n,c)=>{if(c&&!ch[missed[n]]){ch[missed[n]]=c;skipped--}},alive);if(me!==run)return}
      const got=ch.filter(Boolean);if(!got.length)throw Error('That site’s posts could not be read.');p.textContent='Making the book…';await sleep(30);
      const id=await keep({id:'web:'+u+':'+Date.now(),title,author:hostOf(u)},asBook(got),u);await refresh();s.picked.clear();const read=el('button','Read now','main'),again=el('button','Back to the list','ghost'),acts=el('div',null,'acts');read.onclick=()=>openBook(id);again.onclick=()=>{$('dlg')._home=false;show(u,s)};acts.append(read,again);
      out.replaceChildren(el('h3','Saved'),el('p',got.length.toLocaleString('en')+(got.length===1?' post':' posts')+' in “'+title+'”, ready offline.'+(skipped?' '+skipped+' could not be read.':'')),acts);$('dlg')._home=true;if(!$('library').hidden)showLibrary()}
    catch(e){if(me===run)fail(e,()=>collect(u,s,posts,title))}finally{lock?.release?.().catch(()=>{})}}
  form.onsubmit=e=>{e.preventDefault();url.blur();open()};sheet('Save from the web',box);$('dlg').addEventListener('close',()=>watch?.disconnect(),{once:true});if(start){box.firstChild.hidden=form.hidden=true;open()}}
