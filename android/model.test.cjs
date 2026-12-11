const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const a={id:'11111111-1111-1111-1111-111111111111',x:.1,y:-.2,z:1.5};
const b={id:'22222222-2222-2222-2222-222222222222',x:0,y:0,z:1};
const advent='season:ADVENT', wed='day:advent_2_wednesday', holy='period:HOLY_WEEK';
test('migrates V0.1 and splits both, explicit screen wins',()=>{let s=M.migrate({'home|season:ADVENT':a,'both|season:ADVENT':b});assert.deepEqual(s.associations['home|season:ADVENT'],a);assert.deepEqual(s.associations['lock|season:ADVENT'],b);s=M.migrate({'both|season:ADVENT':b,'home|season:ADVENT':a});assert.deepEqual(s.associations['home|season:ADVENT'],a);});
test('persistence round trip with distinct choices',()=>{let s=M.migrate({});s=M.put(s,'home',advent,a);s=M.put(s,'home',wed,b);s=M.put(s,'lock',wed,a);s.ui={mode:'direct',direct:'day:advent_2_wednesday',slot:wed};assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(s))),s);});
test('draft does not mutate saved record',()=>{let s=M.put(M.migrate({}),'home',advent,a);const draft={...s.associations['home|season:ADVENT']};draft.x=5;assert.equal(s.associations['home|season:ADVENT'].x,.1);});
test('day > period > season; targets independent',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.put(s,'home',holy,b);assert.equal(M.find(s,'home',[wed,holy,advent]).slot,holy);assert.equal(M.find(s,'lock',[wed,holy,advent]),null);s=M.put(s,'home',wed,a);assert.equal(M.find(s,'home',[wed,holy,advent]).slot,wed);});
test('remove falls back without deleting parent or other screen',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.put(s,'home',wed,b);s=M.put(s,'lock',wed,b);s=M.remove(s,'home',wed);assert.equal(M.find(s,'home',[wed,advent]).slot,advent);assert.equal(M.find(s,'lock',[wed,advent]).slot,wed);});
test('empty means personal; editing a season excludes more specific day',()=>{assert.equal(M.find(M.migrate({}),'home',[advent]),null);assert.deepEqual(M.orderedSlots([wed,advent],advent),[advent]);});
test('rejects invalid key and corrupt stored record',()=>{assert.throws(()=>M.put(M.migrate({}),'home','bad',a));assert.deepEqual(M.migrate({'home|season:ADVENT':{id:'bad'}}).associations,{});});
test('search finds all fragments, perfect matches first, empty explicit',()=>{const items=[{name:'Nativité du Seigneur',id:'a'},{name:'Nativité de saint Jean Baptiste',id:'b'},{name:'Saint Jean',id:'c'}];assert.deepEqual(M.search(items,'Nativ jean').map(a=>a.entry.id),['b']);assert.deepEqual(M.search(items,'saint jean').map(a=>a.entry.id),['b','c']);assert.equal(M.search(items,'inexistant').length,0);});

test('V0.2 migration defaults to both enabled and remembers independent toggles',()=>{let s=M.migrate({version:2,associations:{'home|season:ADVENT':a},ui:{mode:'real'}});assert.equal(M.enabled(s,'home'),true);assert.equal(M.enabled(s,'lock'),true);s=M.usage(s,'lock',false);assert.equal(M.enabled(M.migrate(JSON.parse(JSON.stringify(s))),'lock'),false);assert.equal(M.enabled(s,'home'),true);assert.deepEqual(s.associations['home|season:ADVENT'],a);});
test('disabled and missing association both select personal without changing global switch',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.usage(s,'home',false);assert.equal(M.plan(s,[wed,advent]).home.rule,'personal');assert.equal(M.plan(s,[wed,advent]).lock.rule,'personal');s=M.usage(s,'home',true);assert.equal(M.plan(s,[wed,advent]).home.record.id,a.id);assert.equal(M.plan(s,[holy]).home.rule,'personal');assert.equal(M.enabled(s,'home'),true);});
test('same inherited rule across days; new crop changes rule',()=>{let s=M.put(M.migrate({}),'home',advent,a);assert.equal(M.plan(s,[wed,advent]).home.rule,M.plan(s,['day:another',advent]).home.rule);const old=M.plan(s,[advent]).home.rule;s=M.put(s,'home',advent,{...a,x:2});assert.notEqual(M.plan(s,[advent]).home.rule,old);});
test('recenter leaves zoom untouched, fill centers and sets z=1',()=>{assert.deepEqual(M.framing(a,'recenter',100,200,300,100),{...a,x:0,y:0});assert.deepEqual(M.framing(a,'fill',100,200,300,100),{...a,x:0,y:0,z:1});});
test('fit portrait and landscape with whole image visible',()=>{for(const [w,h] of [[100,200],[300,100],[10,1000],[1000,10]]){const r=M.framing(a,'fit',100,200,w,h),scale=Math.max(100/w,200/h)*r.z;assert.ok(w*scale<=100+1e-8);assert.ok(h*scale<=200+1e-8);assert.ok(Math.abs(w*scale-100)<1e-8||Math.abs(h*scale-200)<1e-8);assert.ok(M.valid(r));}});
test('rank badge and local provenance',()=>{assert.equal(M.decoration({rank:'SOLEMNITY',colors:['WHITE']}).letter,'S');assert.equal(M.decoration({rank:'SUNDAY',colors:['ROSE']}).letter,'D');assert.equal(M.decoration({rank:'OPTIONAL_MEMORIAL',colors:['RED']}).letter,'m');assert.equal(M.provenance({sourceCalendar:'france__paris'}),'Paris');assert.equal(M.provenance({sourceCalendar:'france'}),'France');assert.equal(M.provenance({sourceCalendar:'general_roman'}),'');});

test('Easter octave weekdays and commemoration use actual Romcal precedence IDs',()=>{assert.equal(M.decoration({id:'monday_of_easter_octave',precedence:'WEEKDAY_OF_EASTER_OCTAVE_2',rank:'SOLEMNITY',colors:['WHITE']}).letter,'f');assert.equal(M.decoration({id:'all_souls',precedence:'COMMEMORATION_OF_ALL_THE_FAITHFUL_DEPARTED_3',rank:'FEAST',colors:['PURPLE']}).letter,'C');});

test('search ranks visible fragments before metadata-only matches and explains invisible fragments',()=>{
 const items=[
  {name:'Bienheureuse Rosalie Rendu',id:'rosalie_jeanne_marie_rendu_virgin'},
  {name:'Jeanne, la sainte vierge',id:'a'},
  {name:'Sainte Jeanne',id:'b'},
 ];
 assert.deepEqual(M.search(items,'sainte jeanne').map(hit=>hit.entry.id),['b','a']);
 assert.deepEqual(M.search(items,'JÉANNE').map(hit=>hit.idFragments),[[],[],['jeanne']]);
 assert.deepEqual(M.search(items,'rosalie   JEANNE')[0].idFragments,['jeanne']);
 assert.deepEqual(M.search(items,'rosalie rendu')[0].idFragments,[]);
 assert.deepEqual(M.search(items,'  ').map(hit=>hit.entry),items);
});
