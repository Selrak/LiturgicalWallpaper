const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const id=n=>String(n).repeat(8)+'-1111-1111-1111-111111111111';
const advent='season:ADVENT',tue='day:advent_2_tuesday',loreto='day:our_lady_of_loreto';
const ctx=(litDate,time='10:00')=>({litDate,civilDate:litDate,time});
let n=0;const pid=()=>'t'+(++n);
const rec=(i,x=0)=>({id:id(i),x,y:0,z:1});
const ids=(s,screen,slot)=>M.album(s,screen,slot).photos.map(p=>p.id);

test('V0.13 identical albums are linked at migration, keeping both framings and the lock rotation',()=>{
 const raw={version:3,associations:{
  'lock|season:ADVENT':{photos:[{pid:'a',id:id(1),x:.1,y:0,z:1},{pid:'b',id:id(2),x:0,y:0,z:1,skip:true}],mode:'daily',order:'sequential',hours:6},
  'home|season:ADVENT':{photos:[{pid:'m0',id:id(2),x:0,y:.3,z:1},{pid:'m1',id:id(1),x:-.2,y:0,z:.8}],mode:'hours',order:'random',hours:3},
  'lock|day:our_lady_of_loreto':{photos:[{pid:'m0',id:id(3),x:0,y:0,z:1}],mode:'fixed',order:'sequential',hours:6},
  'home|day:advent_3_sunday':{photos:[{pid:'m0',id:id(4),x:0,y:0,z:1}]},'lock|day:advent_3_sunday':{photos:[{pid:'m0',id:id(5),x:0,y:0,z:1}]}},ui:{}};
 const s=M.migrate(raw);
 assert.equal(s.version,4);
 assert.ok(M.linked(s,advent));assert.ok(!M.linked(s,loreto));assert.ok(!M.linked(s,'day:advent_3_sunday'));
 assert.equal(s.associations['lock|season:ADVENT'],undefined);assert.equal(s.associations['home|season:ADVENT'],undefined);
 const lock=M.album(s,'lock',advent),home=M.album(s,'home',advent);
 assert.deepEqual(lock.photos.map(p=>p.pid),['a','b']);assert.equal(lock.mode,'daily');assert.equal(home.mode,'daily');
 assert.deepEqual(lock.photos[0],{...{pid:'a',id:id(1),x:.1,y:0,z:1},crop:M.fullCrop(),fillColor:"#000000"});
 assert.deepEqual(home.photos[0],{...{pid:'a',id:id(1),x:-.2,y:0,z:.8},crop:M.fullCrop(),fillColor:"#000000"});
 assert.deepEqual(home.photos[1],{...{pid:'b',id:id(2),x:0,y:.3,z:1,skip:true},crop:M.fullCrop(),fillColor:"#000000"});
 // Stable: re-migrating a v4 library changes nothing.
 assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(s))),s);
 // The lock rotation state carries over until the shared state is first saved.
 const rot={'lock|season:ADVENT':{cur:'b',idx:1,mark:'d:2026-12-08'}};
 assert.equal(M.rotationOf(rot,s,'home',advent).cur,'b');
});

test('a linked album shows the same photo on both screens, each with its own framing',()=>{
 let s=M.create(M.migrate({}),'home',advent,x=>M.addPhotos(x,'home',advent,[rec(1),rec(2),rec(3)],pid));
 assert.ok(M.linked(s,advent));
 const [a,b]=M.album(s,'home',advent).photos.map(p=>p.pid);
 s=M.updatePhoto(s,'lock',advent,b,rec(2,.4));
 assert.equal(M.album(s,'home',advent).photos[1].x,0);assert.equal(M.album(s,'lock',advent).photos[1].x,.4);
 let r=M.rotate(s,{},[tue,advent],ctx('2026-12-07'));
 assert.deepEqual(Object.keys(r),['both|season:ADVENT']);
 r=M.rotate(s,r,[tue,advent],ctx('2026-12-08'));
 assert.equal(M.find(s,'lock',[tue,advent],r).pid,b);assert.equal(M.find(s,'home',[tue,advent],r).pid,b);
 assert.equal(M.find(s,'lock',[tue,advent],r).record.x,.4);assert.equal(M.find(s,'home',[tue,advent],r).record.x,0);
 // One advance per deadline even though both screens use it.
 assert.deepEqual(M.rotate(s,r,[tue,advent],ctx('2026-12-08')),r);
 // Shared list, masks and settings.
 s=M.setSkip(s,'home',advent,[a],true);assert.ok(M.album(s,'lock',advent).photos[0].skip);
 s=M.configure(s,'lock',advent,{mode:'hours',hours:4});assert.equal(M.album(s,'home',advent).mode,'hours');
 s=M.addPhotos(s,'lock',advent,[rec(4,.2)],pid);assert.equal(M.album(s,'home',advent).photos[3].x,.2);
 s=M.removePhotos(s,'home',advent,[a]);assert.deepEqual(ids(s,'lock',advent),[id(2),id(3),id(4)]);
 assert.deepEqual(M.otherCrop(s,'home',advent,b),{...{id:id(2),x:.4,y:0,z:1},crop:M.fullCrop(),fillColor:"#000000"});
 // Deleting the album deletes it for both screens.
 assert.equal(M.album(M.remove(s,'home',advent),'lock',advent),null);
});

