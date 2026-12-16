import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {mkdirSync,copyFileSync,existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(process.argv[2]||'work/romcal');
const req=createRequire(resolve(root,'package.json'));
const esbuild=req('esbuild');
const dist=resolve(root,'rites/roman1969/dist');
const core=resolve(dist,'esm/romcal.js');
const paris=resolve(dist,'bundles/france.paris/esm/fr.js');
for(const f of [core,paris])if(!existsSync(f))throw Error('Missing compiled Romcal: '+f);
const outdir=resolve(here,'app/build/generated/romcalAssets');mkdirSync(outdir,{recursive:true});
const outfile=resolve(outdir,'engine.js');
const bundleOptions={
 entryPoints:[resolve(here,'engine-entry.mjs')],bundle:true,format:'iife',
 globalName:'Liturgical',platform:'browser',target:'es2022',define:{__LEGACY_PARIS_AUDIT__:'false'},
 alias:{'romcal-core':core,'romcal-paris':paris},legalComments:'inline',minify:true,
};
function loadBundle(source,label){
 const ctx=vm.createContext({console,setTimeout,clearTimeout,Intl,Date});
 try { vm.runInContext(source,ctx,{filename:label+'.js',displayErrors:false}); }
 catch(error){throw new Error(label+': '+error.name+': '+error.message+'\n'+String(error.stack).split('\n').filter(l=>l.length<500).slice(-8).join('\n'));}
 return ctx.Liturgical;
}
await esbuild.build({...bundleOptions,define:{__LEGACY_PARIS_AUDIT__:'false'},outfile});
const legacyBuild=await esbuild.build({...bundleOptions,define:{__LEGACY_PARIS_AUDIT__:'true'},write:false});
const legacy=loadBundle(legacyBuild.outputFiles[0].text,'legacy-bundle');
const e=loadBundle(readFileSync(outfile,'utf8'),'corrected-bundle');
assert.equal((await e.day('2027-01-03'))[0].id,'epiphany_of_the_lord');
assert.equal((await e.day('2027-01-04'))[0].id,'genevieve_of_paris_virgin');
assert.equal((await e.day('2031-09-14'))[0].id,'exaltation_of_the_holy_cross');
const defs=await e.definitions();assert.ok(defs.some(d=>d.id==='genevieve_of_paris_virgin'&&d.name.includes('Geneviève')));
assert.ok(e.seasons.includes('ADVENT'));assert.ok(e.periods.includes('EASTER_OCTAVE'));
const source=d=>String(d.sourceCalendar||'').toLowerCase().replace(/[^a-z]/g,'');
for(const [id,expected] of [['genevieve_of_paris_virgin','franceparis'],['denis_of_paris_bishop','franceparis'],['joan_of_arc_virgin','france']]){
 const d=defs.find(x=>x.id===id);assert.ok(d,'Missing '+id);assert.equal(source(d),expected,id+' source calendar');
}
const universal=defs.find(x=>x.id==='exaltation_of_the_holy_cross');assert.ok(universal);assert.ok(!['france','franceparis'].includes(source(universal)));
const takenFrom='2026-12-11';
const genevieve=(await e.upcoming('day:genevieve_of_paris_virgin',takenFrom)).occurrence;
assert.equal(genevieve.date,'2027-01-04');
assert.equal(genevieve.moved.date,'2027-01-03');
assert.match(genevieve.moved.blocker,/Épiphanie/);
assert.equal(e.day(genevieve.date)[0].moved.date,genevieve.moved.date);

const omitted=await e.upcoming('day:most_holy_name_of_jesus',takenFrom);
assert.equal(omitted.omitted[0].date,'2027-01-04');
assert.match(omitted.omitted[0].blocker,/Geneviève/);
assert.equal(omitted.occurrence.date,'2028-01-04');
assert.equal(omitted.occurrence.optional,true);
assert.equal(omitted.occurrence.moved,null);

const annunciation=e.day('2027-04-05')[0];
assert.equal(annunciation.id,'annunciation_of_the_lord');
assert.equal(annunciation.moved.date,'2027-03-25');
const blockedGenevieve=e.impeded('2027-01-03').find(d=>d.id==='genevieve_of_paris_virgin');
assert.equal(blockedGenevieve.blocked.destination,'2027-01-04');
assert.equal(blockedGenevieve.blocked.provisional,false);
assert.match(blockedGenevieve.blocked.blocker,/Épiphanie/);
const blockedName=e.impeded('2027-01-04').find(d=>d.id==='most_holy_name_of_jesus');
assert.equal(blockedName.blocked.destination,null);
assert.match(blockedName.blocked.blocker,/Geneviève/);
const blockedAnnunciation=e.impeded('2027-03-25').find(d=>d.id==='annunciation_of_the_lord');
assert.equal(blockedAnnunciation.blocked.destination,'2027-04-05');
assert.equal(blockedAnnunciation.blocked.provisional,false);
assert.ok(!e.impeded('2027-04-05').some(d=>d.id==='annunciation_of_the_lord'));
assert.ok(!e.impeded('2026-12-12').some(d=>d.id==='our_lady_of_guadalupe'));
for(const date of ['2027-01-03','2027-01-04','2027-03-25','2027-04-05']){
 const blocked=e.impeded(date),ids=blocked.map(d=>d.id);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(e.day(date).every(d=>!ids.includes(d.id)));
}
console.log('Impeded celebrations: actual transfer, omission, exception, optional availability verified.');
assert.match(annunciation.moved.blocker,/Jeudi Saint/);

const baptism=(await e.upcoming('day:baptism_of_the_lord',takenFrom)).occurrence;
assert.equal(baptism.date,'2027-01-10');
assert.equal(baptism.moved,null);
assert.equal(e.day('2026-12-25')[0].id,'nativity_of_the_lord');
assert.equal((await e.upcoming('season:CHRISTMAS_TIME',takenFrom)).occurrence.date,'2026-12-25');
assert.equal((await e.upcoming('period:DAYS_BEFORE_EPIPHANY',takenFrom)).occurrence.date,'2027-01-02');
assert.equal((await e.upcoming('day:unknown',takenFrom)).occurrence,null);
assert.equal((await e.upcoming('day:unknown',takenFrom)).endDate,'2033-12-31');
assert.equal(await e.upcoming('day:unknown',takenFrom,()=>false),null);
assert.strictEqual(e.day('2027-01-03'),e.day('2027-01-03'));

const { default: model }=await import('./app/src/main/assets/model.js');
assert.equal(model.genericDate(defs.find(d=>d.id==='genevieve_of_paris_virgin')),'3 janvier');
assert.match(model.genericDate(defs.find(d=>d.id==='pentecost_sunday')),/49 jours après Pâques/);
assert.ok(defs.every(d=>model.genericDate(d)!=='Règle de date Romcal non décrite'));
// The Roman 1969 precedence rule must select exactly the approved five definitions.
const presentationCases=[
 ['2027-03-25','holy_thursday','f'],
 ['2027-03-25','thursday_of_the_lords_supper','S'],
 ['2027-03-26','friday_of_the_passion_of_the_lord',''],
 ['2027-03-27','holy_saturday',''],
 ['2027-03-28','easter_sunday','S'],
 ['2027-03-29',e.day('2027-03-29')[0].id,'S'],
 ['2026-11-02','commemoration_of_all_the_faithful_departed','']
];
for(const [date,id,letter] of presentationCases){
 const day=e.day(date).find(d=>d.id===id),definition=defs.find(d=>d.id===id);
 assert.ok(day&&definition,id);
 for(const d of [day,definition]){
  const display=model.decoration(d);
  assert.equal(display.letter,letter,id);
  assert.equal(display.emptyDisc,letter==='',id);
 }
}
for(let t=Date.UTC(2027,2,29);t<=Date.UTC(2027,3,3);t+=864e5){
 const d=e.day(new Date(t).toISOString().slice(0,10))[0];
 assert.equal(model.decoration(d).letter,'S',d.id);
}
assert.equal(model.decoration(e.at('2027-03-25','17:59').days[0]).letter,'f');
assert.equal(model.decoration(e.at('2027-03-25','18:00').days[0]).letter,'S');
console.log('Triduum and Easter octave presentation: catalogue, actual dates and hourly views verified.');
const {default:calendarModel}=await import('./app/src/main/assets/calendar-model.js');
const calendarState=model.migrate({});
for(const [date,time,id,phase] of [
 ['2026-12-24','17:59',null,'day'],
 ['2026-12-24','18:00','nativity_of_the_lord','first-vespers'],
 ['2027-03-25','17:59','holy_thursday','day'],
 ['2027-03-25','18:00','thursday_of_the_lords_supper','lords-supper'],
 ['2027-03-27','12:00','holy_saturday','day'],
 ['2027-03-28','12:00','easter_sunday','day']
]){
 const actual=e.at(date,time),mark=calendarModel.marker(calendarState,e,date,time,model);
 assert.equal(mark.id,actual.days[0].id,date+' '+time);
 if(id)assert.equal(mark.id,id,date+' '+time);
 assert.equal(mark.phase,phase,date+' '+time);
 assert.equal(mark.color,model.decoration(actual.days[0],calendarState).bg);
}
assert.equal(calendarModel.marker(calendarState,e,'2026-12-24','18:00',model).color,model.decoration(e.day('2026-12-25')[0],calendarState).bg);
assert.equal(calendarModel.marker(model.preference(calendarState,'vespers',false),e,'2026-12-24','18:00',model).phase,'day');
const allSoulsId='commemoration_of_all_the_faithful_departed';
for(const d of [e.day('2026-11-02').find(d=>d.id===allSoulsId),defs.find(d=>d.id===allSoulsId)]){
 assert.ok(d);assert.deepEqual(Array.from(d.colors),['PURPLE','BLACK']);assert.equal(model.colorFor(d,calendarState),'BLACK');
 assert.equal(model.decoration(d,calendarState).bg,'#171717');assert.equal(model.decoration(d,calendarState).letter,'');
}
assert.equal(calendarModel.marker(calendarState,e,'2026-11-02','12:00',model).color,'#171717');
// Verify contextual memorial colors against actual resolved dates, not season guesses.
for(const [date,id,color] of [
 ['2026-12-21','peter_canisius_priest','PURPLE'],
 ['2027-03-17',null,'PURPLE'],
 ['2026-12-29',null,'WHITE']
]){
 const days=e.at(date,'12:00').days,entries=model.datedEntries(days);
 const raw=days.find(d=>(id?d.id===id:['MEMORIAL','OPTIONAL_MEMORIAL'].includes(d.rank))&&d.colors.length===0);
 assert.ok(raw,date+' memorial without own liturgical colors');const contextual=entries.find(d=>d.id===raw.id);
 assert.equal(model.isCommemoration(contextual),true,date);
 assert.equal(model.colorFor(contextual,calendarState),color,date);
 assert.equal(model.decoration(contextual,calendarState).letter,'m',date);
 assert.equal(model.themeColor(calendarState,contextual,contextual),color,date);
 assert.equal(raw.colors.length,0);assert.equal(raw.commemorationColor,undefined);
}
assert.equal(model.colorFor(defs.find(d=>d.id==='peter_canisius_priest'),calendarState),'WHITE');
assert.equal(model.colorFor(e.day('2027-03-27')[0],calendarState),'NEUTRAL');
console.log('Calendar markers: actual date/time, Vespers, Triduum, All Souls and preference verified; privileged weekday memorial colors verified.');
const goldDays=defs.filter(d=>model.isGreatSolemnity(d));
assert.equal(goldDays.length,5,'great solemnities in catalogue: '+goldDays.map(d=>d.id).join(','));
const goldState=model.migrate({});
for(const date of ['2026-12-25','2027-01-03','2027-03-28','2027-05-06','2027-05-16']){
 const actual=e.day(date)[0];
 assert.equal(model.isGreatSolemnity(actual),true,date+' '+actual.id);
 assert.equal(model.colorFor(actual,goldState),'GOLD',date+' '+actual.id);
 assert.equal(model.colorFor(actual,model.preference(goldState,'gold',false)),actual.colors[0]);
 const definition=goldDays.find(d=>d.id===actual.id);assert.ok(definition,date+' catalogue');
 assert.equal(model.colorFor(definition,goldState),'GOLD',date+' catalogue');
}
assert.equal(model.colorFor(e.day('2027-03-26')[0],goldState),'RED');
assert.equal(model.colorFor(defs.find(d=>d.id==='assumption_of_the_blessed_virgin_mary'),goldState),'WHITE');
assert.equal(model.colorFor(e.day('2027-01-04')[0],goldState),'WHITE');
assert.equal(model.colorFor(e.day('2027-03-29')[0],goldState),'WHITE');
console.log('Five great solemnities: '+goldDays.map(d=>d.id).join(', '));
const guadalupe=defs.find(d=>d.id==='our_lady_of_guadalupe');
const datedGuadalupe=e.day('2026-12-12').find(d=>d.id===guadalupe.id);
assert.equal(guadalupe.seasons.length,0);
assert.equal(datedGuadalupe.seasons[0],'ADVENT');
assert.equal(datedGuadalupe.colors[0],'WHITE');
assert.equal(datedGuadalupe.optional,true);
assert.equal(model.isTemporal(guadalupe),false);
assert.equal(model.isTemporal(datedGuadalupe),false);
assert.equal(model.isTemporal(e.day('2026-12-12')[0]),true);
for(const date of ['2026-12-08','2027-01-04'])assert.equal(model.isTemporal(e.day(date)[0]),false,date);
for(const date of ['2026-12-13','2027-01-07','2027-03-31','2026-12-25','2027-01-03','2027-03-28','2027-05-06','2027-05-16'])assert.equal(model.isTemporal(e.day(date)[0]),true,date);
assert.equal(model.isTemporal(defs.find(d=>d.id==='genevieve_of_paris_virgin')),false);
const datedContext=[{key:'day:'+datedGuadalupe.id},{key:'season:ADVENT'}];
assert.deepEqual(model.fallbackSlots(datedGuadalupe,datedContext),[datedContext[0]]);
console.log('Temporal/sanctoral classification and fallback checked against resolved Paris calendar.');
assert.equal(model.themeColor(goldState,e.day('2026-12-25')[0],datedGuadalupe),'GOLD');
assert.equal(model.themeColor(model.preference(goldState,'themeSelection',false),e.day('2026-12-25')[0],datedGuadalupe),'WHITE');
const jeanne=model.search(defs,'Jeanne');
const rosalie=jeanne.find(x=>x.entry.id==='rosalie_jeanne_marie_rendu_virgin');
assert.ok(rosalie&&jeanne.indexOf(rosalie)>0);
assert.deepEqual(rosalie.idFragments,['jeanne']);

// Test-only calendar: make Sylvester a proper solemnity on 1 January.
// In 2022 the Epiphany also occupies 2 January, so Romcal moves the
// fixture backwards to 31 December 2021. Paris's distributed data is unchanged.
const boundaryBuild=await esbuild.build({
 ...bundleOptions,write:false,alias:{'romcal-core':core},
 plugins:[{name:'civil-year-boundary',setup(build){
  build.onResolve({filter:/^romcal-paris$/},()=>({path:'boundary',namespace:'fixture'}));
  build.onLoad({filter:/.*/,namespace:'fixture'},()=>({
   resolveDir:dirname(paris),contents:[
    'import {France_Paris_Fr as actual} from '+JSON.stringify(paris)+';',
    'const sylvester = {...actual.inputs.sylvester_i_pope[0],',
    '  dateDef: {month: 1, date: 1}, precedence: "PROPER_SOLEMNITY__PRINCIPAL_PATRON_4A"};',
    'export const France_Paris_Fr = {...actual,',
    '  inputs: {...actual.inputs, sylvester_i_pope: [sylvester]}};',
   ].join('\n'),
  }));
 }}],
});
const fixture=loadBundle(boundaryBuild.outputFiles[0].text,'civil-year-boundary');
const sylvester=(await fixture.upcoming('day:sylvester_i_pope','2021-12-30')).occurrence;
assert.equal(sylvester.date,'2021-12-31');
assert.equal(sylvester.moved.date,'2022-01-01');
assert.match(sylvester.moved.blocker,/Mère de Dieu/);
assert.equal(fixture.day(sylvester.date)[0].id,'sylvester_i_pope');
assert.equal(fixture.impeded('2022-01-01').find(d=>d.id==='sylvester_i_pope').blocked.destination,'2021-12-31');
console.log('Dates de Paris, omissions, reports, cache et changement d’année civile vérifiés.');
console.log('Paris/France origin smoke tests OK.');
console.log('Bundle browser smoke tests OK; '+defs.length+' definitions.');
// Compare the exact historical calendar (digest checked independently) against
// the two approved changes. No other definition, resolved day or impediment may differ.
const louise='louise_de_marillac_religious',dedication='dedication_of_consecrated_churches';
const exclude=new Set([louise,dedication]);
const unchanged=items=>items.filter(d=>!exclude.has(d.id));
const same=(a,b,message)=>assert.equal(JSON.stringify(a),JSON.stringify(b),message);
const oldDefs=legacy.definitions();
assert.ok(oldDefs.some(d=>d.id===dedication),'Legacy conditional church dedication absent');
assert.ok(defs.every(d=>d.id!==dedication),'Conditional church dedication leaked into catalogue');
const oldLouise=oldDefs.find(d=>d.id===louise),newLouise=defs.find(d=>d.id===louise);
assert.equal(oldLouise.dateDef.month,3);assert.equal(oldLouise.dateDef.date,15);
assert.equal(newLouise.dateDef.month,5);assert.equal(newLouise.dateDef.date,9);
assert.equal(newLouise.precedence,oldLouise.precedence);assert.equal(newLouise.name,oldLouise.name);
same(unchanged(defs),unchanged(oldDefs),'Unrelated definitions changed');
const baseline=createHash('sha256');baseline.update(JSON.stringify(oldDefs));
let compared=0,evenings=0,changedDates=0,legacyDedicationDays=0,legacyDedicationBlocked=0;
for(let t=Date.UTC(2000,0,1);t<Date.UTC(2041,0,1);t+=864e5){
 const date=new Date(t).toISOString().slice(0,10),days=e.day(date),oldDays=legacy.day(date);
 const blocked=e.impeded(date),oldBlocked=legacy.impeded(date);
 baseline.update(JSON.stringify([date,oldDays,oldBlocked]));compared++;
 same(unchanged(days),unchanged(oldDays),date+' unrelated resolved celebrations');
 same(unchanged(blocked),unchanged(oldBlocked),date+' unrelated impediments');
 assert.ok(days.every(d=>d.id!==dedication)&&blocked.every(d=>d.id!==dedication),date+' conditional dedication leaked');
 if(oldDays.some(d=>d.id===dedication))legacyDedicationDays++;
 if(oldBlocked.some(d=>d.id===dedication))legacyDedicationBlocked++;
 for(const d of [...days,...blocked])if(d.id===louise)assert.ok(date.endsWith('-05-09'),date+' Louise wrong date');
 if(JSON.stringify([days,blocked])!==JSON.stringify([oldDays,oldBlocked])){changedDates++;assert.ok(/-(03-15|05-09|10-\d\d)$/.test(date),date+' unexpected changed date');}
 const disabled=e.at(date,'23:59',{enabled:false});
 assert.strictEqual(disabled.days,days,date);assert.equal(disabled.date,date);
 const view=e.at(date,'18:00',{enabled:true}),oldView=legacy.at(date,'18:00',{enabled:true});
 same([view.date,view.phase,view.reason,unchanged(view.days)],[oldView.date,oldView.phase,oldView.reason,unchanged(oldView.days)],date+' hourly resolution changed');
 assert.ok(view.days.length,date);
 if(view.phase==='first-vespers'){evenings++;assert.strictEqual(view.days,e.day(view.date));assert.notEqual(view.date,date);}
 assert.strictEqual(e.day(date),days,date+' immutable day cache');
}
assert.equal(compared,14976);
assert.equal(baseline.digest('hex'),'f0d67bd6c354d08dbc7b5204f9b9db3c6b106eedc5bcabb7e536290cdc7b2599','Exact V0.7.2 baseline reconstructed');
assert.equal((await e.upcoming('day:'+louise,'2026-01-01')).occurrence.date,'2026-05-09');
assert.equal((await e.upcoming('day:'+dedication,'2026-01-01')).occurrence,null);
assert.ok(e.day('2027-06-01').some(d=>d.id==='dedication_of_the_notre_dame_de_paris_cathedral_paris_france'));
console.log('Paris audit differential: '+compared+' dates; '+changedDates+' changed dates; '+legacyDedicationDays+' legacy selectable dedication days; '+legacyDedicationBlocked+' legacy blocked dedication dates; '+evenings+' first-vespers evenings. Exact historical digest verified, no unrelated differences.');
const eveningCases=[
 ['2026-12-24','nativity_of_the_lord','first-vespers'],
 ['2023-12-24','nativity_of_the_lord','first-vespers'],
 ['2028-12-24','nativity_of_the_lord','first-vespers'],
 ['2022-06-23','most_sacred_heart_of_jesus','first-vespers'],
 ['2026-12-26','holy_family_of_jesus_mary_and_joseph','first-vespers'],
 ['2027-01-02','epiphany_of_the_lord','first-vespers'],
 ['2027-01-03','epiphany_of_the_lord','day'],
 ['2027-03-25','thursday_of_the_lords_supper','lords-supper'],
 ['2027-03-26','friday_of_the_passion_of_the_lord','day'],
 ['2027-03-27','holy_saturday','day'],
 ['2027-03-28','easter_sunday','day'],
 ['2027-04-03',e.day('2027-04-04')[0].id,'first-vespers'],
 ['2027-04-04',e.day('2027-04-04')[0].id,'day'],
 ['2027-05-05','ascension_of_the_lord','first-vespers'],
 ['2027-05-15','pentecost_sunday','first-vespers'],
 ['2024-11-02','commemoration_of_all_the_faithful_departed','day'],
 ['2025-11-01','all_saints','day'],
 ['2031-09-13','exaltation_of_the_holy_cross','first-vespers']
];
for(const [date,id,phase] of eveningCases){const result=e.at(date,'18:00');assert.equal(result.days[0].id,id,date);assert.equal(result.phase,phase,date);assert.strictEqual(e.at(date,'17:59',{enabled:false}).days,e.day(date));}
assert.equal(e.at('2026-12-24','17:59').days[0].id,'advent_december_24');
assert.equal(e.at('2026-12-24','19:29',{vespersTime:'19:30'}).phase,'day');
assert.equal(e.at('2026-12-24','19:30',{vespersTime:'19:30'}).phase,'first-vespers');
console.log('Evening reference cases: '+eveningCases.length+' passed (AELF and source-reviewed rubrics).');
for(const [date,id,phase] of eveningCases){
 const view=e.at(date,'18:00'),result=model.realPlan(model.migrate({}),view,e);
 assert.equal(result.selected,'day:'+id,date);
 assert.equal(result.phase,phase,date);
 const notice=model.notificationDetails(model.migrate({}),view,calendarModel,null,result.selected);
 assert.equal(notice.id,'day:'+id,date);assert.equal(notice.date,view.date,date);assert.equal(notice.bg,model.decoration(model.datedEntries(view.days)[0],model.migrate({})).bg,date);
}
console.log('Background real plan tested against resolved reference evenings.');
// Keep the upstream license with the distributed code.
const license=['LICENSE','LICENSE.md','LICENSE.txt'].map(n=>resolve(root,n)).find(existsSync);
if(!license)throw Error('Romcal license file not found');
copyFileSync(license,resolve(outdir,'ROMCAL-LICENSE.txt'));
