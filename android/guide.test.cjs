const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('./app/src/main/assets/guide-model.js');
test('empty profiles and independent screens',()=>{const p=G.normalize({});p.home.regions.push({x:0,y:0,w:.2,h:.2});assert.equal(p.lock.regions.length,0);assert.equal(p.lock.visible,true);});
test('reversed and clipped drag, tiny region rejected',()=>{assert.deepEqual(G.rect({x:.5,y:.6},{x:0,y:0}),{x:0,y:0,w:.5,h:.6});assert.deepEqual(G.rect({x:-2,y:-1},{x:2,y:3}),{x:0,y:0,w:1,h:1});assert.equal(G.rect({x:0,y:0},{x:.001,y:.2}),null);});
test('invalid input and region count bounded',()=>{const p=G.profile({visible:false,regions:[{x:0,y:0,w:-1,h:1},{x:NaN,y:0,w:1,h:1},...Array(100).fill({x:.1,y:.2,w:.3,h:.4})]});assert.equal(p.visible,false);assert.equal(p.regions.length,78);assert.ok(p.regions.every(r=>r.x>=0&&r.y>=0&&r.x+r.w<=1&&r.y+r.h<=1));});
test('fit coordinates compensate for letterboxing',()=>{const b={left:10,top:20,width:300,height:300};assert.deepEqual(G.point(b,100,200,160,170),{x:.5,y:.5});assert.equal(G.inside(G.point(b,100,200,20,20)),false);assert.equal(G.inside(G.point(b,100,200,85,20)),true);});
test('full screenshot aspect ratio and rejection of crops',()=>{assert.equal(G.compatible(945,2048,1080,2340),true);assert.equal(G.compatible(1080,1920,1080,2340),false);assert.equal(G.compatible(2340,1080,1080,2340),false);});
test('overlay drawing only uses its supplied context with screen-normalized coordinates',()=>{const calls=[];const ctx={save(){},restore(){},setLineDash(){},fillRect(...a){calls.push(a);},strokeRect(...a){calls.push(a);}};G.draw(ctx,100,200,[{x:.1,y:.2,w:.3,h:.4}]);assert.deepEqual(calls,[[10,40,30,80],[10,40,30,80],[10,40,30,80]]);});

test('history undo redo and branching are immutable, clear can be undone',()=>{const r={x:.1,y:.1,w:.2,h:.2},a=G.history([r]);const b=G.change(a,[]);assert.equal(b.current.length,0);const c=G.undo(b);assert.deepEqual(c.current,[r]);assert.deepEqual(G.redo(c).current,[]);const d=G.change(c,[{x:0,y:0,w:.5,h:.5}]);assert.equal(d.future.length,0);assert.deepEqual(a.current,[r]);});
test('move clamps position without changing size',()=>{const r={x:.1,y:.2,w:.3,h:.4};assert.deepEqual(G.move(r,-2,2),{x:0,y:.6,w:.3,h:.4});});
test('resize keeps opposite corner and cannot invert or leave screen',()=>{const r={x:.2,y:.2,w:.3,h:.3};const q=G.resize(r,'nw',{x:-1,y:-1});assert.deepEqual(q,{x:0,y:0,w:.5,h:.5});const small=G.resize(r,'se',{x:0,y:0});assert.ok(small.w>=.007999&&small.h>=.007999);});
test('hit chooses handle, body, new and overlapping selected region',()=>{const rs=[{x:.1,y:.1,w:.5,h:.5},{x:.2,y:.2,w:.2,h:.2}];assert.deepEqual(G.hit(rs,{x:.1,y:.1},0,.04,.04),{kind:'resize',index:0,corner:'nw'});assert.deepEqual(G.hit(rs,{x:.3,y:.3},0,.04,.04),{kind:'move',index:0});assert.deepEqual(G.hit(rs,{x:.3,y:.3},-1,.04,.04),{kind:'move',index:1});assert.equal(G.hit(rs,{x:.3,y:.3},0,.04,.04,true).kind,'new');});
test('gesture preview does not mutate saved rectangles or commit until change',()=>{const rs=[{x:.1,y:.2,w:.3,h:.4}],h=G.history(rs),drag={kind:'move',index:0,start:{x:.2,y:.3},end:{x:.4,y:.3},original:rs[0]},p=G.preview(h.current,drag);assert.ok(Math.abs(p[0].x-.3)<1e-8);assert.deepEqual(h.current,rs);assert.deepEqual(G.undo(G.change(h,p)).current,rs);});
test('invalid tiny new drag is ignored',()=>{const h=G.history([]);const p=G.preview(h.current,{kind:'new',start:{x:.1,y:.1},end:{x:.1,y:.1}});assert.equal(G.change(h,p),h);});

test('tapping an off-centre resize handle does not jump or create history',()=>{const r={x:.2,y:.2,w:.3,h:.3},h=G.history([r]),p={x:.21,y:.21},q=G.preview(h.current,{kind:'resize',corner:'nw',index:0,start:p,end:p,original:r});assert.equal(G.change(h,q),h);});
test('minimal resize stays a valid editable region',()=>{const r={x:.2,y:.2,w:.3,h:.3};const q=G.resize(r,'se',{x:-1,y:-1});assert.equal(G.profile({regions:[q]}).regions.length,1);});

// Release invariant while native detection is postponed.
test('distributed build does not declare or wire accessibility detection',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const main=path.join(__dirname,'app/src/main');
 for(const name of ['AndroidManifest.xml','assets/index.html','assets/app.js','java/fr/selrak/liturgicalwallpaper/MainActivity.java']){
  assert.doesNotMatch(fs.readFileSync(path.join(main,name),'utf8'),/BIND_ACCESSIBILITY_SERVICE|GuideScanService|guideScan|guideDetect|openGuideAccessibility/,name);
 }
 assert.equal(fs.existsSync(path.join(main,'java/fr/selrak/liturgicalwallpaper/GuideScanService.java')),false);
});

test('identity survives undo redo and deletion of a preceding region',()=>{const r={x:.1,y:.1,w:.2,h:.2},s={x:.4,y:.4,w:.2,h:.2};let h=G.history([r,s]);const selected=h.ids[1];h=G.change(h,[s],[selected]);assert.equal(h.ids.indexOf(selected),0);h=G.undo(h);assert.equal(h.ids.indexOf(selected),1);h=G.redo(h);assert.equal(h.ids.indexOf(selected),0);h=G.change(h,[],[]);assert.equal(h.ids.indexOf(selected),-1);h=G.undo(h);assert.equal(h.ids.indexOf(selected),0);});
test('new branch never reuses a discarded region identity',()=>{let h=G.history([]);const r={x:0,y:0,w:.2,h:.2};h=G.change(h,[r]);const old=h.ids[0];h=G.undo(h);h=G.change(h,[r]);assert.notEqual(h.ids[0],old);});
test('view zoom clamps and resets, focus stays under fingers when not clipped',()=>{const b={left:0,top:0,width:300,height:500},p={x:170,y:260};const v=G.zoomView(b,300,500,{z:1,x:0,y:0},3,p);assert.deepEqual(v,{z:3,x:-40,y:-20});assert.deepEqual(G.viewport(b,300,500,{z:1,x:90,y:90}),{z:1,x:0,y:0});assert.equal(G.viewport(b,300,500,{z:99,x:0,y:0}).z,8);});
