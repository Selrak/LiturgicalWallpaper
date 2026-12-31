const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('./app/src/main/assets/fill-model.js');
const F=require('./app/src/main/assets/framing-model.js');
const M=require('./app/src/main/assets/model.js');
const full={left:0,top:0,right:1,bottom:1};
const rect=(left,top,w,h)=>({left,top,right:left+w,bottom:top+h,w,h});
const red=[255,0,0,255],blue=[0,0,255,255],green=[0,255,0,255],clear=[255,255,0,0];
function source(width,height,at){
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set(at(x,y),4*(x+y*width));
 return {data,width,height};
}
test('pipette projects the finger through pan, zoom and crop, then advances at 1:5 without a jump',()=>{
 const image=rect(-60,100,480,250),visible=rect(30,150,300,150);
 const crop={left:.2,top:.2,right:.8,bottom:.8},src={width:960,height:500},box=C.limits(crop,960,500);
 assert.equal(C.cursor(null,null,{x:10,y:148},visible),null);
 const start=C.cursor(null,null,{x:80,y:205},visible);
 assert.deepEqual(C.pixel(start,image,src,box),{x:280,y:210});
 const down={x:156,y:159};
 assert.deepEqual(C.cursor(start,down,down,visible),start);
 const next=C.cursor(start,down,{x:181,y:144},visible);
 assert.deepEqual(next,{x:85,y:202});
 const edge=C.cursor(start,down,{x:2000,y:1400},visible);
 assert.deepEqual(C.pixel(edge,image,src,box),{x:767,y:399});
 assert.deepEqual(C.limits({left:.19,top:.01,right:.21,bottom:.1},2,1),{left:0,right:0,top:0,bottom:0});
});
test('transparent pixels are never sampled, partial alpha retains source RGB, including black',()=>{
 const img=source(3,1,x=>[clear,[170,17,187,85],[0,0,0,255]][x]);
 assert.equal(C.colorAt(img,0,0),null);
 assert.equal(C.colorAt(img,1,0),'#AA11BB');
 assert.equal(C.colorAt(img,2,0),'#000000');
 assert.equal(C.colorAt(img,-1,0),null);
});
test('a zoomed and clipped join excludes discarded borders and off-screen colours',()=>{
 const crop={left:.1,top:.1,right:.9,bottom:.9};
 const img=source(300,100,(x,y)=>y<10||y>=90?red:x>=100&&x<200?green:blue);
 const placement=rect(-70,30,240,80);
 const edges=C.seams(placement,100,140);
 assert.deepEqual(edges.map(e=>e.name),['top','bottom']);
 assert.equal(edges[0].length,100);
 assert.deepEqual(C.contour(img,crop,placement,100,140).colors,['#00FF00']);
});
test('weight follows actual joint length, not a count of sides',()=>{
 const img=source(200,20,(x,y)=>x===0||x===199?blue:red);
 const p=rect(15,100,200,20);
 assert.deepEqual(C.contour(img,full,p,230,240),{colors:['#FF0000'],mixed:false});
});
test('conflicting edges yield real alternatives instead of a nonexistent intermediate colour',()=>{
 const img=source(80,40,(x,y)=>y<20?red:blue);
 const run=()=>C.contour(img,full,rect(0,30,80,40),80,100);
 const answer=run();
 assert.equal(answer.mixed,true);
 assert.deepEqual(answer,run());
 assert.deepEqual(answer.colors.slice().sort(),['#0000FF','#FF0000']);
});
test('fallback to retained perimeter when no join is visible, alpha and isolated outliers',()=>{
 const img=source(121,31,(x,y)=>x===60?red:x===0||x===120?clear:[40,50,60,255]);
 const area=rect(-5,-50,180,180);
 assert.deepEqual(C.seams(area,80,80),[]);
 assert.deepEqual(C.contour(img,full,area,80,80).colors,['#28323C']);
 assert.deepEqual(C.contour(source(1,1,()=>clear),full,area,80,80).colors,[]);
 assert.deepEqual(C.contour(source(1,1,()=>red),full,area,80,80).colors,['#FF0000']);
});
test('when the output is filled the fallback ignores the outer margins removed by cropping',()=>{
 const crop={left:.25,top:.25,right:.75,bottom:.75};
 const p=F.cropRect(crop,F.imageRect({x:0,y:0,z:2},100,100,100,100));
 assert.deepEqual(C.seams(p,100,100),[]);
 const img=source(100,100,(x,y)=>x>=25&&x<75&&y>=25&&y<75?green:red);
 assert.deepEqual(C.contour(img,crop,p,100,100).colors,['#00FF00']);
});
test('linked framings serialise different solid colours and retain their geometry',()=>{
 const original={id:'11111111-1111-1111-1111-111111111111',x:.1,y:-.04,z:.82,crop:full};
 const a=M.frameData({...original,fillColor:'#FF0000'}),b=M.frameData({...original,fillColor:'#00FF00'});
 assert.deepEqual(a,{...b,fillColor:'#FF0000'});
 assert.equal(JSON.parse(JSON.stringify(b)).fillColor,'#00FF00');
 assert.equal(M.fillColor(original),'#000000');
});

