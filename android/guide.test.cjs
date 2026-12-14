const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('./app/src/main/assets/guide-model.js');
test('empty profiles and independent screens',()=>{const p=G.normalize({});p.home.regions.push({x:0,y:0,w:.2,h:.2});assert.equal(p.lock.regions.length,0);assert.equal(p.lock.visible,true);});
test('reversed and clipped drag, tiny region rejected',()=>{assert.deepEqual(G.rect({x:.5,y:.6},{x:0,y:0}),{x:0,y:0,w:.5,h:.6});assert.deepEqual(G.rect({x:-2,y:-1},{x:2,y:3}),{x:0,y:0,w:1,h:1});assert.equal(G.rect({x:0,y:0},{x:.001,y:.2}),null);});
test('invalid input and region count bounded',()=>{const p=G.profile({visible:false,regions:[{x:0,y:0,w:-1,h:1},{x:NaN,y:0,w:1,h:1},...Array(100).fill({x:.1,y:.2,w:.3,h:.4})]});assert.equal(p.visible,false);assert.equal(p.regions.length,78);assert.ok(p.regions.every(r=>r.x>=0&&r.y>=0&&r.x+r.w<=1&&r.y+r.h<=1));});
test('fit coordinates compensate for letterboxing',()=>{const b={left:10,top:20,width:300,height:300};assert.deepEqual(G.point(b,100,200,160,170),{x:.5,y:.5});assert.equal(G.inside(G.point(b,100,200,20,20)),false);assert.equal(G.inside(G.point(b,100,200,85,20)),true);});
test('full screenshot aspect ratio and rejection of crops',()=>{assert.equal(G.compatible(945,2048,1080,2340),true);assert.equal(G.compatible(1080,1920,1080,2340),false);assert.equal(G.compatible(2340,1080,1080,2340),false);});
test('overlay drawing only uses its supplied context with screen-normalized coordinates',()=>{const calls=[];const ctx={save(){},restore(){},setLineDash(){},fillRect(...a){calls.push(a);},strokeRect(...a){calls.push(a);}};G.draw(ctx,100,200,[{x:.1,y:.2,w:.3,h:.4}]);assert.deepEqual(calls,[[10,40,30,80],[10,40,30,80],[10,40,30,80]]);});
