const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const id=n=>String(n).repeat(8)+'-1111-1111-1111-111111111111';
const photo=(n,x=0)=>({id:id(n),x,y:0,z:1});
const advent='season:ADVENT',wed='day:advent_2_wednesday',feast='day:andrew_apostle';
const ctx=(litDate,time='10:00',civilDate=litDate)=>({litDate,civilDate,time});
let counter=0;const pid=()=>'t'+(++counter);
function albumOf(slot,n,settings={},screen='home'){
 let s=M.addPhotos(M.migrate({}),screen,slot,Array.from({length:n},(_,i)=>photo(i+1)),pid);
 if(Object.keys(settings).length)s=M.configure(s,screen,slot,settings);
 return s;
}
const shown=(s,rot,slots,screen='home')=>M.find(s,screen,slots,rot).record.id;

test('migration keeps every single-image association, original and framing',()=>{
 const legacy={version:2,associations:{'home|season:ADVENT':{id:id(1),x:.1,y:-.2,z:.5},'lock|day:andrew_apostle':{id:id(2),x:0,y:0,z:1}},ui:{mode:'real'}};
 const s=M.migrate(legacy);
 assert.equal(s.version,4);
 assert.deepEqual(M.find(s,'home',[advent]).record,{...{id:id(1),x:.1,y:-.2,z:.5},crop:M.fullCrop(),fillColor:"#000000"});
 assert.deepEqual(M.find(s,'lock',[feast]).record,{...{id:id(2),x:0,y:0,z:1},crop:M.fullCrop(),fillColor:"#000000"});
 assert.equal(s.associations['home|season:ADVENT'].mode,'daily');
 assert.equal(s.associations['lock|day:andrew_apostle'].mode,'fixed');
 // Stable across repeated migrations (background job migrates without saving).
 assert.deepEqual(M.migrate(legacy),s);assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(s))),s);
 // Same rule as before the albums: no spurious rewrite after the update.
 assert.equal(M.plan(s,[wed,advent]).home.rule,JSON.stringify([advent,id(1),.1,-.2,.5]));
});

test('album messages use image and serialized libraries keep the photos key',()=>{
 const library=JSON.parse(JSON.stringify(albumOf(advent,2)));
 const album=library.associations['home|season:ADVENT'];
 assert.equal(album.photos.length,2);
 const restored=M.migrate(library);
 assert.deepEqual(restored.associations['home|season:ADVENT'].photos,album.photos);
 assert.throws(()=>M.updatePhoto(restored,'home',advent,'missing',photo(3)),/Image introuvable/);
 album.photos[1].pid=album.photos[0].pid;
 assert.throws(()=>M.migrate(library),/Identifiant d’image invalide/);
});

test('a trial follows both inherited albums without changing usage or advancing rotation',()=>{
 let library=albumOf(advent,3,{mode:'daily'});
 library=M.put(library,'lock',advent,photo(4,.25));
 let rotation=M.rotate(library,{},[wed,advent],ctx('2026-12-02'));
 rotation=M.rotate(library,rotation,[wed,advent],ctx('2026-12-03'));
 for(const home of [true,false])for(const lock of [true,false]){
  const state=M.usage(M.usage(library,'home',home),'lock',lock);
  const original=JSON.stringify({state,rotation});
  const trial=M.trialState(state);
  const plans=M.plan(trial,[wed,advent],rotation);
  assert.equal(plans.home.record.id,id(2));
  assert.equal(plans.lock.record.x,.25);
  assert.equal(M.fallbackSource(trial,'home',[wed,advent],wed,rotation).record.id,id(2));
  assert.equal(JSON.stringify({state,rotation}),original);
  const real=M.plan(state,[wed,advent],rotation);
  assert.equal(real.home.rule==='personal',!home);
  assert.equal(real.lock.rule==='personal',!lock);
  assert.equal(M.plan(trial,[feast],rotation).lock.rule,'pip:v1');
  assert.equal(M.plan(M.preference(trial,'missing',false),[feast],rotation).home.rule,'personal');
 }
});

