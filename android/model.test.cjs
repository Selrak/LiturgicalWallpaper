const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./app/src/main/assets/model.js');
const a={id:'11111111-1111-1111-1111-111111111111',x:.1,y:-.2,z:1.5};
const b={id:'22222222-2222-2222-2222-222222222222',x:0,y:0,z:1};
const advent='season:ADVENT', wed='day:advent_2_wednesday', holy='period:HOLY_WEEK';
test('notification settings report Do Not Disturb without assuming a card is visible',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const start=src.indexOf('function showNotificationStatus()');
 const end=src.indexOf('function syncNotification(',start);
 const elements=new Map();
 let config={enabled:true,allowed:true,channelEnabled:true};
 const show=require('node:vm').runInNewContext(src.slice(start,end)+';showNotificationStatus',{
  Native:{notificationStatus:()=>JSON.stringify(config)},notificationConfig:{},notificationPayload:()=>null,selected:null,
  $:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);}
 });
 show();
 const dnd=elements.get('notificationDndStatus');
 assert.equal(dnd.hidden,true);
 config={...config,dndActive:true};show();
 assert.equal(dnd.hidden,false);
 assert.match(dnd.textContent,/Si la carte est masquée/);
 config={...config,dndChannelAllowed:true};show();
 assert.match(dnd.textContent,/canal actuel est autorisé en mode Priorité/);
 config={...config,enabled:false};show();
 assert.equal(dnd.hidden,true);
 assert.equal(dnd.textContent,'');
});
test('notification preview shows the disc or the changing app icon, never both',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const start=src.indexOf('function showNotificationStatus()'),end=src.indexOf('function syncNotification(',start);
 const preview=(bg,letter,config)=>{
  const elements=new Map();
  require('node:vm').runInNewContext(src.slice(start,end)+';showNotificationStatus()',{
   Native:{notificationStatus:()=>JSON.stringify({enabled:true,allowed:true,channelEnabled:true,...config})},
   notificationConfig:{},notificationPayload:()=>({title:'T',rank:'R',letter,bg,fg:'#fff'}),selected:{},
   $:id=>{if(!elements.has(id))elements.set(id,{style:{}});return elements.get(id);}
  });
  const d=elements.get('notificationDiscPreview'),i=elements.get('notificationIcon');
  return {mode:elements.get('notificationIconMode').value,disc:d.hidden?null:[d.style.backgroundColor,d.textContent],icon:i.hidden?null:[i.style.backgroundColor,i.textContent]};
 };
 assert.deepEqual(preview('#171717','',{emptyCross:true}),{mode:'disc',disc:['#171717','✝'],icon:null});
 assert.deepEqual(preview('#f5f5f5','S',{iconMode:'disc'}),{mode:'disc',disc:['#f5f5f5','S'],icon:null});
 assert.deepEqual(preview('#724095','f',{iconMode:'dynamic'}),{mode:'dynamic',disc:null,icon:['#724095','f']});
 assert.deepEqual(preview('#171717','',{iconMode:'dynamic'}),{mode:'dynamic',disc:null,icon:['#171717','']});
 for(const old of ['native','adaptive','band'])assert.equal(preview('#724095','f',{iconMode:old}).mode,'disc');
});
test('every palette color and mark has a launcher alias and an adaptive icon',()=>{
 const fs=require('node:fs'),path=require('node:path'),res=path.join(__dirname,'app/src/main/res');
 const manifest=fs.readFileSync(path.join(__dirname,'app/src/main/AndroidManifest.xml'),'utf8');
 const colors=['white','red','green','purple','rose','black','gold','neutral'],marks=['solemnity','feast','feria','memorial','optional','sunday','cross','empty'];
 for(const c of colors)for(const m of marks){
  assert.match(manifest,new RegExp(`android:name="\\.Icon_${c}_${m}" android:targetActivity="\\.AppActivity" android:icon="@mipmap/lit_${c}_${m}"[^>]*android:enabled="false"`));
  const icon=fs.readFileSync(path.join(res,`mipmap-anydpi-v26/lit_${c}_${m}.xml`),'utf8');
  // Every foreground is a sized vector: a size-less adaptive icon becomes a black square on One UI.
  const fg=icon.match(/<foreground android:drawable="@drawable\/(\w+)"/);assert.ok(fg,`${c}_${m}`);
  assert.match(fs.readFileSync(path.join(res,`drawable/${fg[1]}.xml`),'utf8'),/android:width="108dp" android:height="108dp"/);
 }
 assert.equal((manifest.match(/category android:name="android.intent.category.LAUNCHER"/g)||[]).length,65);
 assert.match(manifest,/<activity-alias android:name="\.MainActivity" android:targetActivity="\.AppActivity" android:exported="true">/);
 const palette=Object.fromEntries([...fs.readFileSync(path.join(res,'values/launcher_icons.xml'),'utf8').matchAll(/name="lit_(\w+)">(#\w+)/g)].map(m=>[m[1],m[2].toLowerCase()]));
 const model={white:'#f5f5f5',red:'#a82b32',green:'#287543',purple:'#724095',rose:'#df9aae',black:'#171717',gold:'#e4be60',neutral:'#59616d'};
 assert.deepEqual(palette,model);
 for(const [name,[bg]] of Object.entries({WHITE:['#f5f5f5'],RED:['#a82b32'],GREEN:['#287543'],PURPLE:['#724095'],ROSE:['#df9aae'],BLACK:['#171717'],GOLD:['#e4be60']}))assert.ok(Object.values(model).includes(bg),name);
});
test('icon restart only from an idle screen, reopening the visible one',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const start=src.indexOf('window.iconRestartScreen='),end=src.indexOf('window.refreshReal=',start);
 const screen=(vars,open={})=>{const w={};require('node:vm').runInNewContext(src.slice(start,end),{window:w,ready:true,draft:null,pending:null,busy:false,storageBusy:false,menu:null,picker:null,guideDraft:null,calendarOpen:()=>false,...vars,
  $:id=>({hidden:!open[id]})});return w.iconRestartScreen();};
 assert.equal(screen({}),'main');
 assert.equal(screen({},{notificationScreen:true}),'notification');
 assert.equal(screen({},{preferencesDialog:true}),'preferences');
 assert.equal(screen({},{storageScreen:true}),'');
 for(const v of [{ready:false},{draft:{}},{pending:{}},{busy:true},{storageBusy:true},{menu:{}},{picker:{}},{guideDraft:{}},{calendarOpen:()=>true}])assert.equal(screen(v,{notificationScreen:true}),'');
});
const only=(s,screen,slot)=>{const x=s.associations[screen+'|'+slot];assert.equal(x.photos.length,1);const {pid,...r}=x.photos[0];return r;};
test('migrates V0.1 and splits both, explicit screen wins',()=>{let s=M.migrate({'home|season:ADVENT':a,'both|season:ADVENT':b});assert.deepEqual(only(s,'home','season:ADVENT'),{...a,crop:M.fullCrop(),fillColor:"#000000"});assert.deepEqual(only(s,'lock','season:ADVENT'),{...b,crop:M.fullCrop(),fillColor:"#000000"});s=M.migrate({'both|season:ADVENT':b,'home|season:ADVENT':a});assert.deepEqual(only(s,'home','season:ADVENT'),{...a,crop:M.fullCrop(),fillColor:"#000000"});});
test('persistence round trip with distinct choices',()=>{let s=M.migrate({});s=M.put(s,'home',advent,a);s=M.put(s,'home',wed,b);s=M.put(s,'lock',wed,a);s.ui={mode:'direct',direct:'day:advent_2_wednesday',slot:wed};assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(s))),s);});
test('draft does not mutate saved record',()=>{let s=M.put(M.migrate({}),'home',advent,a);const draft={...M.find(s,'home',[advent]).record};draft.x=5;assert.equal(only(s,'home',advent).x,.1);});
test('day > period > season; targets independent',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.put(s,'home',holy,b);assert.equal(M.find(s,'home',[wed,holy,advent]).slot,holy);assert.equal(M.find(s,'lock',[wed,holy,advent]),null);s=M.put(s,'home',wed,a);assert.equal(M.find(s,'home',[wed,holy,advent]).slot,wed);});
test('remove falls back without deleting parent or other screen',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.put(s,'home',wed,b);s=M.put(s,'lock',wed,b);s=M.remove(s,'home',wed);assert.equal(M.find(s,'home',[wed,advent]).slot,advent);assert.equal(M.find(s,'lock',[wed,advent]).slot,wed);});
test('empty means personal; editing a season excludes more specific day',()=>{assert.equal(M.find(M.migrate({}),'home',[advent]),null);assert.deepEqual(M.orderedSlots([wed,advent],advent),[advent]);});
test('rejects invalid key and corrupt stored record',()=>{assert.throws(()=>M.put(M.migrate({}),'home','bad',a));assert.deepEqual(M.migrate({'home|season:ADVENT':{id:'bad'}}).associations,{});});
test('search finds all fragments, perfect matches first, empty explicit',()=>{const items=[{name:'Nativité du Seigneur',id:'a'},{name:'Nativité de saint Jean Baptiste',id:'b'},{name:'Saint Jean',id:'c'}];assert.deepEqual(M.search(items,'Nativ jean').map(a=>a.entry.id),['b']);assert.deepEqual(M.search(items,'saint jean').map(a=>a.entry.id),['b','c']);assert.equal(M.search(items,'inexistant').length,0);});

