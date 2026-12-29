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
test('an image over any active panel leaves existing drafts intact when cancelled',()=>{
 const nodes={};
 const $=id=>id==='webBoth'?nodes[id]:nodes[id]??={dataset:{},
  replaceChildren(...items){this.firstElementChild=items[0];this.value=items[0]?.value;},
  close(){this.open=false;},showModal(){this.open=true;}
 };
 const original={dest:{slot,screen:'home'},undo:[1]};
 const discarded=[];
 const ctx={window:{},$,ready:true,busy:false,storageBusy:false,menu:null,draft:original,pending:null,
  picker:{},choiceEnd(){throw Error('existing dialog closed');},confirm:()=>false,Native:{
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
 assert.equal(ctx.draft,original);
 assert.deepEqual(ctx.draft.undo,[1]);
 assert.deepEqual(discarded,[photo.id]);
});
test('local visual search uses a copy without an address, only after confirmation',()=>{
 const code=readFileSync(dir+'web-import.js','utf8');
 const origin={},calls=[];
 const ctx={$:()=>origin,Native:{hasLens:()=>true,searchCopy:(...args)=>calls.push(args),shareReady(){}},
  menu:{screen:'lock',slot},albumSelection:new Set(['entry']),state:{},busy:false,confirm:()=>false,
  M:{album:()=>({photos:[{pid:'entry',id:photo.id}]}),provenanceLinks:()=>({})}};
 runInNewContext(code.slice(code.indexOf("$('webOrigin').onclick="),code.indexOf('Native.shareReady();')),{
  ...ctx,confirm:()=>ctx.confirm(),webPrompt:(t,h,actions)=>{ctx.actions=actions;}});
 origin.onclick();
 assert.equal(ctx.actions.length,2);
 ctx.actions[0][1]();
 assert.equal(calls.length,0);
 ctx.confirm=()=>true;
 ctx.actions[0][1]();
 ctx.actions[1][1]();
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
