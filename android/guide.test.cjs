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
 for(const name of ['AndroidManifest.xml','assets/index.html','assets/app.js','java/fr/selrak/liturgicalwallpaper/AppActivity.java']){
  assert.doesNotMatch(fs.readFileSync(path.join(main,name),'utf8'),/BIND_ACCESSIBILITY_SERVICE|GuideScanService|guideScan|guideDetect|openGuideAccessibility/,name);
 }
 assert.equal(fs.existsSync(path.join(main,'java/fr/selrak/liturgicalwallpaper/GuideScanService.java')),false);
});

test('identity survives undo redo and deletion of a preceding region',()=>{const r={x:.1,y:.1,w:.2,h:.2},s={x:.4,y:.4,w:.2,h:.2};let h=G.history([r,s]);const selected=h.ids[1];h=G.change(h,[s],[selected]);assert.equal(h.ids.indexOf(selected),0);h=G.undo(h);assert.equal(h.ids.indexOf(selected),1);h=G.redo(h);assert.equal(h.ids.indexOf(selected),0);h=G.change(h,[],[]);assert.equal(h.ids.indexOf(selected),-1);h=G.undo(h);assert.equal(h.ids.indexOf(selected),0);});
test('new branch never reuses a discarded region identity',()=>{let h=G.history([]);const r={x:0,y:0,w:.2,h:.2};h=G.change(h,[r]);const old=h.ids[0];h=G.undo(h);h=G.change(h,[r]);assert.notEqual(h.ids[0],old);});
test('view zoom clamps and resets, focus stays under fingers when not clipped',()=>{const b={left:0,top:0,width:300,height:500},p={x:170,y:260};const v=G.zoomView(b,300,500,{z:1,x:0,y:0},3,p);assert.deepEqual(v,{z:3,x:-40,y:-20});assert.deepEqual(G.viewport(b,300,500,{z:1,x:90,y:90}),{z:1,x:0,y:0});assert.equal(G.viewport(b,300,500,{z:99,x:0,y:0}).z,8);});

test('occupied slots reject drop without moving either button; free slots move one only',()=>{const p=G.toolLayout({guideImport:4,guideUndo:0,guideRedo:0});assert.equal(new Set(Object.values(p)).size,G.tools.length);assert.ok(Object.values(p).every(n=>n<3||n>=30||n%3!==1));assert.equal(G.snapTool(p,'guideImport',p.guideUndo),p);assert.equal(G.snapTool(p,'guideImport',4),p);const free=G.grid({width:360,height:780}).points.find(x=>!Object.values(p).includes(x.i)).i,q=G.snapTool(p,'guideImport',free);assert.equal(q.guideImport,free);assert.equal(q.guideUndo,p.guideUndo);});
test('perimeter grid fits S25 portrait view and has no button overlaps',()=>{for(const width of [320,360,384,412]){const height=width*2340/1080,g=G.grid({width,height});for(const p of g.points){assert.ok(p.x-g.width/2>=0&&p.x+g.width/2<=width);assert.ok(p.y-g.height/2>=0&&p.y+g.height/2<=height);assert.equal(G.nearestSlot(g.points,p.x,p.y),p.i);for(const q of g.points)if(q!==p)assert.ok(Math.abs(p.x-q.x)+1e-8>=g.width||Math.abs(p.y-q.y)+1e-8>=g.height);}}});
test('full screen guide controls have no zoom or removal button and visibility is outside panel',()=>{const fs=require('node:fs'),path=require('node:path'),main=path.join(__dirname,'app/src/main');const html=fs.readFileSync(path.join(main,'assets/index.html'),'utf8'),panel=html.slice(html.indexOf('<div id="guidePanel"'),html.indexOf('<div id="picker"'));assert.doesNotMatch(panel,/guideVisible|guideZoom|guidePan\b|guideNew|guideNext|guideRemoveReference|guideHeader/);assert.equal((panel.match(/class="guideTool(?: iconBtn)?"/g)||[]).length,G.tools.length);assert.ok(html.includes('<div class="menuPanel" id="menuGuides" hidden><button id="guideOpen">Modifier les repères</button><label class="guideVisibility"><input id="guideVisible" type="checkbox"> Afficher les repères'));assert.doesNotMatch(fs.readFileSync(path.join(main,'java/fr/selrak/liturgicalwallpaper/AppActivity.java'),'utf8'),/removeSavedGuideReference/);});

