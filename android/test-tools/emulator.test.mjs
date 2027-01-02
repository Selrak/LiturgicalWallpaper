// End-to-end checks of the real APK on an Android emulator, never on a phone.
// Run through test-emulator.sh. LW_APK and ANDROID_SERIAL are required.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pushColour,shell,sleep,uptime,until,evaluate,click,open,idle,settle,wallpapers,automation,crashes,pixel,near,
 importChart,importColour,start,prepare,setClock,tap,nodes,userData,changeSettings,stop,evidence} from './emulator-app.mjs';

let pkg,version;
before(async()=>{({pkg,version}=await start(process.env.LW_APK));});
after(stop);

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
 await importChart();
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

const trialRuns=()=>shell(`run-as ${pkg} cat shared_prefs/automation.xml`).split('\n').filter(l=>/fin d’essai \| .*actualisé/.test(l)).length;
async function trialFromHome(){
 const from=uptime();
 await click('tryWallpaper');
 await until('essai lancé',()=>evaluate('trialActive&&!busy'));
 await settle();goHome();await sleep(1000);
 return from;
}
test('l’essai se termine seul après une minute, téléphone à l’accueil',async t=>{
 const from=await trialFromHome();
 await until('essai à l’accueil',chart);
 // Whichever comes first: the interface still in memory, or the job within its 45 s window.
 await until('retour automatique',personalBlue,105);
 t.diagnostic(`retour après ${Math.round((uptime()-from)/1000)} s`);
 await resume();
});

test('l’essai se termine aussi quand Android a fermé l’application',async t=>{
 const runs=trialRuns(),from=await trialFromHome();
 // The interface also ends the trial if it is still in memory: only the job must remain.
 // Android ignores this command while it still considers the application recently visible.
 await until('processus fermé',()=>shell(`am kill ${pkg}; pidof ${pkg} || echo fermé`)==='fermé');
 await until('essai à l’accueil',chart);
 while(uptime()-from<65000)await sleep(1000);
 // On an idle Android 17 emulator JobScheduler can leave the overdue job waiting until
 // something else happens on the device. Opening any other app must release it.
 t.diagnostic(trialRuns()>runs?'retour sans autre activité':'retour en attente d’une activité du téléphone');
 shell('am start -W -a android.settings.SETTINGS');await sleep(1000);goHome();
 await until('retour automatique',personalBlue,20);
 assert.ok(trialRuns()>runs);
 await resume();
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
 await evaluate('closeNotification()');
});

// A hidden test page must not keep the previous screen or mode.
async function today(){
 await resume();await evaluate('location.reload()');await sleep(1000);await settle();
 await evaluate("document.querySelector('[data-mode=real]').click()");await settle();
}

const GREEN=[30,140,60];
// The shared album of the day, shown on both screens, with a second image and an hourly rotation.
async function hourlyAlbum(){
 for(const id of ['useHome','useLock'])if(!await evaluate(`$('${id}').checked`)){await click(id);await settle();}
 const count=()=>evaluate("M.album(state,'lock',slotKey()).photos.length");
 if(await count()<2)await importColour(GREEN);
 await evaluate("albumCommit(M.configure(state,'lock',slotKey(),{mode:'hours',hours:1,order:'sequential'}))");await settle();
}
test('un album tourne à l’heure prévue, application en arrière-plan',async()=>{
 const green=shows(GREEN,GREEN);
 await today();await hourlyAlbum();
 await bothScreens('première image',chart);
 // The clock change recomputes the current hour, then schedules the next one.
 setClock('1059.35');await sleep(8000);
 assert.ok(chart(),'La rotation ne doit pas avancer avant l’heure.');
 while(shell('date +%H')!=='11')await sleep(1000);
 shell('am start -W -a android.settings.SETTINGS');await sleep(1000);goHome();
 await until('deuxième image à l’heure suivante',green,45);
 await bothScreens('deuxième image',green);
 await resume();
});

test('une sauvegarde restaure tout après effacement de l’application',async()=>{
 shell('rm -f /sdcard/Download/fond-liturgique-*.zip');
 await today();await hourlyAlbum();await changeSettings();
 const all=async()=>({...await userData(),rotation:JSON.parse(await evaluate('Native.loadRotation()'))});
 const reference=await all();
 assert.equal(reference.images.length,2);assert.ok(Object.keys(reference.rotation).length);
 await click('preferences');await click('backupExport');
 await tap('bouton Enregistrer',n=>n.id==='android:id/button1');
 await until('sauvegarde enregistrée',()=>evaluate("$('backupStatus').textContent==='Sauvegarde enregistrée.'"));
 const file=shell('ls /sdcard/Download/').split('\n').find(n=>n.startsWith('fond-liturgique-'));
 assert.ok(file);
 // Same as a new phone: nothing of the application remains.
 shell(`pm clear ${pkg}`);
 // Android also removes the old task, and would kill an application reopened too early.
 await until('ancienne tâche retirée',()=>!shell('dumpsys activity activities').includes(`A=${shell(`pm list packages -U ${pkg}`).split('uid:')[1]}:${pkg}`));await sleep(1500);
 await prepare();
 assert.deepEqual(await evaluate('Object.keys(state.associations)'),[]);
 await click('preferences');await click('backupRestore');
 await until('confirmation',()=>evaluate("$('choice').open"));
 await evaluate("[...$('choice').querySelectorAll('button')].find(b=>b.textContent==='Choisir la sauvegarde').click()");
 await tap('fichier de sauvegarde',n=>n.text===file);
 // The Android picker can lose a touch while its list settles: touch again as long as it stays open.
 await until('sélecteur refermé',async()=>{
  await sleep(1500);const n=nodes().find(n=>n.text===file);if(!n)return true;
  shell(`input tap ${Math.round((n.x+n.right)/2)} ${Math.round((n.y+n.bottom)/2)}`);return false;
 });
 await until('bibliothèque restaurée',()=>evaluate('ready&&Object.keys(state.associations).length>0'));
 await settle();
 assert.deepEqual(await all(),reference);
 shell('rm -f /sdcard/Download/fond-liturgique-*.zip');
});

