const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const M=require('./app/src/main/assets/model.js');
const src=readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
function section(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i+1);
 assert.ok(i>=0&&j>i,start);
 return src.slice(i,j);
}
const slot='season:ADVENT';
function ui(){
 const nodes={};
 const $=id=>nodes[id]??={
  hidden:true,addEventListener(type,fn){this[type]=fn;},
  replaceChildren(...buttons){this.buttons=buttons;},
  showModal(){assert.ok(!this.open);this.open=true;},close(){this.open=false;}
 };
 const ctx={window:{},$,M,document:{createElement:()=>({}),querySelector:()=>null},
  calendarOpen:()=>false,picker:null,draft:null,guideDraft:null,iconInset:null,cropMode:false,importWork:null,storageBusy:false,
  state:{},slotKey:()=>slot,slotName:()=> 'Avent',busy:false,menu:{slot,screen:'home'},
  albumSelection:new Set(),setAlbumMulti(){ctx.albumSelection.clear();},
  albumCommit(next){ctx.state=next;return true;},closeEditor(){ctx.draft=null;},
  commit(next){ctx.state=next;return true;},renderPreviews(){},status(){},applyEffective(){}};
 runInNewContext([
  section('const screenWord=', 'const modeWords='),
  section('async function toggleLink(', "$('albumLinked').addEventListener"),
  section('function askRemoval(', 'const albumGrid='),
  section('async function remove(screen', '// Browsing never'),
  section("$('guideClear').addEventListener","$('guideSave').addEventListener"),
  section('function editorDirty()', 'function updateUndo()'),
  section('async function leaveEditor()', '// Stateful native settings')
 ].join('\n'),ctx);
 return ctx;
}
test('Android Back cancels the top decision synchronously, including over a shared draft',async()=>{
 const c=ui(),draft=c.draft={dest:{shared:true,pid:'a'},undo:[1]};
 assert.equal(c.window.onSystemBack(),true);
 const dialog=c.$('choice'),buttons=c.$('choiceButtons').buttons;
 assert.ok(dialog.open);
 assert.equal(buttons[0].autofocus,true);
 assert.equal(buttons[0].textContent,'Continuer le cadrage');
 assert.equal(c.window.onSystemBack(),true);
 assert.equal(dialog.open,false);
 await Promise.resolve();
 assert.equal(c.draft,draft);
 c.window.onSystemBack();
 buttons[1].onclick(); // A stale event must not accept the next question.
 assert.ok(dialog.open);
 c.$('choiceButtons').buttons[1].onclick();
 await Promise.resolve();
 assert.equal(c.draft,null);
});
test('a pending decision protects a new image and never closes a replacement draft',async()=>{
 const c=ui();
 c.draft={dest:{},fresh:true,undo:[]};
 c.window.onSystemBack();
 assert.match(c.$('choiceTitle').textContent,/sans ajouter/);
 const replacement=c.draft={dest:{pid:'b'},undo:[1]};
 c.$('choiceButtons').buttons[1].onclick();
 await Promise.resolve();
 assert.equal(c.draft,replacement);
 replacement.undo=[];
 c.window.onSystemBack();
 assert.equal(c.draft,null);
});
test('the linked selection survives cancellation, and explicit removal affects only its entries',async()=>{
 const c=ui();
 let n=0;
 const photos=[1,2,3].map(i=>({id:String(i).repeat(8)+'-1111-1111-1111-111111111111',x:0,y:0,z:1}));
 const original=c.state=M.link(M.addPhotos(M.migrate({}),'home',slot,photos,()=> 'p'+(++n)),slot,'home');
 c.albumSelection=new Set(['p1','p3']);
 const pending=c.$('albumRemove').click();
 assert.match(c.$('choiceTitle').textContent,/2 images/);
 assert.match(c.$('choiceText').textContent,/accueil et le verrouillage/);
 assert.equal(c.state,original);
 c.$('choiceButtons').buttons[0].onclick();
 await pending;
 assert.equal(c.state,original);
 assert.equal(c.albumSelection.size,2);
 const accepted=c.$('albumRemove').click();
 c.$('choiceButtons').buttons[1].onclick();
 await accepted;
 for(const screen of ['home','lock'])assert.deepEqual(M.album(c.state,screen,slot).photos.map(p=>p.pid),['p2']);
 c.slotKey=()=> 'day:advent_2_wednesday';
 const removal=c.remove('home',slot);
 assert.match(c.$('choiceTitle').textContent,/album et son image/);
 assert.match(c.$('choiceText').textContent,/Avent/);
 c.$('choice').oncancel({preventDefault(){}});
 await removal;
 assert.ok(M.album(c.state,'home',slot));
});
test('Back keeps guide edits, clearing runs once after explicit acceptance',async()=>{
 const c=ui();
 let edits=0;
 Object.assign(c,{draft:{dest:{screen:'lock'}},guideDraft:{},guideLoading:false,guideDrag:null,
  guideHistory:{current:[{}]},guideSelectionId:1,guideEdit(){edits++;}});
 const pending=c.$('guideClear').click();
 c.window.onSystemBack();
 await pending;
 assert.equal(edits,0);
 const accepted=c.$('guideClear').click();
 c.$('choiceButtons').buttons[1].onclick();
 await accepted;
 assert.equal(edits,1);
});

