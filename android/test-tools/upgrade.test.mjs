// Installs APKs over one another on an emulator and checks that user data survives.
// Run through test-emulator.sh --upgrade. LW_APKS lists the APKs in order, one per line.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {shell,evaluate,click,settle,crashes,importChart,identity,start,stop,update} from './emulator-app.mjs';

const apks=(process.env.LW_APKS||'').split('\n').filter(Boolean);
let pkg;
// Everything the user would lose: albums and framings, guides, rotation, settings, image bytes.
async function data(){
 const read=name=>evaluate(`Native.${name}()`).then(text=>JSON.parse(text||'{}'));
 const library=await read('load'),notification=await read('notificationStatus');
 return {
  associations:library.associations,prefs:library.ui?.prefs,use:library.ui?.use,
  guides:await read('loadGuides'),
  notification:Object.fromEntries(['enabled','importance','reminder','iconMode','emptyCross'].map(k=>[k,notification[k]])),
  images:shell(`run-as ${pkg} sh -c 'cd files/images && sha256sum *'`).split('\n').sort(),
 };
}
let reference;
before(async()=>{
 assert.ok(apks.length>1,'Au moins deux APK attendus.');
 ({pkg}=await start(apks[0]));
 await importChart();await settle();
 assert.equal(await evaluate("Native.saveGuides(JSON.stringify(G.normalize({home:{regions:[{x:.1,y:.2,w:.3,h:.1}]},lock:{regions:[{x:.2,y:.1,w:.5,h:.2}]}})))"),true);
 await click('useLock');await settle();
 assert.equal(await evaluate("Native.notificationConfigure(JSON.stringify({enabled:true,importance:3,reminder:8,iconMode:'disc',emptyCross:true}))"),true);
 reference=await data();
 assert.equal(Object.keys(reference.associations).length,1);
 assert.equal(reference.guides.home.regions.length,1);assert.equal(reference.guides.lock.regions.length,1);
 assert.equal(reference.notification.enabled,true);
});
after(stop);

for(const [i,apk] of apks.entries()){
 if(!i)continue;
 const from=identity(apks[i-1]).version,{name,version}=identity(apk);
 test(`${from} → ${version} : albums, repères et réglages conservés`,async()=>{
  assert.equal(name,pkg);
  await update(apk);
  assert.equal(await evaluate('Native.appVersion()'),version);
  assert.deepEqual(await data(),reference);
  // Only the complete edition declares the accessibility service.
  assert.equal(shell(`dumpsys package ${pkg}`).includes('GuideExperiment'),version.endsWith('-complete'));
 });
}
test('aucun plantage de l’application',()=>assert.deepEqual(crashes(),[]));