test('V0.2 migration defaults to both enabled and remembers independent toggles',()=>{let s=M.migrate({version:2,associations:{'home|season:ADVENT':a},ui:{mode:'real'}});assert.equal(M.enabled(s,'home'),true);assert.equal(M.enabled(s,'lock'),true);s=M.usage(s,'lock',false);assert.equal(M.enabled(M.migrate(JSON.parse(JSON.stringify(s))),'lock'),false);assert.equal(M.enabled(s,'home'),true);assert.deepEqual(only(s,'home','season:ADVENT'),{...a,crop:M.fullCrop(),fillColor:"#000000"});});
test('disabled and missing association both select personal without changing global switch',()=>{let s=M.put(M.migrate({}),'home',advent,a);s=M.usage(s,'home',false);assert.equal(M.plan(s,[wed,advent]).home.rule,'personal');assert.equal(M.plan(s,[wed,advent]).lock.rule,'pip:v1');s=M.usage(s,'home',true);assert.equal(M.plan(s,[wed,advent]).home.record.id,a.id);assert.equal(M.plan(s,[holy]).home.rule,'pip:v1');assert.equal(M.enabled(s,'home'),true);});
test('same inherited rule across days; new crop changes rule',()=>{let s=M.put(M.migrate({}),'home',advent,a);assert.equal(M.plan(s,[wed,advent]).home.rule,M.plan(s,['day:another',advent]).home.rule);const old=M.plan(s,[advent]).home.rule;s=M.put(s,'home',advent,{...a,x:2});assert.notEqual(M.plan(s,[advent]).home.rule,old);});
test('recenter leaves zoom untouched, fill centers and sets z=1',()=>{assert.deepEqual(M.framing(a,'recenter',100,200,300,100),{...a,x:0,y:0});assert.deepEqual(M.framing(a,'fill',100,200,300,100),{...a,x:0,y:0,z:1});});
test('fit portrait and landscape with whole image visible',()=>{for(const [w,h] of [[100,200],[300,100],[10,1000],[1000,10]]){const r=M.framing(a,'fit',100,200,w,h),scale=Math.max(100/w,200/h)*r.z;assert.ok(w*scale<=100+1e-8);assert.ok(h*scale<=200+1e-8);assert.ok(Math.abs(w*scale-100)<1e-8||Math.abs(h*scale-200)<1e-8);assert.ok(M.valid(r));}});
test('rank badge and local provenance',()=>{assert.equal(M.decoration({rank:'SOLEMNITY',colors:['WHITE']}).letter,'S');assert.equal(M.decoration({rank:'SUNDAY',colors:['ROSE']}).letter,'D');assert.equal(M.decoration({rank:'OPTIONAL_MEMORIAL',colors:['RED']}).letter,'m');assert.equal(M.provenance({sourceCalendar:'france__paris'}),'Paris');assert.equal(M.provenance({sourceCalendar:'france'}),'France');assert.equal(M.provenance({sourceCalendar:'general_roman'}),'');});

