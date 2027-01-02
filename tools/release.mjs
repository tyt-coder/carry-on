// Writes the version and every file's fingerprint into sw.js. Run after any change, before pushing.
//   node tools/release.mjs          write
//   node tools/release.mjs --check  only say whether sw.js is up to date
import {createHash} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('..',import.meta.url),read=f=>readFileSync(new URL(f,root));
export const FILES=['index.html','stream.js','video.js','clips.js','blog.js','library.js','version.js','manifest.json','icon.png','icon-512.png','catalog.json','simplified.json','traditional.json','young-serif.woff'];
export function build(){
  const version=/const CHANGES=\[\s*\['([\d.]+)'/.exec(read('version.js').toString())[1],prints=FILES.map(f=>"  '"+f+"': '"+createHash('sha256').update(read(f)).digest('hex').slice(0,16)+"'");
  return {version,text:read('sw.js').toString().replace(/const VERSION = '.*';/,"const VERSION = '"+version+"';").replace(/const FILES = \{[^}]*\};/,'const FILES = {\n'+prints.join(',\n')+'\n};')}}
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())){const {version,text}=build(),same=text===read('sw.js').toString();
  if(process.argv.includes('--check')){console.log(same?'sw.js matches version '+version:'sw.js is out of date. Run: node tools/release.mjs');process.exit(same?0:1)}
  writeFileSync(new URL('sw.js',root),text);console.log('sw.js is ready for version '+version)}
