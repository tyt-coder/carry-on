// Checks the parts that are easy to break and need no browser. Run: node --test
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync,existsSync} from 'node:fs';import {build} from '../tools/release.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
/* Takes single functions out of a file: from their first line until the code is complete. */
function take(file,names,box={}){const lines=src(file).split('\n'),ctx=vm.createContext({URL,TextDecoder,TextEncoder,Uint8Array,DataView,Map,Set,...box});
  for(const n of names){const i=lines.findIndex(l=>new RegExp('^(async )?(const|let|function|class) '+n+'\\b').test(l));assert.ok(i>=0,n+' is in '+file);let code='';for(let j=i;j<lines.length;j++){code+=lines[j]+'\n';try{new vm.Script(code);break}catch{}}vm.runInContext(code,ctx)}
  return n=>vm.runInContext(n,ctx)}

test('sw.js carries the fingerprints of these files',()=>assert.equal(build().text,src('sw.js'),'run: node tools/release.mjs'));
test('every file the page loads is saved for offline use',()=>{for(const m of src('index.html').matchAll(/<script src="([^"]+)"|<link rel="(?:manifest|icon|apple-touch-icon)" href="([^"]+)"/g)){const f=m[1]||m[2];assert.ok(src('sw.js').includes("'"+f+"'"),f);assert.ok(existsSync(new URL('../'+f,import.meta.url)),f)}});
test('no name is declared in two files',()=>{const seen=new Map(),inline=Math.max(...[...src('index.html').matchAll(/<script>/g)].map(m=>m.index)),all={'index.html':src('index.html').slice(inline)};for(const f of ['stream.js','video.js','clips.js','blog.js','library.js','version.js'])all[f]=src(f);
  for(const [f,t] of Object.entries(all))for(const m of t.matchAll(/^(?:async )?(?:const|let|function|class) +(\w+)/gm)){assert.ok(!seen.has(m[1])||seen.get(m[1])===f,m[1]+' is in '+seen.get(m[1])+' and '+f);seen.set(m[1],f)}});
test('every file is valid, alone and together',()=>{const all=[src('index.html').match(/<script>([\s\S]*?)<\/script>/g).pop().slice(8,-9),...['stream.js','video.js','clips.js','blog.js','library.js','version.js'].map(src)];for(const c of [...all,src('sw.js')])new vm.Script(c);new vm.Script(all.join('\n'))});
test('simplified characters keep their length, so search results point at the right place',()=>{const d=JSON.parse(src('simplified.json')),a=[...d.from],b=[...d.to];assert.equal(a.length,b.length);a.forEach((c,i)=>assert.equal(c.length,b[i].length,c))});
test('page numbers in list addresses',()=>{const make=take('blog.js',['pageMaker'])('pageMaker');
  const a=make('https://x.test/page/2','https://x.test/');assert.equal(a.from,2);assert.equal(a.of(7),'https://x.test/page/7');assert.equal(a.num('https://x.test/page/41'),41);assert.equal(a.num('https://x.test/about'),0);
  const b=make('https://x.test/blog?page=4','https://x.test/blog?page=3');assert.equal(b.from,4);assert.equal(b.of(5),'https://x.test/blog?page=5');
  assert.equal(make('https://x.test/older','https://x.test/'),null);assert.equal(make('https://x.test/page/9','https://x.test/'),null)});
test('names and dates from addresses',()=>{const g=take('blog.js',['urlDate','slugTitle']),t=g('slugTitle'),d=g('urlDate');
  assert.equal(t('https://x.test/2024/05/my-first-trip.html'),'My first trip');assert.equal(t('https://x.test/p/8841'),'');
  assert.equal(d('https://x.test/2024/05/12/post/'),'2024-05-12');assert.equal(d('https://x.test/2024/05/31.html'),'2024-05');assert.equal(d('https://x.test/2024-05-01-title'),'2024-05-01');assert.equal(d('https://x.test/p/20240'),'')});
test('subtitles move with the part they belong to',()=>{const cut=take('clips.js',['cutSubs'])('cutSubs'),v='WEBVTT\n\n00:00:08.000 --> 00:00:10.000\nhello\n\n00:00:50.000 --> 00:00:51.000\nlater';
  assert.equal(cut(v,7,12,1.5),'WEBVTT\n\n00:00:02.500 --> 00:00:04.500\nhello');assert.equal(cut(v,20,30,0),'')});
test('video names',()=>{const g=take('library.js',['JUNK','SITE','cleanTitle','seriesOf']),c=g('cleanTitle'),s=g('seriesOf');
  assert.equal(c('【高清】山中一日 第3集_在线观看_某某影视网'),'山中一日 第3集');assert.equal(c('Learn Python - watchfree.com'),'Learn Python');assert.equal(s('山中一日 第3集'),'山中一日');assert.equal(s('Show S02E05'),'Show')});
test('the version list is in order',()=>{const g=take('version.js',['CHANGES'])('CHANGES'),n=v=>v.split('.').reduce((a,x)=>a*1000+ +x,0);g.forEach((c,i)=>{assert.ok(c[2].length&&c[1]);if(i)assert.ok(n(g[i-1][0])>n(c[0]))})});