test('Easter octave weekdays and commemoration use actual Romcal precedence IDs',()=>{assert.equal(M.decoration({id:'monday_of_easter_octave',precedence:'WEEKDAY_OF_EASTER_OCTAVE_2',rank:'SOLEMNITY',colors:['WHITE']}).letter,'S');const d={id:'all_souls',precedence:'COMMEMORATION_OF_ALL_THE_FAITHFUL_DEPARTED_3',rank:'FEAST',colors:['PURPLE','BLACK']};assert.equal(M.decoration(d).letter,'');assert.equal(M.decoration(d).emptyDisc,true);assert.equal(M.decoration(d).bg,'#171717');assert.equal(M.colorFor(d),'BLACK');});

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

test('missing PIP default, independent screens, preference and inheritance',()=>{let s=M.put(M.migrate({}),'home',advent,a);assert.equal(M.plan(s,[wed,advent]).home.record.id,a.id);assert.deepEqual(M.plan(s,[wed,advent]).lock,{record:{pip:true},rule:'pip:v1'});s=M.usage(s,'lock',false);assert.equal(M.plan(s,[wed,advent]).lock.rule,'personal');s=M.preference(s,'missing',false);assert.equal(M.plan(s,[wed]).home.rule,'personal');assert.equal(M.plan(s,[wed,advent]).home.record.id,a.id);assert.equal(M.plan(s,[]).home.rule,'personal');});
test('independent category preferences filter fallback without deleting associations',()=>{const tr='period:CHRISTMAS_TO_PRESENTATION_OF_THE_LORD',sub='period:DAYS_FROM_EPIPHANY',official='period:CHRISTMAS_OCTAVE',season='season:CHRISTMAS_TIME';let s=M.put(M.put(M.migrate({}),'home',tr,a),'home',sub,b);assert.equal(M.category(tr),'traditional');assert.equal(M.category(sub),'subdivisions');assert.equal(M.category(official),null);assert.deepEqual(M.eligible(s,[sub,tr,official,season]),[sub,tr,official,season]);s=M.preference(s,'subdivisions',false);assert.deepEqual(M.eligible(s,[sub,tr,official,season]),[tr,official,season]);assert.equal(M.plan(s,[sub,tr,season]).home.record.id,a.id);s=M.preference(s,'traditional',false);assert.equal(M.plan(s,[sub,tr,season]).home.rule,'pip:v1');assert.equal(Object.keys(s.associations).length,2);s=M.preference(s,'subdivisions',true);assert.equal(M.plan(s,[sub,tr,season]).home.record.id,b.id);});
test('theme choice belongs to the actual day, not the simulated selection',()=>{const primary={id:'primary',colors:['PURPLE']},optional={id:'guadalupe',colors:['WHITE']};const date='2026-12-12';assert.equal(M.realCelebration([primary,optional],{date,id:'guadalupe'},date),optional);assert.equal(M.realCelebration([primary,optional],{date:'2026-12-11',id:'guadalupe'},date),primary);assert.equal(M.realCelebration([primary],{date,id:'guadalupe'},date),primary);});
test('single context selection falls back only to primary if inadmissible',()=>{const entries=[{key:wed},{key:advent}];assert.equal(M.contextChoice(entries,advent),entries[1]);assert.equal(M.contextChoice(entries,'period:missing'),entries[0]);});

