const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const M=require('./app/src/main/assets/model.js');
const src=readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222';
function picked({replace=false,personal=false,ids=[a,b],optimize=true}={}){
 const window={},calls=[],state=M.migrate({}),dest={screen:'home',slot:'season:ADVENT',personal};
 runInNewContext(src.slice(src.indexOf('window.onNativePicked='),src.indexOf('window.onNativeCancelled=')),{
  window, M,state,pending:{dest,replace},setBusy:v=>calls.push(['busy',v]),
  Native:{discardImage:id=>calls.push(['discard',id]),optimizeNew:()=>optimize},
  openEditor:(...args)=>calls.push(['editor',...args]),startImport:(...args)=>calls.push(['import',...args]),status:e=>calls.push(['error',e])
 });
 window.onNativePicked(JSON.stringify(ids));return calls;
}
test('a single picked image goes to the editor, without a permanent commit',()=>{
 const calls=picked({ids:[a]});assert.equal(calls[1][0],'editor');assert.equal(calls[1][2].id,a);
});
test('batch uses default crop on both screens and a single staged transaction',()=>{
 const calls=picked();assert.equal(calls[1][0],'import');
 const [,next,full,work]=calls[1];assert.equal(full,false);assert.equal(work.ids.length,2);
 const photos=next.associations['both|season:ADVENT'].photos;
 assert.equal(photos.length,2);for(const p of photos){assert.equal(p.home.z,1);assert.equal(p.lock.z,1);}
 assert.equal(picked({optimize:false})[1][2],true);
});
test('replace or personal import never leaves unused picked images',()=>{
 for(const option of [{replace:true},{personal:true}]){
  const calls=picked(option);assert.deepEqual(calls[1],['discard',b]);assert.equal(calls[2][0],'editor');
 }
});
test('storage screen is modal and source retains explicit confirmation after exact gain',()=>{
 const html=readFileSync(__dirname+'/app/src/main/assets/index.html','utf8');
 assert.match(html,/id="storageScreen" hidden role="dialog"/);assert.match(html,/id="keepFullImage"/);
 assert.match(src,/window\.onStoragePlan=.*?confirm\(/s);assert.match(src,/Native\.saveImport\(JSON\.stringify\(next\),full\)/);
});

// Exercise the actual editor validation handler and asynchronous callbacks, not only the picker.
function editorHarness({state=M.migrate({}),dest={screen:'lock',slot:'season:ADVENT',personal:false},record={id:a,x:.2,y:-.1,z:.75},fresh=true,full=false,alt={},failImmediately=false}={}){
 const calls=[],elements={},window={};let validate;
 const el=id=>elements[id]??=(id==='validate'?{addEventListener:(event,fn)=>{validate=fn;}}:{});
 el('keepFullImage').checked=full;
 const context={window,M,state,otherScreen:t=>t==='home'?'lock':'home',draft:{dest,record,fresh,alt},busy:false,editorImage:{},importWork:null,menu:null,
  $:el,thumbCache:{clear:()=>calls.push(['cache'])},setBusy:v=>{context.busy=v;calls.push(['busy',v]);},
  Native:{saveImport:(json,keep)=>{calls.push(['import',JSON.parse(json),keep]);if(failImmediately)throw Error('stockage indisponible');},
   discardImage:id=>calls.push(['discard',id]),setPersonal:(screen,json)=>{calls.push(['personal',screen,JSON.parse(json)]);return true;},syncPersonal:()=>calls.push(['syncPersonal'])},
  commit:next=>{calls.push(['commit',next]);context.state=next;return true;},
  closeEditor:()=>{calls.push(['close']);context.draft=null;},applyEffective:v=>calls.push(['apply',v]),status:s=>calls.push(['status',s])
 };
 runInNewContext(src.slice(src.indexOf("function saveEditorPhoto("),src.indexOf('// Several photos:')),context);
 return {click:()=>validate(),calls,context,el,window};
}
test('validate a new image uses the staged transaction, freezes editor and waits for success',()=>{
 for(const full of [false,true]){
  const h=editorHarness({full});h.click();
  const saved=h.calls.find(c=>c[0]==='import');assert.ok(saved);assert.equal(saved[2],full);
  assert.equal(h.calls.some(c=>c[0]==='commit'||c[0]==='close'),false);
  assert.equal(h.context.importWork.editor,true);assert.equal(h.el('editor').inert,true);assert.equal(h.el('validate').disabled,true);
  const album=saved[1].associations['both|season:ADVENT'];assert.equal(album.photos[0].id,a);
  assert.deepEqual(album.photos[0].lock,{...{x:.2,y:-.1,z:.75},crop:M.fullCrop(),fillColor:"#000000"});assert.deepEqual(album.photos[0].home,album.photos[0].lock);
  const n=h.calls.length;h.click();assert.equal(h.calls.length,n);
  album.photos[0].id=b; // id returned after native deduplication
  h.window.onImportSaved(JSON.stringify(saved[1]));
  assert.equal(h.context.state.associations['both|season:ADVENT'].photos[0].id,b);
  assert.equal(h.context.importWork,null);assert.equal(h.el('editor').inert,false);
  assert.ok(h.calls.some(c=>c[0]==='close'));assert.ok(h.calls.some(c=>c[0]==='apply'));
 }
});
test('editor import failure preserves draft and library and permits retry',()=>{
 const h=editorHarness(),draft=h.context.draft,state=h.context.state;h.click();
 h.window.onImportFailed('écriture impossible');
 assert.equal(h.context.draft,draft);assert.equal(h.context.state,state);
 assert.equal(h.context.importWork,null);assert.equal(h.el('editor').inert,false);assert.equal(h.el('validate').disabled,false);
 assert.match(h.el('editorMessage').textContent,/écriture impossible/);
 assert.equal(h.calls.some(c=>c[0]==='close'||c[0]==='discard'),false);
 h.click();assert.equal(h.calls.filter(c=>c[0]==='import').length,2);
});
test('linked replacement preserves the entry ID, both edited framings and other entries',()=>{
 const slot='season:ADVENT',orig={id:a,x:0,y:0,z:1};
 let state=M.create(M.migrate({}),'lock',slot,s=>M.put(s,'lock',slot,orig));
 state=M.addPhotos(state,'lock',slot,[orig]);const before=state.associations['both|'+slot];
 const pid=before.photos[0].pid,other=before.photos[1];
 const h=editorHarness({state,dest:{screen:'lock',slot,personal:false,pid},record:{id:b,x:.1,y:.2,z:1.5},alt:{home:{id:b,x:-.2,y:.3,z:.5}}});
 h.click();const saved=h.calls.find(c=>c[0]==='import')[1].associations['both|'+slot];
 assert.equal(saved.photos[0].pid,pid);assert.equal(saved.photos[0].id,b);
 assert.deepEqual(saved.photos[0].lock,{...{x:.1,y:.2,z:1.5},crop:M.fullCrop(),fillColor:"#000000"});assert.deepEqual(saved.photos[0].home,{...{x:-.2,y:.3,z:.5},crop:M.fullCrop(),fillColor:"#000000"});
 assert.deepEqual(saved.photos[1],other);assert.equal(saved.mode,before.mode);assert.equal(saved.order,before.order);
 assert.equal(state.associations['both|'+slot].photos[0].id,a);
});
test('existing framing uses an ordinary commit and personal import keeps its dedicated route',()=>{
 const slot='season:ADVENT',record={id:a,x:0,y:0,z:1};
 const state=M.create(M.migrate({}),'lock',slot,s=>M.put(s,'lock',slot,record));
 const pid=state.associations['both|'+slot].photos[0].pid;
 const h=editorHarness({state,dest:{screen:'lock',slot,personal:false,pid},record:{...record,z:2},fresh:false});
 h.click();assert.ok(h.calls.some(c=>c[0]==='commit'));assert.ok(h.calls.some(c=>c[0]==='close'));assert.equal(h.calls.some(c=>c[0]==='import'),false);
 const p=editorHarness({dest:{screen:'lock',personal:true}});p.click();
 assert.ok(p.calls.some(c=>c[0]==='personal'));assert.equal(p.calls.some(c=>c[0]==='import'||c[0]==='commit'),false);
});
test('synchronous import error also restores editor controls and preserves the draft',()=>{
 const h=editorHarness({failImmediately:true}),draft=h.context.draft;h.click();
 assert.equal(h.el('editor').inert,false);assert.equal(h.context.draft,draft);assert.equal(h.context.importWork,null);
 assert.match(h.el('editorMessage').textContent,/stockage indisponible/);
});
