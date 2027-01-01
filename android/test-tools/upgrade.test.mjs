// Installs APKs over one another on an emulator and checks that user data survives.
// Run through test-emulator.sh --upgrade. LW_APKS lists the APKs in order, one per line.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {shell,evaluate,click,settle,crashes,importChart,userData,changeSettings,identity,start,stop,update} from './emulator-app.mjs';

const apks=(process.env.LW_APKS||'').split('\n').filter(Boolean);
let pkg;
let reference;
before(async()=>{
 assert.ok(apks.length>1,'Au moins deux APK attendus.');
 ({pkg}=await start(apks[0]));
 await importChart();await settle();
 await changeSettings();
 await click('useLock');await settle();
 reference=await userData();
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
  assert.deepEqual(await userData(),reference);
  // From V1.5.1 on, every edition but the fallback declares the accessibility service.
  assert.equal(shell(`dumpsys package ${pkg}`).includes('GuideExperiment'),!version.endsWith('-classique'));
 });
}
test('aucun plantage de l’application',()=>assert.deepEqual(crashes(),[]));