test('today selection uses any eligible entry, including a period, and ignores simulation',()=>{
 const date='2026-12-12',feria={key:'day:feria',id:'feria',colors:['PURPLE']},guadalupe={key:'day:guadalupe',id:'guadalupe',colors:['WHITE']},adventEntry={key:advent,id:'ADVENT',kind:'season',colors:['PURPLE']};
 const entries=[feria,guadalupe,adventEntry];const ui={mode:'direct',direct:'day:nativity_of_the_lord',dateChoice:{date,key:'day:guadalupe'},realChoice:{date,key:advent},realCelebration:{date,id:'guadalupe'}};
 assert.equal(M.todayChoice(entries,ui,date),adventEntry);
 assert.equal(M.todayChoice(entries,{...ui,realChoice:{date,key:'day:guadalupe'}},date),guadalupe);
 assert.equal(M.todayChoice(entries,ui,'2026-12-13'),feria);
 assert.equal(M.todayChoice([feria,guadalupe],ui,date),feria);
 assert.equal(M.todayChoice(entries,{realCelebration:{date,id:'guadalupe'}},date),guadalupe);
 assert.equal(M.todayChoice(entries,{realChoice:{date,key:'period:missing'},realCelebration:{date,id:'guadalupe'}},date),feria);
});
test('gold preference defaults to true, exactly the approved precedence and Easter, preserves original colors',()=>{
 const s=M.migrate({}),off=M.preference(s,'gold',false),white={id:'nativity_of_the_lord',precedence:'PROPER_OF_TIME_SOLEMNITY_2',rank:'SOLEMNITY',colors:['WHITE']},red={id:'pentecost_sunday',precedence:'PROPER_OF_TIME_SOLEMNITY_2',colors:['RED']};
 assert.equal(M.colorFor(white,s),'GOLD');assert.equal(M.colorFor(red,s),'GOLD');assert.equal(M.colorFor(white,off),'WHITE');assert.equal(M.colorFor(red,off),'RED');assert.deepEqual(white.colors,['WHITE']);
 assert.equal(M.colorFor({id:'easter_sunday',precedence:'TRIDUUM_1',colors:['WHITE']},s),'GOLD');
 for(const d of [{id:'good_friday',precedence:'TRIDUUM_1',colors:['RED']},{id:'octave',precedence:'WEEKDAY_OF_EASTER_OCTAVE_2',rank:'SOLEMNITY',colors:['WHITE']},{id:'assumption_of_the_blessed_virgin_mary',precedence:'PROPER_OF_TIME_SOLEMNITY_2',colors:['WHITE']},{id:'genevieve',precedence:'PROPER_SOLEMNITY__PRINCIPAL_PATRON_4A',colors:['WHITE']},{id:'advent',precedence:'PRIVILEGED_SUNDAY_2',colors:['PURPLE']},{...white,colors:['PURPLE']},{...white,colors:['BLACK']},{...white,kind:'season'}])assert.equal(M.colorFor(d,s),d.colors[0]);
 assert.equal(M.decoration(white,s).bg,'#e4be60');assert.equal(M.decoration(white,off).bg,'#f5f5f5');
 assert.equal(M.plan(s,[advent]).home.rule,M.plan(off,[advent]).home.rule);
});

 test('restoring the former theme preference preserves all other choices and the day palette',()=>{
 const today={colors:['WHITE']}, christmas={id:'nativity_of_the_lord',precedence:'PROPER_OF_TIME_SOLEMNITY_2',colors:['WHITE']};
 const initial=M.migrate({});
 for(const version of [2,3,4])for(const old of [true,false]){
  const saved={version,associations:{},ui:{mode:'direct',prefs:{themeSelection:old,gold:false,missing:false}}};
  const restored=M.migrate(saved);
  assert.deepEqual(restored.ui,{mode:'direct',prefs:{gold:false,missing:false}});
  assert.equal(saved.ui.prefs.themeSelection,old);
  assert.equal(M.themeColor(restored,christmas),'WHITE');
 }
 assert.equal(M.themeColor(initial,christmas),'GOLD');
 assert.equal(M.themeColor(initial,today),'WHITE');
 assert.equal(M.themeColor(initial,null),'WHITE');
 const assets=__dirname+'/app/src/main/assets/';
 for(const file of ['index.html','app.js'])assert.doesNotMatch(require('node:fs').readFileSync(assets+file,'utf8'),/prefThemeSelection|themeSelection/);
});

test('fallback distinguishes temporal from sanctoral using the pinned Romcal provenance',()=>{
 const context=[{key:'day:our_lady_of_guadalupe'},{key:advent}];
 const sanctoral={id:'our_lady_of_guadalupe',sourceCalendar:'GeneralRoman',seasons:['ADVENT']};
 assert.equal(M.isTemporal(sanctoral),false);assert.deepEqual(M.fallbackSlots(sanctoral,context),[context[0]]);
 const feria={id:'advent_2_wednesday',sourceCalendar:'ProperOfTime'};
 const temporal=[{key:wed},{key:advent}];
 assert.deepEqual(M.fallbackSlots(feria,temporal),temporal);
 assert.equal(M.isTemporal({...feria,sourceCalendar:'France',previousCalendars:[{id:'ProperOfTime'}]}),true);
 assert.equal(M.isTemporal({...sanctoral,previousCalendars:[{id:'GeneralRoman'},{id:'ProperOfTime'}]}),false);
 assert.deepEqual(M.fallbackSlots({kind:'period'},temporal),temporal);
 let s=M.put(M.migrate({}),'home',advent,a);
 const keys=M.fallbackSlots(sanctoral,context).map(x=>x.key);
 assert.equal(M.plan(s,keys).home.rule,'pip:v1');
 assert.equal(M.plan(M.preference(s,'missing',false),keys).home.rule,'personal');
 s=M.put(s,'lock',context[0].key,b);assert.equal(M.plan(s,keys).lock.record.id,b.id);
 assert.equal(M.plan(s,temporal.map(x=>x.key)).home.record.id,a.id);
});
test('list routing checks overflow and visible area including exact 90 percent',()=>{
 const r={left:0,right:200,top:100,bottom:300},v={left:0,right:200,top:0,bottom:280};
 assert.equal(M.listScrollTarget(r,v,400,200),'list');
 assert.equal(M.listScrollTarget(r,{...v,bottom:279},400,200),'page');
 assert.equal(M.listScrollTarget(r,{...v,bottom:300},200,200),'page');
 assert.equal(M.listScrollTarget(r,{...v,bottom:300},400,200,{left:0,right:200,top:279,bottom:310}),'page');
 assert.equal(M.listScrollTarget(r,{...v,bottom:300,right:180},400,200),'list');
 assert.equal(M.listScrollTarget(r,{...v,bottom:300,right:179},400,200),'page');
 assert.equal(M.listScrollTarget({...r,bottom:r.top},v,400,0),'page');
});
test('drag target is frozen across threshold, movement and reversal',()=>{
 let drag=M.beginDrag(5,150,'page');
 let step=M.moveDrag(drag,146);assert.equal(step.delta,0);assert.equal(step.drag.dragging,false);
 step=M.moveDrag(step.drag,144);assert.equal(step.delta,6);assert.equal(step.drag.target,'page');
 step=M.moveDrag(step.drag,110);assert.equal(step.delta,34);assert.equal(step.drag.target,'page');
 step=M.moveDrag(step.drag,140);assert.equal(step.delta,-30);assert.equal(step.drag.target,'page');
 assert.equal(M.beginDrag(6,140,'list').target,'list');
});

