/* Carry-On versions. To release: add the new version at the top of CHANGES, run "node tools/release.mjs", then push.
   The app on a phone changes only as a whole: sw.js downloads every file, checks each fingerprint, and then switches over. */
const CHANGES=[
  ['1.32','2 Jan 2027',['Videos saved by other apps as raw stream data (.ts, often named .mp4) are converted when you add them']],
  ['1.31','2 Jan 2027',['The app shows its version, what is new, and when an update is ready','Updates arrive whole, so parts of two versions are never mixed','Searching inside posts now works on blogs that are read page by page','Leaving a blog while it loads no longer skips pages when you come back','Long videos open faster, and damaged files get a clear message']],
  ['1.30','2 Jan 2027',['Whole Blogspot and WordPress blogs load in seconds','Search blog posts as you type, and filter by topic and year','Save up to 1,000 posts as one book']],
  ['1.28','2 Jan 2027',['Add is a full page: paste a link, type a title, or pick a file','The Discover tab is gone']],
  ['1.26','2 Jan 2027',['Compact view for the Library']],
  ['1.25','2 Jan 2027',['Highlights: keep the best parts of videos and delete the originals']],
  ['1.22','2 Jan 2027',['New Library with shelves, filters, series and search','Automatic names and thumbnails for videos']],
  ['1.19','1 Jan 2027',['Storage screen with sizes and delete buttons','Emoji and icon thumbnails']],
  ['1.16','1 Jan 2027',['Save the video behind a play button, where the site allows it']],
  ['1.13','1 Jan 2027',['Offline videos with subtitles']],
  ['1.11','1 Jan 2027',['Rename books, and search inside them']],
  ['1.7','1 Jan 2027',['Save blogs and web pages as clean books']],
  ['1.2','1 Jan 2027',['First version: an offline reader for free books']]];
const VERSION=CHANGES[0][0];
let updateReady=null,lastCheck=Date.now(),restarting=false;

/* Asks a downloaded update which version it is. */
const versionOf=worker=>new Promise(ok=>{const c=new MessageChannel(),t=setTimeout(()=>ok(''),2000);c.port1.onmessage=e=>{clearTimeout(t);ok(String(e.data||''))};worker.postMessage('version',[c.port2])});
async function offerUpdate(reg){const worker=reg.waiting;if(!worker)return;const version=await versionOf(worker);
  /* The files on screen can already be the new ones, right after moving from an old version. Then just finish quietly. */
  if(!version||version===VERSION)return worker.postMessage('use');
  updateReady={worker,version};$('update').firstElementChild.textContent='Version '+version+' is ready';$('update').hidden=false}
function restartApp(){if(jobs.size)return toast('A video is still downloading. Restart when it is done.');restarting=true;updateReady.worker.postMessage('use')}
/* Resolves once a download that has started is finished or has failed. */
const settled=worker=>new Promise(ok=>{const look=()=>/installed|activat|redundant/.test(worker.state)&&ok(worker.state);worker.addEventListener('statechange',look);look()});
async function checkUpdate(){lastCheck=Date.now();const reg=await navigator.serviceWorker?.getRegistration();if(!reg)throw Error('Offline mode is not set up here, so there is nothing to update.');if(!navigator.onLine)throw Error('You are offline. Connect to check for updates.');
  try{await reg.update()}catch{throw Error('The update could not be checked. Try again later.')}
  if(reg.installing&&await settled(reg.installing)==='redundant')throw Error('The update did not download completely. Your version is unchanged. Try again later.');await offerUpdate(reg);return !!updateReady}
function versionSheet(){
  const state=el('p','','hint'),b=el('button','','main'),draw=()=>{state.textContent=updateReady?'Version '+updateReady.version+' is downloaded and ready. It is also used the next time the app starts.':'This is version '+VERSION+', from '+CHANGES[0][1]+'.';b.textContent=updateReady?'Restart to update':'Check for updates';b.disabled=false};state.setAttribute('role','status');
  b.onclick=async()=>{if(updateReady)return restartApp();b.disabled=true;b.textContent='Checking…';try{if(await checkUpdate())draw();else{draw();state.textContent='You have the latest version, '+VERSION+'.'}}catch(e){draw();state.textContent=e.message}};draw();
  const news=CHANGES.flatMap(([v,day,list])=>{const u=el('ul',null,'news');u.append(...list.map(x=>el('li',x)));return [el('h3','Version '+v),el('p',day,'hint'),u]});
  sheet('Carry-On '+VERSION,state,b,...news)}
$('update').lastElementChild.onclick=()=>restartApp();

try{const was=localStorage.getItem('carry-on-version');localStorage.setItem('carry-on-version',VERSION);if(was&&was!==VERSION)toast('Updated to version '+VERSION)}catch{}
if('serviceWorker' in navigator&&isSecureContext){const sw=navigator.serviceWorker;
  sw.addEventListener('controllerchange',()=>{if(restarting){restarting=false;location.reload()}});
  sw.register('sw.js').then(reg=>{const follow=()=>{const w=reg.installing;if(w&&sw.controller)settled(w).then(s=>s==='installed'&&offerUpdate(reg))};reg.addEventListener('updatefound',follow);follow();if(reg.waiting&&sw.controller)offerUpdate(reg);
    /* An app left open looks again when it comes back, at most once an hour. */
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine&&Date.now()-lastCheck>36e5){lastCheck=Date.now();reg.update().catch(()=>{})}});return sw.ready})
    .then(()=>$('status').textContent='Ready to use offline').catch(()=>$('status').textContent=sw.controller?'Ready to use offline':'Offline mode isn’t set up. Connect and open the app again.')}
else $('status').textContent='Offline mode works once this is hosted on GitHub Pages.';