test('denser grid leaves Android navigation strip free',()=>{const g=G.grid({width:360,height:780},48);assert.equal(g.points.length,24);const left=g.points.filter(p=>p.i%3===0);for(let i=1;i<left.length;i++)assert.ok(left[i].y-left[i-1].y<75);assert.ok(g.points.every(p=>p.y+g.height/2<=780-48));});
test('dashes and outline keep visual width at every zoom',()=>{function capture(z){const lines=[],dashes=[];const ctx={save(){},restore(){},setLineDash(v){dashes.push(v.map(x=>x*z));},fillRect(){},strokeRect(){lines.push(this.lineWidth*z);}};G.draw(ctx,1080,2340,[{x:.1,y:.1,w:.2,h:.2}],z);return {lines,dashes};}assert.deepEqual(capture(1),capture(2));assert.deepEqual(capture(1),capture(8));});

test('visual rollback completes within 100 ms with ease-out and exact endpoints',()=>{assert.equal(G.RETURN_MS,100);assert.equal(G.returnProgress(0),0);assert.ok(G.returnProgress(50)>.5);assert.equal(G.returnProgress(100),1);assert.equal(G.returnProgress(200),1);const a={id:'a',x:1,y:2,z:3},b={id:'a',x:0,y:0,z:1};assert.deepEqual(G.interpolate(a,b,0),a);assert.deepEqual(G.interpolate(a,b,1),b);assert.deepEqual(G.interpolate({x:.5,y:.5,w:.5,h:.5},{x:0,y:0,w:.25,h:.25},1,['x','y','w','h']),{x:0,y:0,w:.25,h:.25});});

test('magnetic strokes cover the guide fill and outline, then release restores the guides',()=>{
 const src=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
 const marks=[],region={x:.25,y:.25,w:.5,h:.5};
 const profile={visible:true,regions:[region]};
 const ctx={
  save(){},restore(){},setLineDash(){},beginPath(){},moveTo(){},lineTo(){},
  clearRect(){marks.push('clear');},fillRect(){marks.push('fill');},
  strokeRect(){marks.push('outline');},stroke(){marks.push(this.strokeStyle);}
 };
 const env={G,sw:360,sh:780,guideOverlay:{getContext:()=>ctx},draft:{dest:{screen:'home'}},
            guides:{home:profile},cropMode:false};
 const draw=require('node:vm').runInNewContext(src.slice(src.indexOf('let snapDrawn='),src.indexOf('function showGuideOverlay('))+';drawEditorOverlay',env);
 const center={axis:'y',pos:390,kind:'center'},border={axis:'x',pos:0,kind:'border'};
 draw([center,border],1);
 assert.deepEqual(marks.splice(0),['clear','fill','outline','outline','#231000','#ffdf00','#231000','#ffdf00','#fff887']);
 draw([],1);
 assert.deepEqual(marks.splice(0),['clear','fill','outline','outline']);
 profile.visible=false;
 draw([center],1);
 assert.deepEqual(marks.splice(0),['clear','#231000','#ffdf00']);
 profile.visible=true;env.cropMode=true;
 draw([{axis:'x',pos:90,start:25,end:300,kind:'content'}],1);
 assert.deepEqual(marks,['clear','#231000','#ffdf00']);
});