test('empty album equals no association; last photo removed deletes it',()=>{
 let s=albumOf(advent,2);const pids=s.associations['home|season:ADVENT'].photos.map(p=>p.pid);
 s=M.removePhotos(s,'home',advent,pids);
 assert.equal(s.associations['home|season:ADVENT'],undefined);
 assert.equal(M.migrate({version:3,associations:{'home|season:ADVENT':{photos:[]}}}).associations['home|season:ADVENT'],undefined);
});

test('single photo never rotates; fixed shows the chosen photo',()=>{
 let s=albumOf(advent,1);let r=M.rotate(s,{},[advent],ctx('2026-12-01'));r=M.rotate(s,r,[advent],ctx('2026-12-02'));
 assert.deepEqual(r,{});
 s=albumOf(feast,3);const second=s.associations['home|day:andrew_apostle'].photos[1].pid;
 assert.equal(shown(s,{},[feast]),id(1));
 s=M.configure(s,'home',feast,{fixed:second});
 assert.equal(shown(s,M.rotate(s,{},[feast],ctx('2026-11-30')),[feast]),id(2));
});

test('daily: idempotent per liturgical day, one catch-up after a long absence',()=>{
 const s=albumOf(advent,3,{mode:'daily'});
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'));assert.equal(shown(s,r,[advent]),id(1));
 const again=M.rotate(s,r,[advent],ctx('2026-12-01','23:00'));assert.deepEqual(again,r);
 assert.equal(shown(s,M.rotate(s,again,[advent],ctx('2026-12-01','23:59')),[advent]),id(1));
 r=M.rotate(s,r,[advent],ctx('2026-12-02'));assert.equal(shown(s,r,[advent]),id(2));
 // Ten missed days: a single advance.
 r=M.rotate(s,r,[advent],ctx('2026-12-12'));assert.equal(shown(s,r,[advent]),id(3));
 r=M.rotate(s,r,[advent],ctx('2026-12-13'));assert.equal(shown(s,r,[advent]),id(1));
});

test('daily follows the effective liturgical day: first Vespers advance once, midnight does not again',()=>{
 const s=albumOf(advent,3,{mode:'daily'});
 let r=M.rotate(s,{},[advent],ctx('2026-12-05','10:00'));
 // Vespers on: at 18:00 on the 5th the effective day is already the 6th.
 r=M.rotate(s,r,[advent],ctx('2026-12-06','18:00','2026-12-05'));assert.equal(shown(s,r,[advent]),id(2));
 r=M.rotate(s,r,[advent],ctx('2026-12-06','00:00','2026-12-06'));assert.equal(shown(s,r,[advent]),id(2));
 // Vespers off: the civil and liturgical days coincide.
 let q=M.rotate(s,{},[advent],ctx('2026-12-05','10:00'));
 q=M.rotate(s,q,[advent],ctx('2026-12-05','18:00'));assert.equal(shown(s,q,[advent]),id(1));
 q=M.rotate(s,q,[advent],ctx('2026-12-06','00:00'));assert.equal(shown(s,q,[advent]),id(2));
});

test('inheritance uses the source album and its position; an interruption consumes nothing',()=>{
 let s=albumOf(advent,4,{mode:'daily'});
 let r=M.rotate(s,{},[wed,advent],ctx('2026-12-02'));
 r=M.rotate(s,r,['day:advent_2_thursday',advent],ctx('2026-12-03'));assert.equal(shown(s,r,[advent]),id(2));
 assert.equal(M.inheritedImage(s,'home',[wed,advent],wed,r).record.id,id(2));
 // A feast with its own album interrupts Advent for two days.
 s=M.addPhotos(s,'home',feast,[photo(9)],pid);
 r=M.rotate(s,r,[feast,advent],ctx('2026-12-04'));r=M.rotate(s,r,[feast,advent],ctx('2026-12-05'));
 assert.equal(shown(s,r,[advent]),id(2));
 // Resumes with a single advance.
 r=M.rotate(s,r,['day:advent_2_sunday',advent],ctx('2026-12-06'));assert.equal(shown(s,r,[advent]),id(3));
});