// The editor controller uses the real draft, undo stack, geometry and colour tools.
// The small DOM substitute records only the surface needed by the picker.
function editor(){
 const {readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm');
 const js=readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
 function section(start,end){
  const i=js.indexOf(start),j=js.indexOf(end,i+1);
  assert.ok(i!==-1&&j>i,start);return js.slice(i,j);
 }
 const nodes={};
 const $=id=>nodes[id]??={hidden:true,style:{setProperty(name,value){this[name]=value;}},children:[],
  setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:200,height:200}),classList:{add(){},remove(){},toggle(){}},
  setAttribute(){},addEventListener(type,fn){this[type]=fn;},replaceChildren(){},focus(){}};
 const draft={record:{id:'local',x:0,y:0,z:.24,fillColor:'#102030',crop:full},
  dest:{screen:'lock',both:true},alt:{},undo:[],redo:[]};
 const ctx={window:{addEventListener(){}},$,draft,M,F,FillModel:C,sw:360,sh:720,pointers:new Map(),
  cropMode:false,guideDraft:null,busy:false,editorImage:{naturalWidth:80,naturalHeight:40},
  finishRollback(){},closeEditorMenus(){},editorNote(){},showGuideOverlay(){},showEditorLink(){},
  paint(c,image,r){ctx.preview=r.fillColor;}};
 runInNewContext([
  section('const screenWord=','let choiceEnd='),
  section('const sameFraming=', 'let editorNoteTimer'),
  section('function frameRects(', 'function renderEditor('),
  section('function clamp(v,min,max)', 'function renderMagnet()'),
  section('let fillSession=null;', 'function localPointer(e)'),
  section('function backInEditor()', 'window.onSystemBack='),
  'function renderEditor(){preview=fillSession?.color||draft.record.fillColor;}'
 ].join('\n'),ctx);
 return ctx;
}
test('tool cancellation, one-step undo and redo, and cross-screen history remain independent',async()=>{
 const c=editor(),d=c.draft;
 c.readFillPixels=async()=>source(80,40,()=>green);
 c.openFill();
 await c.fillAction('contour');
 assert.equal(c.preview,'#00FF00');assert.equal(d.record.fillColor,'#102030');
 assert.ok(c.backInEditor());
 assert.equal(c.preview,'#102030');assert.equal(d.undo.length,0);
 c.openFill();
 for(const hex of ['#123456','#ABCDEF','#00FF00'])c.previewFill(hex,'');
 c.closeFill(true);
 assert.equal(d.undo.length,1);assert.equal(d.record.fillColor,'#00FF00');
 c.switchEditorScreen('home');
 c.openFill();await c.fillAction('black');c.closeFill(true);
 assert.equal(d.undo.length,2);
 assert.equal(d.record.fillColor,'#000000');
 assert.equal(d.alt.lock.fillColor,'#00FF00');
 c.$('undo').click();c.$('undo').click();
 assert.equal(d.dest.screen,'lock');
 assert.equal(d.record.fillColor,'#102030');
 assert.equal(d.alt.home.fillColor,'#00FF00');
 c.$('redo').click();c.$('redo').click();
 assert.equal(d.dest.screen,'home');
 assert.equal(d.record.fillColor,'#000000');
 assert.equal(d.alt.lock.fillColor,'#00FF00');
 assert.deepEqual(d.record.crop,full);
});
test('a late decode never previews on a re-opened panel, failures still allow Black',async()=>{
 const c=editor();let resolve;
 c.readFillPixels=()=>new Promise(done=>{resolve=done;});
 c.openFill();
 const late=c.fillAction('contour');
 c.closeFill();c.openFill();
 resolve(source(3,3,()=>red));await late;
 assert.equal(c.preview,'#102030');
 c.readFillPixels=async()=>{throw Error('decode')};
 await c.fillAction('pick');
 assert.ok(c.$('fillApply').disabled);
 await c.fillAction('black');c.closeFill(true);
 assert.equal(c.draft.record.fillColor,'#000000');
});

