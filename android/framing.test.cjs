const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const F=require('./app/src/main/assets/framing-model.js');
const id='11111111-1111-1111-1111-111111111111',slot='season:ADVENT';
const photo={id,x:.12,y:-.09,z:1.5};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const full={left:0,top:0,right:1,bottom:1};
test('v4 migration preserves all associations and pids, skips, options, both framings and extension fields',()=>{
 const raw={version:4,ui:{mode:'direct',prefs:{vespers:false}},associations:{
  ['both|'+slot]:{photos:[{pid:'p1',id,skip:true,home:{x:.11,y:-.15,z:.9},lock:{x:0,y:0,z:1},preserved:true}],mode:'fixed',order:'random',hours:6,fixed:'p1'},
  'lock|day:nativity_of_the_lord':{photos:[{...photo,pid:'p2',crop:{left:.1,top:0,right:.8,bottom:1},fillColor:'#112233'}],mode:'daily',order:'sequential',hours:1}
 }};
 const s=M.migrate(raw);assert.equal(s.associations['both|'+slot].photos[0].preserved,true);
 for(const t of ['home','lock'])assert.deepEqual(s.associations['both|'+slot].photos[0][t],{...raw.associations['both|'+slot].photos[0][t],crop:full,fillColor:'#000000'});
 assert.deepEqual(s.associations['lock|day:nativity_of_the_lord'],raw.associations['lock|day:nativity_of_the_lord']);
 assert.deepEqual(M.migrate(s),s);assert.equal(raw.associations['both|'+slot].photos[0].home.crop,undefined);
 const bad=structuredClone(raw);bad.associations['both|'+slot].photos[0].home.crop={left:.2,right:.1,top:0,bottom:1};assert.throws(()=>M.migrate(bad));
});
test('linked crop edits retain independent second screen, rotation identity, and old rule for full crop',()=>{
 let s=M.create(M.migrate({}),'home',slot,x=>M.put(x,'home',slot,photo));
 const p=M.album(s,'home',slot).photos[0],old=M.plan(s,[slot]);
 assert.equal(old.home.rule,JSON.stringify([slot,id,photo.x,photo.y,photo.z]));
 const record={...photo,crop:{left:.2,top:.1,right:.8,bottom:.9},fillColor:'#000000'};
 s=M.updatePhoto(s,'home',slot,p.pid,record);
 const plan=M.plan(s,[slot]);assert.notEqual(plan.home.rule,old.home.rule);assert.equal(plan.lock.rule,old.lock.rule);
 assert.deepEqual(plan.home.record.crop,record.crop);assert.equal(M.album(s,'home',slot).photos[0].pid,p.pid);
 s=M.unlink(s,slot);assert.deepEqual(M.plan(s,[slot]),plan);
});
test('full crop project uses identical old geometry and screen-centering commands target only crop',()=>{
 const i=F.imageRect(photo,400,850,900,1200),q=F.cropRect(full,i);
 assert.deepEqual(i,q);
 const r={...photo,crop:{left:.15,top:.25,right:.6,bottom:.8}};
 for(const action of ['recenter','fit','fill']){
  const f=M.framing(r,action,400,850,900,1200),b=F.cropRect(r.crop,F.imageRect(f,400,850,900,1200));
  near((b.left+b.right)/2,200);near((b.top+b.bottom)/2,425);assert.deepEqual(f.crop,r.crop);
  if(action==='fit')assert.ok(b.w<=400+1e-7&&b.h<=850+1e-7);
  if(action==='fill')assert.ok(b.w>=400-1e-7&&b.h>=850-1e-7);
 }
});
test('floating handles follow visible segment and hide entirely excluded edges',()=>{
 const rect=F.bounds(-50,30,240,600);
 const hs=F.handles(rect,300,500);
 assert.ok(!hs.some(x=>x.name==='left'||x.name==='bottom'||x.name==='right-bottom'));
 assert.equal(hs.find(x=>x.name==='right').y,265);
 assert.equal(hs.find(x=>x.name==='top').x,120);
 assert.equal(F.hit(rect,300,500,240,30,20).name,'right-top');
});
test('crop resize keeps opposite corner and clamps without accumulating overshoot; move stays inside',()=>{
 const i=F.bounds(0,0,400,800),c={left:.1,top:.2,right:.8,bottom:.9},min=F.limits(c,i);
 const a=F.resize(c,'left-top',-500,-500,i,min);assert.deepEqual(a,{left:0,top:0,right:.8,bottom:.9});
 const b=F.resize(a,'left-top',12,16,i,min);near(b.left,.03);near(b.top,.02);
 const d=F.resize(c,'right-bottom',-1000,-1000,i,min);assert.ok(F.valid(d));assert.equal(d.left,c.left);assert.equal(d.top,c.top);
 const move=F.resize(c,'move',500,-500,i,min);near(move.right,1);near(move.top,0);near(move.right-move.left,.7);
});
test('snap ratio is computed in oriented pixels, only adjusts moving sides, respects hysteresis and switch',()=>{
 const i=F.bounds(0,0,500,600),W=300,H=600,c={left:0,top:0,right:.608,bottom:1};
 const q=F.snapCrop(c,'right',i,W,H,[],{},true);near(q.crop.right,.6);assert.ok(F.ratioMatches(q.crop,500,600,W,H));assert.equal(q.crop.left,0);
 const retained=F.snapCrop({...c,right:.62},'right',i,W,H,[],q.held,true);near(retained.crop.right,.6);
 const released=F.snapCrop({...c,right:.64},'right',i,W,H,[],retained.held,true);near(released.crop.right,.64);
 assert.deepEqual(F.snapCrop(c,'right',i,W,H,[],{},false).crop,c);
});
test('content edge snaps crop only on sufficient overlap',()=>{
 const i=F.bounds(0,0,500,600),c={left:0,top:.1,right:.505,bottom:.7},e={axis:'x',pos:.5,start:0,end:1};
 const out=F.snapCrop(c,'right',i,400,600,[e],{},true);near(out.crop.right,.5);assert.equal(out.guides[0].kind,'content');
 assert.deepEqual(F.snapCrop(c,'right',i,400,600,[{...e,start:.8,end:1}],{},true).crop,c);
});
test('centre/border snap independent axes, threshold is short screen dimension, no magnetic creep',()=>{
 const W=300,H=600,r={x:.015,y:.22,z:.5,crop:full};
 const a=F.snapPlacement(r,W,H,300,600);near(a.record.x,0);near(a.record.y,r.y);
 const b=F.snapPlacement({...r,x:.035},W,H,300,600,[],a.held);near(b.record.x,0);
 const c=F.snapPlacement({...r,x:.06},W,H,300,600,[],b.held);near(c.record.x,.06);
 assert.deepEqual(F.thresholds(W,H),{enter:6,exit:12});assert.deepEqual(F.snapPlacement(r,W,H,300,600,[],{},false).record,r);
 const d=F.snapPlacement({x:.25+.01,y:.16,z:.5,crop:full},W,H,300,600);near(d.record.x,.25);near(d.record.y,.16);
});
test('S25: fitting the height shows the horizontal midline and both borders during a lateral drag',()=>{
 const W=1080,H=2340;
 const r={x:.12,y:0,z:1,crop:full};
 const out=F.snapPlacement(r,W,H,1600,2200,[],{},true,false,undefined,'x');
 assert.deepEqual(out.guides.filter(g=>g.axis==='y').map(g=>g.pos).sort((a,b)=>a-b),[0,H/2,H]);
 assert.ok(out.guides.some(g=>g.kind==='center'&&g.axis==='y'&&g.pos===H/2));
 near(out.record.x,r.x);near(out.record.y,0);
 const offset=F.snapPlacement({...r,z:1.1,y:.05},W,H,1600,2200);
 assert.ok(offset.guides.some(g=>g.kind==='border'&&g.pos===0));
 assert.ok(!offset.guides.some(g=>g.axis==='y'&&g.kind==='center'));
 assert.deepEqual(F.snapPlacement(r,W,H,1600,2200,[],{},false).guides,[]);
});
test('pinch opposite borders snaps uniform z and does not stretch',()=>{
 const r={x:.004,y:.004,z:.989,crop:full},o=F.snapPlacement(r,300,600,300,600,[],{},true,true,{x:110,y:190});
 near(o.record.z,1);near(o.record.x,0);near(o.record.y,0);
 assert.equal(o.guides.filter(g=>g.kind==='border').length,4);
 assert.deepEqual(o.guides.filter(g=>g.kind==='center').map(g=>g.pos),[150,300]);
 const free=F.snapPlacement({...r,z:.8},300,600,300,600,[],o.held,true,true);near(free.record.z,.8);
});
test('visible internal boundary aligns to screen edge, cropped-out boundary does not',()=>{
 const e={axis:'x',pos:.2,start:0,end:1},r={x:.095,y:.13,z:2,crop:full};
 const a=F.snapPlacement(r,300,600,300,600,[e]);near(a.record.x,.1);assert.ok(a.guides.some(g=>g.axis==='x'&&g.pos===0));
 const b=F.snapPlacement({...r,crop:{left:.35,top:0,right:1,bottom:1}},300,600,300,600,[e]);near(b.record.x,r.x);
});
test('axis lock releases after transverse movement, pinch anchors and independent view frame',()=>{
 assert.equal(F.axisLock({x:0,y:0},{x:30,y:2},300,600,null,true),'x');
 assert.equal(F.axisLock({x:0,y:0},{x:30,y:14},300,600,'x',true),'free');
 const r={x:0,y:0,z:1,crop:full},z=F.panZoom(r,{x:100,y:200,d:100,n:2},{x:100,y:200,d:200,n:2},300,600);
 near(z.z,2);near(z.x,1/6);near(z.y,1/6);
 const i=F.viewRect({x:0,y:0,z:.82},300,600,300,600),f=F.outputFrame(i,F.imageRect(r,300,600,300,600),300,600);
 assert.deepEqual(i,f);assert.deepEqual(F.interpolate(r,{...r,crop:{left:.2,top:.2,right:.8,bottom:.8}},0).crop,full);
});
test('actual preview leaves historical full crop unclipped, and clips before drawing a cropped image',()=>{
 const {readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm');
 const src=readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
 const paint=runInNewContext(src.slice(src.indexOf('function paint('),src.indexOf('function inheritedFor('))+';paint',{F,M});
 const commands=[],ctx=new Proxy({},{
  get:(o,k)=>o[k]??((...args)=>commands.push([k,...args])),
  set:(o,k,v)=>(o[k]=v,commands.push([k,v]),true)
 });
 const c={width:300,height:600,getContext:()=>ctx},image={naturalWidth:300,naturalHeight:600};
 paint(c,image,{x:0,y:0,z:1,crop:full,fillColor:'#000000'});
 assert.equal(commands.some(x=>x[0]==='clip'),false);
 assert.deepEqual(commands.find(x=>x[0]==='drawImage').slice(2),[0,0,300,600]);
 commands.length=0;
 paint(c,image,{x:0,y:0,z:1,crop:{left:.1,top:.2,right:.8,bottom:.9},fillColor:'#101010'});
 const clip=commands.findIndex(x=>x[0]==='clip'),draw=commands.findIndex(x=>x[0]==='drawImage');
 assert.ok(clip>=0&&clip<draw);commands.find(x=>x[0]==='rect').slice(1).forEach((v,i)=>near(v,[30,120,210,420][i]));
 assert.ok(commands.some(x=>x[0]==='fillStyle'&&x[1]==='#101010'));
});

test('editor text buttons use the shared label spacing, reserving iconBtn for SVG controls',()=>{
 const html=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/index.html','utf8');
 const editor=html.split('<div id="editor"')[1].split('<div id="guidePanel"')[0];
 assert.match(editor,/<button id="cropDone"[^>]* hidden[^>]*>Terminer le rognage<\/button>/);
 const icons=editor.match(/<button[^>]*class="[^"]*\biconBtn\b[^"]*"[^>]*>/g);
 assert.ok(icons?.length);
 for(const tag of icons)assert.match(editor.slice(editor.indexOf(tag)+tag.length),/^\s*<svg\b/,tag);
});

test('editor controls follow the visual and keyboard order on linked and independent screens',()=>{
 const html=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/index.html','utf8');
 const top=html.split('<div class="editorTop">')[1].split('<div class="editorBottom">')[0];
 const bottom=html.split('<div class="editorBottom">')[1].split('<div id="fillPanel"')[0];
 assert.deepEqual([...top.matchAll(/<button [^>]*class="[^"]*\biconBtn\b[^"]*"[^>]*>/g)].map(m=>m[0].match(/(?:data-menu|id)="([^"]+)"/)[1]),
  ['menuImage','menuFrame','menuGuides','magnet','fillOpen']);
 assert.match(top,/id="fillOpen"[^>]*aria-label="Couleurs"/);
 assert.ok(!top.includes('id="editorLink"'));
 assert.match(bottom,/id="undo".*id="redo".*id="editorLink" hidden.*id="editorLock".*id="editorHome".*id="validate"/s);
 assert.ok(!bottom.includes('id="fillOpen"'));
});