test('actual list pointer handlers retain implicit child capture until pointerup',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const start=src.indexOf('const resultList='),end=src.indexOf('function slotName(',start);
 assert.ok(start>=0&&end>start);
 const handlers={},page={scrollTop:0},list={scrollTop:0,scrollHeight:1000,clientHeight:200,
  getBoundingClientRect:()=>({left:0,right:200,top:100,bottom:300}),
  addEventListener:(type,fn)=>handlers[type]=fn,
  // Model the exact Chromium capture-transfer failure: lost event from the child bubbles.
  setPointerCapture:id=>handlers.lostpointercapture({pointerId:id,type:'lostpointercapture',target:{}})
 };
 let height=300;
 const ctx={M,$:id=>id==='searchResults'?list:{getBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0})},
  window:{get innerHeight(){return height},innerWidth:200},document:{scrollingElement:page,addEventListener:()=>{}},
  busy:false,cancelAnimationFrame:()=>{},requestAnimationFrame:()=>1,performance:{now:()=>0}};
 vm.runInNewContext(src.slice(start,end),ctx);
 const event=(type,y,time,id=1)=>({type,pointerType:'touch',pointerId:id,isPrimary:true,clientY:y,timeStamp:time,preventDefault(){},stopImmediatePropagation(){}});
 const run=(type,y,time)=>handlers[type](event(type,y,time));
 run('pointerdown',250,0);run('pointermove',230,20);run('pointermove',200,40);run('pointermove',150,60);
 assert.equal(list.scrollTop,100);assert.equal(page.scrollTop,0);
 run('pointerup',150,200);run('lostpointercapture',150,201);run('pointermove',100,220);assert.equal(list.scrollTop,100);
 height=250;run('pointerdown',230,300);run('pointermove',210,320);
 height=300;run('pointermove',180,340);run('pointermove',130,360);
 assert.equal(page.scrollTop,100);assert.equal(list.scrollTop,100);
 run('pointerup',130,500);run('lostpointercapture',130,501);
 run('pointerdown',250,600);run('pointermove',230,620);assert.equal(list.scrollTop,120);
 run('pointercancel',230,640);run('pointermove',200,660);assert.equal(list.scrollTop,120);
});

test('fallback preview edits only the actual inherited association on each screen',()=>{
 const period='period:HOLY_WEEK',season='season:LENT',slots=[wed,period,season];
 let s=M.put(M.put(M.migrate({}),'lock',period,a),'home',season,b);
 assert.equal(M.inheritedImage(s,'lock',slots,wed).slot,period);
 assert.equal(M.inheritedImage(s,'home',slots,wed).slot,season);
 assert.equal(M.effectiveImage(s,'home',slots).record.id,b.id);
 const changed={...b,z:2};
 const source=M.inheritedImage(s,'lock',slots,wed).slot;
 s=M.put(s,'lock',source,changed);
 assert.deepEqual(M.plan(s,slots).lock.record,{...changed,crop:M.fullCrop(),fillColor:"#000000"});
 assert.equal(s.associations[M.key('lock',wed)],undefined);
 s=M.remove(s,'lock',source);assert.equal(M.inheritedImage(s,'lock',slots,wed),null);
 assert.equal(M.inheritedImage(s,'home',slots,wed).slot,season);
 s=M.put(s,'home',wed,a);assert.equal(M.inheritedImage(s,'home',slots,wed),null);
 s=M.remove(s,'home',wed);assert.equal(M.inheritedImage(M.usage(s,'home',false),'home',slots,wed),null);
 assert.equal(M.inheritedImage(s,'home',[wed],wed),null);
});
test('blocked entries cannot become a context selection or wallpaper fallback',()=>{
 const blocked={id:'blocked',key:'day:blocked',blocked:{blocker:'X',destination:null}},normal={id:'normal',key:'day:normal'};
 assert.equal(M.contextChoice([blocked,normal],blocked.key),normal);
 assert.equal(M.contextChoice([blocked],blocked.key),null);
 assert.deepEqual(M.fallbackSlots(blocked,[{key:blocked.key},{key:advent}]),[]);
});

test('vespers preference defaults on and its local time survives migration',()=>{let s=M.migrate({});assert.equal(M.pref(s,'vespers'),true);assert.equal(M.vespersTime(s),'18:00');s=M.setVespersTime(s,'19:15');s=M.preference(s,'vespers',false);s=M.migrate(JSON.parse(JSON.stringify(s)));assert.equal(M.pref(s,'vespers'),false);assert.equal(M.vespersTime(s),'19:15');assert.throws(()=>M.setVespersTime(s,'25:00'));assert.equal(M.vespersTime({ui:{prefs:{vespersTime:'oops'}}}),'18:00');assert.deepEqual(M.plan(s,[advent]),M.plan(M.preference(s,'vespers',true),[advent]));});

test('V0.8.1 presentation separates rank, empty Triduum discs and precedence',()=>{
 const rows=[
  ['holy_thursday','WEEKDAY','f',false,'Férie de la Semaine sainte','PURPLE'],
  ['thursday_of_the_lords_supper','WEEKDAY','S',false,'Solennité','WHITE'],
  ['friday_of_the_passion_of_the_lord','WEEKDAY','',true,'Triduum pascal','RED'],
  ['holy_saturday','WEEKDAY','',true,'Triduum pascal','PURPLE'],
  ['easter_sunday','SUNDAY','S',false,'Solennité','WHITE'],
  ['monday_of_easter_octave','SOLEMNITY','S',false,'Célébré comme solennité du Seigneur','WHITE']
 ];
 const state=M.preference(M.migrate({}),'gold',false);
 for(const [id,rank,letter,emptyDisc,title,color] of rows){
  const d=Object.freeze({id,rank,rankName:rank,precedence:id.includes('octave')?'WEEKDAY_OF_EASTER_OCTAVE_2':'TRIDUUM_1',colors:[color]});
  const result=M.decoration(d,state);assert.equal(result.letter,letter,id);assert.equal(result.emptyDisc,emptyDisc,id);assert.equal(result.title,title,id);assert.equal(M.colorFor(d,state),color,id);assert.equal(d.rank,rank);
 }
 assert.equal(M.decoration({id:'ordinary_sunday',rank:'SUNDAY'}).letter,'D');
 assert.equal(M.decoration({id:'unknown'}).emptyDisc,false);
 // Exercise the real UI badge function with a minimal DOM stub, not a second implementation.
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const badgeSrc=src.slice(src.indexOf('function badge(d)'),src.indexOf('function textWithBadge'));
 const badge=require('node:vm').runInNewContext(badgeSrc+';badge',{M,state,document:{createElement:()=>({style:{}})}});
 const friday=badge({id:'friday_of_the_passion_of_the_lord',rank:'WEEKDAY',colors:['RED']});
 assert.equal(friday.className,'rankDisc');assert.equal(friday.textContent,'');assert.equal(friday.title,'Triduum pascal');assert.equal(friday.style.backgroundColor,M.decoration({id:'friday_of_the_passion_of_the_lord',colors:['RED']},state).bg);
 assert.equal(badge({id:'unknown'}),null);
});