test('the wheel round-trips existing RGB values exactly, including greys and near-black tints',()=>{
 for(let r=0;r<256;r+=17)for(let g=0;g<256;g+=17)for(let b=0;b<256;b+=17){
  const hex='#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  assert.equal(C.toHex(C.fromHex(hex)),hex);
 }
 for(const color of ['#000001','#030202','#797A79','#FFFDFE','#FE01AE','#FF0203','#7F5312']){
  assert.equal(C.toHex(C.fromHex(color)),color);
 }
});
test('wheel and brightness agree at the six hues, rim, centre and both lightness extremes',()=>{
 const black=C.fromHex('#000000');
 for(const [n,hex] of ['#FF0000','#FFFF00','#00FF00','#00FFFF','#0000FF','#FF00FF'].entries()){
  const p=C.wheelPoint({h:n*60,s:1});
  assert.equal(C.toHex(C.wheelColor(black,p.x*2,p.y*2)),hex);
 }
 const blue=C.fromHex('#326496');
 assert.equal(C.toHex({...blue,v:75}),'#19324B');
 assert.equal(C.toHex(C.wheelColor(blue,0,0)),'#969696');
 assert.equal(C.toHex({...blue,s:0,v:255}),'#FFFFFF');
 assert.equal(C.toHex({...blue,v:0}),'#000000');
});
test('adjustments start at the selected colour, survive inspection, and commit as one framing action',async()=>{
 const c=editor(),d=c.draft,$=c.$;
 c.readFillPixels=async()=>source(80,40,()=>green);
 c.openFill();await c.fillAction('contour');
 $('fillAdjust').onclick();
 assert.equal($('fillBeforeHex').textContent,'#00FF00');
 assert.equal($('fillAfterHex').textContent,'#00FF00');
 const light=v=>$('fillLight').oninput({target:{valueAsNumber:v}});
 light(100);light(80);
 assert.equal(c.preview,'#005000');
 $('fillPeek').onclick();
 assert.equal($('fillPeek').textContent,'Reprendre');
 assert.ok(c.backInEditor());
 assert.equal($('fillPeek').textContent,'Aperçu');
 assert.equal($('fillLight').value,'80');
 assert.equal(c.preview,'#005000');
 $('fillBefore').onclick();assert.equal(c.preview,'#00FF00');
 const wheel=$('fillWheel');
 const ev=(x,y)=>({isPrimary:true,pointerId:1,button:0,clientX:x,clientY:y});
 wheel.pointerdown(ev(200,100));wheel.pointermove(ev(100,0));
 assert.equal(c.preview,'#8000FF');
 wheel.pointercancel(ev(100,0));
 assert.equal(c.preview,'#00FF00');
 wheel.pointerdown(ev(200,100));wheel.pointerup(ev(200,100));
 light(128);
 $('fillStage').pointerdown(ev(10,20));
 assert.ok(c.backInEditor());
 assert.equal(c.preview,'#800000');
 $('fillToolsBack').onclick();
 assert.equal($('fillHex').textContent,'#800000');
 assert.equal(d.undo.length,0);
 assert.equal(d.record.fillColor,'#102030');
 c.closeFill(true);
 assert.equal(d.undo.length,1);
 c.$('undo').click();assert.equal(d.record.fillColor,'#102030');
 c.$('redo').click();assert.equal(d.record.fillColor,'#800000');
});
test('manual cancellation and Android Back preserve the saved colour, crop and redo history',async()=>{
 const c=editor(),d=c.draft,previous=d.record;
 c.openFill();await c.fillAction('black');c.closeFill(true);c.$('undo').click();
 const saved=d.record;
 for(const cancel of [()=>c.$('fillCancel').onclick(),()=>c.backInEditor()]){
  c.openFill();c.$('fillAdjust').onclick();
  c.$('fillLight').oninput({target:{valueAsNumber:0}});
  assert.equal(c.preview,'#000000');
  cancel();
  assert.equal(c.preview,previous.fillColor);assert.equal(d.record,saved);
  assert.equal(c.$('fillPanel').hidden,false);
  cancel();
  assert.equal(c.$('fillPanel').hidden,true);
  assert.equal(d.record,saved);
  assert.equal(d.redo.length,1);assert.equal(d.undo.length,0);
 }
});

