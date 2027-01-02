// Drives the real app on an Android emulator through WebView inspection and adb.
// Shared by the emulator suites, run by test-emulator.sh. ANDROID_SERIAL is required.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
const serial=process.env.ANDROID_SERIAL;
const BASE='fr.selrak.liturgicalwallpaper',PORT=9339;
const sdk=process.env.ANDROID_HOME;
const exec=(cmd,args,options={})=>execFileSync(cmd,args,{encoding:'utf8',timeout:60000,maxBuffer:64e6,stdio:['ignore','pipe','pipe'],...options});
const adb=(...args)=>exec('adb',['-s',serial,...args]);
const shell=command=>adb('shell',command).replaceAll('\r','').trim();
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
// The emulator freezes while the Mac sleeps: waits use its own clock.
const uptime=()=>Number(shell('cat /proc/uptime').split(' ')[0])*1000;
// A hosted machine draws in software: LW_PATIENCE lengthens every limit without changing what is checked.
const patience=Number(process.env.LW_PATIENCE)||1;
async function until(what,probe,seconds=20){
 const end=uptime()+seconds*1000*patience;let last;
 do{
  try{last=await probe();if(last)return last;}catch(e){last=e.message;}
  await sleep(200);
 }while(uptime()<end);
 throw new Error(`Délai dépassé : ${what} (dernier état : ${last})`);
}

let pkg,socket,seq=0;const waiting=new Map();
// A new wallpaper changes the system palette: Android recreates the activity and its WebView.
async function evaluate(expression){
 if(socket?.readyState!==WebSocket.OPEN)await connect();
 const id=++seq;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{waiting.delete(id);reject(new Error('WebView sans réponse'));},10000);
  waiting.set(id,m=>{
   clearTimeout(timer);
   const failure=m.error||m.result.exceptionDetails;
   failure?reject(new Error(JSON.stringify(failure))):resolve(m.result.result.value);
  });
  socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));
 });
}
const click=id=>evaluate(`(()=>{const b=document.getElementById(${JSON.stringify(id)});if(!b||b.disabled)throw Error('Bouton indisponible : ${id}');b.click();return true})()`);
async function connect(){
 const pid=await until('processus de l’application',()=>shell(`pidof ${pkg}`));
 await until('WebView inspectable',()=>shell('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`));
 adb('forward',`tcp:${PORT}`,`localabstract:webview_devtools_remote_${pid}`);
 const page=await until('page locale',async()=>(await(await fetch(`http://127.0.0.1:${PORT}/json`,{signal:AbortSignal.timeout(3000)})).json()).find(p=>p.url.startsWith('https://liturgical.local/')));
 socket=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{setTimeout(()=>reject(new Error('Inspection sans réponse')),5000).unref();socket.onopen=resolve;socket.onerror=()=>reject(new Error('Inspection refusée'));});
 socket.onmessage=e=>{const m=JSON.parse(e.data),done=waiting.get(m.id);if(done){waiting.delete(m.id);done(m);}};
 socket.onclose=()=>{for(const done of waiting.values())done({error:'WebView recréée'});waiting.clear();};
}
const open=()=>shell(`am start -W -n ${pkg}/${BASE}.MainActivity`);
const idle=()=>until('interface prête',()=>evaluate('ready&&!busy&&!applying'));
// After a wallpaper write: the delayed palette change recreates the interface, closing any open dialog.
// Wait until the same page has stayed alive long enough.
async function settle(){
 await until('interface stable',async()=>{
  await idle();await evaluate('window.lwSettled=true');await sleep(2500);
  return evaluate('window.lwSettled===true&&ready&&!busy&&!applying');
 },60);
}
const wallpapers=()=>evaluate('Native.syncPersonal(),JSON.stringify(personal)').then(JSON.parse);
const automation=()=>evaluate('JSON.parse(Native.automationStatus()).text');
const crashes=()=>shell('logcat -d -b crash').split('\n').filter(l=>l.includes(BASE));
// Average colour of a small area of the actual screen, decoded by the screencap raw format.
function pixel(x,y){
 const raw=execFileSync('adb',['-s',serial,'exec-out','screencap'],{maxBuffer:64e6,timeout:20000});
 const w=raw.readUInt32LE(0),h=raw.readUInt32LE(4),header=raw.length-w*h*4;
 const at=header+(Math.round(y*h)*w+Math.round(x*w))*4;
 return [...raw.subarray(at,at+3)];
}
const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=12);