test('screens are independent',()=>{
 let s=albumOf(advent,3,{mode:'daily'});s=M.addPhotos(s,'lock',advent,[photo(7),photo(8)],pid);s=M.configure(s,'lock',advent,{mode:'fixed'});
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'));r=M.rotate(s,r,[advent],ctx('2026-12-02'));
 assert.equal(shown(s,r,[advent],'home'),id(2));assert.equal(shown(s,r,[advent],'lock'),id(7));
 assert.equal(r['lock|season:ADVENT'],undefined);
 s=M.usage(s,'home',false);const before=r;r=M.rotate(s,r,[advent],ctx('2026-12-03'));
 assert.deepEqual(r['home|season:ADVENT'],before['home|season:ADVENT']);
});

test('simulation reads the real position without moving it',()=>{
 const s=albumOf(advent,3,{mode:'daily'});
 const r=Object.freeze(M.rotate(s,{},[advent],ctx('2026-12-01')));
 const copy=JSON.stringify(r);
 assert.equal(M.plan(s,[wed,advent],r).home.record.id,id(1));
 assert.equal(JSON.stringify(r),copy);
});

test('occurrence: a day advances at its next occurrence, a season once a liturgical year',()=>{
 let s=albumOf(feast,3,{mode:'occurrence'});
 let r=M.rotate(s,{},[feast],ctx('2026-11-30'));r=M.rotate(s,r,[feast],ctx('2026-11-30','20:00'));
 assert.equal(shown(s,r,[feast]),id(1));
 r=M.rotate(s,r,[feast],ctx('2027-11-30'));assert.equal(shown(s,r,[feast]),id(2));
 s=albumOf(advent,3,{mode:'occurrence'});
 r=M.rotate(s,{},[advent],ctx('2026-11-29'));r=M.rotate(s,r,[advent],ctx('2026-12-24'));
 assert.equal(shown(s,r,[advent]),id(1));
 r=M.rotate(s,r,[advent],ctx('2027-11-28'));assert.equal(shown(s,r,[advent]),id(2));
 assert.equal(M.liturgicalYear('2026-11-28'),2026);assert.equal(M.liturgicalYear('2026-11-29'),2027);
});

test('every N hours: aligned on local midnight, next deadline computed',()=>{
 const s=albumOf(advent,3,{mode:'hours',hours:6});
 let r=M.rotate(s,{},[advent],ctx('2026-12-01','07:10'));
 r=M.rotate(s,r,[advent],ctx('2026-12-01','11:59'));assert.equal(shown(s,r,[advent]),id(1));
 r=M.rotate(s,r,[advent],ctx('2026-12-01','12:00'));assert.equal(shown(s,r,[advent]),id(2));
 assert.equal(M.nextDue(s,[advent],ctx('2026-12-01','12:00')),'2026-12-01T18:00');
 assert.equal(M.nextDue(s,[advent],ctx('2026-12-31','19:00')),'2027-01-01T00:00');
 assert.equal(M.nextDue(albumOf(advent,3,{mode:'daily'}),[advent],ctx('2026-12-01')),null);
});

test('changing the mode restarts without consuming a photo',()=>{
 let s=albumOf(advent,3,{mode:'daily'});
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'));r=M.rotate(s,r,[advent],ctx('2026-12-02'));
 s=M.configure(s,'home',advent,{mode:'hours',hours:4});
 r=M.rotate(s,r,[advent],ctx('2026-12-02','13:00'));assert.equal(shown(s,r,[advent]),id(2));
 r=M.rotate(s,r,[advent],ctx('2026-12-02','16:00'));assert.equal(shown(s,r,[advent]),id(3));
});

test('random: one durable permutation, repeated identically in a loop',()=>{
 const s=albumOf(advent,5,{mode:'daily',order:'random'});
 let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'),random);const K='home|season:ADVENT',perm=[...r[K].perm];
 const seen=[];
 for(let d=1;d<=10;d++){r=M.rotate(s,r,[advent],ctx('2026-12-'+String(d).padStart(2,'0')),()=>{throw Error('no reshuffle');});seen.push(M.find(s,'home',[advent],r).pid);}
 assert.deepEqual(seen.slice(0,5),perm);assert.deepEqual(seen.slice(5),perm);
 assert.deepEqual(r[K].perm,perm);
});