test('wand uses the body of the retained image, contour uses the join, even with a bright accent',()=>{
 const image=source(100,100,(x,y)=>x===0||x===99||y===0||y===99?blue:x===55?red:[40,60,70,255]);
 const area=rect(30,60,100,100);
 assert.equal(C.contour(image,full,area,170,220).colors[0],'#0000FF');
 const result=C.wand(image,full,area,170,220);
 assert.deepEqual(result.colors,['#283C46']);
 assert.deepEqual(C.wand(image,full,area,170,220),result);
});
test('wand never sees excluded crop margins or off-screen pixels when the composition is shifted',()=>{
 const img=source(100,50,(x,y)=>y<10||y>=40||x<20||x>=80?red:x>=50?green:blue);
 const kept={left:.2,right:.8,top:.2,bottom:.8};
 assert.deepEqual(C.wand(img,kept,rect(0,20,60,30),30,90).colors,['#0000FF']);
 assert.deepEqual(C.wand(img,kept,rect(-30,20,60,30),30,90).colors,['#00FF00']);
 assert.deepEqual(C.wand(img,kept,rect(-90,20,60,30),30,90).colors,[]);
});
test('wand handles transparent copies, greys, pure black and white, and subpixel crops',()=>{
 const area=rect(0,0,100,100),band=source(45,1,x=>x<35?[0,255,255,6]:x===35?[92,92,92,255]:clear);
 assert.deepEqual(C.wand(band,full,area,100,100).colors,['#5C5C5C']);
 assert.deepEqual(C.wand(source(1,1,()=>clear),full,area,100,100).colors,[]);
 for(const value of [0,255]){
  const solid=source(3,3,()=>[value,value,value,255]);
  const tiny={left:.1,right:.11,top:.4,bottom:.401};
  assert.deepEqual(C.wand(solid,tiny,area,100,100).colors,[value?'#FFFFFF':'#000000']);
 }
});
test('a balanced scene offers distinct real tints, prefers a quiet tone, then uses seams to break a tie',()=>{
 const quiet=[112,105,93,255];
 const equal=source(120,60,x=>x<60?red:quiet);
 const fit=rect(0,0,120,60);
 assert.deepEqual(C.wand(equal,full,fit,120,60).colors,['#70695D','#FF0000']);
 const sides=source(120,60,x=>x<60?red:blue);
 const result=C.wand(sides,full,rect(0,0,120,60),160,60);
 assert.deepEqual(result.colors,['#0000FF','#FF0000']);
 assert.equal(result.mixed,true);
});
test('wand alternatives can be adjusted, inspected and committed in a single undo step',async()=>{
 const c=editor(),d=c.draft,$=c.$;
 c.document={createElement:()=>({style:{},setAttribute(){},append(){}})};
 $('fillChoices').append=function(button){this.children.push(button);};
 c.readFillPixels=async()=>source(80,40,x=>x<40?blue:red);
 c.openFill();await $('fillWand').onclick();
 assert.equal($('fillChoices').children.length,2);
 const second=$('fillChoices').children[1];
 second.onclick();assert.equal(c.preview,second.value);
 $('fillAdjust').onclick();
 assert.equal($('fillBeforeHex').textContent,second.value);
 $('fillLight').oninput({target:{valueAsNumber:100}});
 const after=c.preview;
 $('fillPeek').onclick();$('fillPeek').onclick();
 assert.equal(c.preview,after);
 assert.equal(d.undo.length,0);
 $('fillApply').onclick();assert.equal(d.undo.length,1);
 assert.equal(d.record.fillColor,after);
 $('undo').click();assert.equal(d.record.fillColor,'#102030');
});
test('dragging Reprendre clamps it inside the screen and consumes the following Android click',async()=>{
 const c=editor(),$=c.$,b=$('fillPeek');
 Object.assign(b,{offsetLeft:90,offsetTop:20,offsetWidth:90,offsetHeight:44});
 c.editorEdge=24;
 c.openFill();await c.fillAction('black');
 b.onclick();
 const e=(x,y)=>({clientX:x,clientY:y,isPrimary:true,pointerId:2,button:0});
 b.pointerdown(e(105,34));b.pointermove(e(-20,1000));b.pointerup(e(-20,1000));
 b.lostpointercapture(e(-20,1000));b.onclick({detail:1});
 assert.equal(b.textContent,'Reprendre');
 assert.equal(b.style.left,'8px');
 assert.equal(b.style.top,'128px');
 assert.equal(c.draft.undo.length,0);
 b.pointerdown(e(55,150));b.pointerup(e(57,151));b.onclick({detail:1});
 assert.equal(b.textContent,'Aperçu');assert.equal(b.style.left,'');
 b.onclick();
 assert.equal(b.style.top,'128px');
 assert.ok(c.backInEditor());assert.equal(c.preview,'#000000');
 assert.ok(c.backInEditor());assert.equal(c.preview,'#102030');
 c.openFill();c.$('fillPeek').onclick();assert.equal(b.style.top,'');
});

