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
  calendarOpen:()=>false,picker:null,draft:null,guideDraft:null,cropMode:false,importWork:null,storageBusy:false,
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