test('album edits keep the current photo; a deleted current photo yields the photo at its last rotation index',()=>{
 let s=albumOf(advent,4,{mode:'daily'});const pids=s.associations['home|season:ADVENT'].photos.map(p=>p.pid);
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'));r=M.rotate(s,r,[advent],ctx('2026-12-02'));
 assert.equal(shown(s,r,[advent]),id(2));
 s=M.movePhoto(s,'home',advent,1,3);assert.equal(shown(s,r,[advent]),id(2));
 s=M.addPhotos(s,'home',advent,[photo(5)],pid);assert.equal(shown(s,r,[advent]),id(2));
 s=M.removePhotos(s,'home',advent,[pids[1]]);
 // Order is now 1,3,4,5 and the removed photo was shown at rotation index 1: the 3rd is shown.
 assert.equal(shown(s,r,[advent]),id(3));
 r=M.rotate(s,r,[advent],ctx('2026-12-03'));assert.equal(shown(s,r,[advent]),id(4));
});

test('editing helpers validate input and keep framing per photo',()=>{
 let s=albumOf(advent,2);const [p1]=s.associations['home|season:ADVENT'].photos;
 s=M.updatePhoto(s,'home',advent,p1.pid,{id:id(1),x:.3,y:.1,z:.8});
 assert.deepEqual(M.find(s,'home',[advent]).record,{...{id:id(1),x:.3,y:.1,z:.8},crop:M.fullCrop(),fillColor:"#000000"});
 assert.throws(()=>M.configure(s,'home',advent,{mode:'weekly'}));
 assert.throws(()=>M.configure(s,'home',advent,{hours:5}));
 assert.throws(()=>M.addPhotos(s,'home',advent,[{id:'bad'}]));
 // The same original may appear twice with different framings.
 s=M.addPhotos(s,'home',advent,[{id:id(1),x:0,y:.3,z:.4}],pid);
 assert.equal(s.associations['home|season:ADVENT'].photos.filter(p=>p.id===id(1)).length,2);
});

test('ignored photos stay in the album, are skipped by the rotation and keep their place',()=>{
 let s=albumOf(advent,4,{mode:'daily'});const pids=s.associations['home|season:ADVENT'].photos.map(p=>p.pid);
 s=M.setSkip(s,'home',advent,[pids[1]],true);
 assert.equal(s.associations['home|season:ADVENT'].photos.length,4);
 assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(s))).associations,s.associations);
 let r=M.rotate(s,{},[advent],ctx('2026-12-01'));const seen=[shown(s,r,[advent])];
 for(const d of ['02','03','04'])seen.push(shown(s,r=M.rotate(s,r,[advent],ctx('2026-12-'+d)),[advent]));
 assert.deepEqual(seen,[id(1),id(3),id(4),id(1)]);
 // Reframing keeps the flag; reintegrating restores its place in the order.
 s=M.updatePhoto(s,'home',advent,pids[1],{id:id(2),x:.2,y:0,z:1});assert.equal(s.associations['home|season:ADVENT'].photos[1].skip,true);
 s=M.setSkip(s,'home',advent,[pids[1]],false);assert.equal('skip' in s.associations['home|season:ADVENT'].photos[1],false);
 r=M.rotate(s,r,[advent],ctx('2026-12-05'));assert.equal(shown(s,r,[advent]),id(2));
 // A single photo left in rotation: no rotation, the remaining one is shown.
 s=M.setSkip(s,'home',advent,pids.slice(1),true);assert.equal(M.rotates(s.associations['home|season:ADVENT']),false);
 assert.equal(shown(s,{},[advent]),id(1));
});

