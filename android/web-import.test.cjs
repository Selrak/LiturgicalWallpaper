const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const slot='season:ADVENT';
const photo={id:'11111111-1111-1111-1111-111111111111',x:0,y:0,z:1};
const a={kind:'page',url:'https://museum.example/art'};
const b={kind:'image',url:'https://museum.example/file.jpg'};
const dir=__dirname+'/app/src/main/assets/';

test('provenance keeps separate article and file links, rejects non-web sources',()=>{
 assert.deepEqual(M.provenanceLinks({sources:[a,b,a,{kind:'page',url:'javascript:alert(0)'},
  {kind:'image',url:'https://user:password@example.org/file'},null]}),{sources:[a,b]});
 assert.deepEqual(M.provenanceLinks({sources:'invalid'}),{});
});
test('source references live on the album entry across linking, recrop and JSON roundtrip',()=>{
 let s=M.create(M.migrate({}),'home',slot,x=>M.put(x,'home',slot,{...photo,sources:[a,b]}));
 const p=M.album(s,'lock',slot).photos[0];
 s=M.updatePhoto(s,'lock',slot,p.pid,{...photo,x:.3});
 s=M.unlink(M.migrate(JSON.parse(JSON.stringify(s))),slot,'copy');
 assert.deepEqual(M.album(s,'home',slot).photos[0].sources,[a,b]);
 s=M.updatePhoto(s,'home',slot,p.pid,{...photo,sources:[]});
 assert.equal(M.album(s,'home',slot).photos[0].sources,undefined);
 assert.deepEqual(M.album(s,'lock',slot).photos[0].sources,[a,b]);
 s=M.updatePhoto(s,'lock',slot,p.pid,{...photo,id:'22222222-2222-2222-2222-222222222222'});
 assert.equal(M.album(s,'lock',slot).photos[0].sources,undefined);
});
test('a shared binary across albums retains independent page references',()=>{
 const first=M.put(M.migrate({}),'home',slot,{...photo,sources:[a]});
 const next=M.put(first,'lock',slot,{...photo,sources:[b]});
 assert.deepEqual(M.album(next,'home',slot).photos[0].sources,[a]);
 assert.deepEqual(M.album(next,'lock',slot).photos[0].sources,[b]);
 assert.deepEqual(M.album(M.link(next,slot,'home'),'home',slot).photos[0].sources,[a,b]);
});
test('Today, Thomas Becket, empty lock preview, Google Images: both orders of the Android resume transaction open the editor once',()=>{
 const js=readFileSync(dir+'app.js','utf8');
 const web=readFileSync(dir+'web-import.js','utf8');
 const key='day:thomas_becket_bishop_martyr';
 for(const race of [true,false]){
  const nodes={},opened=[],discarded=[],queued=[];
  const $=id=>nodes[id]??={hidden:true,addEventListener(){},classList:{toggle(){}}};
  const ctx={window:{},$,busy:false,showTrial(){},state:M.migrate({}),M,ready:true,draft:null,picker:null,
   slotName:()=> 'Saint Thomas Becket',slotKey:()=>key,
   Native:{shareReady(){},hasLens(){return false;},browse(link,q){assert.match(q,/Becket/);},discardImage:id=>discarded.push(id)},
   openAlbum(){throw Error('empty destination');},openEditor:(dest,r)=>opened.push({dest,r}),
   queueMicrotask:fn=>queued.push(fn),previewAvailability(){},document:{querySelectorAll:()=>[]}};
  const pickerCode=js.slice(js.indexOf('function openFor('),js.indexOf("$('cancelPicker').addEventListener"));
  const busyCode=js.slice(js.indexOf('function setBusy('),js.indexOf('function openFor('));
  runInNewContext(busyCode+pickerCode+web,ctx);
  ctx.openFor('lock');
  assert.equal(ctx.picker.many,true);
  $('webPick').onclick();
  assert.ok(ctx.window.webImportPending());
  assert.equal(ctx.picker,null);
  if(race)ctx.setBusy(true);
  ctx.window.onWebImage(JSON.stringify({id:photo.id,page:'https://www.google.com/search?udm=2&q=Becket',image:b.url}));
  if(race){
   assert.equal(opened.length,0);
   assert.ok(ctx.window.webImportPending());
   ctx.setBusy(false);
   for(const run of queued)run();
  }
  ctx.window.resumeWebImage();
  assert.equal(opened.length,1);
  assert.equal(opened[0].dest.screen,'lock');
  assert.equal(opened[0].dest.slot,key);
  assert.equal(opened[0].r.id,photo.id);
  assert.equal(opened[0].r.sources[0].kind,'search');
  assert.deepEqual(discarded,[]);
  assert.equal(ctx.window.webImportPending(),false);
 }
});
test('a share opens immediately over the active album, preselects it and respects the source checkbox',()=>{
 const nodes={};
 const $=id=>id==='webBoth'?nodes[id]:nodes[id]??={dataset:{},
  replaceChildren(...items){this.firstElementChild=items[0];this.value=items[0]?.value;},
  close(){this.open=false;},showModal(){this.open=true;}
 };
 let opened;
 const album={screen:'home',slot};
 const ctx={window:{},$,Native:{shareReady(){},shareInfo:()=>a.url,dismissShare(){},
    browse(link,title){assert.equal(link,a.url);assert.equal(title,slot);}},
  ready:true,busy:false,storageBusy:false,menu:album,draft:null,pending:null,picker:null,choiceEnd:null,
  document:{querySelector:q=>q.includes(':not(#albumScreen)')?null:{},createElement:()=>({})},
  Option:function(name,value){this.value=value;},all:[],state:{},M:{linked:()=>true,isNew:()=>false},
  slotKey:()=> 'other',slotName:k=>k,openEditor:(dest,r)=>{opened={dest,r};}};
 runInNewContext(readFileSync(dir+'web-import.js','utf8'),ctx);
 for(const keep of [false,true]){
  ctx.window.showSharedImport();
  assert.equal($('webDialog').open,true);
  assert.equal($('webSlot').value,slot);
  assert.equal($('webScreen').value,'home');
  assert.equal($('webKeep').checked,true);
  $('webKeep').checked=keep;
  $('webButtons').firstElementChild.onclick();
  ctx.window.onWebImage(JSON.stringify({id:photo.id,page:a.url,image:b.url}));
  assert.equal(opened.r.sources.length,keep?2:0);
  assert.equal(opened.dest.slot,slot);
  assert.equal(ctx.menu,album);
 }
 assert.doesNotMatch(readFileSync(dir+'index.html','utf8'),/webQuality/);
});
test('an image over any active panel leaves existing drafts intact when cancelled',async()=>{
 const nodes={};
 const $=id=>id==='webBoth'?nodes[id]:nodes[id]??={dataset:{},
  replaceChildren(...items){this.firstElementChild=items[0];this.value=items[0]?.value;},
  close(){this.open=false;},showModal(){this.open=true;}
 };
 const original={dest:{slot,screen:'home'},undo:[1]};
 const discarded=[];
 const ctx={window:{},$,ready:true,busy:false,storageBusy:false,menu:null,draft:original,pending:null,
  picker:{},choiceEnd(){throw Error('existing dialog closed');},askAction:()=>false,Native:{
   shareReady(){},shareInfo:()=> 'image',shareLink:()=>'',acceptShare(){},discardImage:id=>discarded.push(id),fullscreen(){}},
  document:{querySelector(){throw Error('screen filtered');},createElement:()=>({})},
  Option:function(name,value){this.value=value;},all:[],state:{},M:{linked:()=>true,isNew:()=>false},
  slotKey:()=> 'other',slotName:k=>k,openEditor(){throw Error('draft replaced');}};
 runInNewContext(readFileSync(dir+'web-import.js','utf8'),ctx);
 ctx.window.showSharedImport();
 assert.equal($('webDialog').open,true);
 assert.equal($('webSlot').value,slot);
 $('webButtons').firstElementChild.onclick();
 ctx.window.onWebImage(JSON.stringify({id:photo.id}));
 await Promise.resolve();
 assert.equal(ctx.draft,original);
 assert.deepEqual(ctx.draft.undo,[1]);
 assert.deepEqual(discarded,[photo.id]);
});
test('album source stays visible and requires exactly one selected image',()=>{
 const html=readFileSync(dir+'index.html','utf8');
 const button=html.match(/<button [^>]*id="webOrigin"[^>]*>/)[0];
 assert.match(button,/\bdisabled\b/);
 assert.doesNotMatch(button,/\bhidden\b/);
 const code=readFileSync(dir+'app.js','utf8');
 const album={photos:[{pid:'a'},{pid:'b'}],mode:'fixed'};
 const nodes={albumGrid:{querySelectorAll:()=>[],classList:{toggle(){}}},webOrigin:{disabled:true,hidden:false}};
 const ctx={menu:{screen:'lock',slot},M:{album:()=>album},state:{},albumMulti:true,albumSelection:new Set(),
  $:id=>nodes[id]??={}};
 runInNewContext(code.slice(code.indexOf('function refreshAlbumState()'),code.indexOf('const screenWord=')),ctx);
 for(const ids of [[],['a'],['a','b'],['b'],[]]){
  ctx.albumSelection=new Set(ids);
  ctx.refreshAlbumState();
  assert.equal(nodes.webOrigin.hidden,false);
  assert.equal(nodes.webOrigin.disabled,ids.length!==1);
 }
});