test('time and search navigation only change previews, the trial expires on the current real day',()=>{
 const js=require('node:fs').readFileSync(__dirname+'/app/src/main/assets/app.js','utf8');
 const theme=js.slice(js.indexOf('const themeColors='),js.indexOf('function instant('));
 const code=theme+js.slice(js.indexOf('let trialActive='),js.indexOf('for(const screen of M.screens){const c=',js.indexOf('function applyEffective(')));
 const date='2026-12-24',day={id:'advent_day',sourceCalendar:'ProperOfTime',seasons:['ADVENT'],periods:[]};
 const christmas={...day,id:'nativity_of_the_lord',seasons:['CHRISTMAS_TIME']};
 day.colors=['PURPLE'];
 const view={days:[christmas],contextKey:date+'T18:00',date:'2026-12-25',phase:'first-vespers'};
 const s=M.usage(M.put(M.put(M.migrate({}),'lock',advent,a),'lock','day:nativity_of_the_lord',b),'home',false);
 const before=JSON.stringify(s);
 const calls=[],nodes={},$=id=>nodes[id]??={textContent:'',addEventListener(k,f){this[k]=f;}};
 const write=name=>json=>calls.push([name,JSON.parse(json)]);
 let left=0,trialColor='',real={colors:['GREEN']};
 const dataset={},nativeThemes=[];
 const vm=require('node:vm');
 const ctx={M,$,state:s,mode:'date',selected:day,choices:[day],rotation:{},applying:false,ready:true,busy:false,
  document:{documentElement:{dataset}},realDay:real,lastTheme:null,
  refreshTheme(){ctx.realDay=real;ctx.applyTheme();},
  Native:{trialColor:()=>trialColor,syncPersonal(){},theme:bg=>nativeThemes.push(bg),
   tryPlan:json=>{trialColor=JSON.parse(json).trialColor;write('try')(json);},applyPlan:write('real'),stopTrial:write('stop'),loadRotation:()=>'{}',trialRemaining:()=>left},
  clearTimeout(){},setTimeout(){},status(){},setBusy(v){ctx.busy=v;},saveTodayRotation(keys){assert.equal(keys[0],'day:nativity_of_the_lord');},
  syncNotification(){},selectionNotice(){return null;},instant:()=>view,dateNow:()=>date,timeNow:()=> '18:00',
  CalendarModel:{displayName:d=>d.id},Liturgical:{seasons:['ADVENT','CHRISTMAS_TIME'],periods:[]},chain:()=>[wed,advent]};
 vm.runInNewContext(code,ctx);
 for(const mode of ['date','direct']){
  ctx.mode=mode;ctx.showTrial();ctx.applyTheme();ctx.applyEffective();ctx.applyEffective(true);
  assert.equal(dataset.liturgicalColor,'GREEN');
  assert.equal($('usageRow').hidden,true);
  assert.equal($('tryWallpaper').disabled,false);
 }
 assert.equal(calls.length,0);
 ctx.selected=null;ctx.showTrial();$('tryWallpaper').click();
 assert.equal($('tryWallpaper').disabled,true);
 assert.equal(calls.length,0);
 ctx.selected=day;ctx.showTrial();$('tryWallpaper').click();
 assert.equal(calls.length,1);
 assert.equal(calls[0][0],'try');
 assert.equal(calls[0][1].home.record.pip,true);
 assert.equal(calls[0][1].lock.record.id,a.id);
 assert.equal(trialColor,'PURPLE');
 assert.equal(dataset.liturgicalColor,'GREEN'); // The native timer has not started yet.
 left=60000;ctx.busy=ctx.applying=false;ctx.refreshTrial();
 assert.equal(dataset.liturgicalColor,'PURPLE');
 ctx.selected={colors:['RED']};ctx.applyTheme();
 assert.equal(dataset.liturgicalColor,'PURPLE'); // Browsing another result keeps the initial choice.
 ctx.mode='date';ctx.applyEffective();assert.equal(calls.length,1);
 assert.equal($('tryWallpaper').textContent,'Arrêter l’essai');
 assert.match($('trialNote').textContent,/60 s/);
 // A fresh WebView sees the ongoing native trial without replaying the wallpaper.
 const resumed={...ctx,document:{documentElement:{dataset:{}}},lastTheme:null};
 resumed.refreshTheme=()=>resumed.applyTheme();
 vm.runInNewContext(code,resumed);
 resumed.refreshTrial();
 assert.equal(resumed.document.documentElement.dataset.liturgicalColor,'PURPLE');
 left=17000;ctx.refreshTrial();
 real={colors:['WHITE']};
 assert.match($('trialNote').textContent,/17 s/);
 assert.equal(calls.length,1);
 left=-1;ctx.refreshTrial();
 assert.equal(dataset.liturgicalColor,'WHITE');
 assert.equal($('tryWallpaper').textContent,'Essayer pendant 1 min');
 assert.equal(calls.length,2);
 assert.equal(calls[1][0],'real');
 assert.equal(calls[1][1].lock.record.id,b.id);
 assert.equal(calls[1][1].home.rule,'personal');
 assert.equal(ctx.mode,'date');
 ctx.busy=ctx.applying=false;left=32000;ctx.refreshTrial();
 assert.equal(dataset.liturgicalColor,'PURPLE');
 $('tryWallpaper').click();
 assert.equal(calls[2][0],'stop');
 assert.equal(calls[2][1].home.rule,'personal');
 assert.equal(calls[2][1].lock.record.id,b.id);
 ctx.busy=ctx.applying=false;left=0;ctx.refreshTrial();
 assert.equal(dataset.liturgicalColor,'WHITE');
 assert.equal($('tryWallpaper').textContent,'Essayer pendant 1 min');
 const bg=color=>vm.runInNewContext('themeColors.'+color+'[0]',ctx);
 assert.deepEqual(nativeThemes,['GREEN','PURPLE','PURPLE','WHITE','PURPLE','WHITE'].map(bg));
 assert.equal(JSON.stringify(s),before);
});