test('cancelling a link keeps both the source album and the inherited screen intact',async()=>{
 const c=ui();
 const p={id:'11111111-1111-1111-1111-111111111111',x:0,y:0,z:1};
 const original=c.state=M.addPhotos(M.migrate({}),'home',slot,[p],()=> 'p1');
 let refreshed=0;
 c.renderAlbum=()=>refreshed++;
 c.inheritedWords=()=> 'son fond de repli';
 const pending=c.toggleLink(true);
 assert.match(c.$('choiceText').textContent,/verrouillage/);
 c.window.onSystemBack();
 await pending;
 assert.equal(c.state,original);
 assert.equal(refreshed,1);
 assert.equal(M.linked(c.state,slot),false);
});

// Every protection in the preferences uses the same real modal and Android Back handler.
// Only the native side effects are recorded, so these tests cannot modify a library.
function settings(){
 const c=ui(),calls=[];
 const record=name=>(...args)=>{calls.push([name,...args]);return true;};
 c.Native={backupSafety:()=> '30 décembre 2026 à 09:25',
  backupRestore:record('restore'),backupUndo:record('undo'),adopt:record('adopt'),
  storageAction:record('storage'),automationTest:record('test')};
 c.openPicker=({screen,personal})=>calls.push(['picker',screen,personal]);
 c.personal={pending:true};
 c.storageData=null;
 c.$('storageScreen').querySelectorAll=()=>[c.$('storageClose')];
 c.$('automationDate').value='2026-12-30';
 c.$('automationKind').value='midnight';
 c.$('automationDelay').value='5';
 Object.assign(c,{Liturgical:{},instant:()=>({}),M:{...M,realPlan:()=>({plan:{}})},showAutomation(){}});
 runInNewContext([
  section('for(const screen of M.screens){const c=', 'function showPersonal()'),
  section("$('adopt').addEventListener", '// Output framing'),
  section('function refreshBackupUi()', 'function openStorage()'),
  section("$('storageClean').addEventListener", "$('storageClearCache').addEventListener"),
  section('window.onStoragePlan=', '// À propos:'),
  section("$('automationStart').addEventListener","$('automationCancel').addEventListener")
 ].join('\n'),c);
 c.calls=calls;
 return c;
}
for(const [id,label,expected] of [
 ['backupRestore','Choisir la sauvegarde',['restore']],
 ['backupUndo','Rétablir l’état précédent',['undo']],
 ['setHome','Choisir une image',['picker','home',true]],
 ['setLock','Choisir une image',['picker','lock',true]],
 ['adopt','Confirmer les deux fonds',['adopt']],
 ['storageClean','Supprimer les copies',['storage','orphans','']],
 ['storageDedup','Réunir les copies',['storage','dedup','']],
 ['automationStart','Programmer le test',['test','2026-12-30','midnight',5]]
]){
 test(id+': Back cancels, only the named action can start the operation',async()=>{
  const c=settings(),button=c.$(id);
  const pending=button.click();
  const buttons=c.$('choiceButtons').buttons;
  assert.equal(buttons[0].textContent,'Annuler');
  assert.equal(buttons[0].autofocus,true);
  assert.equal(buttons[1].textContent,label);
  assert.deepEqual(c.calls,[]);
  if(id==='backupUndo')assert.match(c.$('choiceText').textContent,/30 décembre 2026 à 09:25/);
  if(id==='backupRestore')assert.match(c.$('choiceText').textContent,/avant la dernière restauration/);
  if(id==='automationStart')assert.match(c.$('choiceText').textContent,/identiques/);
  assert.equal(c.window.onSystemBack(),true);
  await pending;
  assert.deepEqual(c.calls,[]);
  assert.ok(!c.$('backupRestore').disabled);
  const approved=button.click();
  c.$('choiceButtons').buttons[1].onclick();
  await approved;
  assert.deepEqual(c.calls,[expected]);
 });
}
test('undo without a safety backup and adoption after resolution cannot overwrite a later choice',async()=>{
 const c=settings();
 c.Native.backupSafety=()=>'';
 await c.$('backupUndo').click();
 assert.ok(c.$('backupUndo').hidden);
 assert.ok(!c.$('choice').open);
 const pending=c.$('adopt').click();
 c.personal.pending=false;
 c.$('choiceButtons').buttons[1].onclick();
 await pending;
 assert.deepEqual(c.calls,[]);
});
test('optimization stays locked until Android handles the exact plan, including on Back',async()=>{
 for(const accept of [false,true]){
  const c=settings();
  c.storageWorking('Calcul…');
  const pending=c.window.onStoragePlan(JSON.stringify({count:2,before:5000000,bytes:2000000}));
  assert.match(c.$('choiceTitle').textContent,/2 images/);
  assert.match(c.$('choiceText').textContent,/2 Mo .*5 Mo → 3 Mo/);
  assert.ok(c.storageBusy&&c.$('storageClose').disabled);
  assert.deepEqual(c.calls,[]);
  if(accept)c.$('choiceButtons').buttons[1].onclick();
  else assert.equal(c.window.onSystemBack(),true);
  await pending;
  assert.deepEqual(c.calls,[['storage',accept?'optimize':'cancel','']]);
  assert.ok(c.storageBusy);
  c.storageDone();
  assert.ok(!c.storageBusy&&!c.$('storageClose').disabled);
 }
});
test('empty optimization plan is discarded without opening a dialog',async()=>{
 const c=settings();
 await c.window.onStoragePlan('{"count":0,"before":0,"bytes":0}');
 assert.ok(!c.$('choice').open);
 assert.deepEqual(c.calls,[['storage','cancel','']]);
});
