const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const M=require('./app/src/main/assets/model.js'),C=require('./app/src/main/assets/calendar-model.js');
const src=fs.readFileSync(require('node:path').join(__dirname,'app/src/main/assets/app.js'),'utf8');
test('calendar ISO local date never uses UTC and marker uses actual hour and preferences',()=>{
 assert.equal(C.localDate(new Date(2027,0,3,23,59)),'2027-01-03');
 const s=M.setVespersTime(M.preference(M.migrate({}),'gold',false),'19:30');
 const d={id:'nativity_of_the_lord',name:'Nativité',rank:'SOLEMNITY',precedence:'PROPER_OF_TIME_SOLEMNITY_2',colors:['WHITE']};
 let called;const engine={at:(date,time,opts)=>{called={date,time,opts};return {days:[d],phase:'first-vespers',date:'2026-12-25'}}};
 const marker=C.marker(s,engine,'2026-12-24','19:30',M);
 assert.deepEqual(called,{date:'2026-12-24',time:'19:30',opts:{enabled:true,vespersTime:'19:30'}});
 assert.equal(marker.color,M.decoration(d,s).bg);assert.equal(marker.effectiveDate,'2026-12-25');assert.match(marker.label,/Premières vêpres/);
});
function fixture(){
 const nodes=new Map();
 function $(id){if(!nodes.has(id))nodes.set(id,{value:'',hidden:false,textContent:'',disabled:false,focus(){},replaceChildren(){},addEventListener(){}});return nodes.get(id);}
 $('date').value='2026-12-14';$('time').value='19:30';
 const state=M.migrate({});let commits=0,updates=0,last=null,reject=false;
 let pickerOptions;
 const flatpickr=(_input,options)=>{pickerOptions=options;return {destroy(){},redraw(){},setDate(){}}};
 flatpickr.l10ns={fr:{firstDayOfWeek:1}};
 const ctx={M,$,state,ready:true,busy:false,CalendarModel:C,flatpickr,Map,dateNow:()=> '2026-12-14',timeNow:()=> '19:30',formatDate:x=>x,
  buildDatedContext:(date,time)=>({date:date+(time==='19:30'?'#eve':''),entries:[{key:'day:a'},{key:'day:b'},{key:'day:blocked',blocked:true}]}),
  describeDatedContext(){},renderDatedEntries(_context,_container,_buttons,_choice,choose){ctx.choose=choose},markDatedChoice(){},
  commit(next){commits++;if(reject)return false;last=next;return true},update(apply){assert.equal(apply,true);updates++}};
 const start=src.indexOf('let calendarDraft=null'),end=src.indexOf("$('search').addEventListener",start);assert.ok(start>=0&&end>start);
 vm.createContext(ctx);vm.runInContext(src.slice(start,end),ctx);
 return {ctx,$,get commits(){return commits},get updates(){return updates},get last(){return last},get options(){return pickerOptions},reject(){reject=true}};
}
test('calendar browsing, optional selection and cancellation are read-only; Sunday first',()=>{
 const f=fixture();f.ctx.openCalendar();assert.equal(f.options.locale.firstDayOfWeek,0);assert.equal(f.options.inline,true);assert.equal(f.options.disableMobile,true);
 f.options.onChange([], '2026-12-25');f.ctx.choose('day:b');f.ctx.choose('day:blocked');
 assert.equal(f.$('date').value,'2026-12-14');assert.equal(f.commits,0);assert.equal(f.updates,0);
 f.ctx.closeCalendar();assert.equal(f.commits,0);assert.equal(f.updates,0);assert.equal(f.$('mainView').inert,false);
});
test('calendar validates selected celebration once; blocked choice ignored',()=>{
 const f=fixture();f.ctx.openCalendar();f.options.onChange([], '2026-12-25');f.ctx.choose('day:b');f.ctx.choose('day:blocked');f.ctx.confirmCalendar();
 assert.equal(f.commits,1);assert.equal(f.updates,1);assert.equal(f.last.ui.date,'2026-12-25');assert.equal(f.last.ui.time,'19:30');assert.equal(f.last.ui.dateChoice.key,'day:b');assert.equal(f.$('date').value,'2026-12-25');assert.equal(f.$('calendarDialog').hidden,true);
});
test('calendar refuses to apply when save fails',()=>{
 const f=fixture();f.ctx.openCalendar();f.options.onChange([], '2026-12-25');f.reject();f.ctx.confirmCalendar();
 assert.equal(f.commits,1);assert.equal(f.updates,0);assert.equal(f.$('date').value,'2026-12-14');assert.equal(f.$('calendarDialog').hidden,false);
});

test('seven O antiphons label only the proper Advent ferias; Christmas Eve and Sundays unchanged',()=>{
 const expected=['O Sapientia','O Adonai','O Radix Jesse','O Clavis David','O Oriens','O Rex Gentium','O Emmanuel'];
 const entries=expected.map((_,i)=>({id:'advent_december_'+(17+i),name:(17+i)+' décembre'}));
 for(let i=0;i<entries.length;i++){assert.equal(C.antiphon(entries[i]),expected[i]);assert.equal(C.displayName(entries[i]),entries[i].name+' - '+expected[i]);}
 for(const d of [{id:'advent_december_24',name:'24 décembre'},{id:'advent_4_sunday',name:'Quatrième dimanche de l’Avent',date:'2026-12-20'},{id:'advent_3_wednesday',name:'Mercredi de la troisième semaine de l’Avent'},{id:'other',name:'Autre',date:'2026-12-17'}]){
  assert.equal(C.antiphon(d),'');assert.equal(C.displayName(d),d.name);
 }
 assert.equal(M.search(entries,'clavis david',C.displayName)[0].entry,entries[3]);assert.equal(M.search(entries,'17 décembre',C.displayName)[0].entry,entries[0]);assert.equal(entries[0].name,'17 décembre');
});
test('antiphon suffix uses a real italic element, without changing provenance or original name',()=>{
 const ctx={M,CalendarModel:C,document:{createElement:tag=>({tag,textContent:''})}};
 vm.createContext(ctx);vm.runInContext(src.slice(src.indexOf('function displayName(d)'),src.indexOf('function badge(d)')),ctx);
 const el={textContent:'',children:[],append(...parts){this.children.push(...parts);}};
 const d={id:'advent_december_17',name:'17 décembre'};
 ctx.writeDisplayName(el,d);assert.equal(el.textContent,'17 décembre');assert.equal(el.children[0],' - ');assert.equal(el.children[1].tag,'em');assert.equal(el.children[1].textContent,'O Sapientia');assert.equal(d.name,'17 décembre');
 const sunday={id:'advent_4_sunday',name:'Quatrième dimanche de l’Avent'};const out={textContent:'',children:[],append(...p){this.children.push(...p);}};ctx.writeDisplayName(out,sunday);assert.equal(out.children.length,0);
});
