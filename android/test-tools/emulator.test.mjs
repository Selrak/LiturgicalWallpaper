// End-to-end checks of the real APK on an Android emulator, never on a phone.
// Run through test-emulator.sh. LW_APK and ANDROID_SERIAL are required.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
const serial=process.env.ANDROID_SERIAL,apk=process.env.LW_APK;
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

let pkg,version,socket,seq=0;const waiting=new Map();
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
// After a wallpaper write: let the delayed palette change recreate the interface first.
async function settle(){await idle();await sleep(2000);await idle();}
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

before(async()=>{
 assert.match(serial||'',/^emulator-\d+$/,'Ce test efface les données : émulateur obligatoire.');
 assert.equal(shell('getprop ro.boot.qemu'),'1','Émulateur non confirmé par Android.');
 const badge=exec(join(sdk,'build-tools/36.0.0/aapt'),['dump','badging',apk]);
 pkg=badge.match(/package: name='([^']+)'/)[1];version=badge.match(/versionName='([^']+)'/)[1];
 assert.ok(pkg===BASE||pkg.startsWith(BASE+'.'));
 if(shell(`pm list packages ${pkg}`).split('\n').includes('package:'+pkg))adb('uninstall',pkg);
 shell('logcat -c; logcat -b crash -c; svc power stayon true; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
 adb('install',apk);
 shell(`pm grant ${pkg} android.permission.POST_NOTIFICATIONS`);
 open();
 await idle();
 await personalReferences();
 shell(`appops set --uid ${pkg} MANAGE_EXTERNAL_STORAGE allow`);
 await sleep(500);open();await settle();
});
// Evidence stays local (work/ is ignored by Git); test images only, no private data.
function evidence(name,content){
 const dir=join(here,'../../work/emulator');mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,name),content);
}
after(async()=>{
 if(!pkg)return; // Refused device: do not read anything from it.
 try{
  evidence('logcat.txt',adb('logcat','-d'));
  evidence('screen.png',execFileSync('adb',['-s',serial,'exec-out','screencap','-p'],{maxBuffer:64e6}));
 }catch{}
 socket?.close();
 try{adb('forward','--remove',`tcp:${PORT}`);}catch{}
});

test('l’en-tête et À propos affichent la version de l’APK',async()=>{
 assert.equal(await evaluate('Native.appVersion()'),version);
 assert.ok((await evaluate("$('headerVersion').textContent")).endsWith('V'+version));
 await evaluate('openAbout()');
 assert.ok((await evaluate("$('aboutVersion').textContent")).startsWith('Version '+version));
 await click('aboutClose');
});

test('le calendrier embarqué calcule le jour et Noël sur la WebView Android',async()=>{
 assert.equal(await evaluate('selected!==null&&choices.length>0'),true);
 assert.match(await evaluate("JSON.stringify(Liturgical.day('2026-12-25'))"),/nativity_of_the_lord/);
});

test('une image partagée est cadrée pour les deux écrans puis conservée',async()=>{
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
 const album=JSON.parse(await evaluate("JSON.stringify(state.associations['both|'+slotKey()])"));
 assert.equal(album.photos.length,1);
 assert.ok(album.photos[0].home&&album.photos[0].lock);
 assert.equal(shell(`run-as ${pkg} ls files/images`).split('\n').includes(album.photos[0].id),true);
});

// Test chart, filled and centred: yellow band in the middle, burgundy below.
const YELLOW=[242,197,50],BURGUNDY=[170,45,80],BLUE=[20,60,200];
const shows=(a,b)=>()=>{const p=[pixel(.2,.45),pixel(.2,.7)];if(near(p[0],a)&&near(p[1],b))return true;throw new Error(JSON.stringify(p));};
const chart=shows(YELLOW,BURGUNDY),personalBlue=shows(BLUE,BLUE);
const goHome=()=>shell('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME');
async function resume(){open();await until('interface au premier plan',()=>evaluate("document.visibilityState==='visible'"));await settle();}
async function bothScreens(what,expected){
 goHome();await until(what+' à l’accueil',expected);
 shell('input keyevent KEYCODE_SLEEP');await sleep(1000);
 shell('input keyevent KEYCODE_WAKEUP');await until(what+' au verrouillage',expected);
 goHome();
}

test('le fond du jour est réellement affiché à l’accueil et au verrouillage',async()=>{
 await settle();
 await bothScreens('mire',chart);
 await resume();
});

test('décocher « Utiliser » rend le fond personnel à chaque écran',async()=>{
 await click('useHome');await settle();await click('useLock');await settle();
 await bothScreens('fond personnel',personalBlue);
 await resume();
});

test('l’essai affiche la célébration choisie et l’arrêt rend le fond personnel',async()=>{
 await evaluate("(()=>{const key=slotKey();document.querySelector('[data-mode=direct]').click();chooseDirect(key)})()");
 await until('essai disponible',()=>evaluate("mode==='direct'&&!$('tryWallpaper').disabled"));
 await click('tryWallpaper');
 await until('essai lancé',()=>evaluate('trialActive&&!busy'));
 await bothScreens('essai',chart);
 await resume();
 await click('tryWallpaper');
 await until('essai arrêté',()=>evaluate('!trialActive&&!busy'));
 await bothScreens('retour',personalBlue);
 await resume();
});

test('la tâche d’arrière-plan met fin à l’essai après une minute, application fermée',async()=>{
 await click('tryWallpaper');
 await until('essai lancé',()=>evaluate('trialActive&&!busy'));
 await settle();goHome();await sleep(1000);
 // The interface also ends the trial if it is still in memory: only the job must remain.
 shell(`am kill ${pkg}`);
 await until('processus fermé',()=>shell(`pidof ${pkg} || echo fermé`)==='fermé');
 await until('essai à l’accueil',chart);
 // One minute, plus the 45 s alarm window Android 17 grants this job when the app is closed.
 try{await until('retour automatique',personalBlue,115);}
 catch(e){evidence('jobscheduler.txt',shell(`dumpsys jobscheduler ${pkg}`));throw e;}
 await resume();
 assert.match(await automation(),/fin d’essai \| .*actualisé/);
});

test('la tâche du jour calcule un plan en arrière-plan',async()=>{
 await resume();goHome();await sleep(500);
 shell(`cmd jobscheduler run -f ${pkg} 901`);
 await until('exécution journalisée',()=>/écran\(s\) actualisé\(s\)/.test(shell(`run-as ${pkg} cat shared_prefs/automation.xml`).split('réel fin d’essai')[0]));
 await resume();
 assert.doesNotMatch(await automation(),/refusée ou échouée|Délai de calcul dépassé/);
});

test('la notification de la célébration du jour est publiée',async()=>{
 await resume();
 await evaluate("openNotification()");
 await evaluate("(()=>{const c=$('notificationEnabled');c.checked=true;c.dispatchEvent(new Event('change'))})()");
 await until('notification active',()=>shell('dumpsys notification --noredact').includes('pkg='+pkg));
 assert.equal(await evaluate('JSON.parse(Native.notificationStatus()).active'),true);
});

test('aucun plantage de l’application',()=>assert.deepEqual(crashes(),[]));
