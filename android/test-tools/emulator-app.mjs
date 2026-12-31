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
async function until(what,probe,seconds=20){
 const end=uptime()+seconds*1000;let last;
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

// Known starting point whatever the emulator showed before: one plain blue personal image.
// Set before granting file access, otherwise the app captures the current wallpaper first.
async function personalReferences(){
 const dir=mkdtempSync(join(tmpdir(),'lw-emulator-'));
 try{
  const png=join(dir,'blue.png');
  exec('python3',['-c',`import struct,sys,zlib
c=lambda k,d:struct.pack('>I',len(d))+k+d+struct.pack('>I',zlib.crc32(k+d))
open(sys.argv[1],'wb').write(b'\\x89PNG\\r\\n\\x1a\\n'+c(b'IHDR',struct.pack('>IIBBBBB',540,1170,8,2,0,0,0))+c(b'IDAT',zlib.compress((b'\\0'+bytes((20,60,200))*540)*1170))+c(b'IEND',b''))`,png]);
  adb('push',png,'/data/local/tmp/lw-blue.png');
 }finally{rmSync(dir,{recursive:true,force:true});}
 for(const screen of ['home','lock']){
  const id=crypto.randomUUID();
  shell(`cat /data/local/tmp/lw-blue.png | run-as ${pkg} sh -c 'cat > files/images/${id}'`);
  const record=JSON.stringify(JSON.stringify({id,x:0,y:0,z:1}));
  assert.equal(await evaluate(`Native.setPersonal('${screen}',${record})`),true,'Fond personnel refusé : '+screen);
 }
}

// Shares the test chart with the app, frames it for both screens and saves the album.
async function importChart(){
 const dir=mkdtempSync(join(tmpdir(),'lw-emulator-'));
 try{
  const png=join(dir,'lw-mire.png');
  exec('python3',[join(here,'framing_adb.py'),'fixture',png]);
  adb('push',png,'/sdcard/Pictures/lw-mire.png');
 }finally{rmSync(dir,{recursive:true,force:true});}
 shell('content call --uri content://media --method scan_file --arg /sdcard/Pictures/lw-mire.png');
 const row=await until('image dans MediaStore',()=>shell("content query --uri content://media/external/images/media --projection _id --where \"_display_name='lw-mire.png'\"").match(/_id=(\d+)/));
 shell(`am start -W -a android.intent.action.SEND -t image/png --grant-read-uri-permission --eu android.intent.extra.STREAM content://media/external/images/media/${row[1]} -n ${pkg}/${BASE}.ShareActivity`);
 await until('fenêtre de partage',()=>evaluate("$('webDialog').open"));
 await evaluate("(()=>{$('webSlot').value=slotKey();$('webSlot').onchange();$('webScreen').value='both';$('webScreen').onchange()})()");
 await evaluate("$('webButtons').firstElementChild.click()");
 await until('cadreur ouvert',()=>evaluate('!!draft&&!busy'));
 // Fill both screens so the expected colours do not depend on the default margins.
 await click('fill');await click('editorHome');await until('cadrage de l’accueil',()=>evaluate("draft.dest.screen==='home'"));await click('fill');
 await click('validate');
 await until('album enregistré',()=>evaluate("!draft&&!!state.associations['both|'+slotKey()]"));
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
 adb('install',apk);
 shell(`pm grant ${pkg} android.permission.POST_NOTIFICATIONS`);
 open();
 await idle();
 await personalReferences();
 shell(`appops set --uid ${pkg} MANAGE_EXTERNAL_STORAGE allow`);
 await sleep(500);open();await settle();
 // Android 17 holds the new palette until the next transition: flush it before the tests.
 shell('input keyevent KEYCODE_HOME');await sleep(3000);open();await settle();
 return {pkg,version};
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
 socket?.close();
 try{adb('forward','--remove',`tcp:${PORT}`);}catch{}
}
// Update in place, as a user would: the running interface is replaced.
async function update(apk){
 adb('install','-r',apk);
 await sleep(1000);socket?.close();
 open();await settle();
}

export {BASE,adb,shell,sleep,uptime,until,evaluate,click,open,idle,settle,wallpapers,automation,crashes,pixel,near,
 importChart,identity,start,stop,update,evidence};