test('a hidden fixed choice cannot override the sole active image in a linked rotation',()=>{
 let s=M.link(albumOf(advent,2),advent,'home');
 const [a,b]=M.album(s,'home',advent).photos;
 s=M.configure(s,'home',advent,{mode:'fixed',fixed:a.pid});
 s=M.configure(s,'home',advent,{mode:'daily'});
 s=M.setSkip(s,'home',advent,[a.pid],true);
 const key=M.rotationKey(s,'home',advent);
 const rotation={[key]:{cur:a.pid,idx:1,perm:[a.pid,b.pid]}};
 for(const state of [s,M.migrate(JSON.parse(JSON.stringify(s)))]){
  const trial=M.plan(M.trialState(state),[wed,advent],rotation);
  for(const screen of ['home','lock']){
   const album=M.album(state,screen,advent);
   assert.equal(M.currentPhoto(album,M.rotationOf(rotation,state,screen,advent)).pid,b.pid);
   assert.equal(shown(state,rotation,[wed,advent],screen),b.id);
   assert.equal(trial[screen].record.id,b.id);
  }
 }
 assert.equal(rotation[key].cur,a.pid);
 for(const mode of ['occurrence','hours']){
  const random=M.configure(s,'home',advent,{mode,order:'random'});
  assert.equal(shown(random,rotation,[advent]),b.id);
 }
 s=M.configure(s,'home',advent,{mode:'fixed'});
 assert.equal(shown(s,rotation,[advent]),a.id);
});

test('rotation with every photo hidden is an error: inheritance, then PIP, apply natively',()=>{
 let s=albumOf(advent,2,{mode:'daily'});s=M.addPhotos(s,'home',wed,[photo(7),photo(8)],pid);s=M.configure(s,'home',wed,{mode:'daily'});
 const wpids=s.associations['home|day:advent_2_wednesday'].photos.map(p=>p.pid);
 // Rotation: hiding the last visible photo.
 s=M.setSkip(s,'home',wed,wpids,true);
 assert.equal(M.broken(s.associations['home|day:advent_2_wednesday']),true);
 assert.equal(M.find(s,'home',[wed,advent],{}).slot,advent);
 assert.equal(M.plan(s,[wed,advent]).home.record.id,id(1));
 assert.equal(M.plan(s,[wed]).home.rule,'pip:v1');
 const r=M.rotate(s,{},[wed,advent],ctx('2026-12-02'));assert.equal(r['home|day:advent_2_wednesday'],undefined);
 // Fixed with everything hidden still shows its image; switching to a rotation makes it an error.
 s=M.configure(s,'home',wed,{mode:'fixed'});
 assert.equal(M.broken(s.associations['home|day:advent_2_wednesday']),false);
 assert.equal(M.find(s,'home',[wed,advent]).slot,wed);
 s=M.configure(s,'home',wed,{mode:'occurrence'});
 assert.equal(M.find(s,'home',[wed,advent]).slot,advent);
 // Showing one photo again clears the error.
 s=M.setSkip(s,'home',wed,[wpids[0]],false);assert.equal(M.find(s,'home',[wed,advent]).record.id,id(7));
});

test('fallback preview keeps showing an inherited album in error, while the plan skips it',()=>{
 let s=albumOf(advent,2,{mode:'occurrence'},'lock');
 s=M.setSkip(s,'lock',advent,s.associations['lock|season:ADVENT'].photos.map(p=>p.pid),true);
 const f=M.fallbackSource(s,'lock',[wed,advent],wed,{});
 assert.equal(f.slot,advent);assert.equal(f.broken,true);assert.equal(f.record.id,id(1));
 assert.equal(M.plan(s,[wed,advent]).lock.rule,'pip:v1');
 assert.equal(M.inheritedImage(s,'lock',[wed,advent],wed),null);
 // A usable own album hides the fallback; a healthy source is shown normally.
 s=M.addPhotos(s,'lock',wed,[photo(5)],pid);assert.equal(M.fallbackSource(s,'lock',[wed,advent],wed,{}),null);
 s=M.setSkip(s,'lock',advent,[s.associations['lock|season:ADVENT'].photos[0].pid],false);s=M.remove(s,'lock',wed);
 assert.equal(M.fallbackSource(s,'lock',[wed,advent],wed,{}).broken,undefined);
 assert.equal(M.fallbackSource(M.usage(s,'lock',false),'lock',[wed,advent],wed,{}),null);
});