// Places a widget from the launcher's own catalogue (Launcher3, English emulator).
async function placeWidget(name,expected){
 const add=n=>n.text.startsWith('Add')&&n.text.includes(name),middle=n=>`${Math.round((n.x+n.right)/2)} ${Math.round((n.y+n.bottom)/2)}`;
 goHome();await sleep(1000);
 await until('menu de l’accueil',()=>{shell('input swipe 540 1100 540 1100 1200');return nodes().some(n=>n.text==='Widgets');});
 await tap('entrée Widgets',n=>n.text==='Widgets');
 await tap('catalogue',n=>n.text==='Browse'||n.text==='Browse widgets');
 await tap('application',n=>n.text==='Fond liturgique');await sleep(1000);
 // The catalogue's bottom bar covers the last entries: bring the widget clear of it first.
 await until(name+' accessible',async()=>{
  const n=nodes().find(n=>n.text===name);
  if(n&&n.bottom<1800){shell('input tap '+middle(n));return true;}
  shell('input swipe 540 1500 540 1000 600');await sleep(800);return false;
 });
 await until('ajout de '+name,()=>nodes().some(add));
 // The button slides in: a touch during the animation is lost, so touch it until it is gone.
 await until(name+' posé',async()=>{
  const all=nodes(),button=all.find(add);
  if(all.filter(n=>n.id===pkg+':id/widget_title').length===expected)return true;
  if(button){shell('input tap '+middle(button));await sleep(1000);}
  throw new Error(all.filter(n=>n.text).map(n=>n.text).join(' | ').slice(0,300));
 });
}
test('les widgets de l’accueil suivent la célébration',async()=>{
 await today();
 await placeWidget('Liturgie · disque (accueil)',1);await placeWidget('Liturgie · bandeau (accueil)',2);
 const colour=(n,x,y)=>pixel((n.x+(n.right-n.x)*x)/1080,(n.y+(n.bottom-n.y)*y)/2340);
 // The date change alone must update them, through the background job.
 for(const [day,title,matches] of [
  ['0629',/Pierre/,([r,g,b])=>r>g+60&&r>b+60],
  ['1101',/Saints|Toussaint/,p=>Math.min(...p)>200],
 ]){
  setClock('1020',day);
  await until('widgets du '+day,()=>{
   const all=nodes(),titles=all.filter(n=>n.id===pkg+':id/widget_title');
   const disc=all.find(n=>n.id===pkg+':id/widget_disc'),band=all.find(n=>n.id===pkg+':id/widget_bg');
   if(titles.length!==2||!disc||!band)throw new Error(JSON.stringify(titles));
   const seen=[colour(disc,.5,.14),colour(band,.03,.5)];
   if(titles.every(n=>title.test(n.text))&&seen.every(matches))return true;
   throw new Error(JSON.stringify([titles.map(n=>n.text),seen]));
  },30);
 }
});