test('a local file is sent only through a named action and an external app still needs confirmation',async()=>{
 const code=readFileSync(dir+'web-import.js','utf8');
 const origin={},calls=[];
 const ctx={$:()=>origin,Native:{hasLens:()=>true,searchCopy:(...args)=>calls.push(args),shareReady(){}},
  menu:{screen:'lock',slot},albumSelection:new Set(['entry']),state:{},busy:false,askAction:()=>false,
  M:{album:()=>({photos:[{pid:'entry',id:photo.id}]}),provenanceLinks:()=>({})}};
 runInNewContext(code.slice(code.indexOf("$('webOrigin').onclick="),code.indexOf('Native.shareReady();')),{
  ...ctx,startBrowser:r=>ctx.startBrowser(r),askAction:()=>ctx.askAction(),webPrompt:(t,h,actions)=>{ctx.actions=actions;}});
 origin.onclick();
 assert.equal(ctx.actions.length,4);
 assert.equal(ctx.actions[0][0],'Envoyer l’image à Google Lens');
 assert.equal(ctx.actions[1][0],'Envoyer l’image à TinEye');
 const internal=[];
 ctx.startBrowser=req=>internal.push(req);
 ctx.actions[0][1]();
 ctx.actions[1][1]();
 assert.equal(internal[0].lookup.tineye,false);
 assert.equal(internal[1].lookup.tineye,true);
 assert.equal(internal[1].lookup.id,photo.id);
 assert.equal(internal[1].dest.slot,slot);
 assert.equal(internal[1].dest.screen,'lock');
 ctx.actions.splice(0,2);
 await ctx.actions[0][1]();
 assert.equal(calls.length,0);
 ctx.askAction=()=>true;
 await ctx.actions[0][1]();
 await ctx.actions[1][1]();
 assert.deepEqual(calls,[[photo.id,true],[photo.id,false]]);
});
test('a new shared destination offers both screens and drops that option for an existing album',()=>{
 const src=readFileSync(dir+'web-import.js','utf8');
 const nodes={webScreen:{value:'lock',dataset:{},add(o){nodes[o.id]=o;o.remove=()=>delete nodes[o.id];}},
  webSlot:{value:slot},webLinked:{},webButtons:{firstElementChild:{}}};
 const ctx={M,state:M.migrate({}),menu:null,draft:null,$:id=>nodes[id],Option:function(label,value){this.value=value;}};
 const note=runInNewContext(src.slice(src.indexOf('function destinationNote'),src.indexOf('function listDestinations'))+';destinationNote',ctx);
 note();
 assert.equal(nodes.webScreen.value,'both');
 assert.equal(nodes.webBoth.value,'both');
 ctx.state=M.put(ctx.state,'home',slot,photo);
 note();
 assert.equal(nodes.webBoth,undefined);
 assert.equal(nodes.webScreen.value,'lock');
});
test('both screens can be framed before saving once, without mutating state on cancel',()=>{
 const src=readFileSync(dir+'app.js','utf8');
 const state=M.migrate({});
 const dest={slot,screen:'lock',shared:true,both:true};
 const ctx={state,M,$:()=>({classList:{toggle(){}},setAttribute(){}}),otherScreen:t=>t==='home'?'lock':'home',draft:{dest,record:{...photo},alt:{}},
  editorImage:null,showGuideOverlay(){},showEditorLink(){},editorNote(){},screenWord:{}};
 const swap=runInNewContext(src.slice(src.indexOf('function linkedPhoto('),src.indexOf('let editorNoteTimer'))+';switchEditorScreen',ctx);
 const save=runInNewContext(src.slice(src.indexOf('function saveEditorPhoto('),src.indexOf("$('validate').addEventListener('click'"))+';saveEditorPhoto',ctx);
 ctx.draft.record.z=2;
 swap('home');
 ctx.draft.record.z=3;
 swap('lock');
 assert.equal(ctx.draft.record.z,2);
 assert.ok(M.isNew(state,slot));
 const saved=save(state,ctx.draft.dest,{...ctx.draft.record,sources:[b]},ctx.draft.alt);
 assert.ok(M.linked(saved,slot));
 for(const screen of ['lock','home']){
  const p=M.album(saved,screen,slot).photos[0];
  assert.equal(p.z,screen==='lock'?2:3);
  assert.deepEqual(p.sources,[b]);
 }
 const single=save(state,{...dest,both:false},photo,{});
 assert.equal(M.album(single,'home',slot),null);
 assert.throws(()=>save(single,dest,photo,{}),/destination/);
});
test('Lens and TinEye receive the selected JPEG once without opening the provider picker',()=>{
 const code=readFileSync(dir+'visual-search.js','utf8');
 for(const tineye of [true,false]){
  const calls=[];
  const file={accept:'image/jpeg,image/png',isConnected:true,dispatchEvent:event=>calls.push(event.type)};
  const button={getClientRects:()=>[{}],click(){this.visible=true;}};
  const page={origin:tineye?'https://tineye.com':'https://www.google.com',pathname:tineye?'/':'/imghp'};
  const ctx={window:{},location:page,atob:src=>Buffer.from(src,'base64').toString('latin1'),
   getComputedStyle:()=>({visibility:'visible'}),
   document:{querySelectorAll:q=>q.startsWith('input')?(button.visible?[file]:[]):q.includes('Rechercher par image')?[button]:[]},
   File:class{constructor([bytes],name,{type}){Object.assign(this,{bytes,name,type,size:bytes.length});}},
   DataTransfer:class{files=[];items={add:f=>this.files.push(f)};},
   Event:class{constructor(type,options){assert.equal(options.bubbles,true);this.type=type;}}};
  ctx.window.top=ctx.window;
  const run=runInNewContext(code,ctx);
  assert.equal(run(tineye,null),tineye?'wait':'camera');
  assert.equal(!!button.visible,!tineye);
  button.visible=true;
  assert.equal(run(tineye,null),'ready');
  assert.equal(file.files,undefined);
  assert.equal(run(!tineye,'/9j/2Q=='),'stop');
  assert.equal(run(tineye,'/9j/2Q=='),'sent');
  assert.equal(file.files[0].name,'recherche.jpg');
  assert.equal(file.files[0].type,'image/jpeg');
  assert.deepEqual([...file.files[0].bytes],[255,216,255,217]);
  assert.deepEqual(calls,['input','change']);
  page.pathname='/search';
  assert.equal(run(tineye,'/9j/2Q=='),'stop');
  page.origin='https://unrelated.example';page.pathname=tineye?'/':'/imghp';
  assert.equal(run(tineye,'/9j/2Q=='),'stop');
  assert.equal(calls.length,2);
 }
});
test('Lens skips hidden controls and retries until its own panel opens',()=>{
 const js=readFileSync(dir+'visual-search.js','utf8');
 let calls=0,dialog=false;
 const visible={getClientRects:()=>[{}],click(){calls++;}};
 const hidden={getClientRects:()=>[],click:()=>assert.fail('hidden camera')};
 const ctx={window:{},location:{origin:'https://www.google.com',pathname:'/imghp'},
  getComputedStyle:()=>({visibility:'visible'}),document:{querySelectorAll:q=>
   q.startsWith('input')?[]:q.startsWith('[role=')?(dialog?[visible]:[hidden]):[hidden,visible]}};
 ctx.window.top=ctx.window;
 const run=runInNewContext(js,ctx);
 for(let n=0;n<6;n++)assert.equal(run(false,null,n),'camera');
 assert.equal(calls,2);
 dialog=true;
 for(let n=6;n<=28;n++)assert.equal(run(false,null,n),'dialog');
 assert.equal(calls,2);
});
test('both file routes start with the explicitly named service, without a second thumbnail',()=>{
 const pkg=readFileSync(__dirname+'/app/build.gradle','utf8').match(/namespace '([^']+)'/)[1];
 const src=readFileSync(__dirname+'/app/src/main/java/'+pkg.replaceAll('.','/')+'/WebImportActivity.java','utf8');
 const album=src.slice(src.indexOf('String visual=getIntent()'),src.indexOf('private void imagesOnPage('));
 assert.doesNotMatch(src,/copie JPEG de l’image|copie JPEG de l’aperçu|setTitle\("Recherche avec le fichier"\)/);
 assert.match(album,/beginSearch\(copy,tineye\)/);
 assert.match(src,/preview\.dismiss\(\);\s*beginSearch\(file,n==1\)/);
 assert.doesNotMatch(album,/decodePreview|ImageView|inSampleSize|AlertDialog/);
 assert.doesNotMatch(src,/private void prepareSearch\(/);
 const js=readFileSync(dir+'web-import.js','utf8');
 for(const name of ['Google Lens','TinEye']){
  assert.ok(js.includes('Envoyer l’image à '+name));
  assert.ok(src.includes('Envoyer l’image à '+name));
 }
});
test('navigation callbacks never replace the query with the visited address',()=>{
 const pkg=readFileSync(__dirname+'/app/build.gradle','utf8').match(/namespace '([^']+)'/)[1];
 const src=readFileSync(__dirname+'/app/src/main/java/'+pkg.replaceAll('.','/')+'/WebImportActivity.java','utf8');
 assert.doesNotMatch(src.slice(src.indexOf('void onPageStarted'),src.indexOf('browser.setOnLongClickListener')),/address.setText/);
 assert.doesNotMatch(src,/q.equals\(browser.getUrl\(\)\)/);
 assert.match(src,/navigate\(provider\+Uri.encode\(q\)\)/);
});
test('only the isolated browser can navigate the network',()=>{
 const manifest=readFileSync(__dirname+'/app/src/main/AndroidManifest.xml','utf8');
 const pkg=readFileSync(__dirname+'/app/build.gradle','utf8').match(/namespace '([^']+)'/)[1];
 const file=name=>readFileSync(__dirname+'/app/src/main/java/'+pkg.replaceAll('.','/')+'/'+name+'.java','utf8');
 assert.match(manifest,/android:name="\.WebImportActivity" android:exported="false" android:process=":browser"/);
 assert.doesNotMatch(file('WebImportActivity'),/addJavascriptInterface\(/);
 for(const cls of ['AppActivity','AutomationJob'])assert.match(file(cls),/setBlockNetworkLoads\(true\)/);
 assert.match(file('AppActivity'),/web-import\.js/);
});