test('seasons and periods are impeded with their temporal day, not on ferias or optional memorials',()=>{
 const season={kind:'season',id:'ADVENT',key:'season:ADVENT'},period={kind:'period',id:'LATE_ORDINARY_TIME',key:'period:LATE_ORDINARY_TIME'};
 const feria={id:'advent_3_monday',rank:'WEEKDAY',sourceCalendar:'ProperOfTime',blocked:{blocker:'Saint Jean de la Croix'}};
 const saint={id:'john_of_the_cross_priest',name:'Saint Jean de la Croix',rank:'MEMORIAL',sourceCalendar:'GeneralRoman'};
 const out=M.blockSeasons([{...saint,key:'day:'+saint.id},season,period],[feria],[saint]);
 assert.deepEqual(out.filter(e=>e.kind).map(e=>e.blocked.blocker),['Saint Jean de la Croix','Saint Jean de la Croix']);
 assert.equal(out[0].blocked,undefined);
 assert.equal(M.contextChoice(out,'season:ADVENT').key,'day:'+saint.id);
 // Optional memorials only: the feria is a choice, nothing impeded.
 const weekday={id:'ordinary_time_24_thursday',rank:'WEEKDAY',sourceCalendar:'ProperOfTime'},optional={id:'robert_bellarmine_bishop',rank:'OPTIONAL_MEMORIAL',optional:true,sourceCalendar:'GeneralRoman'};
 assert.equal(M.blockSeasons([season],[],[weekday,optional])[0].blocked,undefined);
 // A temporal winner (e.g. a Sunday) keeps its seasons.
 assert.equal(M.blockSeasons([season],[feria],[{id:'advent_4_sunday',rank:'SUNDAY',sourceCalendar:'ProperOfTime'}])[0].blocked,undefined);
});

test('lock caption is opt-in, on a liturgical image or missing wallpaper, and part of the rule',()=>{
 const s=albumOf(advent,1,{},'lock'),notice={title:'18 décembre - O Adonai',letter:'f',bg:'#724095',fg:'#fff'};
 const plain=M.plan(s,[advent]);
 assert.deepEqual(M.withCaption(s,plain,notice),plain);
 const on=M.setLockCaption(s,true),p=M.withCaption(on,M.plan(on,[advent]),notice);
 assert.deepEqual(p.lock.record.caption,{...notice,style:{disc:true,pill:'none',alpha:100,ink:'auto'}});assert.notEqual(p.lock.rule,plain.lock.rule);
 // Every style option is part of the rule, so a change rewrites the lock wallpaper.
 const styled=M.setCaptionStyle(on,{pill:'neutral',alpha:35,ink:'white',disc:false});
 assert.deepEqual(M.captionStyle(M.migrate(JSON.parse(JSON.stringify(styled)))),{disc:false,pill:'neutral',alpha:35,ink:'white'});
 assert.notEqual(M.withCaption(styled,M.plan(styled,[advent]),notice).lock.rule,p.lock.rule);
 assert.throws(()=>M.setCaptionStyle(on,{alpha:101}));assert.throws(()=>M.setCaptionStyle(on,{alpha:12.5}));
 assert.equal(M.captionStyle(M.setCaptionStyle(on,{alpha:0})).alpha,0);
 assert.deepEqual(p.home,plain.home);
 assert.notEqual(M.withCaption(on,M.plan(on,[advent]),{...notice,title:'19 décembre'}).lock.rule,p.lock.rule);
 const missing=M.withCaption(on,M.plan(on,[wed]),notice);
 assert.equal(missing.lock.record.pip,true);assert.equal(missing.lock.record.caption.title,notice.title);
 assert.match(missing.lock.rule,/^pip:v1\|caption:/);
 assert.deepEqual(missing.home,M.plan(on,[wed]).home);
 assert.deepEqual(M.withCaption(M.usage(on,'lock',false),M.plan(M.usage(on,'lock',false),[wed]),notice).lock,{record:null,rule:'personal'});
 assert.equal(M.lockCaption(M.migrate(JSON.parse(JSON.stringify(on)))),true);
});