test('movable history tools use the framing buttons, even while inactive',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/index.html'),'utf8');
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/style.css'),'utf8');
 assert.match(css,/\.editorHistory button,#guideTools \.iconBtn\{pointer-events:auto;width:52px/);
 assert.match(css,/#guideTools \.guideTool:not\(\.iconBtn\)\{width:var/);
 for(const id of ['undo','redo']){
  const tool='guide'+id[0].toUpperCase()+id.slice(1);
  const button=name=>html.split('<button id="'+name+'"')[1].split('</button>')[0];
  assert.equal(button(tool),button(id).replace('class="iconBtn"','class="guideTool iconBtn"').replace(' disabled>', ' aria-disabled="true">'));
  assert.equal(G.snapTool(G.toolLayout({}),tool,15)[tool],15);
 }
});

test('One UI keeps the launcher cell bounds including its label and skips empty grid cells',()=>{
 const boxes=[[0,0,1000,2000],[100,300,300,580,false,true],[130,310,270,440],[110,470,290,540],[700,300,900,580,false,true]];
 const {regions:out}=G.oneUiRegions({width:1000,height:2000,boxes},'home');
 assert.equal(out.length,2);
 assert.deepEqual(out[0],{x:.1,y:.15,w:.3-.1,h:.29-.15});
 assert.equal(out[1].x,.7);
});

test('one notification zone, independent of the number of rows, with separate lock shortcuts',()=>{
 const data={width:1000,height:2000,boxes:[
  [0,0,1000,2000,true],[30,1770,150,1890,false,true],[850,1770,970,1890,false,true],
  [50,650,950,840,true],[50,850,950,1040,true],[140,700,390,750,false,true]
 ]};
 const {regions:marks,hasNotifications}=G.oneUiRegions(data,'lock');
 assert.equal(hasNotifications,true);
 assert.equal(marks.length,3);
 assert.deepEqual(marks[0],G.rect({x:.05,y:.325},{x:.95,y:.52}));
 data.boxes.push([40,635,960,1080,true]);
 assert.deepEqual(G.oneUiRegions(data,'lock').regions[0],G.rect({x:.04,y:.3175},{x:.96,y:.54}));
 const past=G.history([marks[1]]);
 const next=G.change(past,marks);
 assert.deepEqual(G.undo(next).current,past.current);
 assert.deepEqual(G.redo(G.undo(next)).current,marks);
});

test('an empty or incompatible tree never creates a fictional notification band',()=>{
 for(const data of [{width:0,height:0,boxes:[]},{width:1000,height:2000,boxes:[null,[0,0,1000,2000,true],[0,20,400,21],[0,0,NaN,500]]}]){
  assert.deepEqual(G.oneUiRegions(data,'lock'),{regions:[],hasNotifications:false});
 }
});

function oneUiEditor(screen,cache={}){
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const js=fs.readFileSync(path.join(__dirname,'app/src/main/assets/app.js'),'utf8');
 function section(from,to){
  const first=js.indexOf(from),last=js.indexOf(to,first+1);
  assert.ok(first>=0&&last>first,from);
  return js.slice(first,last);
 }
 const buttons={},calls=[],nodes={},listeners={};
 const $=id=>nodes[id]??={
  classList:{add(){},remove(){}},
  setAttribute(k,v){this[k]=v;},
  addEventListener(type,cb){if(type==='click')buttons[id]=cb;}
 };
 const bridge={
  last:s=>JSON.stringify(cache[s]||null),
  remember:(s,json)=>{cache[s]=JSON.parse(json);return true;},
  forget:s=>{delete cache[s];},
  begin:(s,id)=>calls.push([window.OneUi.connected?.()?'begin':'settings',s,id]),
  refresh:id=>calls.push(['refresh',id]),
  measure:id=>calls.push(['measure',id]),
  cancel:id=>calls.push(['cancel',id])
 };
 const window={OneUi:bridge,addEventListener:(name,fn)=>listeners[name]=fn};
 const ctx={window,document:{addEventListener:(name,fn)=>listeners[name]=fn},$,G,guideDraft:{},draft:{dest:{screen}},
  guideEpoch:0,guideLoading:false,guideDrag:null,guideSelected:-1,guidePointers:new Set(),
  finishRollback(){},selectGuide(){},placeGuideTools(){},drawGuideTrace(){},resetGuideView(){},
  guideHistory:G.history(),guideEdit:regions=>{ctx.guideHistory=G.change(ctx.guideHistory,regions);},
  guideToast:message=>{$('guideStatus').textContent=message;},guideToastTimer:0,sw:1080,sh:2340,
  choose:async()=>'fresh',askAction:async()=>true,setTimeout:fn=>{ctx.expire=fn;return 1;},clearTimeout:()=>{}};
 vm.runInNewContext(section('function guideControls(','function drawGuideTrace(')+
  section('let iconInset=', 'window.onGuideReference='),ctx);
 async function tap(){
  assert.notEqual($('guideSuggest')['aria-disabled'],'true');
  await buttons.guideSuggest();
 }
 return {ctx,window,$,tap,calls,listeners};
}

test('return from accessibility settings keeps the action tappable until explicit measurement',async()=>{
 for(const screen of ['home','lock']){
  const {ctx,window,$,tap,calls,listeners}=oneUiEditor(screen);
  await tap();
  assert.equal($('guideSuggest').textContent,'Activation…');
  assert.equal($('guideSave')['aria-disabled'],'true');
  listeners.visibilitychange();
  assert.deepEqual(calls,[['settings',screen,1],['refresh',1]]);
  window.onOneUiReady(1);
  assert.equal($('guideSuggest').textContent,'Mesurer');
  await tap();
  assert.equal($('guideSuggest').textContent,'Arrêter');
  assert.deepEqual(calls.at(-1),['measure',1]);
  window.onOneUiReady(1);
  assert.equal($('guideSuggest').textContent,'Arrêter');
  window.onOneUiBounds(1,{width:1080,height:2340,boxes:[[40,600,800,860,true]]},'');
  assert.equal(ctx.guideHistory.current.length,1);
  assert.equal(ctx.guideLoading,false);
  assert.equal($('guideSave')['aria-disabled'],'false');
  assert.equal($('guideSuggest').textContent,'Actualiser');
 }
});

test('a refused service leads to the application page, then back to a new activation',async()=>{
 const {ctx,window,$,tap,calls,listeners}=oneUiEditor('home');
 const asked=[],answers=['page','settings'];
 let active=false,restricted=true;
 Object.assign(window.OneUi,{connected:()=>active,restricted:()=>restricted,openAppPage:()=>{calls.push(['page']);return true;}});
 const timers=[];ctx.setTimeout=(fn,ms)=>{if(ms<5000)timers.push(fn);return 1;};
 ctx.choose=async(title,text,options,cancel,figure)=>{asked.push([title,!!figure]);return answers.shift();};
 const comeBack=async()=>{
  ctx.document.hidden=true;listeners.visibilitychange();
  ctx.document.hidden=false;listeners.visibilitychange();listeners.focus();
  for(const fn of timers.splice(0))await fn();
 };
 await tap();
 assert.deepEqual(calls.at(-1),['settings','home',1]);
 // Nothing is asked before the user has left and come back without the service.
 listeners.focus();assert.equal(timers.length,0);
 await comeBack();
 assert.deepEqual(asked,[['Android a refusé l’accès ?',true]]);
 assert.deepEqual(calls.slice(-2),[['cancel',1],['page']]);
 assert.equal(ctx.guideLoading,false);
 await comeBack();
 assert.equal(asked.at(-1)[0],'Blocage levé ?');
 const id=calls.at(-1)[2];
 assert.deepEqual(calls.at(-1),['settings','home',id]);
 active=true;window.onOneUiReady(id);await comeBack();
 assert.equal(asked.length,2);
 assert.equal($('guideSuggest').textContent,'Mesurer');
});

test('no unlocking help without an Android restriction, nor for another editor',async()=>{
 for(const other of [false,true]){
  const {ctx,window,tap,listeners}=oneUiEditor('lock');
  let asked=0;const timers=[];
  ctx.setTimeout=(fn,ms)=>{if(ms<5000)timers.push(fn);return 1;};
  window.OneUi.restricted=()=>other;
  ctx.choose=async()=>{asked++;return null;};
  await tap();
  ctx.document.hidden=true;listeners.visibilitychange();
  if(other)ctx.guideDraft={};
  ctx.document.hidden=false;listeners.visibilitychange();
  for(const fn of timers)await fn();
  assert.equal(asked,0);
 }
});

test('missing Android callback, cancel and late callbacks leave the editor usable',async()=>{
 const {ctx,window,$,tap,calls}=oneUiEditor('home');
 await tap();
 ctx.expire();
 assert.equal(ctx.guideLoading,false);
 assert.match($('guideStatus').textContent,/Délai/);
 await tap();
 window.onOneUiReady(1);
 assert.equal($('guideSuggest').textContent,'Activation…');
 window.onOneUiReady(2);
 await tap();
 await tap();
 assert.deepEqual(calls.at(-1),['cancel',2]);
 assert.equal(ctx.guideLoading,false);
 window.onOneUiBounds(2,{width:1080,height:2340,boxes:[[40,600,800,860,true]]},'');
 assert.equal(ctx.guideHistory.current.length,0);
 assert.equal($('guideSuggest').textContent,'Mesurer');
});

test('a manual reading survives reopening, stays on its own screen and is undoable',async()=>{
 const saved={};
 const first=oneUiEditor('home',saved);
 await first.tap();
 first.window.onOneUiReady(1);
 await first.tap();
 first.window.onOneUiBounds(1,{width:1080,height:2340,measuredAt:1704200000000,boxes:[[40,600,800,860,false,true]]},'');
 assert.equal(saved.home.measuredAt,1704200000000);
 assert.equal(saved.home.regions.length,1);
 assert.equal(saved.home.boxes,undefined);
 const next=oneUiEditor('home',saved);
 next.ctx.guideHistory=G.history([{x:0,y:.1,w:.1,h:.2}]);
 await next.tap();
 assert.deepEqual(next.calls,[]);
 assert.match(next.$('guideStatus').textContent,/2024/);
 assert.equal(next.$('guideSuggest').textContent,'Actualiser');
 assert.equal(next.ctx.guideHistory.current[0].x,40/1080);
 assert.equal(G.undo(next.ctx.guideHistory).current[0].x,0);
 const lock=oneUiEditor('lock',saved);
 lock.ctx.askAction=async(title,message)=>{assert.match(message,/3 secondes/);return false;};
 await lock.tap();
 assert.deepEqual(lock.calls,[]);
 assert.equal(lock.ctx.guideHistory.current.length,0);
 assert.equal(saved.lock,undefined);
 next.ctx.choose=async()=>'forget';
 await next.tap();
 assert.equal(saved.home,undefined);
 assert.equal(next.ctx.guideHistory.current.length,1);
});

test('incompatible geometry or a failed refresh preserves both the last reading and the draft',async()=>{
 const home={width:1920,height:1080,regions:[{x:0,y:.3,w:.1,h:.3}],measuredAt:1704200000000};
 const cache={home};
 const editor=oneUiEditor('home',cache);
 editor.ctx.choose=async(title,message)=>{
  assert.match(message,/incompatible/);
  return 'fresh';
 };
 await editor.tap();
 assert.equal(editor.ctx.guideHistory.current.length,0);
 editor.window.onOneUiReady(1);
 await editor.tap();
 editor.window.onOneUiBounds(1,{width:1080,height:2340,boxes:[]},'');
 assert.equal(cache.home,home);
 assert.equal(editor.ctx.guideHistory.current.length,0);
 assert.ok(editor.calls.some(([op])=>op==='measure'));
});

test('only similar aligned grid cells shrink, with square pixel insets and no cumulative drift',()=>{
 const row=[0,.25,.5,.75].map(x=>({x,y:.16,w:.25,h:.1}));
 const widget={x:.05,y:.02,w:.9,h:.13};
 const regions=[...row,widget,{x:.18,y:.55,w:.065,h:.036}];
 const cells=G.iconGrid(regions,1080,2340);
 assert.deepEqual(cells,[0,1,2,3]);
 const next=G.insetIcons(regions,regions,cells,10,1080,2340);
 assert.ok(Math.abs((next[0].x+next[0].w/2)-.125)<1e-8);
 assert.ok(Math.abs(next[0].x*1080-(next[0].y-.16)*2340)<1e-8);
 assert.ok(next[0].x+next[0].w<next[1].x);
 assert.equal(widget,next[4]);
 assert.equal(regions[5],next[5]);
 assert.deepEqual(G.insetIcons(next,regions,cells,10,1080,2340),next);
 assert.deepEqual(G.insetIcons(next,regions,cells,0,1080,2340),regions);
 assert.deepEqual(G.iconGrid([widget,regions[5]],1080,2340),[]);
});

test('one slider gesture is one undo operation and protects individually adjusted rectangles',async()=>{
 const raw=[0,.25,.5,.75].map(x=>({x,y:.21,w:.25,h:.105}));
 const home={regions:raw,measuredAt:1712345678000,width:1080,height:2340};
 const {ctx,$,tap}=oneUiEditor('home',{home});
 await tap();
 const original=ctx.guideHistory.current;
 const edited=original.map((r,i)=>i===1?{...r,y:.54}:r);
 ctx.guideEdit(edited);
 const options=ctx.availableInsets(home);
 assert.deepEqual(Array.from(options.indexes),[0,2,3]);
 ctx.showInset(options);
 $('guideInsetRange').value='10';
 ctx.previewInset();
 const draft=ctx.guideHistory;
 assert.equal(draft.current[0].x,0);
 ctx.endInset(false);
 assert.equal(ctx.guideHistory,draft);
 ctx.showInset(ctx.availableInsets(home));
 $('guideInsetRange').value='15';ctx.previewInset();
 $('guideInsetRange').value='20';ctx.previewInset();
 ctx.endInset(true);
 assert.ok(ctx.guideHistory.current[0].x>0);
 assert.equal(ctx.guideHistory.current[1].y,.54);
 assert.deepEqual(G.undo(ctx.guideHistory).current,draft.current);
 assert.equal(ctx.availableInsets(home).pct,20);
 assert.equal(raw[0].x,0);
 const lock=oneUiEditor('lock',{lock:home});
 assert.equal(lock.ctx.availableInsets(home),null);
});

test('an already connected service skips Settings and takes a single explicitly confirmed reading',async()=>{
 const {window,tap,calls,ctx}=oneUiEditor('home');
 window.OneUi.connected=()=>true;
 ctx.askAction=async(title,content,label)=>{
  assert.match(content,/3 secondes/);
  assert.equal(label,'Mesurer');
  return true;
 };
 await tap();window.onOneUiReady(1);window.onOneUiReady(1);
 assert.deepEqual(calls,[['begin','home',1],['measure',1]]);
});

test('completing a session leaves accessibility under Android control and clears the pending read',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const folder=path.join(__dirname,'app/src/oneui/java');
 const file=fs.readdirSync(folder,{recursive:true}).find(n=>n.endsWith('GuideExperiment.java'));
 const java=fs.readFileSync(path.join(folder,file),'utf8');
 assert.doesNotMatch(java,/disableSelf\(|Settings\.Secure\.put/);
 assert.match(java,/removeCallbacks\(service\.read\)/);
 assert.match(java,/info.eventTypes = 0/);
 assert.match(java,/void onAccessibilityEvent\(AccessibilityEvent ignored\) \{\}/);
 assert.match(java,/android.settings.ACCESSIBILITY_DETAILS_SETTINGS/);
 assert.match(java,/Settings.ACTION_ACCESSIBILITY_SETTINGS/);
 assert.match(java,/"samsung".equalsIgnoreCase.+MANUFACTURER/);
 assert.match(java,/String installed = "accessibility_installed_services"/);
 assert.match(java,/arguments.putString\(key, installed\)/);
 assert.match(java,/settings.putExtra\(":settings:show_fragment_args", arguments\)/);
 assert.match(java,/Applications installées → Repères One UI/);
 assert.match(java,/activity.startActivity\(settings\)/);
});

// Four independent favourites after a sparse row and a regular launcher page.
test('home margins include two separated top cells and four differently spaced dock shortcuts',()=>{
 const width=1080,height=2340;
 const region=(x,y,w,h)=>G.rect({x:x/width,y:y/height},{x:(x+w)/width,y:(y+h)/height});
 const first=[region(0,175,216,267),region(864,175,216,267)];
 const grid=[0,1,2,3,4].map(i=>region(i*216,640,216,267));
 // Shortcuts have a smaller hit box and a different pitch from the launcher grid.
 const dock=[region(24,1984,141,163),region(330,2003,154,144),region(624,1991,148,160),region(919,1989,138,150)];
 const widget=region(25,1140,1000,375),longWidget=region(765,1100,212,694);
 const items=[...first,...grid,...dock,widget,longWidget];
 const indexes=G.iconGrid(items,width,height);
 assert.deepEqual(indexes,[0,1,2,3,4,5,6,7,8,9,10]);
 const adjusted=G.insetIcons(items,items,indexes,16,width,height);
 for(let i=0;i<11;i++){
  const before=items[i],after=adjusted[i];
  assert.ok(after.x>before.x&&after.y>before.y);
  assert.ok(Math.abs((after.x-before.x)*width-.16*Math.min(before.w*width,before.h*height))<1e-8);
 }
 assert.equal(adjusted[11],widget);
 assert.equal(adjusted[12],longWidget);
 assert.deepEqual(G.insetIcons(adjusted,items,indexes,0,width,height),items);
});

test('margins carry a former 16 percent grid across the two previously skipped rows without touching hand edits',()=>{
 const width=1080,height=2340;
 const cells=[.01,.26,.51,.76].map(x=>({x,y:.22,w:.225,h:.115}));
 const top=[.01,.51].map(x=>({x,y:.064,w:.225,h:.115}));
 const dock=[.03,.295,.58,.835].map(x=>({x,y:.84,w:.124,h:.060}));
 const raw=[...top,...cells,...dock];
 const home={regions:raw,measuredAt:1712345678000,width,height};
 const {ctx}=oneUiEditor('home',{home});
 const before=G.insetIcons(raw,raw,[2,3,4,5],16,width,height);
 const moved={...before[2],y:.31};
 before[2]=moved;
 ctx.guideEdit(before);
 // History normalizes fractional widths and heights when a manual edit is recorded.
 const prior=ctx.guideHistory.current;
 const options=ctx.availableInsets(home);
 assert.equal(options.pct,16);
 const after=G.insetIcons(ctx.guideHistory.current,options.original,options.indexes,options.pct,width,height);
 assert.ok(after[0].x>top[0].x&&after[1].y>top[1].y);
 assert.ok(after.slice(6).every((r,i)=>r.w<dock[i].w));
 assert.equal(after[2],prior[2]);
 assert.equal(after[2].y,.31);
 for(let i=3;i<6;i++)for(const key of ['x','y','w','h'])assert.ok(Math.abs(after[i][key]-prior[i][key])<1e-8);
});

test('a top pair can form a row without an existing middle row, singletons retain their size',()=>{
 const cells=[{x:.02,y:.11,w:.24,h:.16},{x:.26,y:.11,w:.24,h:.16}];
 assert.deepEqual(G.iconGrid(cells,1000,2300),[0,1]);
 assert.deepEqual(G.iconGrid(cells.slice(0,1),1000,2300),[]);
 assert.deepEqual(G.iconGrid([{x:.01,y:.07,w:.76,h:.12},...cells.slice(0,1)],1000,2300),[]);
});

test('the margins menu and its range use the same accessible name',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=f=>fs.readFileSync(path.join(__dirname,'app/src/main/assets',f),'utf8');
 const html=read('index.html'),js=read('app.js');
 assert.match(html,/aria-label="Marges des icônes"/);
 assert.match(html,/for="guideInsetRange">Marges des icônes/);
 assert.match(js,/\['inset','Marges des icônes'\]/);
 assert.equal((html.match(/Marges des icônes/g)||[]).length,2);
});