test('background real plan uses the same optional choice, temporal fallback and preferences',()=>{
 const d={id:'advent_day',sourceCalendar:'ProperOfTime',seasons:['ADVENT'],periods:[]};
 const saint={id:'saint',sourceCalendar:'general_roman',seasons:['ADVENT'],periods:[],optional:true};
 const engine={seasons:['ADVENT'],periods:[]},view={days:[d,saint],contextKey:'2026-12-14',date:'2026-12-14',phase:'day'};
 let s=M.put(M.migrate({}),'home','season:ADVENT',a);
 assert.deepEqual(M.realPlan(s,view,engine).keys,['day:advent_day','season:ADVENT']);
 assert.equal(M.realPlan(s,view,engine).plan.home.record.id,a.id);
 s={...s,ui:{realChoice:{date:view.contextKey,key:'day:saint'}}};
 assert.deepEqual(M.realPlan(s,view,engine).keys,['day:saint']);
 assert.equal(M.realPlan(s,view,engine).plan.home.rule,'pip:v1');
 assert.equal(M.realPlan(s,view,engine,true).plan.home.record.id,a.id);
 s={...s,ui:{realChoice:{date:view.contextKey,key:'season:ADVENT'}}};
 assert.deepEqual(M.realPlan(s,view,engine).keys,['season:ADVENT']);
 s=M.usage(s,'home',false);assert.equal(M.realPlan(s,view,engine).plan.home.rule,'personal');
});

test('All Souls black without letter throughout presentation, engine data unchanged',()=>{
 const state=M.migrate({});const d=Object.freeze({id:'commemoration_of_all_the_faithful_departed',rank:'SOLEMNITY',precedence:'GENERAL_SOLEMNITY_3',colors:Object.freeze(['PURPLE','BLACK'])});
 for(const s of [state,M.preference(state,'gold',false)]){
  assert.deepEqual(M.decoration(d,s),{letter:'',bg:'#171717',fg:'#fff',title:'Commémoration des fidèles défunts',emptyDisc:true});
  assert.equal(M.colorFor(d,s),'BLACK');assert.equal(M.themeColor(s,d),'BLACK');
 }
 assert.deepEqual(d.colors,['PURPLE','BLACK']);assert.equal(d.rank,'SOLEMNITY');
 assert.equal(M.colorFor({id:'another',rank:'WEEKDAY',colors:['PURPLE','BLACK']},state),'PURPLE');
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
 const badge=require('node:vm').runInNewContext(src.slice(src.indexOf('function badge(d)'),src.indexOf('function textWithBadge'))+';badge',{M,state,document:{createElement:()=>({style:{}})}});
 const disc=badge(d);assert.equal(disc.className,'rankDisc');assert.equal(disc.textContent,'');assert.equal(disc.style.backgroundColor,'#171717');
});

test('privileged feria memorials inherit only contextual color, retaining engine data',()=>{
 const s=M.migrate({});
 const saint=Object.freeze({id:'saint',rank:'OPTIONAL_MEMORIAL',rankName:'mémoire facultative',optional:true,colors:Object.freeze([])});
 for(const color of ['PURPLE','WHITE']){
  const feria=Object.freeze({id:'feria',rank:'WEEKDAY',precedence:'PRIVILEGED_WEEKDAY_9',optional:false,colors:Object.freeze([color])});
  const obligatory={...saint,id:'obligatory',rank:'MEMORIAL'};
  const [f,d,o]=M.datedEntries(Object.freeze([feria,saint,obligatory]));
  for(const entry of [d,o]){
   assert.equal(M.isCommemoration(entry),true);assert.equal(M.colorFor(entry,s),color);
   assert.equal(M.decoration(entry,s).letter,'m');assert.equal(M.decoration(entry,s).title,'mémoire facultative — commémoration uniquement');
   assert.equal(M.themeColor(s,entry),color);assert.deepEqual(entry.colors,[]);
  }
  assert.equal(M.colorFor(f,s),color);assert.equal(o.rank,'MEMORIAL');
  const catalog={...saint,colors:['WHITE']};assert.equal(M.colorFor(catalog,s),'WHITE');assert.equal(M.isCommemoration(catalog),false);
  assert.equal(M.colorFor(M.datedEntries([feria,catalog])[1],s),'WHITE');
  assert.equal(M.colorFor(M.datedEntries([{...feria,precedence:'WEEKDAY_13'},saint])[1],s),'NEUTRAL');
  assert.equal(M.colorFor(M.datedEntries([feria,{...saint,blocked:{}}])[1],s),'NEUTRAL');
  assert.equal(M.colorFor(M.datedEntries([feria,{id:'holy_saturday',rank:'WEEKDAY',colors:[]}])[1],s),'NEUTRAL');
 }
 assert.deepEqual(saint.colors,[]);assert.equal(saint.commemorationColor,undefined);assert.equal(M.colorFor(saint,s),'NEUTRAL');
});