test('Cancel and Android Back restore the colour on entering Adjust before leaving the main menu',async()=>{
 for(const exit of [c=>c.$('fillCancel').onclick(),c=>c.backInEditor()]){
  const c=editor(),d=c.draft,$=c.$;
  const start=d.record;
  c.openFill();
  c.previewFill('#E9703A','');
  $('fillAdjust').onclick();
  $('fillLight').oninput({target:{valueAsNumber:0}});
  assert.equal(c.preview,'#000000');
  $('fillPeek').onclick();
  c.backInEditor();
  assert.equal(c.preview,'#000000');
  assert.equal($('fillPeek').textContent,'Aperçu');
  exit(c);
  assert.equal($('fillPanel').hidden,false);
  assert.equal(c.preview,'#E9703A');
  assert.equal($('fillHex').textContent,'#E9703A');
  assert.equal(d.record,start);
  assert.equal(d.undo.length,0);
  exit(c);
  assert.equal($('fillPanel').hidden,true);
  assert.equal(c.preview,start.fillColor);
  assert.equal(d.undo.length,0);
 }
});

test('Back during a wheel drag drops the pending sample, then Apply only commits the previous choice',async()=>{
 const c=editor(),d=c.draft,$=c.$;
 c.openFill();await c.fillAction('black');
 $('fillAdjust').onclick();
 const e={isPrimary:true,button:0,pointerId:19,clientX:200,clientY:100};
 $('fillWheel').pointerdown(e);
 assert.notEqual(c.preview,'#000000');
 assert.ok(c.backInEditor());
 $('fillWheel').pointerup(e);
 assert.equal(c.preview,'#000000');
 assert.equal($('fillPanel').hidden,false);
 $('fillApply').onclick();
 assert.equal(d.record.fillColor,'#000000');
 assert.equal(d.undo.length,1);
 $('undo').click();
 assert.equal(d.record.fillColor,'#102030');
});

test('returning to the colour tools keeps wheel edits only via Tools and restores the last accepted preview on re-entry',async()=>{
 const c=editor(),d=c.draft,$=c.$;
 c.openFill();
 c.previewFill('#FF0000','');
 $('fillAdjust').onclick();
 $('fillLight').oninput({target:{valueAsNumber:128}});
 $('fillToolsBack').onclick();
 assert.equal(c.preview,'#800000');
 $('fillAdjust').onclick();
 $('fillLight').oninput({target:{valueAsNumber:18}});
 assert.equal(c.preview,'#120000');
 assert.ok(c.backInEditor());
 assert.equal(c.preview,'#800000');
 assert.equal($('fillPanel').hidden,false);
 $('fillApply').onclick();
 assert.equal(d.record.fillColor,'#800000');
 assert.equal(d.undo.length,1);
});
