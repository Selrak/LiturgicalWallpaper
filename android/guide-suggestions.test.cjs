const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('./app/src/main/assets/guide-suggestions.js');
const G=require('./app/src/main/assets/guide-model.js');
const solid=[102,120,143],white=[242,239,237];
function sample(background=solid){
 const width=360,height=780,data=new Uint8ClampedArray(width*height*4);
 const box=(x,y,w,h,rgb=white)=>{
  for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)data.set([...rgb,255],4*(r*width+c));
 };
 box(0,0,width,height,background);
 return {width,height,data,box};
}
const covers=(r,x,y)=>x/360>=r.x&&x/360<=r.x+r.w&&y/780>=r.y&&y/780<=r.y+r.h;
test('home finds aligned icons and labels, leaves a gap empty and retains separate widgets',()=>{
 const s=sample();
 for(const x of [24,108,276]){
  s.box(x,400,46,46,[201,41,46]);
  s.box(x+8,416,30,12);
  for(let i=0;i<6;i++)s.box(x+6+6*i,453,4,8);
 }
 s.box(16,123,320,124,[30,60,205]);
 const r=S.suggest(s,'home');
 assert.equal(r.length,4);
 for(const x of [24,108,276])assert.ok(r.some(b=>covers(b,x+20,415)&&covers(b,x+22,459)));
 assert.ok(r.some(b=>covers(b,190,192)));
 assert.ok(!r.some(b=>covers(b,211,415)));
 assert.deepEqual(S.suggest(s,'home'),r);
 assert.deepEqual(G.profile({regions:r}).regions.length,4);
});
test('lock groups clock and date and requires evidence on both corners',()=>{
 const s=sample();
 for(const x of [88,128,184,224])s.box(x,134,31,76);
 for(let i=0;i<10;i++)s.box(128+10*i,228,7,13);
 s.box(16,690,44,44);
 const a=S.suggest(s,'lock');
 assert.equal(a.length,2);
 assert.ok(a.some(r=>covers(r,93,152)&&covers(r,237,192)));
 assert.ok(a.some(r=>covers(r,148,235)));
 assert.ok(!a.some(r=>covers(r,23,706)));
 s.box(296,690,44,44);
 const b=S.suggest(s,'lock');
 assert.equal(b.length,4);
 assert.ok(b.some(r=>covers(r,312,715)));
 assert.ok(b.some(r=>covers(r,23,706)));
 assert.ok(!S.suggest(s,'home').some(r=>covers(r,212,174)));
});
test('dark lock clock can be displaced and stacked over two lines',()=>{
 const s=sample([246,246,246]);
 for(const x of [48,109])for(const y of [236,336])s.box(x,y,48,88,[26,27,29]);
 const r=S.suggest(s,'lock');
 assert.equal(r.length,2);assert.ok(r.some(b=>covers(b,51,261)));assert.ok(r.some(b=>covers(b,148,404)));
});
test('uniform screens, isolated ornaments, background noise and unknown destinations yield no fabricated grid',()=>{
 const s=sample();
 assert.deepEqual(S.suggest(s,'lock'),[]);assert.deepEqual(S.suggest(s,'home'),[]);
 s.box(73,315,51,48);s.box(219,542,42,42);
 assert.deepEqual(S.suggest(s,'home'),[]);
 assert.deepEqual(S.suggest(s,'lock'),[]);
 assert.deepEqual(S.suggest(s,'both'),[]);
 for(let i=0;i<s.data.length;i+=4){
  const n=110+(i%13);
  s.data[i]=n;s.data[i+1]=n;s.data[i+2]=n;
 }
 assert.deepEqual(S.suggest(s,'home'),[]);assert.deepEqual(S.suggest(s,'lock'),[]);
});
test('the merge does not displace a manual guide, duplicate a suggestion or exceed available space',()=>{
 const before={x:.2,y:.12,w:.25,h:.113},other={x:.5,y:.74,w:.15,h:.13};
 const regions=[{...before,x:.202},other,{...other}];
 const history=G.history([before]);
 const batch=S.additions(history.current,regions,G.MAX);
 assert.deepEqual(batch,[other]);
 assert.deepEqual(S.additions(history.current,regions,1),[]);
 const changed=G.change(history,[...history.current,...batch]);
 assert.equal(changed.ids[0],history.ids[0]);assert.equal(changed.past.length,1);
 assert.deepEqual(S.additions(changed.current,regions,G.MAX),[]);
 assert.deepEqual(G.undo(changed).current,history.current);
 assert.deepEqual(G.redo(G.undo(changed)).current,changed.current);
});
test('the eighth tool preserves prior custom slots and can move independently',()=>{
 const before=G.toolLayout({guideRedo:3,guideUndo:5});
 assert.equal(before.guideUndo,5);assert.equal(before.guideRedo,3);
 assert.notEqual(before.guideSuggest,3);
 assert.equal(new Set(Object.values(before)).size,8);
 const next=G.snapTool(before,'guideSuggest',15);
 assert.equal(next.guideSuggest,15);
 assert.deepEqual(G.toolLayout(next),next);
});
test('guide icon uses fine spaced dashes, without changing actual on-canvas handles',()=>{
 const html=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/index.html','utf8');
 const icon=html.split('data-menu="menuGuides"')[1].split('</svg>')[0];
 assert.match(icon,/stroke-width=".76" stroke-dasharray="1 1.5"/);
 assert.equal((icon.match(/<rect /g)||[]).length,3);
 assert.match(html,/id="guideSuggest".*Détecter/);
 assert.ok(html.indexOf('guide-suggestions.js')<html.indexOf('src="app.js"'));
});