// Writes a plain image on the emulator.
function pushColour(rgb,target){
 const dir=mkdtempSync(join(tmpdir(),'lw-emulator-'));
 try{
  const png=join(dir,'colour.png');
  exec('python3',['-c',`import struct,sys,zlib
c=lambda k,d:struct.pack('>I',len(d))+k+d+struct.pack('>I',zlib.crc32(k+d))
open(sys.argv[1],'wb').write(b'\\x89PNG\\r\\n\\x1a\\n'+c(b'IHDR',struct.pack('>IIBBBBB',540,1170,8,2,0,0,0))+c(b'IDAT',zlib.compress((b'\\0'+bytes((${rgb}))*540)*1170))+c(b'IEND',b''))`,png]);
  adb('push',png,target);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
// Known starting point whatever the emulator showed before: one plain blue personal image.
// Set before granting file access, otherwise the app captures the current wallpaper first.
async function personalReferences(){
 pushColour([20,60,200],'/data/local/tmp/lw-blue.png');
 for(const screen of ['home','lock']){
  const id=crypto.randomUUID();
  shell(`cat /data/local/tmp/lw-blue.png | run-as ${pkg} sh -c 'cat > files/images/${id}'`);
  const record=JSON.stringify(JSON.stringify({id,x:0,y:0,z:1}));
  // Just after boot, Android may not have its wallpaper ready yet.
  await until('fond personnel accepté : '+screen,()=>evaluate(`Native.setPersonal('${screen}',${record})`));
 }
}

// Shares an image with the app, frames it for both screens and adds it to the album of the day.
async function importChart(){
 const dir=mkdtempSync(join(tmpdir(),'lw-emulator-'));
 try{
  const png=join(dir,'lw-mire.png');
  exec('python3',[join(here,'framing_adb.py'),'fixture',png]);
  adb('push',png,'/sdcard/Pictures/lw-mire.png');
 }finally{rmSync(dir,{recursive:true,force:true});}
 await importImage('lw-mire.png');
}
async function importColour(rgb){
 pushColour(rgb,'/sdcard/Pictures/lw-couleur.png');
 await importImage('lw-couleur.png');
}
async function importImage(name){
 const photos=()=>evaluate("state.associations['both|'+slotKey()]?.photos.length||0"),before=await photos();
 shell(`content call --uri content://media --method scan_file --arg /sdcard/Pictures/${name}`);
 const row=await until('image dans MediaStore',()=>shell(`content query --uri content://media/external/images/media --projection _id --where "_display_name='${name}'"`).match(/_id=(\d+)/));
 shell(`am start -W -a android.intent.action.SEND -t image/png --grant-read-uri-permission --eu android.intent.extra.STREAM content://media/external/images/media/${row[1]} -n ${pkg}/${BASE}.ShareActivity`);
 await until('fenêtre de partage',()=>evaluate("$('webDialog').open"));
 await evaluate(`(()=>{$('webSlot').value=slotKey();$('webSlot').onchange();$('webScreen').value='${before?'lock':'both'}';$('webScreen').onchange()})()`);
 await evaluate("$('webButtons').firstElementChild.click()");
 await until('cadreur ouvert',()=>evaluate('!!draft&&!busy'));
 // Fill both screens so the expected colours do not depend on the default margins.
 await click('fill');
 // A new shared album is framed for both screens; a later image opens on one screen only.
 if(!before){await click('editorHome');await until('cadrage de l’accueil',()=>evaluate("draft.dest.screen==='home'"));await click('fill');}
 await until('validation possible',()=>evaluate("!busy&&!$('validate').disabled"));await click('validate');
 await until('album enregistré',async()=>!await evaluate('!!draft')&&await photos()===before+1);
 await settle(); // The new wallpaper recreates the interface.
}

function identity(apk){
 const badge=exec(join(sdk,'build-tools/36.0.0/aapt'),['dump','badging',apk]);
 return {name:badge.match(/package: name='([^']+)'/)[1],version:badge.match(/versionName='([^']+)'/)[1]};
}
// Fresh installation with known personal wallpapers. Erases the app and its trial variants.
async function start(apk){
 assert.match(serial||'',/^emulator-\d+$/,'Ce test efface les données : émulateur obligatoire.');
 assert.equal(shell('getprop ro.boot.qemu'),'1','Émulateur non confirmé par Android.');
 const {name,version}=identity(apk);
 assert.ok(name===BASE||name.startsWith(BASE+'.'));
 for(const line of shell('pm list packages '+BASE).split('\n').filter(Boolean))adb('uninstall',line.replace('package:',''));
 pkg=name;
 shell('logcat -c; logcat -b crash -c; svc power stayon true; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
 // Same hour every time: no midnight or first Vespers in the middle of a test.
 setClock('1020');
 // Same origin as a browser download: Android then restricts the accessibility service.
 adb('push',apk,'/data/local/tmp/lw.apk');
 shell('pm install --package-source 4 /data/local/tmp/lw.apk; rm /data/local/tmp/lw.apk');
 await prepare();
 return {pkg,version};
}
// First opening: permissions and known personal wallpapers.
async function prepare(){
 // A new emulator shows this one-time Android tip above the first full screen.
 shell('settings put secure immersive_mode_confirmations confirmed');
 shell(`appops set --uid ${pkg} MANAGE_EXTERNAL_STORAGE default`);
 shell(`pm grant ${pkg} android.permission.POST_NOTIFICATIONS`);
 open();
 await idle();
 await personalReferences();
 shell(`appops set --uid ${pkg} MANAGE_EXTERNAL_STORAGE allow`);
 await sleep(500);open();await settle();
 // Android 17 holds the new palette until the next transition: flush it before the tests.
 shell('input keyevent KEYCODE_HOME');await sleep(3000);open();await settle();
}
// Emulator clock, today by default: hhmm[.ss], or a date as MMDD. Restored by stop().
function setClock(time,day=shell('date +%m%d')){
 const year=shell('date +%Y');
 shell(`settings put global auto_time 0; su 0 date ${day}${time.slice(0,4)}${year}${time.slice(4)}`);
}
// Android's own screens (file picker, launcher), read through the accessibility tree.
function nodes(){
 shell('uiautomator dump /data/local/tmp/lw-ui.xml');
 return [...shell('cat /data/local/tmp/lw-ui.xml').matchAll(/<node ([^>]*)>/g)].map(([,raw])=>{
  const get=k=>raw.match(new RegExp(`(?:^| )${k}="([^"]*)"`))?.[1]||'',[x,y,right,bottom]=get('bounds').match(/\d+/g).map(Number);
  return {id:get('resource-id'),text:get('text')||get('content-desc'),x,y,right,bottom};
 });
}
async function tap(what,match){
 const n=await until(what,()=>nodes().find(match));
 shell(`input tap ${Math.round((n.x+n.right)/2)} ${Math.round((n.y+n.bottom)/2)}`);
 return n;
}
// Everything the user would lose: albums and framings, guides, settings, bytes of the album images.
async function userData(){
 const read=name=>evaluate(`Native.${name}()`).then(text=>JSON.parse(text||'{}'));
 const library=await read('load'),notification=await read('notificationStatus');
 const ids=new Set(Object.values(library.associations).flatMap(a=>(a.photos||[a]).map(p=>p.id)));
 return {
  associations:library.associations,prefs:library.ui?.prefs,use:library.ui?.use,
  guides:await read('loadGuides'),
  notification:Object.fromEntries(['enabled','importance','reminder','iconMode','emptyCross'].map(k=>[k,notification[k]])),
  images:[...ids].sort().map(id=>shell(`run-as ${pkg} sha256sum files/images/${id}`)),
 };
}
// Non-default guides and notification settings, so that losing them is visible.
async function changeSettings(){
 assert.equal(await evaluate("Native.saveGuides(JSON.stringify(G.normalize({home:{regions:[{x:.1,y:.2,w:.3,h:.1}]},lock:{regions:[{x:.2,y:.1,w:.5,h:.2}]}})))"),true);
 assert.equal(await evaluate("Native.notificationConfigure(JSON.stringify({enabled:true,importance:3,reminder:8,iconMode:'disc',emptyCross:true}))"),true);
}
// Evidence stays local (work/ is ignored by Git); test images only, no private data.
function evidence(name,content){
 const dir=join(here,'../../work/emulator');mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,name),content);
}
async function stop(){
 if(!pkg)return; // Refused device: do not read anything from it.
 try{
  evidence('logcat.txt',adb('logcat','-d'));
  evidence('screen.png',execFileSync('adb',['-s',serial,'exec-out','screencap','-p'],{maxBuffer:64e6}));
 }catch{}
 try{shell(`su 0 date @${Math.round(Date.now()/1000)}; settings put global auto_time 1`);}catch{}
 socket?.close();
 try{adb('forward','--remove',`tcp:${PORT}`);}catch{}
}
// Update in place, as a user would: the running interface is replaced.
async function update(apk){
 adb('install','-r',apk);
 await sleep(1000);socket?.close();
 open();await settle();
}

export {BASE,adb,pushColour,shell,sleep,uptime,until,evaluate,click,open,idle,settle,wallpapers,automation,crashes,pixel,near,
 importChart,importColour,identity,start,prepare,setClock,tap,nodes,userData,changeSettings,stop,update,evidence};