test('a new album is linked only when no screen had one; a second screen album stays separate',()=>{
 let s=M.create(M.migrate({}),'home',loreto,x=>M.put(x,'home',loreto,rec(1)));
 assert.ok(M.linked(s,loreto));assert.equal(M.find(s,'lock',[loreto]).record.id,id(1));
 s=M.unlink(s,loreto,'home');
 assert.equal(M.album(s,'lock',loreto),null);assert.ok(!M.linked(s,loreto));
 s=M.create(s,'lock',loreto,x=>M.put(x,'lock',loreto,rec(2)));
 assert.ok(!M.linked(s,loreto));assert.deepEqual(ids(s,'home',loreto),[id(1)]);assert.deepEqual(ids(s,'lock',loreto),[id(2)]);
});

test('linking a one-screen album extends it to the other screen and stops inheritance there',()=>{
 let s=M.addPhotos(M.migrate({}),'lock',advent,[rec(9)],pid);
 s=M.put(s,'home',loreto,rec(1,.3));
 assert.equal(M.find(s,'lock',[loreto,advent]).slot,advent);
 s=M.link(s,loreto,'lock');
 assert.equal(M.find(s,'lock',[loreto,advent]).slot,loreto);
 assert.equal(M.find(s,'lock',[loreto,advent]).record.x,.3);
});

test('linking two albums unites them: nothing lost, primary rotation, masks and pids kept',()=>{
 let s=M.migrate({});
 s=M.addPhotos(s,'lock',advent,[rec(1),rec(2)],()=>'L'+(++n));
 s=M.addPhotos(s,'home',advent,[rec(2,.5),rec(3)],()=>'H'+(++n));
 s=M.configure(s,'home',advent,{mode:'hours',hours:2,order:'random'});
 const homePids=M.album(s,'home',advent).photos.map(p=>p.pid);
 s=M.setSkip(s,'home',advent,[homePids[1]],true);
 const u=M.link(s,advent,'home'),lock=M.album(u,'lock',advent),home=M.album(u,'home',advent);
 assert.deepEqual(home.photos.map(p=>p.id),[id(2),id(3),id(1)]);
 assert.deepEqual(home.photos.slice(0,2).map(p=>p.pid),homePids);
 assert.equal(home.mode,'hours');assert.equal(home.order,'random');assert.equal(home.photos[1].skip,true);
 assert.equal(home.photos[0].x,.5);assert.equal(lock.photos[0].x,0);
 // A photo from one side only gets the same framing on the other screen.
 assert.equal(lock.photos[1].x,0);
 const r=M.linkRotation({'home|season:ADVENT':{cur:homePids[0]},'lock|season:ADVENT':{cur:'x'}},advent,'home');
 assert.equal(r['both|season:ADVENT'].cur,homePids[0]);
 // Colliding pids from the other side are renamed, never merged.
 let c=M.put(M.put(M.migrate({}),'lock',feastOf(),rec(1)),'home',feastOf(),rec(2));
 c={...c,associations:Object.fromEntries(Object.entries(c.associations).map(([k,v])=>[k,{...v,photos:v.photos.map(p=>({...p,pid:'m0'}))}]))};
 const cu=M.album(M.link(c,feastOf(),'lock'),'lock',feastOf());
 assert.deepEqual(cu.photos.map(p=>p.pid),['m0','m0_']);
});
function feastOf(){return 'day:andrew_apostle';}

test('unlinking: copy keeps two identical albums and the rotation; one side lets the other inherit again',()=>{
 let s=M.addPhotos(M.migrate({}),'lock',advent,[rec(9)],pid);
 s=M.create(s,'home',tue,x=>M.addPhotos(x,'home',tue,[rec(1),rec(2)],pid));
 s=M.updatePhoto(s,'lock',tue,M.album(s,'lock',tue).photos[0].pid,rec(1,.7));
 const copy=M.unlink(s,tue,'copy');
 assert.ok(!M.linked(copy,tue));assert.deepEqual(ids(copy,'lock',tue),ids(copy,'home',tue));
 assert.equal(M.album(copy,'lock',tue).photos[0].x,.7);assert.equal(M.album(copy,'home',tue).photos[0].x,0);
 const r=M.unlinkRotation({'both|day:advent_2_tuesday':{cur:'q'}},tue);
 assert.equal(r['lock|day:advent_2_tuesday'].cur,'q');assert.equal(r['home|day:advent_2_tuesday'].cur,'q');assert.equal(r['both|day:advent_2_tuesday'],undefined);
 const home=M.unlink(s,tue,'home');
 assert.equal(M.find(home,'lock',[tue,advent]).slot,advent);assert.equal(M.find(home,'home',[tue,advent]).slot,tue);
 // Relinking after a copy unites identical lists without duplicates.
 assert.equal(M.album(M.link(copy,tue,'lock'),'home',tue).photos.length,2);
});

test('linked albums in error and plan rules per screen',()=>{
 let s=M.create(M.migrate({}),'lock',advent,x=>M.addPhotos(x,'lock',advent,[rec(1),rec(2)],pid));
 s=M.configure(s,'lock',advent,{mode:'daily'});
 s=M.setSkip(s,'lock',advent,M.album(s,'lock',advent).photos.map(p=>p.pid),true);
 assert.ok(M.broken(M.album(s,'home',advent)));assert.equal(M.find(s,'home',[advent]),null);
 assert.equal(M.plan(s,[advent]).home.rule,'pip:v1');assert.equal(M.plan(s,[advent]).lock.rule,'pip:v1');
});