// Real Android refusal for a downloaded APK, then the unlocking guided by the app.
test('chaque écran garde sa capture de repères dès son choix, sans valider',async()=>{
 const colours={home:[200,90,20],lock:[20,140,150]};
 const shown=()=>evaluate("guideReference?[...(()=>{const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(guideReference,0,0,1,1);return g.getImageData(0,0,1,1).data})()].slice(0,3):null");
 const saved=screen=>shell(`run-as ${pkg} sha256sum files/guide-reference-${screen}.jpg 2>/dev/null || true`).slice(0,64);
 const edit=screen=>evaluate(`(()=>{const p=M.album(state,'home',slotKey()).photos[0];openEditor({screen:'home',slot:slotKey(),pid:p.pid},p);switchEditorScreen('${screen}');openGuides();return draft.dest.screen})()`);
 const leave=async()=>{await click('guideCancel');await evaluate('closeEditor()');};
 const check=async screen=>{
  assert.equal(await edit(screen),screen);
  await until('capture relue : '+screen,async()=>near(await shown(),colours[screen]));
  await leave();
 };
 await resume();
 if(!await evaluate("M.linked(state,slotKey())"))await importChart();
 const names={home:'Accueil',lock:'Verrouillage'};
 const choose=async(screen,colour)=>{
  const name=`lw-repere-${colour.join('-')}.png`;
  pushColour(colour,'/sdcard/Pictures/'+name);
  shell(`content call --uri content://media --method scan_file --arg /sdcard/Pictures/${name}`);
  await click('guideImport');
  await tap('capture dans le sélecteur',n=>/^(Photo|Image) /.test(n.text)&&n.bottom-n.y>100);
  await until('capture choisie : '+screen,async()=>near(await shown(),colour));
  assert.match(await evaluate("$('guideStatus').textContent"),screen==='home'?/^Capture enregistrée.*accueil/:/^Capture enregistrée.*verrouillage/);
 };
 for(const screen of ['home','lock']){
  const other=screen==='home'?'lock':'home',before=saved(other);
  assert.equal(await edit(screen),screen);
  assert.equal(await evaluate("$('guideScreen').textContent"),names[screen]);
  await choose(screen,colours[screen]);
  // Kept at once, for this screen only, even when the guides are then abandoned.
  assert.ok(saved(screen));assert.equal(saved(other),before);
  await leave();
 }
 // A capture chosen by mistake: Undo brings the previous one back.
 const right=saved('home');
 await edit('home');await choose('home',[120,60,160]);assert.notEqual(saved('home'),right);
 evidence('reperes.png',execFileSync('adb',['-s',process.env.ANDROID_SERIAL,'exec-out','screencap','-p'],{maxBuffer:64e6}));
 await click('guideUndo');await until('capture précédente',async()=>near(await shown(),colours.home));
 assert.equal(saved('home'),right);await leave();
 assert.notEqual(saved('home'),saved('lock'));
 await check('home');await check('lock');
 shell(`am force-stop ${pkg}`);await resume();
 await check('home');await check('lock');
 shell('rm -f /sdcard/Pictures/lw-repere-*.png');
});

test('l’application guide le déblocage du service de mesure refusé par Android',async t=>{
 const dialog=title=>until(title,()=>evaluate(`$('choice').open&&$('choiceTitle').textContent===${JSON.stringify(title)}`));
 const answer=text=>evaluate(`[...$('choice').querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)}).click()`);
 const service=n=>n.text==='Repères One UI',bound=()=>shell('settings get secure enabled_accessibility_services').includes(pkg);
 // Settings open above the app: Back leads to the editor.
 const comeBack=()=>until('retour dans l’application',async()=>{
  if(shell('dumpsys activity activities | grep -m1 topResumedActivity').includes(pkg+'/'))return true;
  shell('input keyevent KEYCODE_BACK');await sleep(700);return false;
 });
 if(!shell(`dumpsys package ${pkg}`).includes('GuideExperiment'))return t.skip('édition classique, sans service');
 await resume();
 if(!await evaluate("M.album(state,'home',slotKey())?.photos.length||0"))await importChart();
 await evaluate("(()=>{const p=M.album(state,'home',slotKey()).photos[0];openEditor({screen:'home',slot:slotKey(),pid:p.pid},p);openGuides();})()");
 await click('guideSuggest');await answer('Ouvrir les réglages');
 await tap('service dans Accessibilité',service);
 await until('refus d’Android',()=>nodes().some(n=>n.text==='App was denied access'));
 await comeBack();await dialog('Android a refusé l’accès ?');
 assert.equal(await evaluate("$('choiceFigure').hidden"),false);
 evidence('deblocage.png',execFileSync('adb',['-s',process.env.ANDROID_SERIAL,'exec-out','screencap','-p'],{maxBuffer:64e6}));
 await answer('Ouvrir la fiche de l’application');
 await tap('menu ⋮',n=>n.text==='More options');
 await tap('autorisation',n=>n.text==='Allow restricted settings');
 await until('autorisation enregistrée',()=>shell(`appops get ${pkg} ACCESS_RESTRICTED_SETTINGS`).includes('allow'));
 await comeBack();await dialog('Blocage levé ?');await answer('Ouvrir Accessibilité');
 await tap('service débloqué',service);
 await tap('interrupteur',n=>n.text.startsWith('Use ')||n.id.endsWith('/switchWidget'));
 await tap('confirmation',n=>n.id==='android:id/accessibility_permission_enable_allow_button');
 await until('service actif',bound);
 await comeBack();await until('mesure proposée',()=>evaluate("OneUi.connected()&&$('guideSuggest').textContent==='Mesurer'"));
 assert.equal(await evaluate("$('choice').open||OneUi.restricted()"),false);
 shell('settings delete secure enabled_accessibility_services');
 await until('service arrêté',()=>evaluate('!OneUi.connected()'));
 // An accepted service that is merely off must not bring the help back.
 assert.equal(await evaluate('OneUi.restricted()'),false);
 await evaluate('closeGuides()');
});

test('aucun plantage de l’application',()=>assert.deepEqual(crashes(),[]));
