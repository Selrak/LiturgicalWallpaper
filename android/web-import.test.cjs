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
test('screen resolution is assessed on actual visible pixels, never the preview bitmap',()=>{
 const src=readFileSync(dir+'web-import.js','utf8');
 const note={classList:{toggle:(k,on)=>{note.low=on;}}};
 const run=runInNewContext(src.slice(src.indexOf('function showWebQuality'),src.indexOf('window.onWebImage='))+';showWebQuality',
  {$:()=>note,sw:1080,sh:2340});
 run([1920,2724],{w:1650,h:2340},M.fullCrop());
 assert.equal(note.low,false);assert.match(note.textContent,/1257 × 2724/);
 run([1920,2724],{w:3300,h:4680},M.fullCrop());
 assert.equal(note.low,true);
 run([500,710],{w:1650,h:2340},{left:0,right:.2,top:0,bottom:.5});
 assert.match(note.textContent,/100 × 355/);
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
