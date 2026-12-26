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