const C=require('./app/src/main/assets/calendar-model.js');
test('notification follows explicit celebration, simulated date and shared decoration',()=>{
 const s=M.migrate({}),day={id:'advent_december_21',name:'21 décembre',rank:'WEEKDAY',precedence:'PRIVILEGED_WEEKDAY_9',colors:['PURPLE']},mem={id:'peter_canisius_priest',name:'Saint Pierre Canisius',rank:'OPTIONAL_MEMORIAL',colors:[]};
 const view={date:'2026-12-21',contextKey:'2026-12-21',days:[day,mem]};const [f,m]=M.datedEntries(view.days);
 const a=M.notificationDetails(s,view,C,f);assert.match(a.title,/O Oriens/);assert.equal(a.date,'2026-12-21');assert.equal(a.letter,'f');assert.equal(a.bg,'#724095');
 const b=M.notificationDetails(s,view,C,m);assert.equal(b.letter,'m');assert.equal(b.bg,'#724095');assert.match(b.rank,/commémoration/);
 assert.deepEqual(M.notificationDetails(s,view,C,null,m.key),b);assert.deepEqual(mem.colors,[]);
 const direct=M.notificationDetails(s,{date:'2026-12-16',days:[]},C,{...mem,key:'day:peter_canisius_priest',colors:['WHITE']});assert.equal(direct.bg,'#f5f5f5');
});
test('notification uses real resolved date at vespers, gold setting, black and empty discs',()=>{
 const s=M.migrate({}),d={id:'nativity_of_the_lord',name:'Nativité du Seigneur',rank:'SOLEMNITY',precedence:'PROPER_OF_TIME_SOLEMNITY_2',colors:['WHITE']};const view={date:'2026-12-25',contextKey:'2026-12-24:vespers',days:[d]};
 assert.equal(M.notificationDetails(s,view,C).date,'2026-12-25');assert.equal(M.notificationDetails(s,view,C).bg,'#e4be60');assert.equal(M.notificationDetails(M.preference(s,'gold',false),view,C).bg,'#f5f5f5');
 const all={id:'commemoration_of_all_the_faithful_departed',name:'Défunts',rank:'FEAST',colors:['PURPLE','BLACK']};const black=M.notificationDetails(s,{date:'2026-11-02',days:[all]},C);assert.equal(black.letter,'');assert.equal(black.bg,'#171717');
 const holy=M.notificationDetails(s,{date:'2027-03-27',days:[{id:'holy_saturday',name:'Samedi saint',colors:[]}]},C);assert.equal(holy.letter,'');assert.equal(holy.bg,'#59616d');
 const period=M.notificationDetails(s,{date:'2026-12-21',days:[d]},C,null,'season:ADVENT');assert.equal(period.title,'Avent');assert.equal(period.letter,'');assert.equal(period.bg,'#724095');
});

test('missing wallpaper keeps its question mark and adds the caption on lock only',()=>{
 const state=M.setLockCaption(M.migrate({}),true),slot='day:holy_innocents_martyrs';
 const notice={title:'Saints Innocents, martyrs',letter:'F',bg:'#a82b32',fg:'#ffffff'};
 const base=M.plan(state,[slot]),result=M.withCaption(state,base,notice);
 assert.deepEqual(result.home,{record:{pip:true},rule:'pip:v1'});
 assert.deepEqual(result.lock.record,{pip:true,caption:{...notice,style:M.captionStyle(state)}});
 assert.equal(result.lock.rule,'pip:v1|caption:'+JSON.stringify(result.lock.record.caption));
 assert.deepEqual(base.lock,{record:{pip:true},rule:'pip:v1'});
});
test('PIP caption rule is stable for the same title and changes for a new title, style or removal',()=>{
 const state=M.setLockCaption(M.migrate({}),true),slot='day:holy_innocents_martyrs';
 const notice={title:'Saints Innocents, martyrs',letter:'F',bg:'#a82b32',fg:'#ffffff'};
 const make=(s,n)=>M.withCaption(s,M.plan(s,[slot]),n);
 const first=make(state,notice);
 assert.deepEqual(make(state,notice),first);
 assert.notEqual(make(state,{...notice,title:'Saint Thomas Becket'}).lock.rule,first.lock.rule);
 const styled=M.setCaptionStyle(state,{disc:false,pill:'liturgical',alpha:42,ink:'white'});
 const restyled=make(styled,notice);
 assert.notEqual(restyled.lock.rule,first.lock.rule);
 assert.deepEqual(restyled.lock.record.caption.style,M.captionStyle(styled));
 assert.equal(make(M.setLockCaption(state,false),notice).lock.rule,'pip:v1');
 assert.equal(make(state,null).lock.rule,'pip:v1');
});
test('caption keeps normal inherited images and never changes personal wallpaper, home or rotation',()=>{
 const state=M.setLockCaption(M.put(M.migrate({}),'lock',advent,a),true);
 const notice={title:'Mardi de la troisième semaine de l’Avent',letter:'f',bg:'#724095',fg:'#ffffff'};
 const rotation={};const before=JSON.stringify({state,rotation});
 const normal=M.withCaption(state,M.plan(state,[wed,advent],rotation),notice);
 assert.equal(normal.lock.record.id,a.id);assert.equal(normal.lock.record.caption.title,notice.title);
 assert.match(normal.lock.rule,/^\[.*\]\|caption:/);
 assert.deepEqual(normal.home,{record:{pip:true},rule:'pip:v1'});
 for(const s of [M.usage(state,'lock',false),M.preference(M.setLockCaption(M.migrate({}),true),'missing',false)]){
  assert.deepEqual(M.withCaption(s,M.plan(s,[wed,advent],rotation),notice).lock,{record:null,rule:'personal'});
 }
 assert.equal(JSON.stringify({state,rotation}),before);
});