test('manual measurement uses a single Home action, never Back or a launcher activity',async()=>{
 const fs=require('node:fs'),path=require('node:path');
 const folder=path.join(__dirname,'app/src/oneui/java');
 const file=fs.readdirSync(folder,{recursive:true}).find(n=>n.endsWith('GuideExperiment.java'));
 const java=fs.readFileSync(path.join(folder,file),'utf8');
 const measure=java.slice(java.indexOf('@JavascriptInterface public void measure(int'),java.indexOf('@JavascriptInterface public void cancel(int'));
 assert.doesNotMatch(measure,/startActivity|moveTaskToBack|GLOBAL_ACTION_BACK|\bfinishAffinity\(/);
 assert.match(measure,/if \(request\.measuring\) return;[\s\S]*request\.measuring = true;[\s\S]*if \(!request\.lock\)/);
 assert.equal(measure.match(/performGlobalAction\(GLOBAL_ACTION_HOME\)/g)?.length,1);
 assert.match(java,/if \(window != readyWindow \|\| readyAt == 0\)/);
 assert.match(java,/request == null \|\| !request.measuring/);
 assert.equal(java.match(/JSONObject result = measure\(request\.lock\)/g)?.length,1);
 for(const screen of ['home','lock']){
  for(const active of [false,true]){
   const {ctx,window,tap,calls}=oneUiEditor(screen);
   const prompts=[];
   window.OneUi.connected=()=>active;
   ctx.askAction=async(title,message)=>{prompts.push(message);return true;};
   await tap();window.onOneUiReady(1);if(!active)await tap();
   if(screen==='home'){
    assert.match(prompts.at(-1),/commande Accueil/);
    assert.match(prompts.at(-1),/geste Accueil/);
   }else{
    assert.doesNotMatch(prompts.at(-1),/commande Accueil/);
    assert.match(prompts.at(-1),/Verrouillez/);
   }
   assert.deepEqual(calls.at(-1),['measure',1]);
  }
 }
});

test('refusing the measurement stops before any navigation to the launcher',async()=>{
 const {window,ctx,tap,calls}=oneUiEditor('home');
 await tap();window.onOneUiReady(1);
 ctx.askAction=async()=>false;
 await tap();
 assert.equal(ctx.guideLoading,false);
 assert.equal(calls.some(([kind])=>kind==='measure'),false);
 assert.deepEqual(calls.at(-1),['cancel',1]);
});

test('manual readings explain which page to show from a cached and an empty editor',async()=>{
 for(const screen of ['home','lock']){
  for(const known of [false,true]){
   const entry={regions:[{x:.08,y:.08,w:.21,h:.12}],width:1080,height:2340,measuredAt:1712345600000};
   const {ctx,window,tap,calls}=oneUiEditor(screen,known?{[screen]:entry}:{});
   const dialogs=[];
   window.OneUi.connected=()=>true;
   ctx.askAction=async(title,message)=>{dialogs.push(message);return true;};
   ctx.choose=async(title,message)=>{dialogs.push(message);return 'fresh';};
   if(known)await tap();
   await tap();
   assert.match(dialogs[0],/3 secondes/);
   assert.match(dialogs[0],/applications récentes/);
   if(screen==='home'){
    assert.match(dialogs[0],/commande Accueil/);
    assert.doesNotMatch(dialogs[0],/page d’accueil va s’ouvrir|[Aa]ppuyez sur Retour/);
   }else{
    assert.match(dialogs[0],/Verrouillez/);
    assert.doesNotMatch(dialogs[0],/commande Accueil/);
   }
   window.onOneUiReady(1);
   await tap();
   window.onOneUiReady(1);
   assert.equal(calls.filter(([op])=>op==='measure').length,1);
   assert.deepEqual(calls.at(-1),['cancel',1]);
  }
 }
});

test('a capture is saved on choice for its own screen, named, and undo brings back the one it replaced',()=>{
 const js=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
 const part=(from,to)=>{const i=js.indexOf(from),j=js.indexOf(to,i+1);assert.ok(i>=0&&j>i,from);return js.slice(i,j);};
 const files={home:'old-home',lock:'old-lock'},kept={},tokens={};let serial=0,picked=0;
 const Native={
  keepGuideReference:s=>{if(!files[s])return '';const id='v'+ ++serial;kept[id]=files[s];return id;},
  restoreGuideReference:(s,id)=>{if(id==='')delete files[s];else if(kept[id])files[s]=kept[id];else return false;return true;},
  saveGuideReference:(s,token)=>{files[s]=tokens[token];return true;},
  hasSavedGuideReference:s=>!!files[s],clearGuideReference(){}
 };
 class Image{constructor(){this.naturalWidth=1080;this.naturalHeight=2340;}set src(v){this.url=v;this.onload();}}
 const ctx={window:{},Native,Image,G,sw:1080,sh:2340,draft:{dest:{screen:'lock'}},guideDraft:{},guideFirstReference:'',
  guideHistory:G.history([{x:.1,y:.1,w:.2,h:.2}]),guideSelected:-1,guideSelectionId:null,guideEpoch:0,guideRequest:0,guideSuggestRequest:0,
  guideLoading:false,guideDrag:null,guideReference:null,drawGuideTrace(){},said:[],screenWord:{home:'d’accueil',lock:'de verrouillage'}};
 ctx.guideControls=ctx.guideToast=m=>{if(m)ctx.said.push(m);};
 const run=require('node:vm').createContext(ctx);
 require('node:vm').runInContext(part('function guideTravel(','function openGuides(')+part('function loadSavedGuideReference(','// Detection only')+part('window.onGuideReference=','window.onGuideReferenceError='),run);
 const pick=image=>{const token='t'+ ++picked;tokens[token]=image;ctx.guideLoading=true;ctx.guideRequest=++ctx.guideEpoch;ctx.window.onGuideReference(JSON.stringify({request:ctx.guideRequest,token}));};
 pick('first');
 assert.deepEqual(files,{home:'old-home',lock:'first'});
 assert.equal(ctx.said.at(-1),'Capture enregistrée pour l’écran de verrouillage.');
 pick('second');ctx.guideTravel('undo');assert.equal(files.lock,'first');
 ctx.guideTravel('undo');assert.equal(files.lock,'old-lock');
 assert.match(ctx.said.at(-1),/^Capture rétablie/);
 ctx.guideTravel('redo');ctx.guideTravel('redo');assert.equal(files.lock,'second');
 // Rectangles keep their own steps and never move the capture.
 ctx.guideHistory=G.change(ctx.guideHistory,[]);ctx.guideTravel('undo');
 assert.equal(files.lock,'second');assert.equal(ctx.guideHistory.current.length,1);
 assert.equal(files.home,'old-home');
 // First capture of a screen: undo removes it.
 delete files.home;ctx.draft.dest.screen='home';ctx.guideFirstReference='';ctx.guideHistory=G.history();
 pick('new');assert.equal(files.home,'new');ctx.guideTravel('undo');
 assert.equal(files.home,undefined);assert.equal(ctx.guideReference,null);
 // A version purged by Android leaves the current capture in place.
 pick('kept');for(const id in kept)delete kept[id];ctx.guideFirstReference='gone';ctx.guideTravel('undo');
 assert.equal(files.home,'kept');assert.equal(ctx.said.at(-1),'Capture précédente introuvable.');
});
