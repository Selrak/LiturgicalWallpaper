// End-to-end checks of the real APK on an Android emulator, never on a phone.
// Run through test-emulator.sh. LW_APK and ANDROID_SERIAL are required.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {shell,sleep,uptime,until,evaluate,click,open,idle,settle,wallpapers,automation,crashes,pixel,near,
 importChart,start,stop,evidence} from './emulator-app.mjs';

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
 shell(`am kill ${pkg}`);
 await until('processus fermé',()=>shell(`pidof ${pkg} || echo fermé`)==='fermé');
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
});

test('aucun plantage de l’application',()=>assert.deepEqual(crashes(),[]));
