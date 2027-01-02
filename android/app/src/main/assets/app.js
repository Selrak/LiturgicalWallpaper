'use strict';
const $=id=>document.getElementById(id), M=LibraryModel, F=FramingModel;
const seasonLabels={ADVENT:'Avent',CHRISTMAS_TIME:'Temps de Noël',LENT:'Carême',PASCHAL_TRIDUUM:'Triduum pascal',EASTER_TIME:'Temps pascal',ORDINARY_TIME:'Temps ordinaire'};
const periodLabels={CHRISTMAS_OCTAVE:'Octave de Noël',DAYS_BEFORE_EPIPHANY:'Avant l’Épiphanie',DAYS_FROM_EPIPHANY:'À partir de l’Épiphanie',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Noël à la Présentation',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Présentation au Jeudi saint',HOLY_WEEK:'Semaine sainte',EASTER_OCTAVE:'Octave de Pâques',EARLY_ORDINARY_TIME:'Première période du temps ordinaire',LATE_ORDINARY_TIME:'Seconde période du temps ordinaire'};
const periodOrder=['CHRISTMAS_OCTAVE','EASTER_OCTAVE','HOLY_WEEK','DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME','CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY'];
const parents={CHRISTMAS_OCTAVE:'CHRISTMAS_TIME',DAYS_BEFORE_EPIPHANY:'CHRISTMAS_TIME',DAYS_FROM_EPIPHANY:'CHRISTMAS_TIME',EASTER_OCTAVE:'EASTER_TIME',EARLY_ORDINARY_TIME:'ORDINARY_TIME',LATE_ORDINARY_TIME:'ORDINARY_TIME',HOLY_WEEK:'LENT',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'CHRISTMAS_TIME',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'LENT'};
let state,personal={},ready=false,confirmedDirect=null,personalEpoch=0,applying=false,queuedPlan=false;
let libraryLoadError=null;try{state=M.migrate(JSON.parse(Native.load()));}catch(e){libraryLoadError=e;state=M.migrate({});}
try{personal=JSON.parse(Native.personal())||{};}catch{}
// Real album rotation (Aujourd’hui only); simulations read it without moving it.
let rotation={},rotationDue='';
try{rotation=JSON.parse(Native.loadRotation())||{};}catch{}
let importWork=null,storageBusy=false,storageData=null;
let mode=['real','date','direct'].includes(state.ui.mode)?state.ui.mode:'real',all=[],current=[],choices=[],selected=null,epoch=0,renderEpoch=0,busy=false,pending=null,draft=null,menu=null,picker=null,editorImage=null,imageEpoch=0;
const [sw,sh]=Native.screen().split('x').map(Number);
const canvas=$('editorCanvas'),ctx=canvas.getContext('2d');canvas.width=sw;canvas.height=sh;
const G=GuideModel,guideOverlay=$('guideOverlay'),guideTrace=$('guideTrace');guideOverlay.width=sw;guideOverlay.height=sh;guideTrace.width=sw;guideTrace.height=sh;
let guides=G.normalize({}),guideDraft=null,guideReference=null,guideDrag=null,guideLoading=false,guideEpoch=0,guideRequest=0;
try{guides=G.normalize(JSON.parse(Native.loadGuides()));}catch{}
const status=s=>{$('status').textContent=s};
const label=(v,map)=>map[v]||v;
const longDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'full',timeZone:'UTC'});
const formatDate=date=>longDate.format(new Date(date+'T00:00:00Z'));
let resultButtons=new Map(),dateDetails=null,dateRequest=0;
const slotKey=()=>selected?.key||'';
let datedContext=null, realDay=null, lastTheme=null;
function dateNow(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function timeNow(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
$('date').value=state.ui.date||dateNow();$('time').value=state.ui.time||timeNow();$('search').value=state.ui.query||'';
function commit(next){if(libraryLoadError)return false;try{if(!Native.save(JSON.stringify(next)))throw Error('Écriture refusée');state=next;return true;}catch(e){status('Erreur de sauvegarde : '+e.message);return false;}}
function remember(){if(!ready)return;commit({...state,ui:{...state.ui,mode,date:$('date').value,time:$('time').value,query:$('search').value,direct:confirmedDirect,slot:slotKey(),optional:selected?.id||null,context:slotKey()}});}
function setMode(m){
 if(m==='real'&&trialActive)restoreToday(true);
 mode=m;
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
 $('dateBox').hidden=m!=='date';$('directBox').hidden=m!=='direct';$('today').hidden=m==='direct';++dateRequest;update(true);
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(!busy)setMode(b.dataset.mode);}));
function displayName(d){const p=M.provenance(d);return CalendarModel.displayName(d)+(p?' ('+p+')':'');}
function writeDisplayName(el,d){
 el.textContent=d.name;
 const suffix=CalendarModel.antiphon(d);
 if(suffix){const em=document.createElement('em');em.textContent=suffix;el.append(' - ',em);}
 const p=M.provenance(d);if(p)el.append(' ('+p+')');
}
function badge(d){const v=M.decoration(d,state);if(!v.letter&&!v.emptyDisc&&!d.kind)return null;const el=document.createElement('span');el.className='rankDisc';el.textContent=v.letter;el.style.backgroundColor=v.bg;el.style.color=v.fg;el.title=v.title;return el;}
function textWithBadge(el,d){const b=badge(d);if(b)el.append(b);const s=document.createElement('span');s.className='entryText';writeDisplayName(s,d);el.append(s);}
function appendReason(parent,id,fragments){
 const reason=document.createElement('span');reason.className='matchReason';
 reason.append('Romcal : ');
 const marks=new Uint8Array(id.length),lower=id.toLowerCase();
 for(const fragment of fragments){
  let start=lower.indexOf(fragment);
  while(start!==-1){
   marks.fill(1,start,start+fragment.length);
   start=lower.indexOf(fragment,start+1);
  }
 }
 for(let start=0;start<id.length;){
  let end=start+1;
  while(end<id.length&&marks[end]===marks[start])end++;
  const part=id.slice(start,end);
  if(marks[start]){
   const mark=document.createElement('mark');mark.textContent=part;reason.append(mark);
  }else reason.append(part);
  start=end;
 }
 parent.append(reason);
}
function appendEntry(list,entry,idFragments=[],direct=false,options=null){
 const button=document.createElement('button');button.type='button';button.dataset.entryColor=M.colorFor(entry,state);
 if(entry.blocked){button.disabled=true;button.classList.add('impeded');}
 const disc=badge(entry);if(disc)button.append(disc);
 const content=document.createElement('span');content.className='resultContent';
 const name=document.createElement('span');name.className='entryText';writeDisplayName(name,entry);
 const category=M.category(entry.key);if(category){const em=document.createElement('em');em.textContent=category==='traditional'?' (traditionnel)':' (non officiel)';name.append(em);}
 content.append(name);
 if(entry.kind||direct)addDetail(content,entry.genericDate||M.genericDate(entry),'genericDate');
 if(!direct&&!entry.kind){
  addDetail(content,[M.decoration(entry,state).title,entry.optional&&entry.rank!=='OPTIONAL_MEMORIAL'&&!M.isCommemoration(entry)?'Facultative':null].filter(Boolean).join(' · '),'genericDate');
  if(entry.moved){addDetail(content,'Date initiale · '+formatDate(entry.moved.date),'dateLine');if(entry.moved.blocker)addDetail(content,'Empêchée par '+entry.moved.blocker,'dateLine');}
 }
 if(entry.blocked){
  if(entry.blocked.blocker)addDetail(content,(entry.kind?'Empêché par : ':'Empêchée par : ')+entry.blocked.blocker,'dateLine');
  if(!entry.kind)addDetail(content,entry.blocked.destination?(entry.blocked.provisional?'Report prévu au : ':'Reportée au : ')+formatDate(entry.blocked.destination):'Omise','dateLine');
 }
 if(idFragments.length)appendReason(content,entry.id,idFragments);
 button.append(content);
 if(!entry.blocked){
  button.addEventListener('click',()=>options?options.choose(entry.key):direct?chooseDirect(entry.key):chooseDated(entry.key));
  (options?.buttons||resultButtons).set(entry.key,{button,content});
 }
 list.append(button);
}
function setDirect(){
 if(mode!=='direct')return;
 const results=M.search(all.filter(e=>M.available(state,e.key)),$('search').value,CalendarModel.displayName),list=document.createDocumentFragment();
 resultButtons=new Map();
 for(const {entry,idFragments} of results)appendEntry(list,entry,idFragments,true);
 $('searchResults').replaceChildren(list);
 $('searchResults').scrollTop=0;
 $('noResults').hidden=!!results.length;
 refreshDirectButtons();
}
function addDetail(parent,text,className){
 const el=document.createElement('span');el.className=className;el.textContent=text;parent.append(el);
 return el;
}
function refreshDirectButtons(prior){
 if(prior!==undefined){
  const old=resultButtons.get(prior);
  if(old){old.button.classList.remove('active');old.button.setAttribute('aria-pressed','false');}
  const choice=resultButtons.get(confirmedDirect);
  if(choice){choice.button.classList.add('active');choice.button.setAttribute('aria-pressed','true');}
 }else for(const [key,{button}] of resultButtons){
  button.classList.toggle('active',key===confirmedDirect);
  button.setAttribute('aria-pressed',String(key===confirmedDirect));
 }
 dateDetails?.remove();
 dateDetails=null;
 if(mode!=='direct')return;
 const choice=resultButtons.get(confirmedDirect);
 if(!choice)return;
 dateDetails=addDetail(choice.content,'','dateDetails');
 dateDetails.setAttribute('aria-live','polite');
 setNextDate();
}
function revealDirect(){
 const list=$('searchResults'),item=resultButtons.get(confirmedDirect)?.button;
 if(item)list.scrollTop=Math.max(0,item.offsetTop-list.clientHeight/3);
}
async function setNextDate(){
 const detail=dateDetails,request=++dateRequest;
 detail.textContent='Calcul de la prochaine date…';
 const isCurrent=()=>detail===dateDetails&&request===dateRequest&&mode==='direct';
 try{
  const result=await Liturgical.upcoming(confirmedDirect,dateNow(),isCurrent);
  if(!result||!isCurrent())return;
  const {occurrence,omitted,endDate}=result;
  detail.replaceChildren();
  for(const entry of omitted){
   const reason=entry.blocker?' · Empêchée par '+entry.blocker:'';
   addDetail(detail,'Omise le '+formatDate(entry.date)+reason,'dateLine');
  }
  if(!occurrence){
   addDetail(detail,'Aucune occurrence trouvée jusqu’au '+formatDate(endDate),'dateLine');
   return;
  }
  const {date,optional,moved}=occurrence;
  const start=!confirmedDirect.startsWith('day:');
  if(moved){
   addDetail(detail,'Date initiale · '+formatDate(moved.date),'dateLine');
   if(moved.blocker)addDetail(detail,'Empêchée par '+moved.blocker,'dateLine');
  }
  const prefix=moved?'Reportée au ':start?'Prochain début · ':'Prochaine date · ';
  addDetail(detail,prefix+formatDate(date)+(optional?' · facultative':''),'dateLine');
 }catch(e){if(isCurrent())detail.textContent='Prochaine date indisponible : '+e.message;}
}
function chooseDirect(key){
 if(busy)return;
 const prior=confirmedDirect;
 confirmedDirect=key;
 if(prior!==key)refreshDirectButtons(prior);
 update(true);
}
function contextSlots(d){
 return M.contextKeys(state,d).map(key=>{
  const [kind,id]=key.split(':');
  return {key,name:kind==='day'?displayName(d):label(id,kind==='period'?periodLabels:seasonLabels)};
 });
}
function daySlots(d){return M.fallbackSlots(d,contextSlots(d));}
const themeColors={WHITE:['#f4f2ec','#fff1d2',true],RED:['#39171c','#ffb8b8',false],GREEN:['#17281f','#b7edbd',false],PURPLE:['#271b35','#d4b8fa',false],ROSE:['#f4dce4','#ffd0df',true],BLACK:['#101010','#dedede',false],GOLD:['#c69b3e','#ffe29a',true]};
function applyTheme(){
 const trialColor=trialActive?Native.trialColor():'';
 const color=Object.prototype.hasOwnProperty.call(themeColors,trialColor)?trialColor:M.themeColor(state,realDay);
 const p=themeColors[color];
 if(lastTheme===color)return;
 document.documentElement.dataset.liturgicalColor=color;
 if(typeof Native.theme==='function')Native.theme(p[0],p[1],p[2]);
 lastTheme=color;
}
function instant(date,time){
 return Liturgical.at(date,time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
}
function refreshTheme(apply=true){
 const now=instant(dateNow(),timeNow());
 todayKey=now.contextKey+'|'+now.phase;
 realDay=M.todayChoice(M.blockSeasons(contextualEntries(now.days),Liturgical.impeded(now.date),now.days),state.ui,now.contextKey);
 if(apply)applyTheme();
}
function contextualEntries(days){
 const output=M.datedEntries(days);
 const seen=new Set(output.map(d=>d.key));
 for(const day of days){
  for(const slot of contextSlots(day)){
   if(seen.has(slot.key))continue;
   const entry=all.find(e=>e.key===slot.key);
   if(entry){output.push(entry);seen.add(slot.key);}
  }
 }
 return output;
}
function buildDatedContext(date,time,showBlocked){
 const view=instant(date,time),days=view.days,impeded=Liturgical.impeded(view.date);
 return {date:view.contextKey,civilDate:date,effectiveDate:view.date,phase:view.phase,reason:view.reason,days,entries:M.blockSeasons(contextualEntries(days),impeded,days),
  blocked:showBlocked?impeded.map(d=>({...d,key:'day:'+d.id})):[]};
}
function renderDatedEntries(context,container,buttons,choice,choose){
 const list=document.createDocumentFragment(),options={buttons,choose};
 for(const entry of context.entries.filter(e=>!e.kind))appendEntry(list,entry,[],false,options);
 for(const entry of context.blocked||[])appendEntry(list,entry,[],false,options);
 for(const entry of context.entries.filter(e=>e.kind))appendEntry(list,entry,[],false,options);
 container.replaceChildren(list);
 markDatedChoice(buttons,choice);
}
function markDatedChoice(buttons,choice){
 for(const [key,{button}] of buttons){button.classList.toggle('active',key===choice);button.setAttribute('aria-pressed',String(key===choice));}
}
function describeDatedContext(container,context){
 container.textContent=formatDate(context.civilDate);
 const message=context.phase==='first-vespers'?'Premières vêpres · '+formatDate(context.effectiveDate):
  context.phase==='lords-supper'?'Entrée dans le Triduum · heure conventionnelle':
  M.pref(state,'vespers')&&['equal-precedence','current-precedence'].includes(context.reason)?'Vêpres du jour conservées · préséance':'';
 if(message)container.append(Object.assign(document.createElement('span'),{className:'eveningNote',textContent:message}));
}
function renderDated(){
 if(!datedContext)return;
 resultButtons=new Map();
 renderDatedEntries(datedContext,$('searchResults'),resultButtons,slotKey(),chooseDated);
}
function present(d,apply=false){
 selected=d;choices=d?daySlots(d):[];
 applyTheme();
 if(d?.kind&&mode!=='direct'&&datedContext){
  const source=contextSlots(datedContext.days[0]);const index=source.findIndex(e=>e.key===d.key);
  if(index>=0)choices=source.slice(index);
 }
 if(d)writeDisplayName($('imageTarget'),d);else $('imageTarget').textContent='Choisir un élément dans la liste.';
 if(mode!=='direct')renderDated();
 syncRotation();renderPreviews();remember();
 if(mode==='real'){syncNotification();if(apply)applyEffective();}
}
function chooseDated(key){
 if(busy||!datedContext)return;
 const d=datedContext.entries.find(e=>e.key===key&&!e.blocked);if(!d)return;
 const context={date:datedContext.date,key};
 const ui={...state.ui,[mode==='real'?'realChoice':'dateChoice']:context};
 if(!commit({...state,ui}))return;
 if(mode==='real')realDay=d;
 present(d,true);
}
async function update(apply=false){
 const turn=++epoch;
 try{
  refreshTheme(false);if(turn!==epoch)return;
  if(mode==='direct'){
   datedContext=null;
   const d=all.find(a=>a.key===confirmedDirect&&M.available(state,a.key));
   if(!d)confirmedDirect=null;
   setDirect();present(d||null,apply);revealDirect();return;
  }
  const date=mode==='real'?dateNow():$('date').value;if(!date){datedContext=null;present(null);return;}
  const time=mode==='real'?timeNow():$('time').value;if(!time){datedContext=null;present(null);return;}
  // Impeded celebrations are listed in Aujourd’hui too (user decision of 18/12/2026), greyed and inactive.
  const context=buildDatedContext(date,time,true);if(turn!==epoch)return;
  datedContext=context;
  const saved=state.ui[mode==='real'?'realChoice':'dateChoice'];
  const legacy=context.phase==='day'&&state.ui.mode===mode&&!saved&&state.ui.optional?'day:'+state.ui.optional:null;
  const preferred=saved?.date===context.date?saved.key:legacy;
  const d=mode==='real'?M.todayChoice(context.entries,state.ui,context.date):M.contextChoice(context.entries,preferred);
  describeDatedContext($('today'),context);
  syncCalendarDateLabel();
  present(d,apply);
 }catch(e){if(turn===epoch){selected=null;choices=[];datedContext=null;applyTheme();$('today').textContent='Erreur du moteur : '+e.message;$('searchResults').replaceChildren();renderPreviews();status(e.message);}}
}
$('date').addEventListener('change',()=>update(true));$('time').addEventListener('change',()=>update(true));
// Calendar consultation: no persistence, selection or wallpaper writes until validation.
let calendarDraft=null,calendarPicker=null,calendarButtons=new Map(),calendarMarkers=new Map();
function syncCalendarDateLabel(){
 const date=$('date').value;$('openCalendar').textContent=date?formatDate(date):'Choisir une date';
}
function calendarOpen(){return calendarDraft!==null;}
function calendarDayMarker(day){
 if(!calendarDraft)return;
 const date=CalendarModel.localDate(day.dateObj),time=calendarDraft.time,key=date+'T'+time;
 try{
  let marker=calendarMarkers.get(key);
  if(!marker){marker=CalendarModel.marker(state,Liturgical,date,time,M);if(calendarMarkers.size>=1024)calendarMarkers.clear();calendarMarkers.set(key,marker);}
  const dot=document.createElement('span');dot.className='calendarDot';dot.style.backgroundColor=marker.color;
  dot.setAttribute('aria-hidden','true');day.append(dot);
  day.title=marker.label;day.setAttribute('aria-label',formatDate(date)+' · '+marker.label);
 }catch(e){day.title='Date indisponible';}
}
function refreshCalendar(){
 if(!calendarDraft)return;
 const d=calendarDraft;
 try{
  const context=buildDatedContext(d.date,d.time,true);
  const preferred=d.context?.date===context.date?d.choice:state.ui.dateChoice?.date===context.date?state.ui.dateChoice.key:null;
  d.context=context;d.choice=M.contextChoice(context.entries,preferred)?.key||null;
  describeDatedContext($('calendarDayTitle'),context);$('calendarError').textContent='';
  calendarButtons=new Map();
  renderDatedEntries(context,$('calendarResults'),calendarButtons,d.choice,key=>{
   if(!calendarDraft||calendarDraft.context!==context||!context.entries.some(e=>e.key===key&&!e.blocked))return;
   calendarDraft.choice=key;markDatedChoice(calendarButtons,key);
  });
  $('calendarResults').scrollTop=0;$('calendarConfirm').disabled=!d.choice;
 }catch(e){
  d.context=null;d.choice=null;$('calendarDayTitle').textContent='';$('calendarResults').replaceChildren();
  $('calendarError').textContent='Date indisponible : '+e.message;$('calendarConfirm').disabled=true;
 }
}
function selectCalendarDate(date){
 if(!calendarDraft||!date)return;
 calendarDraft.date=date;$('calendarNativeDate').value=date;refreshCalendar();
}
function openCalendar(){
 if(!ready||busy||calendarOpen())return;
 calendarDraft={date:$('date').value||dateNow(),time:$('time').value||timeNow(),context:null,choice:null};
 calendarMarkers=new Map();$('calendarTime').value=calendarDraft.time;$('calendarNativeDate').value=calendarDraft.date;
 $('calendarDialog').hidden=false;$('mainView').inert=true;
 $('calendarFallback').hidden=true;$('calendarHost').hidden=false;
 try{
  if(typeof flatpickr!=='function'||!flatpickr.l10ns.fr)throw Error('Calendrier indisponible');
  calendarPicker=flatpickr($('calendarPickerInput'),{
   inline:true,disableMobile:true,clickOpens:false,allowInput:false,monthSelectorType:'dropdown',
   locale:{...flatpickr.l10ns.fr,firstDayOfWeek:0},dateFormat:'Y-m-d',defaultDate:calendarDraft.date,
   appendTo:$('calendarHost'),
   onDayCreate:(_dates,_text,_fp,day)=>calendarDayMarker(day),
   onChange:(_dates,date)=>selectCalendarDate(date)
  });
 }catch(e){
  if(calendarPicker)calendarPicker.destroy();calendarPicker=null;
  $('calendarHost').hidden=true;$('calendarFallback').hidden=false;
 }
 refreshCalendar();
}
function closeCalendar(){
 if(!calendarDraft)return;
 resetCalendarSwipe();
 if(calendarPicker){calendarPicker.destroy();calendarPicker=null;}
 calendarDraft=null;calendarMarkers.clear();calendarButtons.clear();
 $('calendarResults').replaceChildren();$('calendarDialog').hidden=true;$('mainView').inert=false;
 $('openCalendar').focus({preventScroll:true});
}
function confirmCalendar(){
 if(!calendarDraft||!calendarDraft.context||!calendarDraft.choice||busy)return;
 const d=calendarDraft;
 if(!commit({...state,ui:{...state.ui,date:d.date,time:d.time,dateChoice:{date:d.context.date,key:d.choice}}})){
  $('calendarError').textContent='Sauvegarde refusée ; choix non appliqué.';return;
 }
 $('date').value=d.date;$('time').value=d.time;
 closeCalendar();syncCalendarDateLabel();update(true);
}
// Swipe over the days to change month (left or up = next). A strip of three month grids follows
// the finger, so both months are visible with their border under the finger; release settles on one.
let calendarSwipe=null,calendarSwipeClick=false;
const calendarDays=()=>$('calendarHost').querySelector('.flatpickr-days');
function monthSnapshot(offset){
 calendarPicker.changeMonth(offset);const grid=calendarDays().querySelector('.dayContainer').cloneNode(true);calendarPicker.changeMonth(-offset);
 return grid;
}
function startCalendarStrip(s){
 const days=calendarDays();if(!days)return;
 const w=days.clientWidth,h=days.clientHeight,real=days.querySelector('.dayContainer');
 const frame=document.createElement('div');frame.className='calendarStrip';
 const strip=document.createElement('div');strip.className='calendarStripTrack'+(s.axis==='y'?' vertical':'');
 for(const grid of [monthSnapshot(-1),real.cloneNode(true),monthSnapshot(1)]){
  const panel=document.createElement('div');panel.className='calendarStripPanel';panel.style.width=w+'px';panel.style.height=h+'px';panel.append(grid);strip.append(panel);
 }
 frame.append(strip);days.append(frame);real.style.visibility='hidden';
 s.strip={frame,strip,real,size:s.axis==='x'?w:h};
}
function placeCalendarStrip(s,d,animate){
 const t=s.strip;if(!t)return;
 t.strip.style.transition=animate?'transform .2s ease-out':'none';
 const offset=-t.size+Math.max(-t.size,Math.min(t.size,d));
 t.strip.style.transform=s.axis==='x'?'translateX('+offset+'px)':'translateY('+offset+'px)';
}
// Remove a strip left by a gesture whose end was never delivered (finger lifted elsewhere).
function resetCalendarSwipe(){
 const s=calendarSwipe;calendarSwipe=null;
 if(s?.strip){s.strip.frame.remove();s.strip.real.style.visibility='';}
}
$('calendarHost').addEventListener('pointerdown',e=>{
 if(!calendarPicker||!e.isPrimary||!e.target.closest('.flatpickr-days'))return;
 if(calendarSwipe&&!calendarSwipe.settling)resetCalendarSwipe();
 if(calendarSwipe)return;
 calendarSwipe={id:e.pointerId,x:e.clientX,y:e.clientY,axis:null,strip:null};calendarSwipeClick=false;
});
$('calendarHost').addEventListener('pointermove',e=>{
 const s=calendarSwipe;if(!s||s.id!==e.pointerId||s.settling)return;
 const dx=e.clientX-s.x,dy=e.clientY-s.y;
 if(!s.axis&&Math.hypot(dx,dy)>10){
  s.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';calendarSwipeClick=true;
  // Keep receiving the gesture when the finger leaves the grid or the screen.
  try{$('calendarHost').setPointerCapture(e.pointerId);}catch{}
  startCalendarStrip(s);
 }
 if(s.axis)placeCalendarStrip(s,s.axis==='x'?dx:dy,false);
});
function endCalendarSwipe(e,cancel){
 const s=calendarSwipe;if(!s||s.id!==e.pointerId||s.settling)return;
 if(!s.strip){calendarSwipe=null;return;}
 const d=s.axis==='x'?e.clientX-s.x:e.clientY-s.y,dir=!cancel&&Math.abs(d)>Math.min(60,s.strip.size*.25)?(d<0?1:-1):0;
 s.settling=true;placeCalendarStrip(s,-dir*s.strip.size,true);
 const finish=()=>{
  if(calendarSwipe!==s)return;calendarSwipe=null;
  s.strip.frame.remove();s.strip.real.style.visibility='';
  if(dir&&calendarPicker)calendarPicker.changeMonth(dir);
 };
 s.strip.strip.addEventListener('transitionend',finish,{once:true});setTimeout(finish,260);
}
$('calendarHost').addEventListener('pointerup',e=>endCalendarSwipe(e,false));
$('calendarHost').addEventListener('pointercancel',e=>endCalendarSwipe(e,true));
$('calendarHost').addEventListener('lostpointercapture',e=>endCalendarSwipe(e,false));
// A swipe must not also select the day under the finger.
$('calendarHost').addEventListener('click',e=>{if(calendarSwipeClick){e.preventDefault();e.stopImmediatePropagation();calendarSwipeClick=false;}},true);
// Only the click that immediately follows a swipe is ignored.
$('calendarHost').addEventListener('pointerup',()=>{if(calendarSwipeClick)setTimeout(()=>{calendarSwipeClick=false;},350);});
$('openCalendar').addEventListener('click',openCalendar);
$('calendarCancel').addEventListener('click',closeCalendar);
$('calendarConfirm').addEventListener('click',confirmCalendar);
$('calendarToday').addEventListener('click',()=>{if(calendarDraft){const date=dateNow();if(calendarPicker)calendarPicker.setDate(date,false);selectCalendarDate(date);}});
$('calendarNativeDate').addEventListener('change',()=>selectCalendarDate($('calendarNativeDate').value));
$('calendarTime').addEventListener('change',()=>{
 if(!calendarDraft||!$('calendarTime').value)return;
 calendarDraft.time=$('calendarTime').value;calendarMarkers.clear();
 if(calendarPicker)calendarPicker.redraw();refreshCalendar();
});
syncCalendarDateLabel();
$('search').addEventListener('input',()=>{setDirect();remember()});
function chain(){return choices.map(a=>a.key);}
// The list is the only manually routed touch zone. Elsewhere the WebView pans normally.
const resultList=$('searchResults');
let listDrag=null,suppressListClick=false,flingFrame=0;
function listTarget(){
 const v=window.visualViewport;
 const viewport=v?{left:v.offsetLeft,top:v.offsetTop,right:v.offsetLeft+v.width,bottom:v.offsetTop+v.height}:{left:0,top:0,right:window.innerWidth,bottom:window.innerHeight};
 const statusRect=$('status').getBoundingClientRect();
 return M.listScrollTarget(resultList.getBoundingClientRect(),viewport,resultList.scrollHeight,resultList.clientHeight,statusRect);
}
function stopListFling(){if(flingFrame)cancelAnimationFrame(flingFrame);flingFrame=0;}
document.addEventListener('pointerdown',stopListFling,{capture:true,passive:true});
function scrollDragTarget(target,delta){
 const el=target==='list'?resultList:document.scrollingElement;
 const before=el.scrollTop;el.scrollTop+=delta;
 return el.scrollTop!==before;
}
resultList.addEventListener('pointerdown',e=>{
 if(!e.isPrimary)return;
 suppressListClick=false;
 if(e.pointerType!=='touch'||busy)return;
 listDrag={...M.beginDrag(e.pointerId,e.clientY,listTarget()),time:e.timeStamp,velocity:0};
},{passive:true});
resultList.addEventListener('pointermove',e=>{
 if(!listDrag||listDrag.pointerId!==e.pointerId)return;
 const old=listDrag,next=M.moveDrag(old,e.clientY);
 if(!next.drag.dragging)return;
 // Touch pointers already have implicit capture on the original descendant.
 // Transferring it to the list bubbles lostpointercapture from that descendant,
 // which would terminate this drag after its first move. Retain the original capture.
 if(!old.dragging)suppressListClick=true;
 e.preventDefault();
 scrollDragTarget(old.target,next.delta);
 const dt=Math.max(1,e.timeStamp-old.time);
 listDrag={...next.drag,time:e.timeStamp,velocity:Math.max(-2.8,Math.min(2.8,old.dragging?.65*old.velocity+.35*next.delta/dt:next.delta/dt))};
});
function finishListDrag(e){
 if(!listDrag||listDrag.pointerId!==e.pointerId)return;
 const old=listDrag;listDrag=null;
 if(e.type!=='pointerup'||!old.dragging||e.timeStamp-old.time>100||Math.abs(old.velocity)<.15)return;
 // Keep the same target during the short inertial tail, stopping at its edge.
 let velocity=old.velocity,previous=performance.now(),remainder=0;
 function step(now){
  const dt=Math.min(32,Math.max(0,now-previous));previous=now;
  remainder+=velocity*dt;const pixels=Math.trunc(remainder);remainder-=pixels;
  velocity*=Math.exp(-dt/155);
  if((pixels&&!scrollDragTarget(old.target,pixels))||Math.abs(velocity)<.035){flingFrame=0;return;}
  flingFrame=requestAnimationFrame(step);
 }
 flingFrame=requestAnimationFrame(step);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])resultList.addEventListener(type,finishListDrag);
resultList.addEventListener('click',e=>{if(suppressListClick&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppressListClick=false;}},{capture:true});
// Never show an internal key: an album outside the current chain is named from the full catalogue.
function slotName(k){
 const c=choices.find(a=>a.key===k);if(c?.name)return c.name;
 const e=all.find(a=>a.key===k);if(e)return e.kind?e.name:displayName(e);
 return 'Célébration inconnue';
}
function paint(c,image,r){
 const g=c.getContext('2d');g.imageSmoothingQuality='high';g.fillStyle=r?.fillColor||'#000';g.fillRect(0,0,c.width,c.height);
 if(!image||!r)return;
 const i=F.imageRect(r,c.width,c.height,image.naturalWidth,image.naturalHeight),cr=M.cropRect(r);
 g.save();if(!M.isFullCrop(cr)){const q=F.cropRect(cr,i);g.beginPath();g.rect(q.left,q.top,q.w,q.h);g.clip();}
 g.drawImage(image,i.left,i.top,i.w,i.h);g.restore();
}
function previewState(){return mode==='real'?state:M.trialState(state);}
function inheritedFor(screen){return M.fallbackSource(previewState(),screen,chain(),slotKey(),rotation);}
// Real deadlines only: the key of each deadline makes repeated calls harmless.
function rotationContext(){
 if(mode!=='real'||!datedContext)return null;
 return {litDate:datedContext.effectiveDate,civilDate:dateNow(),time:timeNow()};
}
function syncRotation(){
 const ctx=rotationContext();if(!ctx||!selected||!choices.length)return;
 saveTodayRotation(chain(),ctx);
}
function saveTodayRotation(keys,ctx){
 const next=M.rotate(state,rotation,keys,ctx),due=M.nextDue(state,keys,ctx)||'';
 if(JSON.stringify(next)===JSON.stringify(rotation)&&due===rotationDue)return;
 try{if(Native.saveRotation(JSON.stringify(next),due)){rotation=next;rotationDue=due;}else status('État de rotation non enregistré.');}catch(e){status('Rotation : '+e.message);}
}
const badgeIcons={
 album:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><rect x="7.5" y="2.5" width="14" height="14" rx="2"/><rect x="2.5" y="7.5" width="14" height="14" rx="2" fill="#000"/><path d="M4.5 19.5l4-5 3 3.5 2-2.2 2.5 3.7z" fill="#fff" stroke="none"/></svg>',
 hours:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
 daily:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
 occurrence:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff"/><path d="M9 6.5h7v2.4h-4.4v2.6h3.8v2.3h-3.8v4.7H9z" fill="#111"/></svg>',
 random:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h3.5c4.5 0 6.5 12 11 12H21M3 18h3.5c4.5 0 6.5-12 11-12H21M18 3l3 3-3 3M18 15l3 3-3 3"/></svg>'
};
// Indicators only, never a liturgical rank: nothing for a single photo or the fixed mode frequency.
function showBadges(el,album){
 const many=!!album&&album.photos.length>1;el.hidden=!many;el.replaceChildren();if(!many)return;
 const parts=['album'];if(album.mode!=='fixed'){parts.push(album.mode);if(album.order==='random')parts.push('random');}
 for(const p of parts){const s=document.createElement('span');s.innerHTML=badgeIcons[p];el.append(s.firstChild);if(p==='hours'){const b=document.createElement('b');b.textContent=album.hours+'h';el.append(b);}}
 el.setAttribute('aria-label','Album de '+album.photos.length+' images');
}
function previewAvailability(screen,cap){
 const slot=slotKey();
 $('edit'+cap).disabled=busy||!slot;
 $('remove'+cap).disabled=busy||!M.album(state,screen,slot);
 $('use'+cap).disabled=busy;
 const inherited=inheritedFor(screen);
 $('editFallback'+cap).disabled=busy||!inherited;
 $('removeFallback'+cap).disabled=busy||!inherited;
}
function renderPreviews(){
 showTrial();
 const turn=++renderEpoch,slot=slotKey();
 for(const screen of M.screens){
  const cap=screen==='home'?'Home':'Lock',c=$(screen+'Canvas'),ownAlbum=slot?M.album(state,screen,slot):null,broken=M.broken(ownAlbum);
  // An album with every photo hidden is in error: shown with a warning, skipped by the fallback rules.
  const own=broken?{album:ownAlbum,record:(({id,x,y,z})=>({id,x,y,z}))(ownAlbum.photos[0])}:slot?M.find(state,screen,[slot],rotation):null,r=own?.record;
  showBadges($(screen+'Badges'),own?.album);$(screen+'Warning').hidden=!broken;
  c.width=240;c.height=Math.round(240*sh/sw);paint(c,null,null);
  previewAvailability(screen,cap);
  $(screen+'Empty').hidden=!!r;
  if(r){const i=new Image();i.onload=()=>{if(turn===renderEpoch)paint(c,i,r)};i.onerror=()=>{if(turn===renderEpoch){$(screen+'Empty').hidden=false;$(screen+'Empty').textContent='Image indisponible';}};i.src='/image/'+r.id;}else $(screen+'Empty').textContent='Aucun';
  const effective=M.effectiveImage(previewState(),screen,chain(),rotation);
  $(screen+'Effective').textContent=(broken?'⚠ Album inactif (toutes les images masquées) · ':'')+(inheritedFor(screen)?.broken?'⚠ Repli « '+slotName(inheritedFor(screen).slot)+' » inactif (toutes les images masquées) · ':'')+(!M.enabled(previewState(),screen)?'Désactivé · fond personnel':effective?(effective.slot===slot?'Image propre':'Fond de repli : '+slotName(effective.slot)):M.pref(state,'missing')&&slot?'Fond manquant · PIP':'Fond personnel');
  const fallback=inheritedFor(screen),fc=$('fallback'+cap+'Canvas'),empty=$('fallback'+cap+'Empty');
  $('fallback'+cap).hidden=!fallback;showBadges($('fallback'+cap+'Badges'),fallback?.album);$('fallback'+cap+'Warning').hidden=!fallback?.broken;
  empty.hidden=true;fc.width=240;fc.height=Math.round(240*sh/sw);paint(fc,null,null);
  if(fallback){
   const image=new Image();
   image.onload=()=>{if(turn===renderEpoch)paint(fc,image,fallback.record);};
   image.onerror=()=>{if(turn===renderEpoch)empty.hidden=false;};
   image.src='/image/'+fallback.record.id;
  }
  $('use'+cap).checked=M.enabled(state,screen);
 }
 $('gettingStarted').hidden=Object.keys(state.associations).length>0;
 // Chains: between the main previews for this celebration's linked album, and between the smaller
 // fallback previews when both screens inherit the same linked album.
 const fl=inheritedFor('lock'),fh=inheritedFor('home'),own=!!slot&&M.linked(state,slot);
 const inherited=!!fl&&!!fh&&fl.slot===fh.slot&&M.linked(state,fl.slot);
 placeChain('linkChain',own,'editLock','Même album sur les deux écrans');
 placeChain('fallbackChain',inherited,'editFallbackLock','Album lié hérité de « '+(fl?slotName(fl.slot):'')+' »');
}
// Centre a chain vertically on the given preview, in the middle of the two columns.
function placeChain(id,show,anchor,label){
 const chainEl=$(id);chainEl.hidden=!show;if(!show)return;
 chainEl.setAttribute('aria-label',label);
 const box=chainEl.parentElement.getBoundingClientRect(),r=$(anchor).getBoundingClientRect();
 chainEl.style.top=(r.top-box.top+r.height/2)+'px';
}
function setBusy(v){
 busy=v;showTrial();
 if(!v&&window.resumeWebImage)queueMicrotask(window.resumeWebImage);
 $('mainView').classList.toggle('busy',v);for(const screen of M.screens)previewAvailability(screen,screen==='home'?'Home':'Lock');for(const id of ['date','time','openCalendar','search','preferences','notificationOpen','prefMissing','prefTraditional','prefSubdivisions','prefGold','prefVespers','captionOpen','vespersTime','permission','syncPersonal','setHome','setLock','adopt'])$(id).disabled=v;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=v);$('searchResults').inert=v;$('vespersTime').disabled=v||!M.pref(state,'vespers');}
function openFor(screen,slot=slotKey()){
 if(busy||!slot)return;
 const dest={screen,slot,personal:false};
 if(M.album(state,screen,slot))openAlbum(dest);else openPicker(dest,false,true);
}
function openPicker(dest,replace=false,many=false){picker={dest,replace,many};$('webPick').hidden=!!dest.personal;$('picker').hidden=false;}
function closePicker(){$('picker').hidden=true;picker=null;}
$('cancelPicker').addEventListener('click',closePicker);
document.querySelectorAll('[data-picker]').forEach(b=>b.addEventListener('click',()=>{
 if(!picker||busy)return;pending=picker;closePicker();setBusy(true);if(pending.many)Native.pickMany(b.dataset.picker);else Native.pick(b.dataset.picker);
}));
// Album screen: settings, selection (short press) and reordering (long press, then drag).
let albumSelection=new Set(),albumDrag=null,albumEpoch=0,albumMulti=false;
const screenNames={home:'Accueil',lock:'Verrouillage'};
function setAlbumMulti(on){albumMulti=on;if(!on)albumSelection=new Set();refreshAlbumState();}
function openAlbum(dest){
 menu=dest;albumSelection=new Set();albumMulti=false;$('albumStatus').textContent='';
 $('mainView').inert=true;$('albumScreen').hidden=false;renderAlbum();
}
function closeAlbum(){
 if(!menu)return;menu=null;albumDrag=null;$('albumScreen').hidden=true;$('mainView').inert=false;
 renderPreviews();applyEffective();
}
function thumb(item,photo){const c=document.createElement('canvas');c.width=9;c.height=Math.round(9*sh/sw);item.append(c);item.thumbPhoto=photo;}
// Draw at the real device resolution once the grid is laid out: a fixed small canvas looked blurry.
function paintThumbs(){
 const turn=albumEpoch,ratio=window.devicePixelRatio||1;
 for(const item of $('albumGrid').querySelectorAll('.albumItem')){
  const c=item.querySelector('canvas'),photo=item.thumbPhoto,w=Math.max(1,Math.round(c.getBoundingClientRect().width*ratio));
  c.width=w;c.height=Math.round(w*sh/sw);
  // Decoded thumbnails are kept (bounded): a re-render paints at once instead of flashing black.
  const cached=thumbCache.get(photo.id);
  if(cached){thumbCache.delete(photo.id);thumbCache.set(photo.id,cached);paint(c,cached,photo);continue;}
  paint(c,null,null);
  const i=new Image();i.onload=()=>{thumbCache.set(photo.id,i);while(thumbCache.size>32)thumbCache.delete(thumbCache.keys().next().value);if(turn===albumEpoch)paint(c,i,photo);};i.src='/thumb/'+photo.id;
 }
}
const thumbCache=new Map();
function renderAlbum(){
 const d=menu;if(!d)return;
 const album=M.album(state,d.screen,d.slot);
 if(!album){closeAlbum();return;}
 ++albumEpoch;
 const isLinked=M.linked(state,d.slot);
 $('albumTitle').textContent=isLinked?'Album · Verrouillage et accueil':'Album · '+screenNames[d.screen];
 $('albumTarget').textContent=slotName(d.slot)+(d.slot!==slotKey()?' · fond de repli':'')+(isLinked?' · miniatures cadrées pour l’écran '+screenWord[d.screen]:'');
 $('albumLinked').checked=isLinked;
 $('albumMode').value=album.mode;$('albumHours').value=String(album.hours);$('albumOrder').value=album.order;
 const many=album.photos.length>1;
 $('albumHours').hidden=$('albumHoursLabel').hidden=album.mode!=='hours';
 $('albumOrder').hidden=$('albumOrderLabel').hidden=album.mode==='fixed';
 const current=M.currentPhoto(album,M.rotationOf(rotation,state,d.screen,d.slot));
 $('albumInfo').textContent=M.broken(album)?'⚠ Toutes les images sont masquées : l’album est inactif. Le fond de repli, le PIP ou le fond personnel s’applique à sa place.':many&&album.mode!=='fixed'?'La rotation réelle avance seulement aux échéances d’Aujourd’hui ; les simulations montrent l’image en cours. Les images masquées restent dans l’album mais sont sautées.':'';
 $('albumInfo').classList.toggle('albumError',M.broken(album));
 const list=document.createDocumentFragment();
 for(const [n,p] of album.photos.entries()){
  const item=document.createElement('div');item.className='albumItem';item.dataset.pid=p.pid;item.setAttribute('role','option');
  item.classList.toggle('selected',albumSelection.has(p.pid));item.setAttribute('aria-selected',String(albumSelection.has(p.pid)));
  thumb(item,p);
  // Fixed mode: hidden marks are kept for a later rotation, but not shown.
  if(p.skip&&album.mode!=='fixed'){item.classList.add('skipped');const eye=document.createElement('span');eye.className='albumSkipped';eye.innerHTML=skipIcon;item.append(eye);item.setAttribute('aria-label','Masquée dans la rotation');}
  const num=document.createElement('span');num.className='albumNumber';num.textContent=String(n+1);item.append(num);
  if(p.pid===current?.pid){const m=document.createElement('span');m.className='albumMark';m.textContent=album.mode==='fixed'||!many?'Image fixe':'En cours';item.append(m);}
  list.append(item);
 }
 $('albumGrid').replaceChildren(list);paintThumbs();refreshAlbumState();
}
// Selection changes touch classes only: no rebuild, no repaint of the thumbnails.
function refreshAlbumState(){
 const d=menu,album=d&&M.album(state,d.screen,d.slot);if(!album)return;
 const many=album.photos.length>1;
 for(const item of $('albumGrid').querySelectorAll('.albumItem')){const on=albumSelection.has(item.dataset.pid);item.classList.toggle('selected',on);item.setAttribute('aria-selected',String(on));}
 $('albumGrid').classList.toggle('multi',albumMulti);
 $('albumMultiBar').hidden=!albumMulti;$('albumCount').textContent=albumSelection.size+' sélectionnée'+(albumSelection.size>1?'s':'');
 $('albumHint').textContent=albumMulti?'Toucher : cocher ou décocher. Appui long puis glisser : réordonner.':'Toucher : sélectionner une image. Appui long : sélection multiple. Appui long puis glisser : réordonner.';
 for(const id of [...albumSelection])if(!album.photos.some(p=>p.pid===id))albumSelection.delete(id);
 $('albumFrame').disabled=albumSelection.size!==1;$('albumRemove').disabled=!albumSelection.size;
 $('albumFixed').hidden=album.mode!=='fixed'||!many;$('albumFixed').disabled=albumSelection.size!==1;
 const chosen=album.photos.filter(p=>albumSelection.has(p.pid));
 $('webOrigin').disabled=chosen.length!==1;
 $('albumSkip').hidden=album.mode==='fixed';$('albumSkip').disabled=!chosen.length;$('albumSkip').textContent=chosen.length&&chosen.every(p=>p.skip)?'Montrer':'Masquer';
}
const screenWord={home:'d’accueil',lock:'de verrouillage'},otherScreen=t=>t==='lock'?'home':'lock';
let choiceEnd=null;
// Android reads the immediate Boolean from onSystemBack. Only the decision is asynchronous.
function choose(title,text,options,cancelLabel='Annuler',figure=false){
 if(choiceEnd)return Promise.resolve(null);
 const dialog=$('choice');
 return new Promise(done=>{
  $('choiceTitle').textContent=title;
  $('choiceText').textContent=text;
  $('choiceText').hidden=!text;
  $('choiceFigure').hidden=!figure;
  const end=value=>{
   if(choiceEnd!==end)return;
   choiceEnd=null;dialog.close();done(value);
  };
  const button=(value,label)=>{
   const b=document.createElement('button');
   b.textContent=label;b.onclick=()=>end(value);return b;
  };
  const cancel=button(null,cancelLabel);
  cancel.className='secondary';cancel.autofocus=true;
  $('choiceButtons').replaceChildren(cancel,...options.map(([value,label])=>button(value,label)));
  dialog.oncancel=e=>{e.preventDefault();end(null);};
  choiceEnd=end;
  dialog.showModal();
 });
}
function askAction(title,text,action,cancelLabel){
 return choose(title,text,[[true,action]],cancelLabel);
}
const modeWords={fixed:'fixe',occurrence:'à chaque occurrence',daily:'quotidienne'};
function rotationWords(screen,slot){
 const a=M.album(state,screen,slot),cur=M.currentPhoto(a,M.rotationOf(rotation,state,screen,slot));
 return (a.mode==='hours'?'toutes les '+a.hours+' h':modeWords[a.mode])+(a.order==='random'?', aléatoire':'')+', image '+(a.photos.findIndex(p=>p.pid===cur?.pid)+1)+'/'+a.photos.length;
}
// What a screen shows when the album of this slot is not there: the next album down the chain.
function inheritedWords(screen,slot){
 const later=M.eligible(state,M.orderedSlots(chain(),slot)).slice(1),f=M.find(state,screen,later,rotation);
 return f?'l’album hérité de « '+slotName(f.slot)+' »':'son fond de repli (PIP ou fond personnel)';
}
function saveRotationState(next){
 try{if(Native.saveRotation(JSON.stringify(next),rotationDue)){rotation=next;return true;}}catch{}
 status('État de rotation non enregistré.');return false;
}
async function toggleLink(on){
 const d=menu;if(!d||busy)return;
 const slot=d.slot,o=otherScreen(d.screen);let next,rot;
 if(on){
  let primary=d.screen;
  if(!M.album(state,o,slot)){
   const accepted=await askAction('Lier cet album aux deux écrans ?','Sur l’écran '+screenWord[o]+', cet album remplacera '+inheritedWords(o,slot)+'.','Lier les écrans');
   if(!accepted||menu!==d){renderAlbum();return;}
  }else{
   const rl=M.rotates(M.album(state,'lock',slot)),rh=M.rotates(M.album(state,'home',slot));
   if(rl&&rh){
    primary=await choose('Lier les albums','Lier ces albums les réunit en un seul : aucune image n’est perdue. Leurs rotations seront liées elles aussi. Quelle rotation garder ?',[['lock','Celle du verrouillage ('+rotationWords('lock',slot)+')'],['home','Celle de l’accueil ('+rotationWords('home',slot)+')']]);
    if(!primary||menu!==d){renderAlbum();return;}
   }else{
    primary=rh&&!rl?'home':rl&&!rh?'lock':d.screen;
    const accepted=await askAction('Réunir les deux albums ?','Les deux écrans partageront toutes les images. La rotation de l’écran '+screenWord[primary]+' sera conservée.','Réunir les albums');
    if(!accepted||menu!==d){renderAlbum();return;}
   }
  }
  next=M.link(state,slot,primary);rot=M.linkRotation(rotation,slot,primary);
 }else{
  const keep=await choose('Délier les deux écrans ?','',[['copy','Garder une copie sur chaque écran (recommandé, rien n’est perdu)'],['home','Garder seulement sur l’accueil : le verrouillage reprend '+inheritedWords('lock',slot)],['lock','Garder seulement sur le verrouillage : l’accueil reprend '+inheritedWords('home',slot)]]);
  if(!keep||menu!==d){renderAlbum();return;}
  next=M.unlink(state,slot,keep);rot=M.unlinkRotation(rotation,slot);
  if(keep!=='copy'&&keep!==d.screen)menu={...d,screen:keep};
 }
 try{if(!commit(next)){renderAlbum();return;}}catch(e){status(e.message);renderAlbum();return;}
 saveRotationState(rot);
 $('albumStatus').textContent=on?'Albums liés : même album sur les deux écrans.':'Écrans déliés.';renderAlbum();applyEffective(true);
}
$('albumLinked').addEventListener('change',e=>toggleLink(e.target.checked));
function albumCommit(next,message){
 if(!commit(next)){$('albumStatus').textContent='Échec de sauvegarde. Réessayer.';return false;}
 $('albumStatus').textContent=message||'';renderAlbum();applyEffective(true);return true;
}
$('albumClose').addEventListener('click',closeAlbum);
$('albumDone').addEventListener('click',()=>setAlbumMulti(false));
const skipIcon='<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18" stroke-width="2.4"/></svg>';
$('albumSkip').addEventListener('click',()=>{
 const d=menu,album=d&&M.album(state,d.screen,d.slot);if(!album||!albumSelection.size)return;
 const chosen=album.photos.filter(p=>albumSelection.has(p.pid)),skip=!chosen.every(p=>p.skip);
 albumCommit(M.setSkip(state,d.screen,d.slot,[...albumSelection],skip),skip?'Image'+(chosen.length>1?'s':'')+' masquée'+(chosen.length>1?'s':'')+' dans la rotation.':'Image'+(chosen.length>1?'s':'')+' de nouveau montrée'+(chosen.length>1?'s':'')+' dans la rotation.');
});
for(const id of ['albumMode','albumHours','albumOrder'])$(id).addEventListener('change',()=>{
 const d=menu;if(!d)return;
 try{albumCommit(M.configure(state,d.screen,d.slot,{mode:$('albumMode').value,hours:Number($('albumHours').value),order:$('albumOrder').value}),'Réglage enregistré.');}catch(e){$('albumStatus').textContent=e.message;renderAlbum();}
});
$('albumAdd').addEventListener('click',()=>{if(menu&&!busy)openPicker(menu,false,true);});
$('albumFrame').addEventListener('click',()=>{
 const d=menu,album=d&&M.album(state,d.screen,d.slot);if(!album||albumSelection.size!==1)return;
 const p=album.photos.find(x=>albumSelection.has(x.pid));if(p)openEditor({...d,pid:p.pid},p);
});
$('albumFixed').addEventListener('click',()=>{
 const d=menu;if(!d||albumSelection.size!==1)return;
 try{albumCommit(M.configure(state,d.screen,d.slot,{fixed:[...albumSelection][0]}),'Image fixe choisie.');}catch(e){$('albumStatus').textContent=e.message;}
});
function askRemoval(screen,slot,count,total){
 const all=count===total,linked=M.linked(state,slot),source=slot!==slotKey()||!slot.startsWith('day:');
 const quantity=count===1?'1 image':count+' images';
 const title=all?'Supprimer l’album et '+(count===1?'son image':'ses '+quantity)+' ?':'Retirer '+quantity+' de l’album ?';
 const details=[linked?'Cette action concerne l’accueil et le verrouillage.':'Cette action concerne l’écran '+screenWord[screen]+'.'];
 if(source)details.push('Ce changement s’applique aussi aux célébrations qui utilisent « '+slotName(slot)+' » comme fond de repli.');
 if(all)details.push('Le fond de repli, le PIP ou le fond personnel prendra le relais.');
 details.push('Les fichiers d’origine sont conservés.');
 return askAction(title,details.join('\n\n'),all?'Supprimer l’album':'Retirer '+quantity);
}
$('albumRemove').addEventListener('click',async()=>{
 const d=menu,album=d&&M.album(state,d.screen,d.slot);if(!album||!albumSelection.size)return;
 const ids=[...albumSelection];
 const accepted=await askRemoval(d.screen,d.slot,ids.length,album.photos.length);
 if(!accepted||menu!==d)return;
 const next=M.removePhotos(state,d.screen,d.slot,ids);
 const message=ids.length===1?'Image retirée.':ids.length+' images retirées.';
 if(albumCommit(next,message+' Fichiers d’origine conservés.'))setAlbumMulti(false);
});
const albumGrid=$('albumGrid');
function albumIndexAt(x,y){
 let best=-1,dist=Infinity;
 [...albumGrid.querySelectorAll('.albumItem')].forEach((el,i)=>{const r=el.getBoundingClientRect(),dx=x-(r.left+r.width/2),dy=y-(r.top+r.height/2),dd=dx*dx+dy*dy;if(dd<dist){dist=dd;best=i;}});
 return best;
}
albumGrid.addEventListener('pointerdown',e=>{
 const item=e.target.closest('.albumItem');if(!item||!e.isPrimary||albumDrag)return;
 const start={pointer:e.pointerId,item,x:e.clientX,y:e.clientY,active:false,moved:false};
 start.timer=setTimeout(()=>{
  if(albumDrag!==start||start.moved)return;start.active=true;item.classList.add('dragging');try{item.setPointerCapture(start.pointer);}catch{}if(navigator.vibrate)navigator.vibrate(15);
  // Announce the multiple selection at once; the first movement withdraws it (reordering instead).
  start.preview=!albumMulti||!albumSelection.has(item.dataset.pid);
  if(start.preview){albumGrid.classList.add('multi');start.wasSelected=item.classList.contains('selected');item.classList.add('selected');}
 },450);
 albumDrag=start;
});
albumGrid.addEventListener('pointermove',e=>{
 const d=albumDrag;if(!d||d.pointer!==e.pointerId)return;
 if(!d.active){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>10){d.moved=true;clearTimeout(d.timer);}return;}
 if(!d.dragged&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>10){
  d.dragged=true;
  if(d.preview){albumGrid.classList.toggle('multi',albumMulti);if(!d.wasSelected)d.item.classList.remove('selected');}
 }
 const items=[...albumGrid.querySelectorAll('.albumItem')],from=items.indexOf(d.item),to=albumIndexAt(e.clientX,e.clientY);
 if(to>=0&&to!==from)albumGrid.insertBefore(d.item,to>from?items[to].nextSibling:items[to]);
});
// While dragging, keep the browser from turning the gesture into a scroll.
albumGrid.addEventListener('touchmove',e=>{if(albumDrag?.active)e.preventDefault();},{passive:false});
function endAlbumPointer(e,cancel){
 const d=albumDrag;if(!d||d.pointer!==e.pointerId)return;
 albumDrag=null;clearTimeout(d.timer);
 const m=menu,album=m&&M.album(state,m.screen,m.slot);if(!album)return;
 const pid=d.item.dataset.pid;
 if(d.active){
  d.item.classList.remove('dragging');
  const from=album.photos.findIndex(p=>p.pid===pid),to=[...albumGrid.querySelectorAll('.albumItem')].indexOf(d.item);
  // Long press released in place: enter multiple selection with this photo checked.
  if(!cancel&&!d.dragged){if(!albumMulti)albumSelection=new Set(albumSelection);albumMulti=true;albumSelection.add(pid);refreshAlbumState();return;}
  if(cancel||from<0||to<0||from===to){renderAlbum();return;}
  albumCommit(M.movePhoto(state,m.screen,m.slot,from,to),'Ordre enregistré.');return;
 }
 if(cancel||d.moved)return;
 // Single mode: a tap replaces the selection (tap again to clear); multiple mode: toggle.
 if(albumMulti){if(albumSelection.has(pid))albumSelection.delete(pid);else albumSelection.add(pid);}
 else albumSelection=albumSelection.has(pid)&&albumSelection.size===1?new Set():new Set([pid]);
 refreshAlbumState();
}
albumGrid.addEventListener('pointerup',e=>endAlbumPointer(e,false));
albumGrid.addEventListener('pointercancel',e=>endAlbumPointer(e,true));
albumGrid.addEventListener('contextmenu',e=>e.preventDefault());
// Rollback is visual only: logical state is restored synchronously before animation.
let rollbackFrame=null,rollbackFinish=null,guideReturn=null;
function finishRollback(){if(rollbackFrame!==null)cancelAnimationFrame(rollbackFrame);rollbackFrame=null;const finish=rollbackFinish;rollbackFinish=null;if(finish)finish();}
function animateRollback(render,finish){
 finishRollback();
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
 const start=performance.now();rollbackFinish=finish;render(0);
 const step=now=>{rollbackFrame=null;if(now-start>=G.RETURN_MS){finishRollback();return;}render(G.returnProgress(now-start));rollbackFrame=requestAnimationFrame(step);};
 rollbackFrame=requestAnimationFrame(step);
}
$('editor').addEventListener('pointerdown',finishRollback,true);
$('editor').addEventListener('click',finishRollback,true);
let guideFirstReference='',guideHistory=null,guideSelected=-1,guideSelectionId=null,guideView={z:1,x:0,y:0},guidePinch=null,guideSkip=false,guideBeforeGesture=null;
const guidePointers=new Map();
const guideStage=guideTrace.parentElement;
let guideToolLayout=G.toolLayout({}),guideToolDrag=null,guideToastTimer=null,editorEdge=24;
window.onEditorEdge=dp=>{if(!Number.isFinite(dp)||dp<0)return;editorEdge=dp;document.documentElement.style.setProperty('--editor-edge',dp+'px');if(guideDraft)placeGuideTools();};
try{guideToolLayout=G.toolLayout(JSON.parse(Native.loadGuideTools()));}catch{}
function placeGuideTools(){
 const g=G.grid(stageBox(),editorEdge);$('guideTools').style.setProperty('--guide-button-width',g.width+'px');
 // Second row, between the two columns of tools: always visible, never under a button.
 $('guideScreen').style.top=g.points.find(x=>x.i===3).y+'px';
 for(const id of G.tools){const p=g.points.find(x=>x.i===guideToolLayout[id]);$(id).style.left=p.x+'px';$(id).style.top=p.y+'px';}
}
function guideToast(message){
 clearTimeout(guideToastTimer);const el=$('guideStatus');el.textContent=message||'';el.hidden=!message;
 if(message)guideToastTimer=setTimeout(()=>{el.hidden=true;},3500);
}
for(const id of G.tools){
 const b=$(id);let suppress=false;
 b.addEventListener('pointerdown',e=>{
  if(guideToolDrag||guidePointers.size){suppress=true;return;}
  suppress=false;b.classList.add('dragging');placeGuideTools();b.setPointerCapture(e.pointerId);const r=b.getBoundingClientRect();
  guideToolDrag={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-(r.left+r.width/2),dy:e.clientY-(r.top+r.height/2),moved:false};
 });
 b.addEventListener('pointermove',e=>{
  const d=guideToolDrag;if(d?.id!==id||d.pointer!==e.pointerId)return;
  d.moved||=Math.hypot(e.clientX-d.x,e.clientY-d.y)>8;if(!d.moved)return;
  suppress=true;b.classList.add('dragging');const box=stageBox(),g=G.grid(box,editorEdge);
  b.style.left=Math.max(g.width/2,Math.min(box.width-g.width/2,e.clientX-box.left-d.dx))+'px';
  b.style.top=Math.max(22,Math.min(box.height-editorEdge-22,e.clientY-box.top-d.dy))+'px';
 });
 function finish(e,cancel){
  const d=guideToolDrag;if(d?.id!==id||d.pointer!==e.pointerId)return;
  guideToolDrag=null;b.classList.remove('dragging');
  if(cancel)suppress=true;
  if(d.moved){
   suppress=true;
   if(!cancel){
    const box=stageBox(),slot=G.nearestSlot(G.grid(box,editorEdge).points,e.clientX-box.left-d.dx,e.clientY-box.top-d.dy),next=G.snapTool(guideToolLayout,id,slot);
    if(next!==guideToolLayout){try{if(Native.saveGuideTools(JSON.stringify(next)))guideToolLayout=next;else guideToast('Placement non enregistré.');}catch{guideToast('Placement non enregistré.');}}
   }
  }
  placeGuideTools();
 }
 b.addEventListener('pointerup',e=>finish(e,false));
 for(const type of ['pointercancel','lostpointercapture'])b.addEventListener(type,e=>finish(e,true));
 b.addEventListener('click',e=>{if(suppress||b.getAttribute('aria-disabled')==='true'||guidePointers.size){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
}
function selectGuide(i){guideSelected=i;guideSelectionId=i>=0?guideHistory.ids[i]:null;}
function stageBox(){return guideStage.getBoundingClientRect();}
function renderGuideView(){guideView=G.viewport(stageBox(),sw,sh,guideView);guideTrace.style.transform='translate('+guideView.x+'px,'+guideView.y+'px) scale('+guideView.z+')';drawGuideTrace();}
function resetGuideView(){guideView={z:1,x:0,y:0};renderGuideView();}
window.addEventListener('resize',()=>{if(guideDraft){renderGuideView();placeGuideTools();}});
let snapDrawn=false;
function drawEditorOverlay(lines,unit){
 const g=guideOverlay.getContext('2d');
 g.clearRect(0,0,sw,sh);
 const profile=draft&&guides[draft.dest.screen];
 if(!cropMode&&profile?.visible)G.draw(g,sw,sh,profile.regions);
 // The opaque snap strokes must cover both the guide fill and its dashed outline.
 snapDrawn=lines.length>0;
 if(!snapDrawn)return;
 g.save();
 for(const a of lines){
  const center=a.kind==='center',border=a.kind==='border',vertical=a.axis==='x';
  const end=a.end??(vertical?sh:sw),start=a.start??0;
  // A stroke on the canvas boundary loses its outer half to clipping.
  const inset=border?3*unit:0,size=vertical?sw:sh;
  const pos=border?(a.pos===0?inset:size-inset):a.pos;
  g.lineCap='butt';g.setLineDash(center?[10*unit,6*unit]:[]);
  g.beginPath();
  if(vertical){g.moveTo(pos,start);g.lineTo(pos,end);}else{g.moveTo(start,pos);g.lineTo(end,pos);}
  const stroke=(color,width)=>{g.strokeStyle=color;g.lineWidth=width*unit;g.stroke();};
  const width=border?6:3;
  stroke('#231000',width+3);
  stroke('#ffdf00',width);
  if(border)stroke('#fff887',2);
 }
 g.restore();
}
function showGuideOverlay(){
 drawEditorOverlay([]);
 const p=draft&&guides[draft.dest.screen];
 $('guideOpen').setAttribute('aria-pressed',String(!!(p?.visible&&p.regions.length)));
 $('guideVisible').checked=!!p?.visible;
}
function guideControls(message){
 if(!guideDraft)return;
 const blocked=guideLoading||!!guideDrag||guidePointers.size>0;
 for(const id of G.tools){
  const available=id==='guideCancel'||(id==='guideSuggest'&&oneUiRequest!==0);
  $(id).setAttribute('aria-disabled',String(blocked&&!available));
 }
 $('guideDelete').setAttribute('aria-disabled',String(blocked||guideSelected<0));
 $('guideUndo').setAttribute('aria-disabled',String(blocked||!guideHistory.past.length));
 $('guideRedo').setAttribute('aria-disabled',String(blocked||!guideHistory.future.length));
 $('guideClear').setAttribute('aria-disabled',String(blocked||!guideHistory.current.length));
 if(message&&!/^(Chargement|Choix de la capture|Import annulé)/.test(message))guideToast(message);
}
function drawGuideTrace(){
 const c=guideTrace,g=c.getContext('2d');
 g.fillStyle='#242424';g.fillRect(0,0,c.width,c.height);
 if(guideReference)g.drawImage(guideReference,0,0,c.width,c.height);
 if(!guideDraft)return;
 const regions=iconInset?.preview||G.preview(guideHistory.current,guideDrag);
 if(guideReturn&&guideReturn.kind!=='new')regions[guideReturn.index]=guideReturn.region;
 G.draw(g,c.width,c.height,regions,guideView.z);
 if(guideReturn?.kind==='new'){g.save();g.globalAlpha=guideReturn.alpha;G.draw(g,c.width,c.height,[guideReturn.region],guideView.z);g.restore();}
 const index=guideDrag?.kind==='new'?(regions.length>guideHistory.current.length?regions.length-1:-1):guideSelected,selected=regions[index];
 if(selected){
  g.save();g.strokeStyle='#ffcb56';g.lineWidth=2/Math.max(.001,Math.min(c.getBoundingClientRect().width/sw,c.getBoundingClientRect().height/sh));g.strokeRect(selected.x*sw,selected.y*sh,selected.w*sw,selected.h*sh);
  const box=c.getBoundingClientRect(),scale=Math.min(box.width/sw,box.height/sh),size=5/Math.max(.001,scale);
  g.fillStyle='#ffcb56';g.setLineDash([]);
  for(const [,x,y] of G.corners(selected))g.fillRect(x*sw-size/2,y*sh-size/2,size,size);
  g.restore();
 }
}
function guideEdit(regions,selection=-1,ids){
 guideHistory=G.change(guideHistory,regions,ids);selectGuide(selection>=0&&selection<guideHistory.current.length?selection:-1);drawGuideTrace();guideControls();
}
function guideTravel(direction){
 if(!guideDraft||guideLoading||guideDrag)return;
 const before=guideHistory.ref;
 guideHistory=G[direction](guideHistory);guideSelected=guideHistory.ids.indexOf(guideSelectionId);drawGuideTrace();guideControls();
 if(guideHistory.ref===before)return;
 // An undefined version is the capture found when the editor opened.
 const screen=draft.dest.screen,version=guideHistory.ref??guideFirstReference;let done=false;
 try{done=Native.restoreGuideReference(screen,version);}catch{}
 if(!done){guideControls('Capture précédente introuvable.');return;}
 loadSavedGuideReference();
 guideToast(version?'Capture rétablie pour l’écran '+screenWord[screen]+'.':'Capture retirée de l’écran '+screenWord[screen]+'.');
}
function openGuides(){
 if(!draft||busy||guideDraft)return;finishRollback();
 guideDraft=G.profile(guides[draft.dest.screen]);guideHistory=G.history(guideDraft.regions);guideSelected=-1;guideSelectionId=null;guidePinch=null;guideSkip=false;guidePointers.clear();guideReference=null;guideDrag=null;guideLoading=false;
 if(window.OneUi){
  displayedOneUi=0;
  $('guideSuggest').title='Afficher ou mesurer les repères One UI';
  $('guideSuggest').textContent='Mesurer';
 }
 guideFirstReference='';try{Native.clearGuideHistory();}catch{}
 $('guideScreen').textContent=screenNames[draft.dest.screen];
 $('guidePanel').setAttribute('aria-label','Éditeur de repères de l’écran '+screenWord[draft.dest.screen]);
 $('guidePanel').hidden=false;
 for(const el of document.querySelectorAll('#editor > .editorTop,#editor > .editorBottom'))el.inert=true;
 canvas.inert=true;resetGuideView();placeGuideTools();guideToast('');guideControls();loadSavedGuideReference();
}
function closeGuides(){
 if(iconInset)endInset(false);
 finishRollback();guideReturn=null;
 if(oneUiRequest)stopOneUi('');
 ++guideEpoch;guideRequest=0;guideSuggestRequest=0;guideDraft=null;guideHistory=null;guideSelected=-1;guideSelectionId=null;guidePinch=null;guideSkip=false;guidePointers.clear();guideReference=null;guideDrag=null;guideLoading=false;
 guideToolDrag=null;for(const id of G.tools)$(id).classList.remove('dragging');guideToast('');guideTrace.getContext('2d').clearRect(0,0,guideTrace.width,guideTrace.height);
 $('guidePanel').hidden=true;
 for(const el of document.querySelectorAll('#editor > .editorTop,#editor > .editorBottom'))el.inert=false;
 canvas.inert=false;try{Native.clearGuideReference();Native.clearGuideHistory();}catch{}showGuideOverlay();
}
$('guideOpen').addEventListener('click',openGuides);
$('guideCancel').addEventListener('click',closeGuides);
$('guideVisible').addEventListener('change',e=>{
 if(!draft||guideDraft)return;
 const screen=draft.dest.screen,visible=e.target.checked,next={...guides,[screen]:{...guides[screen],visible}};
 try{if(!Native.saveGuides(JSON.stringify(next)))throw Error('Échec de sauvegarde de la visibilité');guides=next;showGuideOverlay();}
 catch(error){e.target.checked=guides[screen].visible;$('editorMessage').textContent=error.message;}
});
$('guideUndo').addEventListener('click',()=>guideTravel('undo'));
$('guideRedo').addEventListener('click',()=>guideTravel('redo'));
$('guideDelete').addEventListener('click',()=>{if(guideDraft&&!guideLoading&&!guideDrag&&guideSelected>=0){const id=guideSelectionId;guideEdit(guideHistory.current.filter((_,i)=>i!==guideSelected),-1,guideHistory.ids.filter(x=>x!==id));guideSelectionId=id;}});
$('guideClear').addEventListener('click',async()=>{
 if(!guideDraft||guideLoading||guideDrag||!guideHistory.current.length)return;
 const owner=guideDraft;
 const accepted=await askAction('Effacer tous les repères ?','Les repères de l’écran '+screenWord[draft.dest.screen]+' seront effacés. Le bouton Annuler permet de les rétablir avant validation.','Effacer les repères');
 if(!accepted||guideDraft!==owner)return;
 const id=guideSelectionId;guideEdit([],-1,[]);guideSelectionId=id;
});
$('guideSave').addEventListener('click',()=>{
 if(!draft||!guideDraft||guideLoading||guideDrag)return;
 const screen=draft.dest.screen,next={...guides,[screen]:G.profile({visible:guides[screen].visible,regions:guideHistory.current})};
 try{if(!Native.saveGuides(JSON.stringify(next)))throw Error('Échec de sauvegarde des repères');guides=next;closeGuides();}
 catch(e){guideControls(e.message);}
});
function loadSavedGuideReference(){
 const screen=draft.dest.screen;
 try{if(!Native.hasSavedGuideReference(screen)){guideReference=null;drawGuideTrace();return;}}catch{return;}
 const epoch=++guideEpoch,i=new Image();guideLoading=true;guideControls('Chargement de la capture enregistrée…');
 i.onload=()=>{if(!guideDraft||epoch!==guideEpoch)return;guideLoading=false;if(G.compatible(i.naturalWidth,i.naturalHeight,sw,sh)){guideReference=i;drawGuideTrace();guideControls();}else guideControls('Capture enregistrée incompatible avec la résolution actuelle.');};
 i.onerror=()=>{if(guideDraft&&epoch===guideEpoch){guideLoading=false;guideControls('Capture enregistrée illisible.');}};
 i.src='/saved-guide-reference/'+screen+'?v='+epoch;
}
// Detection only reads the chosen reference. The editable guide draft is the preview.
function suggestGuides(){
 if(!guideDraft||guideLoading||guideDrag||guidePointers.size||!guideReference)return;
 const room=G.MAX-guideHistory.current.length;
 if(!room){guideControls('Limite de '+G.MAX+' repères atteinte.');return;}
 const epoch=guideEpoch,owner=guideDraft,reference=guideReference,screen=draft.dest.screen;
 guideLoading=true;guideControls('Analyse de la capture…');
 // Give the editor one paint before doing the bounded pass over the source.
 setTimeout(()=>{
  if(guideDraft!==owner||epoch!==guideEpoch||reference!==guideReference)return;
  const c=document.createElement('canvas');
  try{
   c.width=360;c.height=Math.round(360*reference.naturalHeight/reference.naturalWidth);
   const g=c.getContext('2d',{willReadFrequently:true});
   g.drawImage(reference,0,0,c.width,c.height);
   const found=GuideSuggestions.suggest(g.getImageData(0,0,c.width,c.height),screen);
   const current=guideHistory.current;
   const extra=GuideSuggestions.additions(current,found,G.MAX);
   if(!extra.length){
    guideControls(found.length?'Ces zones sont déjà couvertes.':'Aucune forme fiable. Essayez une capture sur fond uni ou tracez les repères.');
    return;
   }
   guideEdit([...current,...extra],guideSelected);
   const count=extra.length;
   const label=count===1?'1 repère proposé':count+' repères proposés';
   guideControls(label+' · Corrigez puis validez. « Annuler » retire le lot.');
  }catch{guideControls('Analyse impossible. Vos repères sont conservés.');}
  finally{c.width=c.height=0;guideLoading=false;guideControls();}
 },40);
}
let iconInset=null;
function sameGuide(a,b){
 return !!a&&!!b&&['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<1e-8);
}
function availableInsets(data){
 if(!guideDraft||draft.dest.screen!=='home'||!data||!G.compatible(data.width,data.height,sw,sh))return null;
 const raw=data.regions,detected=G.iconGrid(raw,data.width,data.height);
 if(detected.length<2)return null;
 // Find the previous common percentage before adding cells that older builds
 // left at zero. A manually moved or resized guide keeps its own geometry.
 const current=guideHistory.current;
 const matches=pct=>{
  const refs=G.insetIcons(raw,raw,detected,pct,data.width,data.height);
  return detected.map(i=>[current.findIndex(r=>sameGuide(r,refs[i])),i]).filter(([index])=>index>=0);
 };
 const untouched=matches(0);
 let pairs=[];
 let pct=0;
 for(let value=1;value<=30;value++){
  const group=matches(value);
  if(group.length>=2&&group.length>pairs.length){pct=value;pairs=group;}
 }
 const seen=new Set(pairs.map(([,i])=>i));
 for(const item of untouched)if(!seen.has(item[1]))pairs.push(item);
 if(pairs.length<2)return null;
 const original=current.slice();
 for(const [index,i] of pairs)original[index]=raw[i];
 return {original,indexes:pairs.map(([index])=>index),pct,width:data.width,height:data.height};
}
function previewInset(){
 if(!iconInset)return;
 const pct=Number($('guideInsetRange').value);
 const {original,indexes,width,height}=iconInset;
 iconInset.preview=G.insetIcons(guideHistory.current,original,indexes,pct,width,height);
 $('guideInsetNumber').textContent=pct+' % par côté';
 drawGuideTrace();
}
function showInset(options){
 if(!options||iconInset||!guideDraft)return;
 guideToast('');finishRollback();selectGuide(-1);
 iconInset=options;
 $('guideInsetRange').value=String(options.pct);
 $('guideTools').hidden=true;$('guideInset').hidden=false;
 $('guidePanel').classList.add('adjustInset');
 resetGuideView();previewInset();
}
function endInset(apply){
 if(!iconInset)return;
 const preview=iconInset.preview;
 iconInset=null;
 $('guideInset').hidden=true;$('guideTools').hidden=false;
 $('guidePanel').classList.remove('adjustInset');
 if(apply&&preview)guideEdit(preview,-1,guideHistory.ids);
 resetGuideView();placeGuideTools();guideControls();
}
let displayedOneUi=0,oneUiConfirmed=0;
function lastOneUi(screen){
 try{
  const data=JSON.parse(window.OneUi.last(screen));
  if(!data||!Number.isFinite(data.measuredAt)||data.measuredAt<=0||!Array.isArray(data.regions))return null;
  const regions=G.profile(data).regions;
  return regions.length&&regions.length===data.regions.length?{...data,regions}:null;
 }catch{return null;}
}
function oneUiDate(data){
 return new Date(data.measuredAt).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function previewOneUi(data,stored){
 const {regions,hasNotifications}=data,screen=draft.dest.screen;
 guideEdit(regions,-1);
 displayedOneUi=stored?data.measuredAt:0;
 const count=regions.length;
 const missing=screen==='lock'?(hasNotifications?' · Notifications regroupées':' · Zone de notifications indisponible'):'';
 const date=oneUiDate(data);
 const label=stored?'Relevé du '+date:'Mesure du '+date+' · Enregistrement impossible';
 oneUiPhaseChange('',label+' · '+count+(regions.length===1?' zone':' zones')+missing+' · Annuler rétablit vos repères.');
 // Leave the geometry visible once the user has read the date.
 guideToastTimer=setTimeout(()=>{$('guideStatus').hidden=true;},5500);
}
let oneUiRequest=0,oneUiPhase='',oneUiTimer=0;
function oneUiPhaseChange(phase,message){
 oneUiPhase=phase;
 const b=$('guideSuggest');
 b.textContent=({settings:'Activation…',ready:'Mesurer',reading:'Arrêter'})[phase]||(displayedOneUi?'Actualiser':'Mesurer');
 b.title=displayedOneUi&&!phase?'Réglages et mesure du '+oneUiDate({measuredAt:displayedOneUi}):b.textContent;
 guideControls();
 clearTimeout(guideToastTimer);
 const status=$('guideStatus');
 status.textContent=message||'';status.hidden=!message;
}
function stopOneUi(message){
 const id=oneUiRequest;
 if(!id)return;
 oneUiRequest=0;guideLoading=false;
 clearTimeout(oneUiTimer);
 oneUiPhaseChange('',message);
 try{window.OneUi.cancel(id);}catch{}
}
const oneUiReturnHint='Restez sur cet écran 3 secondes puis revenez ici par les applications récentes. Vous pourrez annuler le remplacement des repères.';
function oneUiScreenStep(lock){
 return lock?'Verrouillez puis réveillez l’écran sans le déverrouiller.':
  'Android va recevoir la commande Accueil. Si le tiroir reste ouvert, faites le geste Accueil. Affichez la page à mesurer.';
}
function beginOneUiRead(id,lock){
 oneUiPhaseChange('reading',lock?'Affichez l’écran verrouillé pendant 3 secondes.':'Si besoin, faites le geste Accueil. Restez 3 secondes sur la page souhaitée.');
 try{window.OneUi.measure(id);}catch{stopOneUi('Mesure impossible. Relancez Mesurer.');}
}
// Android refuses accessibility to a downloaded APK until the user lifts the restriction by hand.
// Steps: '' | 'settings' (accessibility opened) | 'page' (application page opened).
let oneUiStep='',oneUiOwner=null,oneUiLeft=false,oneUiAsking=false;
const oneUiActive=()=>{try{return !!window.OneUi.connected?.();}catch{return false;}};
function startOneUi(screen,active){
 guideLoading=true;oneUiRequest=++guideEpoch;
 const id=oneUiRequest;
 oneUiConfirmed=active?id:0;
 oneUiStep=active?'':'settings';oneUiOwner=guideDraft;oneUiLeft=false;
 oneUiPhaseChange('settings',active?'Préparation de la mesure…':'Applications installées → Repères One UI. Activez le service puis revenez ici. Touchez « Activation… » pour interrompre.');
 oneUiTimer=setTimeout(()=>{if(id===oneUiRequest)stopOneUi('Délai écoulé. Relancez Mesurer.');},62000);
 try{window.OneUi.begin(screen,id);}catch{stopOneUi('Service indisponible.');}
}
async function unlockOneUi(){
 const owner=guideDraft;
 const text='Android bloque ce service pour une application téléchargée. Vous pouvez lever ce blocage pour Fond liturgique seulement.\n\n1. Touchez ⋮ en haut à droite.\n2. Choisissez « Autoriser les paramètres restreints ».\n3. Confirmez, puis revenez ici.\n\nSi cette ligne manque, essayez d’abord d’activer « Repères One UI » dans Accessibilité.';
 const answer=await choose('Android a refusé l’accès ?',text,[['page','Ouvrir la fiche de l’application'],['settings','Retourner dans Accessibilité']],'Plus tard',true);
 if(guideDraft!==owner)return;
 if(!answer){oneUiStep='';return;}
 stopOneUi('');
 if(oneUiActive()||answer==='settings'){startOneUi(draft.dest.screen,oneUiActive());return;}
 oneUiStep='page';oneUiLeft=false;
 if(!window.OneUi.openAppPage()){oneUiStep='';oneUiPhaseChange('','Ouvrez Paramètres → Applications → Fond liturgique.');}
}
async function resumeOneUi(){
 if(oneUiAsking||!oneUiLeft||!oneUiStep||!guideDraft||guideDraft!==oneUiOwner||document.hidden||oneUiActive())return;
 const owner=guideDraft,step=oneUiStep;
 oneUiLeft=false;oneUiAsking=true;
 try{
  if(step==='page'){
   const answer=await choose('Blocage levé ?','Activez maintenant « Repères One UI » : Applications installées → Repères One UI. Revenez ensuite ici et touchez « Mesurer ».',[['settings','Ouvrir Accessibilité'],['page','Revoir le chemin']],'Plus tard');
   if(guideDraft!==owner)return;
   oneUiStep='';
   if(answer==='settings')startOneUi(draft.dest.screen,oneUiActive());
   else if(answer==='page')await unlockOneUi();
  }else if(window.OneUi.restricted?.())await unlockOneUi();
 }finally{oneUiAsking=false;}
}
async function requestOneUi(){
 const owner=guideDraft,screen=draft.dest.screen;
 if(oneUiRequest){
  const id=oneUiRequest;
  if(oneUiPhase==='reading'){stopOneUi('Mesure annulée.');return;}
  if(oneUiPhase==='settings'){
   const answer=await choose('Activation en attente','Si vous avez déjà activé le service, revenez ici quand le bouton indique « Mesurer ». Vous pouvez aussi interrompre la demande.',[['refused','Android refuse l’accès'],['stop','Arrêter la demande']],'Attendre');
   if(answer==='stop'&&id===oneUiRequest){oneUiStep='';stopOneUi('Demande annulée.');}
   if(answer==='refused')await unlockOneUi();
   return;
  }
  const lock=screen==='lock';
  const step=oneUiScreenStep(lock);
  if(!await askAction('Mesurer maintenant ?',step+' '+oneUiReturnHint,'Mesurer','Annuler')){
   if(id===oneUiRequest)stopOneUi('Demande annulée.');
   return;
  }
  if(id!==oneUiRequest||owner!==guideDraft)return;
  beginOneUiRead(id,lock);
  return;
 }
 const last=lastOneUi(screen);
 const compatible=last&&G.compatible(last.width,last.height,sw,sh);
 if(compatible&&last.measuredAt!==displayedOneUi){
  previewOneUi(last,true);
  return;
 }
 const step=screen==='lock'?'afficher l’écran verrouillé sans le déverrouiller':'afficher la page d’accueil souhaitée';
 const active=!!window.OneUi.connected?.();
 const instructions=active?oneUiScreenStep(screen==='lock')+' '+oneUiReturnHint:
  'Dans Accessibilité, touchez « Applications installées », puis « Repères One UI ». Activez le service, revenez ici et touchez « Mesurer ». Ce service reste activé jusqu’à désactivation dans les réglages. Il ne lit les positions que sur demande, pendant 60 secondes au maximum.';
 if(last){
  const prefix=compatible?'Dernier relevé du ':'Format incompatible pour le relevé du ';
  const inset=compatible&&screen==='home'?availableInsets(last):null;
  const options=[];
  if(inset)options.push(['inset','Marges des icônes']);
  options.push(['fresh','Mesurer à nouveau'],['forget','Oublier ce relevé']);
  const answer=await choose('Relevé '+(screen==='lock'?'du verrouillage':'de l’accueil'),prefix+oneUiDate(last)+'. '+(inset?'Les marges dégagent les espaces entre les icônes sans refaire la mesure. ':'')+(active?'':'Pour le remplacer, il faudra '+step+'. ')+instructions,
   options);
  if(guideDraft!==owner||!answer)return;
  if(answer==='inset'){showInset(inset);return;}
  if(answer==='forget'){
   try{window.OneUi.forget(screen);displayedOneUi=0;oneUiPhaseChange('','Relevé oublié. Vos repères sont conservés.');}
   catch{oneUiPhaseChange('','Oubli impossible.');}
   return;
  }
 }else{
  const text='Aucun relevé pour cet écran. '+(active?'':'Pour le créer, il faudra '+step+' pendant 3 secondes. ')+instructions+
   ' Seuls les rectangles et la date du dernier relevé seront conservés sur ce téléphone.';
  if(!await askAction('Première mesure One UI',text,active?'Mesurer':'Ouvrir les réglages')||guideDraft!==owner)return;
 }
 startOneUi(screen,active);
}
function refreshOneUi(){
 if(document.hidden)oneUiLeft=true;
 // The service may connect just after the return.
 else if(oneUiStep&&oneUiLeft)setTimeout(resumeOneUi,1200);
 if(!oneUiRequest||oneUiPhase!=='settings'||document.hidden)return;
 try{window.OneUi.refresh(oneUiRequest);}catch{stopOneUi('Service indisponible.');}
}
document.addEventListener('visibilitychange',refreshOneUi);
window.addEventListener('focus',refreshOneUi);
window.onOneUiReady=id=>{
 if(!guideDraft||!oneUiRequest||id!==oneUiRequest||oneUiPhase!=='settings')return;
 if(id===oneUiConfirmed){beginOneUiRead(id,draft.dest.screen==='lock');return;}
 oneUiPhaseChange('ready','Service actif · Touchez « Mesurer ».');
};
window.onOneUiBounds=(id,data,message)=>{
 if(!guideDraft||!oneUiRequest||id!==oneUiRequest)return;
 clearTimeout(oneUiTimer);
 oneUiRequest=0;guideLoading=false;oneUiPhaseChange('','');
 if(!data){oneUiPhaseChange('',message||'Lecture impossible.');return;}
 if(!G.compatible(data.width,data.height,sw,sh)){oneUiPhaseChange('','Écran incompatible. Utilisez le mode portrait.');return;}
 const screen=draft.dest.screen,{regions,hasNotifications}=G.oneUiRegions(data,screen);
 if(!regions.length){oneUiPhaseChange('','One UI ne fournit aucun rectangle exploitable.');return;}
 const reading={width:data.width,height:data.height,measuredAt:data.measuredAt||Date.now(),
  regions:regions.slice(0,G.MAX),hasNotifications};
 let stored=false;
 try{stored=window.OneUi.remember(screen,JSON.stringify(reading));}catch{}
 previewOneUi(reading,stored);
};
let guideSuggestRequest=0;
function importGuideReference(analyze){
 if(!guideDraft||guideLoading||guideDrag)return;guideLoading=true;guideRequest=++guideEpoch;guideSuggestRequest=analyze?guideRequest:0;guideControls('Choix de la capture…');
 try{Native.pickGuideReference(guideRequest);}catch(e){guideLoading=false;guideControls(e.message);}
}
$('guideInsetRange').addEventListener('input',previewInset);
$('guideInsetZero').addEventListener('click',()=>{$('guideInsetRange').value='0';previewInset();});
$('guideInsetCancel').addEventListener('click',()=>endInset(false));
$('guideInsetApply').addEventListener('click',()=>endInset(true));
$('guideImport').addEventListener('click',()=>importGuideReference(false));
$('guideSuggest').addEventListener('click',async()=>{
 if(!guideDraft||guideDrag||guidePointers.size||(guideLoading&&!oneUiRequest))return;
 if(window.OneUi){await requestOneUi();return;}
 if(guideReference){suggestGuides();return;}
 const owner=guideDraft,screen=draft.dest.screen;
 const text='Choisissez une capture complète de l’écran '+screenWord[screen]+'. Un fond uni facilite la détection. La capture restera dans l’application. Les propositions seront modifiables avant validation.';
 if(await askAction('Détecter les repères ?',text,'Choisir la capture')&&owner===guideDraft)importGuideReference(true);
});
window.onGuideReference=payload=>{
 let data;try{data=JSON.parse(payload);}catch{return;}
 if(!guideDraft||!guideLoading||data.request!==guideRequest)return;
 const epoch=guideEpoch,i=new Image();
 i.onload=()=>{
  if(!guideDraft||epoch!==guideEpoch)return;
  guideLoading=false;
  try{
   if(!G.compatible(i.naturalWidth,i.naturalHeight,sw,sh))throw Error('Capture incompatible : choisir une capture complète, non recadrée, en portrait.');
   const screen=draft.dest.screen,first=guideHistory.ref===undefined,old=first?Native.keepGuideReference(screen):guideHistory.ref;
   if(!Native.saveGuideReference(screen,data.token))throw Error('Échec de sauvegarde de la capture');
   // The capture is saved at once. Undo brings back the one it replaced.
   const kept=old===null?null:Native.keepGuideReference(screen);
   if(kept){if(first)guideFirstReference=old;guideHistory=G.changeReference(guideHistory,kept);}
   guideReference=i;drawGuideTrace();guideControls('Capture enregistrée pour l’écran '+screenWord[screen]+'.');
   if(guideSuggestRequest===guideRequest)suggestGuides();
  }catch(e){guideControls(e.message);}finally{try{Native.clearGuideReference();}catch{}}
 };
 i.onerror=()=>{if(guideDraft&&epoch===guideEpoch){guideLoading=false;try{Native.clearGuideReference();}catch{}guideControls('Capture non décodable.');}};
 i.src='/guide-reference/'+data.token;
};
window.onGuideReferenceError=payload=>{let data;try{data=JSON.parse(payload);}catch{return;}if(guideDraft&&data.request===guideRequest){guideLoading=false;guideControls(data.message||'Import annulé.');}};
function guidePoint(e){return G.point(guideTrace.getBoundingClientRect(),sw,sh,e.clientX,e.clientY);}
function guidePair(){const [a,b]=[...guidePointers.values()];return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:null;}
guideStage.addEventListener('pointerdown',e=>{
 if(!guideDraft||guideLoading||guideToolDrag||iconInset)return;
 if(!guidePointers.size)guideBeforeGesture=guideSelectionId;
 guideStage.setPointerCapture(e.pointerId);guidePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(guidePointers.size>=2){guideSelectionId=guideBeforeGesture;guideSelected=guideHistory.ids.indexOf(guideSelectionId);guideDrag=null;guideSkip=true;guidePinch=guidePair();drawGuideTrace();guideControls();return;}
 if(guideSkip)return;
 const p=guidePoint(e);if(!p)return;
 const box=guideTrace.getBoundingClientRect(),scale=Math.min(box.width/sw,box.height/sh);
 const hit=G.inside(p)?G.hit(guideHistory.current,p,guideSelected,12/(sw*scale),12/(sh*scale)):{kind:'empty'};
 if(hit.kind==='new'||hit.kind==='empty'){
  selectGuide(-1);
  if(hit.kind==='empty'||guideHistory.current.length>=G.MAX){drawGuideTrace();guideControls();return;}
 }else selectGuide(hit.index);
 guideDrag={...hit,id:e.pointerId,start:p,end:p,original:hit.index===undefined?null:{...guideHistory.current[hit.index]},sx:e.clientX,sy:e.clientY,moved:false};
 drawGuideTrace();guideControls();
});
guideStage.addEventListener('pointermove',e=>{
 if(!guidePointers.has(e.pointerId))return;guidePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(guidePointers.size>=2){const g=guidePair();if(guidePinch){guideView=G.zoomView(stageBox(),sw,sh,guideView,guideView.z*g.d/guidePinch.d,guidePinch,g);renderGuideView();}guidePinch=g;return;}
 if(guideSkip||guideDrag?.id!==e.pointerId)return;
 guideDrag.moved||=Math.hypot(e.clientX-guideDrag.sx,e.clientY-guideDrag.sy)>5;
 if(guideDrag.moved){guideDrag.end=guidePoint(e)||guideDrag.end;drawGuideTrace();}
});
function endGuidePointer(e,cancelled){
 if(!guidePointers.has(e.pointerId))return;
 guidePointers.delete(e.pointerId);
 if(guideSkip){guidePinch=guidePair();if(!guidePointers.size){guideSkip=false;guidePinch=null;}guideDrag=null;drawGuideTrace();guideControls();return;}
 if(guideDrag?.id!==e.pointerId){guideControls();return;}
 const drag=guideDrag;guideDrag=null;
 if(cancelled){
  guideSelectionId=guideBeforeGesture;guideSelected=guideHistory.ids.indexOf(guideSelectionId);guideControls();
  const preview=G.preview(guideHistory.current,drag),from=drag.kind==='new'?(preview.length>guideHistory.current.length?preview.at(-1):null):preview[drag.index],to=guideHistory.current[drag.index];
  if(!drag.moved||!from){drawGuideTrace();return;}
  animateRollback(t=>{guideReturn=drag.kind==='new'?{kind:'new',region:from,alpha:1-t}:{kind:drag.kind,index:drag.index,region:G.interpolate(from,to,t,['x','y','w','h'])};drawGuideTrace();},()=>{guideReturn=null;if(guideDraft)drawGuideTrace();});return;
 }
 if(!drag.moved){const p=guidePoint(e),hit=p&&G.inside(p)?G.hit(guideHistory.current,p,guideSelected,0,0):null;selectGuide(hit?.index??-1);drawGuideTrace();guideControls();return;}
 drag.end=guidePoint(e)||drag.end;
 const changed=G.preview(guideHistory.current,drag),selected=drag.kind==='new'?(changed.length>guideHistory.current.length?changed.length-1:-1):drag.index;
 guideEdit(changed,selected);
}
guideStage.addEventListener('pointerup',e=>endGuidePointer(e,false));
for(const event of ['pointercancel','lostpointercapture'])guideStage.addEventListener(event,e=>endGuidePointer(e,true));
function openEditor(dest,r){
 if(fillSession)closeFill();
 $('editor').classList.toggle('sharedImport',!!dest.shared);
 if(draft?.fresh&&draft.record.id!==r.id)Native.discardImage(draft.record.id);
 if(menu)$('albumScreen').hidden=true;
 const fresh=Native.stagedImage(r.id);
 draft={dest,sources:r.sources||[],record:{id:r.id,...M.frameData(r)},fresh,alt:{},undo:[],redo:[]};editorImage=null;cropMode=false;cropView={x:0,y:0,z:1};imageLines=[];setCropMode(false);
 $('keepFullLabel').hidden=!fresh||dest.personal;$('keepFullImage').checked=!Native.optimizeNew();showGuideOverlay();showEditorLink();updateUndo();
 $('mainView').hidden=true;$('editor').hidden=false;$('editorMessage').textContent='Chargement…';Native.fullscreen(true);
 const n=++imageEpoch,i=new Image();$('fillOpen').disabled=$('validate').disabled=true;paint(canvas,null,null);
 i.onload=()=>{if(draft&&n===imageEpoch){editorImage=i;renderEditor();try{Native.detectImageEdges(draft.record.id,n);}catch{}$('validate').disabled=false;$('editorMessage').textContent='';}};
 i.onerror=()=>{if(draft&&n===imageEpoch)$('editorMessage').textContent='Image non décodable.';};i.src='/image/'+r.id;
}
function closeEditor(){
 if(fillSession)closeFill();
 closeEditorMenus(null);finishRollback();if(guideDraft)closeGuides();++imageEpoch;try{Native.cancelImageEdges(imageEpoch);}catch{}cropMode=false;cropView={x:0,y:0,z:1};imageLines=[];$('editor').classList.remove('cropMode');$('cropDone').hidden=true;if(draft?.fresh)Native.discardImage(draft.record.id);draft=null;showGuideOverlay();editorImage=null;resetFrameGesture();$('editor').hidden=true;$('editor').classList.remove('sharedImport');$('mainView').hidden=false;Native.fullscreen(false);renderPreviews();if(menu){$('albumScreen').hidden=false;renderAlbum();}}
// Undo / redo of framing actions (gesture, Recentrer/Ajuster/Remplir, framing taken from the other screen),
// on whichever screen each was made. Leaving the editor without saving is Android's own back.
const sameFraming=(a,b)=>JSON.stringify(M.frameData(a))===JSON.stringify(M.frameData(b));
function pushUndo(before){if(!draft||sameFraming(before,draft.record))return;draft.undo.push({screen:draft.dest.screen,record:{...before}});draft.redo=[];updateUndo();}
// Something would be lost by leaving: a framing action not undone, or a picked image not yet saved.
function editorDirty(){return !!draft&&(draft.fresh||!draft.dest.pid||draft.undo.length>0);}
function updateUndo(){$('undo').disabled=!draft?.undo?.length;$('redo').disabled=!draft?.redo?.length;}
function historyStep(from,to,message){
 if(!draft?.[from]?.length)return;
 finishRollback();const step=draft[from].pop();
 if(step.screen!==draft.dest.screen){draft.alt[draft.dest.screen]=draft.record;draft.dest={...draft.dest,screen:step.screen};showGuideOverlay();showEditorLink();}
 draft[to].push({screen:step.screen,record:{...draft.record}});
 draft.record={...step.record,id:draft.record.id};
 if(editorImage)renderEditor();
 updateUndo();editorNote(message+($('editorLink').hidden?'':' (écran '+screenWord[step.screen]+')')+'.');
}
$('undo').addEventListener('click',()=>historyStep('undo','redo','Action annulée'));
$('redo').addEventListener('click',()=>historyStep('redo','undo','Action rétablie'));
// Linked album: frame the same photo for each screen, or take the other screen's framing and check it.
function linkedPhoto(screen){
 const d=draft?.dest;
 if(d?.both)return draft.record;
 return d&&M.album(state,screen,d.slot)?.photos.find(p=>p.pid===d.pid);}
function showEditorLink(){
 const d=draft?.dest,on=!!d&&!d.personal&&(d.both||!!d.pid&&M.linked(state,d.slot));
 $('editorLink').hidden=!on;$('editorOther').hidden=!on;if(!on)return;
 for(const t of M.screens){const b=$('editor'+(t==='lock'?'Lock':'Home'));b.setAttribute('aria-pressed',String(t===d.screen));b.classList.toggle('active',t===d.screen);}
}
function switchEditorScreen(t){
 if(!draft||draft.dest.screen===t)return;
 const from=draft.dest.screen,p=linkedPhoto(t);if(!p)return;
 draft.alt[from]=draft.record;draft.dest={...draft.dest,screen:t};
 const r=draft.alt[t]||(p.id===draft.record.id?p:draft.record);draft.record={id:draft.record.id,...M.frameData(r)};
 if(editorImage)renderEditor();showGuideOverlay();showEditorLink();
 editorNote('Cadrage de l’écran '+screenWord[t]+'.');
}
let editorNoteTimer=null;
function editorNote(text){$('editorMessage').textContent=text;clearTimeout(editorNoteTimer);editorNoteTimer=setTimeout(()=>{if($('editorMessage').textContent===text)$('editorMessage').textContent='';},3000);}
// Editor menus by theme (Image, Cadrage, Repères): one open at a time; an action or a tap elsewhere closes it.
function closeEditorMenus(except){for(const t of document.querySelectorAll('#editor .menuToggle')){const open=t.dataset.menu===except;$(t.dataset.menu).hidden=!open;t.setAttribute('aria-expanded',String(open));}}
for(const t of document.querySelectorAll('#editor .menuToggle'))t.addEventListener('click',e=>{e.stopPropagation();closeEditorMenus($(t.dataset.menu).hidden?t.dataset.menu:null);});
for(const panel of document.querySelectorAll('#editor .menuPanel'))panel.addEventListener('click',e=>{if(e.target.closest('button'))closeEditorMenus(null);});
$('editor').addEventListener('pointerdown',e=>{if(!e.target.closest('.editorMenu'))closeEditorMenus(null);},true);
$('editorLock').addEventListener('click',()=>switchEditorScreen('lock'));
$('editorHome').addEventListener('click',()=>switchEditorScreen('home'));
$('editorOther').addEventListener('click',()=>{
 if(!draft)return;const o=otherScreen(draft.dest.screen),r=draft.alt[o]||linkedPhoto(o);if(!r||r.id!==draft.record.id)return;
 const before={...draft.record};draft.record={...draft.record,...M.frameData(r)};if(editorImage)renderEditor();pushUndo(before);
 editorNote('Cadrage de l’écran '+screenWord[o]+' appliqué. Vérifier.');
});
$('replace').addEventListener('click',()=>{if(draft&&!busy)openPicker(draft.dest,true)});
for(const [id,action] of [['reset','recenter'],['fit','fit'],['fill','fill']])$(id).addEventListener('click',()=>{if(draft&&editorImage){const before={...draft.record};draft.record=M.framing(draft.record,action,sw,sh,editorImage.naturalWidth,editorImage.naturalHeight);renderEditor();pushUndo(before);
 if(action!=='recenter'){const cr=F.cropRect(M.cropRect(draft.record),F.imageRect(draft.record,sw,sh,editorImage.naturalWidth,editorImage.naturalHeight)),fits=action==='fit'?cr.w<=sw+.01&&cr.h<=sh+.01&&(Math.abs(cr.w-sw)<.01||Math.abs(cr.h-sh)<.01):cr.w>=sw-.01&&cr.h>=sh-.01&&(Math.abs(cr.w-sw)<.01||Math.abs(cr.h-sh)<.01);if(!fits)editorNote('Limite de zoom atteinte.');}}});
function saveEditorPhoto(state,dest,record,alt){
 const {screen,slot,pid}=dest;
 if(dest.both&&!M.isNew(state,slot))throw Error('La destination a changé. Relancez le partage.');
 const create=s=>M.put(s,screen,slot,record);
 let next;
 if(pid)next=M.updatePhoto(state,screen,slot,pid,record);
 else if(M.album(state,screen,slot))next=M.addPhotos(state,screen,slot,[record]);
 else if(dest.shared&&!dest.both)next=create(state);
 else next=M.create(state,screen,slot,create);
 // The new linked photo receives its permanent identifier only in the pending transaction.
 const id=dest.both?M.album(next,screen,slot).photos[0].pid:pid;
 const other=otherScreen(screen);
 if(id&&alt[other])next=M.updatePhoto(next,other,slot,id,alt[other]);
 return next;
}
$('validate').addEventListener('click',()=>{
 if(!draft||!editorImage||busy||importWork)return;const {dest}=draft;
 const record={...draft.record,...M.provenanceLinks(draft)};
 if(dest.personal){
  try{if(!Native.setPersonal(dest.screen,JSON.stringify(record)))throw Error('Écriture refusée ou changement externe');closeEditor();status('Référence personnelle enregistrée.');Native.syncPersonal();applyEffective();}catch(e){$('editorMessage').textContent=e.message;}
 }else{
  let next;
  try{next=saveEditorPhoto(state,dest,record,draft.alt);}
  catch(e){$('editorMessage').textContent=e.message;return;}
  // A staged file must be promoted and may be deduplicated before the library is committed.
  if(draft.fresh){startImport(next,$('keepFullImage').checked,{editor:true,ids:[record.id],dest});return;}
  if(commit(next))framingSaved();
  else $('editorMessage').textContent='Échec de sauvegarde. Réessayer.';
 }
});
function framingSaved(){closeEditor();if(menu){$('albumStatus').textContent='Cadrage enregistré.';applyEffective(true);}else{status('Association et cadrage enregistrés.');applyEffective();}}
function startImport(next,full,work){
 importWork=work;setBusy(true);$('albumScreen').inert=true;$('validate').disabled=true;
 // Freeze the entire editor until the native transaction completes: no unsaved changes can
 // sneak in through a framing action, undo, screen switch or menu during compression.
 if(work.editor){$('editor').inert=true;$('editorMessage').textContent='Enregistrement de l’image…';}else{$('albumStatus').textContent='Enregistrement des images…';status('Enregistrement des images…');}
 try{Native.saveImport(JSON.stringify(next),full);}catch(e){window.onImportFailed(e.message);}
}
function endImport(){const work=importWork;if(!work)return null;importWork=null;setBusy(false);$('albumScreen').inert=false;if(work.editor)$('editor').inert=false;$('validate').disabled=!editorImage;return work;}
window.onImportSaved=payload=>{
 const work=endImport();if(!work)return;state=JSON.parse(payload);thumbCache.clear();
 if(work.editor){if(draft)draft.fresh=false;framingSaved();return;}
 if(!menu)openAlbum(work.dest);else renderAlbum();
 const message=work.ids.length===1?'1 image ajoutée.':work.ids.length+' images ajoutées.';
 $('albumStatus').textContent=message;status(message);
};
window.onImportFailed=error=>{
 const work=endImport();if(!work)return;
 if(work.editor){$('editorMessage').textContent='Erreur : '+error+' ; réessayer.';return;}
 for(const id of work.ids)Native.discardImage(id);
 $('albumStatus').textContent='Erreur : '+error;status('Erreur : '+error);
};
// Several photos: their default framing is used for sizing, without imposing individual editors.
window.onNativePicked=payload=>{
 const p=pending;pending=null;setBusy(false);
 let ids;try{ids=String(payload).startsWith('[')?JSON.parse(payload):[payload];}catch{ids=[];}
 if(!p){for(const id of ids)Native.discardImage(id);return;}if(!ids.length)return;
 if(p.dest.personal||p.replace||ids.length===1){for(const id of ids.slice(1))Native.discardImage(id);openEditor(p.dest,{id:ids[0],x:0,y:0,z:1});return;}
 try{
  const next=M.create(state,p.dest.screen,p.dest.slot,s=>M.addPhotos(s,p.dest.screen,p.dest.slot,ids.map(id=>({id,x:0,y:0,z:1}))));
  startImport(next,!Native.optimizeNew(),{editor:false,ids,dest:p.dest});
 }catch(e){for(const id of ids)Native.discardImage(id);status(e.message);}
};
window.onNativeCancelled=()=>{pending=null;setBusy(false);if(draft)Native.fullscreen(true);};
window.onNativeError=e=>{
 pending=null;applying=false;queuedPlan=false;
 if(applyingTrial){clearTimeout(trialTimer);trialTimer=setTimeout(refreshTrial,5000);}
 applyingTrial=false;setBusy(false);
 if(draft){$('editorMessage').textContent='Erreur : '+e;Native.fullscreen(true);}else status('Erreur : '+e);Native.syncPersonal();
};
window.onNativeApplied=s=>{applying=false;applyingTrial=false;setBusy(false);status(s);refreshTrial();Native.syncPersonal();if(queuedPlan){queuedPlan=false;applyEffective(!!menu);}};
async function remove(screen,slot=slotKey()){
 const a=busy?null:M.album(state,screen,slot);if(!a)return;
 if(!await askRemoval(screen,slot,a.photos.length,a.photos.length))return;
 if(commit(M.remove(state,screen,slot))){renderPreviews();status('Album supprimé. Fichiers d’origine conservés.');applyEffective();}
}
// Browsing never sends the displayed selection to Android without an explicit trial.
let trialActive=false,applyingTrial=false,trialTimer=0,todayKey='';
const trialNote=$('trialNote').textContent;
function showTrial(){
 const browsing=mode!=='real';
 $('usageRow').hidden=browsing;
 $('usageNote').hidden=browsing;
 $('trialControls').hidden=!browsing&&!trialActive;
 $('tryWallpaper').disabled=busy||!ready||(!trialActive&&(!browsing||!selected||!choices.length));
 $('tryWallpaper').textContent=trialActive?'Arrêter l’essai':'Essayer pendant 1 min';
 if(!trialActive)$('trialNote').textContent=trialNote;
}
function todaySnapshot(){
 const date=dateNow(),time=timeNow(),view=instant(date,time);
 const real=M.realPlan(state,view,Liturgical);
 let notice=null;try{notice=M.notificationDetails(state,view,CalendarModel,null,real.selected);}catch{}
 return {notice,keys:real.keys,context:{litDate:view.date,civilDate:date,time}};
}
function sendPlan(plan,action){
 applyingTrial=action==='tryPlan'||action==='stopTrial';applying=true;setBusy(true);
 status(action==='tryPlan'?'Application de l’essai…':'Vérification des fonds…');
 try{Native[action](JSON.stringify(plan));}
 catch(e){applying=false;applyingTrial=false;setBusy(false);status(e.message);}
}
function restoreToday(stop=false){
 if(!ready||busy||applying)return;
 try{
  const {notice,keys,context}=todaySnapshot();
  rotation=JSON.parse(Native.loadRotation()||'{}');
  saveTodayRotation(keys,context);
  syncNotification();
  sendPlan(M.withCaption(state,M.plan(state,keys,rotation),notice),stop?'stopTrial':'applyPlan');
 }catch(e){status('Retour aux fonds du jour : '+e.message);}
}
function refreshTrial(){
 clearTimeout(trialTimer);
 const left=Number(Native.trialRemaining());
 const wasActive=trialActive;
 trialActive=left>0;
 if(trialActive!==wasActive)refreshTheme();
 showTrial();
 if(trialActive){
  $('trialNote').textContent='Essai sur les deux écrans · '+Math.ceil(left/1000)+' s restantes';
  trialTimer=setTimeout(refreshTrial,Math.min(left,1000));
 }else if(left<0){
  $('tryWallpaper').disabled=true;
  $('trialNote').textContent='Retour aux fonds du jour…';
  if(!busy&&!applying)restoreToday();
  trialTimer=setTimeout(refreshTrial,5000);
 }else if(wasActive){
  rotation=JSON.parse(Native.loadRotation()||'{}');
  Native.syncPersonal();
  status('Essai terminé.');
 }
}
$('tryWallpaper').addEventListener('click',()=>{
 if(busy||applying||!ready)return;
 if(trialActive){restoreToday(true);return;}
 if(mode==='real'||!selected||!choices.length)return;
 const view=M.trialState(state);
 let notice=null;try{notice=selectionNotice();}catch{}
 const plan=M.withCaption(view,M.plan(view,chain(),rotation),notice);
 sendPlan({...plan,trialColor:M.themeColor(state,selected)},'tryPlan');
});
// inAlbum: apply right away from the album screen (a framing or album change), not only on leaving it.
function applyEffective(inAlbum=false){
 if(mode!=='real'||trialActive)return;
 if(!ready||!selected||!choices.length||draft||pending||(menu&&!inAlbum)||picker)return;
 if(applying){queuedPlan=true;return;}if(busy)return;
 syncRotation();
 let notice=null;try{notice=notificationPayload();}catch{}
 const plan=M.withCaption(state,M.plan(state,chain(),rotation),notice);
 sendPlan(plan,'applyPlan');
}
for(const screen of M.screens){const c=screen==='home'?'Home':'Lock';$('edit'+c).addEventListener('click',()=>openFor(screen));$('remove'+c).addEventListener('click',()=>remove(screen));$('use'+c).addEventListener('change',e=>{if(commit(M.usage(state,screen,e.target.checked))){renderPreviews();applyEffective();}else renderPreviews();});
 $('editFallback'+c).addEventListener('click',()=>{const source=inheritedFor(screen);if(source)openFor(screen,source.slot);});
 $('removeFallback'+c).addEventListener('click',()=>{const source=inheritedFor(screen);if(source)remove(screen,source.slot);});
 $('set'+c).addEventListener('click',async()=>{
  if(busy)return;
  const text='Choisissez l’image qui correspond au fond actuel de cet écran. Elle servira à rétablir votre fond personnel.';
  const accepted=await askAction('Choisir le fond personnel '+screenWord[screen]+' ?',text,'Choisir une image');
  if(accepted&&!busy)openPicker({screen,personal:true});
 });
}
function showPersonal(){
 const turn=++personalEpoch;
 for(const screen of M.screens){
  const x=personal[screen]||{},cap=screen==='home'?'Home':'Lock',c=$('personal'+cap+'Canvas'),empty=$('personal'+cap+'Empty');
  const date=x.capturedAt?new Date(x.capturedAt):null;
  const stamp=date&&!Number.isNaN(date.getTime())?' · '+date.toLocaleString('fr-FR'):'';
  $('personal'+cap).textContent=(x.status||'Non vérifié')+(x.safe?' ✓':'')+stamp+(x.record&&!x.safe?' · ancienne référence, non confirmée':'');
  c.width=240;c.height=Math.round(240*sh/sw);paint(c,null,null);empty.hidden=!!x.record;
  if(x.record){const i=new Image();i.onload=()=>{if(turn===personalEpoch){const r=x.record.raw?M.framing(x.record,'fit',c.width,c.height,i.naturalWidth,i.naturalHeight):x.record;paint(c,i,r);}};i.onerror=()=>{if(turn===personalEpoch){empty.hidden=false;empty.textContent='Image indisponible';}};i.src='/image/'+x.record.id;}
  else empty.textContent='Non sauvegardé';
 }
 $('adopt').hidden=!personal.pending;
 $('permission').textContent=personal.permission?'Accès aux fichiers autorisé':'Autoriser la lecture des fonds';
}
window.onPersonal=s=>{try{personal=JSON.parse(s);showPersonal()}catch{}};
$('permission').addEventListener('click',()=>Native.permission());
$('syncPersonal').addEventListener('click',()=>{Native.syncPersonal();if(!applying)applyEffective();});
$('adopt').addEventListener('click',async()=>{
 const text='Après une interruption, Android ne sait plus qui a changé les fonds. Confirmez uniquement si les fonds affichés à l’accueil et au verrouillage sont tous les deux vos fonds personnels.';
 const accepted=await askAction('Confirmer les deux fonds personnels ?',text,'Confirmer les deux fonds');
 if(accepted&&personal.pending)Native.adopt();
});
// Output framing and the dedicated work view are independent coordinate systems.
const pointers=new Map();let previous=null,framingBeforeGesture=null,viewBeforeGesture=null,rawFrame=null,rawCrop=null,rawView=null,gestureKind=null,gestureStart=null,frameAnchor=null,axisHeld=null,held={},snapGuides=[],cropMin=null;
let cropMode=false,cropView={x:0,y:0,z:1},imageLines=[],magnet=true;
try{magnet=Native.magnetEnabled();}catch{}
function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
function renderMagnet(){$('magnet').setAttribute('aria-pressed',String(magnet));}
function frameRects(r=draft.record){
 const w=editorImage.naturalWidth,h=editorImage.naturalHeight,normal=F.imageRect(r,sw,sh,w,h);
 const image=cropMode?F.viewRect(cropView,sw,sh,w,h):normal;
 return {image,normal,rect:F.cropRect(M.cropRect(r),image),w,h};
}
function renderEditor(r=draft?.record,editing=gestureKind?.startsWith('crop')&&pointers.size>0,lines=snapGuides){
 if(!draft||!editorImage||!r)return;
 // Hide framing handles in the colour preview, but never change the projection.
 if(fillSession){
  paint(canvas,editorImage,{...r,fillColor:fillSession.color||r.fillColor});return;
 }
 showFillSwatch(r.fillColor);
 const g=ctx,{image,normal,rect,w,h}=frameRects(r),cr=M.cropRect(r);
 const css=canvas.getBoundingClientRect(),unit=sw/Math.max(1,css.width);
 if(!cropMode&&!editing)paint(canvas,editorImage,r);
 else{
  // Preserve the full source in the work view; only the excluded part of the image is veiled.
  g.fillStyle=r.fillColor;g.fillRect(0,0,sw,sh);g.drawImage(editorImage,image.left,image.top,image.w,image.h);
  g.save();g.beginPath();g.rect(image.left,image.top,image.w,image.h);g.rect(rect.left,rect.top,rect.w,rect.h);g.clip('evenodd');
  g.globalAlpha=.30;g.fillStyle=r.fillColor;g.fillRect(image.left,image.top,image.w,image.h);g.restore();
 }
 g.save();g.lineWidth=1.5*unit;
 if(cropMode){
  const screen=F.outputFrame(image,normal,sw,sh);g.strokeStyle='#ffffffb0';g.setLineDash([6*unit,5*unit]);g.strokeRect(screen.left,screen.top,screen.w,screen.h);g.setLineDash([]);
 }
 const gold=F.ratioMatches(cr,w,h,sw,sh),ink=gold?'#ffdf00':'#ffffff';
 // Dark underlay ensures controls remain visible over pale images.
 g.strokeStyle='#000a';g.lineWidth=3*unit;g.strokeRect(rect.left,rect.top,rect.w,rect.h);g.strokeStyle=ink;g.lineWidth=1.35*unit;g.strokeRect(rect.left,rect.top,rect.w,rect.h);
 if(editing){
  g.strokeStyle='#ffffffae';g.lineWidth=unit;g.beginPath();
  for(let n=1;n<3;n++){const x=rect.left+rect.w*n/3,y=rect.top+rect.h*n/3;g.moveTo(x,rect.top);g.lineTo(x,rect.bottom);g.moveTo(rect.left,y);g.lineTo(rect.right,y);}g.stroke();
 }
 for(const h of F.handles(rect,sw,sh)){
  const length=11*unit;g.lineWidth=4.5*unit;g.strokeStyle='#000b';g.lineCap='round';
  const draw=()=>{g.beginPath();if(h.corner){const sx=h.name.startsWith('left')?1:-1,sy=h.name.endsWith('top')?1:-1;g.moveTo(h.x+sx*length,h.y);g.lineTo(h.x,h.y);g.lineTo(h.x,h.y+sy*length);}else if(h.name==='top'||h.name==='bottom'){g.moveTo(h.x-length,h.y);g.lineTo(h.x+length,h.y);}else{g.moveTo(h.x,h.y-length);g.lineTo(h.x,h.y+length);}g.stroke();};
  draw();g.lineWidth=3*unit;g.strokeStyle=ink;draw();
 }
 g.restore();
 // Keep the static guide layer cached between gestures, clearing the last snap on release.
 if(lines.length||snapDrawn)drawEditorOverlay(lines,unit);
}
function setCropMode(on){
 cropMode=on;cropView={x:0,y:0,z:on ? .82 : 1};snapGuides=[];held={};
 $('editor').classList.toggle('cropMode',on);$('cropDone').hidden=!on;
 if(editorImage)drawEditorOverlay([]);
 renderMagnet();if(editorImage)renderEditor();
}
$('cropOpen').addEventListener('click',()=>{if(draft&&editorImage&&!busy&&!pointers.size){setCropMode(true);editorNote('Rognage : poignées ou glisser la zone ; deux doigts pour la vue.');}});
$('cropDone').addEventListener('click',()=>{if(!pointers.size)setCropMode(false);});
$('cropReset').addEventListener('click',()=>{if(!draft||busy||pointers.size)return;const before={...draft.record};draft.record={...draft.record,crop:M.fullCrop()};renderEditor();pushUndo(before);});
$('magnet').addEventListener('click',()=>{if(!draft||busy)return;try{if(Native.setMagnetEnabled(!magnet))magnet=!magnet;else return;}catch{return;}held={};snapGuides=[];axisHeld=null;renderMagnet();renderEditor();});
window.onImageEdges=payload=>{try{const p=JSON.parse(payload);if(draft&&p.id===draft.record.id&&p.request===imageEpoch)imageLines=p.lines.filter(e=>['x','y'].includes(e.axis)&&[e.pos,e.start,e.end].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&e.start<e.end);}catch{}};
// Colour previews are transient. Only Appliquer enters the framing history.
let fillSession=null;
function showFillSwatch(color){
 $('fillOpen').disabled=false;
 $('fillSwatch').setAttribute('fill',color);
 $('fillOpen').setAttribute('aria-label','Couleurs : '+color);
}
function openFill(){
 if(!draft||!editorImage||busy||cropMode||guideDraft||pointers.size||fillSession)return;
 finishRollback();closeEditorMenus(null);
 const original=M.fillColor(draft.record);
 fillSession={owner:draft,color:original,mode:'',point:null,drag:null,pixels:null};
 $('fillPanel').classList.remove('inspecting');
 $('fillBar').classList.remove('adjusting');
 $('fillAdjust').setAttribute('aria-expanded','false');
 $('fillPeek').setAttribute('aria-pressed','false');$('fillPeek').textContent='Aperçu';
 $('fillPeek').style.left=$('fillPeek').style.top='';
 $('editor').classList.add('fillMode');
 $('fillPanel').hidden=false;$('fillOpen').setAttribute('aria-expanded','true');
 $('fillPick').focus({preventScroll:true});
 const {rect}=frameRects();
 const covered=rect.left<=0&&rect.top<=0&&rect.right>=sw&&rect.bottom>=sh;
 previewFill(original,covered?'La couleur apparaîtra si vous laissez des marges.':'Couleur de remplissage');
}
function closeFill(apply=false){
 const tool=fillSession;
 if(!tool||(apply&&tool.drag))return;
 fillSession=null;
 $('fillStage').classList.remove('overview');
 $('fillOverview').width=0;
 $('fillPanel').hidden=true;$('editor').classList.remove('fillMode');
 $('fillOpen').setAttribute('aria-expanded','false');
 $('fillLens').hidden=$('fillTarget').hidden=$('fillOverview').hidden=$('fillView').hidden=true;
 $('fillChoices').replaceChildren();$('fillChoices').hidden=true;
 if(draft!==tool.owner)return;
 const before=draft.record;
 if(apply&&tool.color&&before.fillColor!==tool.color){
  draft.record={...before,fillColor:tool.color};pushUndo(before);
 }
 renderEditor();$('fillOpen').focus({preventScroll:true});
}
function previewFill(color,hint){
 const t=fillSession;
 t.color=color;
 $('fillHint').textContent=hint;
 $('fillPeek').disabled=$('fillAdjust').disabled=!color;
 $('fillHex').textContent=color||'—';
 $('fillChip').style.backgroundColor=color||'transparent';
 $('fillApply').disabled=!color||color===draft.record.fillColor;
 for(const b of $('fillChoices').children)b.setAttribute('aria-pressed',String(b.value===color));
 $('fillPick').setAttribute('aria-pressed',String(t.mode==='pick'));
 $('fillWand').setAttribute('aria-pressed',String(t.mode==='wand'));
 $('fillContour').setAttribute('aria-pressed',String(t.mode==='contour'));
 $('fillStage').classList.toggle('sampling',t.mode==='pick');
 renderEditor();
}
// The local Android image handler returns the same oriented decode as the editor, losslessly.
// Keep at most one RGBA buffer, only while these tools are open.
async function readFillPixels(id){
 const image=new Image();
 image.src='/image/'+id+'?pixels=1';
 await image.decode();
 const c=document.createElement('canvas');
 c.width=image.naturalWidth;c.height=image.naturalHeight;
 const g=c.getContext('2d',{willReadFrequently:true});
 try{
  g.drawImage(image,0,0);
  return g.getImageData(0,0,c.width,c.height);
 }finally{c.width=c.height=0;}
}
function setFillInspection(on){
 const t=fillSession;
 if(!t||t.drag||!t.color)return;
 t.inspect=on;
 t.peekDrag=null;t.suppressTap=false;
 $('fillPanel').classList.toggle('inspecting',on);
 $('fillPeek').textContent=on?'Reprendre':'Aperçu';
 $('fillPeek').setAttribute('aria-pressed',String(on));
 if(on&&t.peek)placeFillPeek(t,t.peek.x,t.peek.y);
 else $('fillPeek').style.left=$('fillPeek').style.top='';
 $('fillPeek').focus({preventScroll:true});
 if(!on&&t.resizePending)resizeFillPicker();
}
// Keep a dragged handle inside the usable screen, even after a change of orientation.
function placeFillPeek(t,x,y){
 const panel=$('fillPanel').getBoundingClientRect(),button=$('fillPeek');
 const right=Math.max(8,panel.width-button.offsetWidth-8);
 const bottom=Math.max(18,panel.height-button.offsetHeight-editorEdge-4);
 t.peek={x:clamp(x,8,right),y:clamp(y,18,bottom)};
 button.style.left=t.peek.x+'px';button.style.top=t.peek.y+'px';
}
const fillPeek=$('fillPeek');
fillPeek.addEventListener('pointerdown',e=>{
 const t=fillSession;
 if(!t?.inspect||t.peekDrag||e.button!==0||!e.isPrimary)return;
 fillPeek.setPointerCapture(e.pointerId);
 t.suppressTap=false;
 t.peekDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:fillPeek.offsetLeft,top:fillPeek.offsetTop};
});
function moveFillPeek(e){
 const t=fillSession,d=t?.peekDrag;
 if(!d||d.id!==e.pointerId)return;
 const x=e.clientX-d.x,y=e.clientY-d.y;
 if(!t.suppressTap&&Math.hypot(x,y)<6)return;
 t.suppressTap=true;
 placeFillPeek(t,d.left+x,d.top+y);
}
fillPeek.addEventListener('pointermove',moveFillPeek);
for(const event of ['pointerup','pointercancel','lostpointercapture'])fillPeek.addEventListener(event,e=>{
 const t=fillSession;
 if(t?.peekDrag?.id!==e.pointerId)return;
 if(event==='pointerup')moveFillPeek(e);
 t.peekDrag=null;
});
fillPeek.onclick=e=>{
 const t=fillSession;
 if(!t||t.peekDrag)return;
 // Android also synthesizes a click after a captured drag. A keyboard click has detail zero.
 if(t.suppressTap&&e?.detail){t.suppressTap=false;return;}
 setFillInspection(!t.inspect);
};

// The colour wheel edits the current preview. Only closeFill(true) changes the draft.
function resetFillTools(t,mode){
 t.mode=mode;t.point=null;t.sampled=false;fillStage.classList.remove('overview');
 $('fillOverview').width=0;
 $('fillLens').hidden=$('fillTarget').hidden=$('fillView').hidden=$('fillOverview').hidden=true;
 $('fillChoices').hidden=true;$('fillChoices').replaceChildren();
}
function toggleFillAdjust(){
 const t=fillSession;
 if(!t?.color||t.drag||t.inspect)return;
 const on=t.mode!=='adjust';
 resetFillTools(t,on?'adjust':'');
 $('fillBar').classList.toggle('adjusting',on);
 $('fillAdjust').setAttribute('aria-expanded',String(on));
 if(on){
  t.before=t.color;
  $('fillBeforeChip').style.backgroundColor=t.before;
  $('fillBeforeHex').textContent=t.before;
  previewFill(t.before,'');
  resetFillAdjust();
  $('fillWheel').focus({preventScroll:true});
 }else{
  previewFill(t.color,'Couleur de remplissage');
  $('fillAdjust').focus({preventScroll:true});
 }
}
// Back and Cancel step out of exactly one layer. Tools keeps the preview.
function cancelFillLevel(){
 const t=fillSession;
 if(!t)return;
 if(t.inspect){setFillInspection(false);return;}
 if(t.mode!=='adjust'){closeFill();return;}
 // A late pointerup must never recolour the tools panel or the next adjustment.
 const pointer=t.drag?.id;
 t.drag=null;
 const wheel=$('fillWheel');
 if(pointer!=null&&wheel.hasPointerCapture?.(pointer))wheel.releasePointerCapture(pointer);
 t.color=t.before;
 toggleFillAdjust();
}
function resetFillAdjust(){
 const t=fillSession;
 if(t?.mode!=='adjust'||t.inspect||t.drag)return;
 t.hsv=FillModel.fromHex(t.before);
 updateFillAdjust();
}
function updateFillAdjust(){
 const hsv=fillSession.hsv,point=FillModel.wheelPoint(hsv);
 const color=FillModel.toHex(hsv),percent=Math.round(100*hsv.v/255)+' %';
 $('fillMarker').style.left=50*(1+point.x)+'%';
 $('fillMarker').style.top=50*(1+point.y)+'%';
 $('fillWheel').setAttribute('aria-valuenow',String(Math.round(hsv.h)%360));
 $('fillWheel').setAttribute('aria-valuetext','Teinte '+(Math.round(hsv.h)%360)+'°, saturation '+Math.round(hsv.s*100)+' %');
 $('fillLight').value=String(hsv.v);
 $('fillLight').style.setProperty('--selected',color);
 $('fillLight').setAttribute('aria-valuetext',percent);
 $('fillPercent').textContent=percent;
 $('fillLight').style.setProperty('--bright',FillModel.toHex({...hsv,v:255}));
 $('fillAfterChip').style.backgroundColor=color;
 $('fillAfterHex').textContent=color;
 if(color!==fillSession.color)previewFill(color,'');
}
function sampleWheel(e){
 const t=fillSession,box=$('fillWheel').getBoundingClientRect();
 const x=2*(e.clientX-box.left)/box.width-1,y=2*(e.clientY-box.top)/box.height-1;
 t.hsv=FillModel.wheelColor(t.hsv,x,y);updateFillAdjust();
}
const fillWheel=$('fillWheel');
fillWheel.addEventListener('pointerdown',e=>{
 const t=fillSession;
 if(t?.mode!=='adjust'||t.inspect||t.drag||e.button!==0)return;
 fillWheel.setPointerCapture(e.pointerId);
 t.drag={id:e.pointerId,start:t.hsv};sampleWheel(e);
});
fillWheel.addEventListener('pointermove',e=>{
 if(fillSession?.mode==='adjust'&&fillSession.drag?.id===e.pointerId)sampleWheel(e);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])fillWheel.addEventListener(event,e=>{
 const t=fillSession;
 if(t?.mode!=='adjust'||t.drag?.id!==e.pointerId)return;
 if(event==='pointerup')sampleWheel(e);
 else{t.hsv=t.drag.start;updateFillAdjust();}
 t.drag=null;
});
fillWheel.addEventListener('keydown',e=>{
 const t=fillSession;
 if(t?.mode!=='adjust'||t.inspect||t.drag)return;
 const {h,s,v}=t.hsv,step=e.shiftKey?10:1;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')t.hsv={h:(360+h+(e.key==='ArrowRight'?step:-step))%360,s,v};
 else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  const saturation=Math.min(1,Math.max(0,s+(e.key==='ArrowUp'?step:-step)/100));
  t.hsv={h,s:saturation,v:v||255};
 }else return;
 e.preventDefault();updateFillAdjust();
});
$('fillLight').oninput=e=>{
 const t=fillSession;
 if(t?.mode!=='adjust'||t.inspect||t.drag)return;
 t.hsv={...t.hsv,v:e.target.valueAsNumber};updateFillAdjust();
};
$('fillAdjust').onclick=$('fillToolsBack').onclick=toggleFillAdjust;
$('fillBefore').onclick=resetFillAdjust;

async function fillAction(mode){
 const t=fillSession;
 if(!t||t.drag)return;
 resetFillTools(t,mode);
 if(mode==='black'){previewFill('#000000','Noir');return;}
 previewFill(null,'Lecture de l’image…');
 try{
  if(!t.loading)t.loading=readFillPixels(draft.record.id);
  const source=await t.loading;
  if(t!==fillSession||t.mode!==mode)return;
  t.pixels=source;
  const crop=M.cropRect(draft.record);
  t.box=FillModel.limits(crop,source.width,source.height);
  if(mode==='pick'){
   $('fillView').hidden=false;$('fillView').textContent='Voir tout';
   previewFill(null,'Touchez l’image puis glissez pour affiner.');
   return;
  }
  const magic=mode==='wand';
  const analyze=magic?FillModel.wand:FillModel.contour;
  const {colors,mixed}=analyze(source,crop,frameRects().rect,sw,sh);
  if(!colors.length){
   previewFill(null,magic?'Aucune couleur visible. Essayez la pipette.':'Le contour est transparent. Essayez la pipette.');
   return;
  }
  const hint=magic?(mixed?'Baguette magique · comparez les nuances':'Baguette magique · couleur proposée'):
   (mixed?'Bords contrastés · teinte proposée':'Couleur du contour');
  if(colors.length>1){
   for(const color of colors){
    const button=document.createElement('button'),chip=document.createElement('span');
    button.value=color;button.setAttribute('aria-label','Choisir '+color);chip.style.backgroundColor=color;
    button.append(chip);button.onclick=()=>previewFill(color,hint);
    $('fillChoices').append(button);
   }
   $('fillChoices').hidden=false;
  }
  previewFill(colors[0],hint);
 }catch{
  if(t!==fillSession||t.mode!==mode)return;
  t.loading=null;t.pixels=null;previewFill(null,'Lecture impossible. Réessayez ou choisissez Noir.');
 }
}
// The overview fits only the retained rectangle. It has no effect on the wallpaper or the crop.
function fillProjection(){
 const box=canvas.getBoundingClientRect(),{image,rect}=frameRects();
 if(!$('fillOverview').hidden){
  const area=$('fillOverview').getBoundingClientRect(),c=M.cropRect(draft.record);
  const w=area.width/(c.right-c.left),h=area.height/(c.bottom-c.top);
  return {image:{left:area.left-c.left*w,top:area.top-c.top*h,w,h},rect:area};
 }
 const project=q=>({left:box.left+q.left*box.width/sw,top:box.top+q.top*box.height/sh,w:q.w*box.width/sw,h:q.h*box.height/sh});
 const r=project(rect);
 return {image:project(image),rect:{left:Math.max(box.left,r.left),top:Math.max(box.top,r.top),
  right:Math.min(box.right,r.left+r.w),bottom:Math.min(box.bottom,r.top+r.h)}};
}
function layoutFillOverview(view){
 const {left,top,right,bottom}=M.cropRect(draft.record);
 const w=editorImage.naturalWidth*(right-left),h=editorImage.naturalHeight*(bottom-top);
 const area=$('fillStage').getBoundingClientRect();
 const y=$('fillView').getBoundingClientRect().bottom+10,height=$('fillBar').getBoundingClientRect().top-y-12;
 const scale=Math.min((area.width-22)/w,Math.max(1,height)/h);
 view.style.width=w*scale+'px';view.style.height=h*scale+'px';view.style.top=y+(height-h*scale)/2+'px';
 view.width=Math.max(1,Math.round(w*scale*devicePixelRatio));view.height=Math.max(1,Math.round(h*scale*devicePixelRatio));
 view.getContext('2d').drawImage(editorImage,left*editorImage.naturalWidth,top*editorImage.naturalHeight,w,h,0,0,view.width,view.height);
}
function toggleFillView(){
 const t=fillSession,view=$('fillOverview');
 if(!t?.pixels||t.mode!=='pick'||t.drag)return;
 view.hidden=!view.hidden;$('fillStage').classList.toggle('overview',!view.hidden);
 $('fillView').textContent=view.hidden?'Voir tout':'Voir le cadrage';
 if(!view.hidden)layoutFillOverview(view);
 t.point=null;t.sampled=false;$('fillLens').hidden=$('fillTarget').hidden=true;
 previewFill(t.color,'Touchez l’image puis glissez pour affiner.');
}
function sampleFill(e){
 const t=fillSession,d=t.drag;
 const finger={x:e.clientX,y:e.clientY};
 const point=FillModel.cursor(d.start,d.down,finger,d.rect);
 if(!point)return;
 t.point=point;
 const {x,y}=FillModel.pixel(point,d.image,t.pixels,t.box);
 if(x===t.x&&y===t.y&&!$('fillLens').hidden){positionLens(finger,point);return;}
 t.x=x;t.y=y;
 const color=FillModel.colorAt(t.pixels,x,y);
 const lens=$('fillZoom').getContext('2d');
 lens.clearRect(0,0,9,9);
 lens.putImageData(t.pixels,4-x,4-y,Math.max(x-4,t.box.left),Math.max(y-4,t.box.top),
  Math.min(x+4,t.box.right)-Math.max(x-4,t.box.left)+1,Math.min(y+4,t.box.bottom)-Math.max(y-4,t.box.top)+1);
 positionLens(finger,point);
 if(!t.sampled||color!==t.color){
  t.sampled=true;
  previewFill(color,color?'Glissez pour affiner. Reposez le doigt pour continuer.':'Pixel transparent · choisissez un autre point.');
 }
}
function positionLens(finger,point){
 fillSession.finger=finger;
 const limit=$('fillBar').getBoundingClientRect().top-63;
 const target=$('fillTarget'),lens=$('fillLens');
 target.hidden=lens.hidden=false;
 target.style.left=point.x+'px';target.style.top=point.y+'px';
 lens.style.left=clamp(finger.x,62,innerWidth-62)+'px';
 lens.style.top=clamp(finger.y>145?finger.y-90:finger.y+90,62,Math.max(62,limit))+'px';
}
function resizeFillPicker(){
 const t=fillSession;
 if(t?.inspect){
  t.peekDrag=null;
  if(t.peek)placeFillPeek(t,t.peek.x,t.peek.y);
 }
 if(t?.mode!=='pick'||!t.pixels)return;
 t.drag=null;
 if(t.inspect){t.resizePending=true;return;}
 t.resizePending=false;
 if(!$('fillOverview').hidden)layoutFillOverview($('fillOverview'));
 if(!t.point)return;
 const {image,rect}=fillProjection();
 const point={x:image.left+(t.x+.5)*image.w/t.pixels.width,y:image.top+(t.y+.5)*image.h/t.pixels.height};
 if(!FillModel.cursor(null,null,point,rect)){
  t.point=null;$('fillLens').hidden=$('fillTarget').hidden=true;return;
 }
 t.point=point;positionLens(t.finger,point);
}
window.addEventListener('resize',resizeFillPicker);
const fillStage=$('fillStage');
fillStage.addEventListener('pointerdown',e=>{
 const t=fillSession;
 if(!t)return;
 if(t.inspect||t.mode==='adjust'||t.mode==='wand'){
  if(e.isPrimary&&e.button===0)setFillInspection(!t.inspect);
  return;
 }
 if(t.mode!=='pick'){closeFill();return;}
 if(!t.pixels||t.drag||e.button!==0)return;
 const {image,rect}=fillProjection(),down={x:e.clientX,y:e.clientY};
 if(!t.point&&!FillModel.cursor(null,down,down,rect)){
  $('fillHint').textContent='Touchez la partie visible de l’image ou choisissez « Voir tout ».';
  return;
 }
 fillStage.setPointerCapture(e.pointerId);
 t.drag={id:e.pointerId,down,start:t.point,image,rect};sampleFill(e);
});
fillStage.addEventListener('pointermove',e=>{
 if(fillSession?.drag?.id===e.pointerId)sampleFill(e);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])fillStage.addEventListener(event,e=>{
 if(fillSession?.drag?.id!==e.pointerId)return;
 if(event==='pointerup')sampleFill(e);
 fillSession.drag=null;
});
$('fillOpen').onclick=openFill;
$('fillCancel').onclick=cancelFillLevel;
$('fillApply').onclick=()=>closeFill(true);
$('fillBlack').onclick=()=>fillAction('black');
$('fillContour').onclick=()=>fillAction('contour');
$('fillWand').onclick=()=>fillAction('wand');
$('fillPick').onclick=()=>fillAction('pick');
$('fillView').onclick=toggleFillView;

function localPointer(e){const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*sw/b.width,y:(e.clientY-b.top)*sh/b.height};}
function gesture(){const a=[...pointers.values()];if(!a.length)return null;if(a.length===1)return {...a[0],d:0,n:1};return {x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),n:2};}
function resetFrameGesture(){pointers.clear();previous=null;framingBeforeGesture=null;viewBeforeGesture=null;rawFrame=null;rawCrop=null;rawView=null;gestureKind=null;gestureStart=null;axisHeld=null;held={};snapGuides=[];cropMin=null;}
function rebaseGesture(){
 previous=gesture();gestureStart=previous;rawFrame={...draft.record};frameAnchor={...rawFrame};rawCrop=M.cropRect(draft.record);rawView={...cropView};axisHeld=null;held={};snapGuides=[];
}
canvas.addEventListener('pointerdown',e=>{
 if(!draft||!editorImage||busy||guideDraft||pointers.size>=2)return;
 const p=localPointer(e);
 if(!pointers.size){
  framingBeforeGesture={...draft.record};viewBeforeGesture={...cropView};
  const {image,rect}=frameRects(),radius=19*sw/Math.max(1,canvas.getBoundingClientRect().width),hit=F.hit(rect,sw,sh,p.x,p.y,radius);
  gestureKind=hit?'crop:'+hit.name:cropMode?(p.x>=rect.left&&p.x<=rect.right&&p.y>=rect.top&&p.y<=rect.bottom?'crop:move':'view'):'output';
  cropMin=F.limits(M.cropRect(draft.record),image);
 }
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,p);
 if(pointers.size===2)gestureKind=cropMode?'view':'output';
 rebaseGesture();renderEditor();
});
canvas.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)||!draft||!editorImage||busy)return;
 pointers.set(e.pointerId,localPointer(e));const g=gesture();
 if(!previous||g.n!==previous.n){rebaseGesture();return;}
 if(gestureKind.startsWith('crop')){
  const name=gestureKind.slice(5),{image}=frameRects();
  rawCrop=F.resize(rawCrop,name,g.x-previous.x,g.y-previous.y,image,cropMin);
  const out=F.snapCrop(rawCrop,name,image,sw,sh,imageLines,held,magnet,cropMin);
  draft.record={...draft.record,crop:out.crop};held=out.held;snapGuides=out.guides;
 }else if(gestureKind==='view'){
  rawView=F.panZoom(rawView,previous,g,sw,sh,.65,8);cropView={...rawView};snapGuides=[];
 }else{
  rawFrame=F.panZoom(rawFrame,previous,g,sw,sh);
  let proposed=rawFrame;
  if(g.n===1){
   axisHeld=F.axisLock(gestureStart,g,sw,sh,axisHeld,magnet);
   if(axisHeld==='x')proposed={...rawFrame,y:frameAnchor.y};else if(axisHeld==='y')proposed={...rawFrame,x:frameAnchor.x};
  }
  const out=F.snapPlacement(proposed,sw,sh,editorImage.naturalWidth,editorImage.naturalHeight,imageLines,held,magnet,g.n===2,g,axisHeld);
  draft.record=out.record;held=out.held;snapGuides=out.guides;
 }
 previous=g;renderEditor();
});
canvas.addEventListener('pointerup',e=>{
 if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);
 if(pointers.size){rebaseGesture();renderEditor();return;}
 if(framingBeforeGesture)pushUndo(framingBeforeGesture);resetFrameGesture();renderEditor();
});
for(const evt of ['pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{
 if(!pointers.has(e.pointerId))return;
 if(draft&&framingBeforeGesture){
  const from={...draft.record},to={...framingBeforeGesture},owner=draft;draft.record=to;cropView=viewBeforeGesture||cropView;
  resetFrameGesture();animateRollback(t=>{if(draft===owner)renderEditor(F.interpolate(from,to,t),false,[]);},()=>{if(draft===owner)renderEditor();});
 }else resetFrameGesture();
});
$('editor').addEventListener('click',e=>{if(pointers.size&&e.target!==canvas){e.stopImmediatePropagation();e.preventDefault();}},true);
async function leaveEditor(){
 const owner=draft;
 if(!editorDirty()){closeEditor();return;}
 const existing=draft.dest.pid&&!draft.fresh;
 const title=existing?'Abandonner le cadrage ?':'Quitter sans ajouter l’image ?';
 const text=existing?'Les modifications apportées depuis la dernière validation seront perdues.':'Cette image et son cadrage ne seront pas ajoutés.';
 if(await askAction(title,text,'Abandonner','Continuer le cadrage')&&draft===owner)closeEditor();
}
function backInEditor(){
 if(draft&&!$('fillPanel').hidden){
  cancelFillLevel();
  return true;
 }
 if(draft&&document.querySelector('#editor .menuToggle[aria-expanded=true]')){closeEditorMenus(null);return true;}
 if(iconInset){endInset(false);return true;}
 if(guideDraft){closeGuides();return true;}
 if(draft&&cropMode){if(!pointers.size)setCropMode(false);return true;}
 if(draft){leaveEditor();return true;}
 return false;
}
window.onSystemBack=()=>{if($('webDialog').open){$('webDialog').close();return true;}if(choiceEnd){choiceEnd(null);return true;}if(importWork||storageBusy)return true;if(draft?.dest.shared)return backInEditor();if(!$('storageScreen').hidden){closeStorage();return true;}if(!$('aboutScreen').hidden){closeAbout();return true;}if(calendarOpen()){closeCalendar();return true;}if(!$('notificationScreen').hidden){closeNotification();return true;}if(!$('captionScreen').hidden){closeCaption();return true;}if(!$('preferencesDialog').hidden){$('preferencesDialog').hidden=true;return true;}if(picker){closePicker();return true;}if(backInEditor())return true;if(menu&&albumMulti){setAlbumMulti(false);return true;}if(menu){closeAlbum();return true;}return false;};
// Stateful native settings are independent of the wallpaper library and its Use switches.
let notificationConfig={enabled:false,importance:2,reminder:0,iconMode:"disc",emptyCross:false};
function notificationPayload(){
 return mode==='real'?selectionNotice():todaySnapshot().notice;
}
function selectionNotice(){
 if(!selected)return null;
 const date=mode==='direct'?dateNow():(datedContext?.effectiveDate||dateNow());
 return M.notificationDetails(state,{date,days:datedContext?.days||[],contextKey:datedContext?.date||date},CalendarModel,selected);
}
function showNotificationStatus(){
 try{notificationConfig=JSON.parse(Native.notificationStatus());}catch{}
 const c=notificationConfig;
 $('notificationEnabled').checked=!!c.enabled;$('notificationImportance').value=String(c.importance===3?3:2);$('notificationReminder').value=String([1,8].includes(c.reminder)?c.reminder:0);
 $('notificationImportance').disabled=!c.enabled;$('notificationReminder').disabled=!c.enabled;
 $('notificationIconMode').value=c.iconMode==='dynamic'?'dynamic':'disc';
 $('notificationEmptyCross').value=String(!!c.emptyCross);
 $('notificationPublish').disabled=!c.enabled||!c.allowed||!c.channelEnabled||!selected;
 $('notificationPermission').hidden=!c.enabled||!!c.allowed;
 let message=!c.enabled?'Notification désactivée.':!c.allowed?'Autorisation des notifications Android nécessaire.':!c.channelEnabled?'Canal désactivé dans Android.':c.active?'Notification présente.':'Notification absente.';
 if(c.enabled&&c.allowed&&c.channelEnabled&&c.actualImportance!==c.importance)message+=' L’importance réelle a été modifiée dans Android ('+c.actualImportance+').';
 if(c.enabled&&c.reminder&&!c.reminderScheduled)message+=' Rappel non planifié.';
 if(c.enabled&&c.silent===false)message+=' Le canal a été modifié dans Android : vérifier le son et la vibration.';
 $('notificationStatus').textContent=message;
 const dnd=$('notificationDndStatus');
 dnd.hidden=!c.enabled||!c.dndActive;
 dnd.textContent=dnd.hidden?'':c.dndChannelAllowed
  ?'« Ne pas déranger » est actif. Android signale que le canal actuel est autorisé en mode Priorité.'
  :'« Ne pas déranger » est actif. Si la carte est masquée, vérifiez l’exception de Fond liturgique.';
 const p=notificationPayload();$('notificationIcon').hidden=!p||c.iconMode!=='dynamic';$('notificationDiscPreview').hidden=!p||c.iconMode==='dynamic';
 if(p){
  // Changing icon: the application icon itself. Disc: exact color on the right of the card.
  for(const id of ['notificationIcon','notificationDiscPreview']){const e=$(id);e.textContent=p.letter||(c.emptyCross?'✝':'');e.style.backgroundColor=p.bg;e.style.color=p.fg;e.style.boxShadow='none';}
 }
 // Same convention as the lists: the O antiphon in italics, the rest upright.
 const previewTitle=$('notificationPreviewTitle'),antiphon=/O (Sapientia|Adonai|Radix Jesse|Clavis David|Oriens|Rex Gentium|Emmanuel)\b/.exec(p?.title||'');
 if(antiphon){const em=document.createElement('em');em.textContent=antiphon[0];previewTitle.replaceChildren(p.title.slice(0,antiphon.index),em,p.title.slice(antiphon.index+antiphon[0].length));}
 else previewTitle.textContent=p?.title||'Sélection indisponible';$('notificationPreviewRank').textContent=p?.rank||'';
}
function syncNotification(manual=false){
 if(!ready)return;
 try{
  const p=notificationPayload();
  if(p&&typeof Native.widgetUpdate==='function')Native.widgetUpdate(JSON.stringify(p));
  if(notificationConfig.enabled&&p){const ok=Native.notificationUpdate(JSON.stringify(p),manual);if(!ok&&(manual||(!($('notificationScreen').hidden)&&notificationConfig.allowed&&notificationConfig.channelEnabled))){showNotificationStatus();$('notificationStatus').textContent+=' Publication refusée.';return;}}
  if(!$('notificationScreen').hidden)showNotificationStatus();
 }catch(e){if(!$('notificationScreen').hidden)$('notificationStatus').textContent='Notification : '+e.message;}
}
window.refreshNotification=(manual=false)=>{showNotificationStatus();syncNotification(manual===true);};
// Changing icon only on Samsung One UI: elsewhere the choice is hidden (the app falls back to the disc).
function iconModeAvailability(){let ok=true;try{ok=Native.dynamicIconSupported();}catch{}for(const id of ['notificationIconModeLabel','notificationIconMode','notificationIconModeNote'])$(id).hidden=!ok;}
function openNotification(){if(busy)return;iconModeAvailability();showNotificationStatus();$('mainView').inert=true;$('notificationScreen').hidden=false;}
function closeNotification(){$('notificationScreen').hidden=true;$('mainView').inert=false;$('notificationOpen').focus({preventScroll:true});}
$('notificationOpen').addEventListener('click',openNotification);$('notificationClose').addEventListener('click',closeNotification);
for(const id of ['notificationEnabled','notificationImportance','notificationReminder','notificationIconMode','notificationEmptyCross'])$(id).addEventListener('change',()=>{
 const enabled=$('notificationEnabled').checked,settings={enabled,importance:Number($('notificationImportance').value),reminder:Number($('notificationReminder').value),iconMode:$('notificationIconMode').value,emptyCross:$('notificationEmptyCross').value==='true'};
 if(!Native.notificationConfigure(JSON.stringify(settings))){showNotificationStatus();$('notificationStatus').textContent='Préférences non enregistrées.';return;}
 showNotificationStatus();syncNotification();
 if(id==='notificationEnabled'&&enabled&&!notificationConfig.allowed)Native.notificationPermission();
});
$('notificationPublish').addEventListener('click',()=>syncNotification(true));
$('notificationPermission').addEventListener('click',()=>Native.notificationPermission());$('notificationAndroid').addEventListener('click',()=>Native.notificationSettings());
$('notificationDnd').addEventListener('click',()=>Native.notificationDndSettings());
const prefControls={prefMissing:'missing',prefTraditional:'traditional',prefSubdivisions:'subdivisions',prefGold:'gold',prefVespers:'vespers'};
function showAutomation(){try{const a=JSON.parse(Native.automationStatus());$('automationLog').textContent=a.text||'Aucune exécution enregistrée.';}catch(e){$('automationLog').textContent=e.message;}}
// Lock caption screen: each change is committed and immediately rewrites the lock wallpaper.
function showCaption(){
 const s=M.captionStyle(state),on=M.lockCaption(state);
 $('prefLockCaption').checked=on;$('captionDisc').checked=s.disc;$('captionPill').value=s.pill;$('captionAlpha').value=String(s.alpha);$('captionAlphaValue').textContent=s.alpha+' %';$('captionInk').value=s.ink;
 for(const id of ['captionDisc','captionPill','captionAlpha','captionInk'])$(id).disabled=!on||busy;
 $('captionAlpha').hidden=$('captionAlphaLabel').hidden=s.pill==='none';
}
function openCaption(){if(busy)return;showCaption();$('captionStatus').textContent='';$('mainView').inert=true;$('captionScreen').hidden=false;}
function closeCaption(){$('captionScreen').hidden=true;$('mainView').inert=false;$('captionOpen').focus({preventScroll:true});}
$('captionOpen').addEventListener('click',openCaption);$('captionClose').addEventListener('click',closeCaption);
function captionChanged(next){
 if(!commit(next)){$('captionStatus').textContent='Réglage non enregistré.';showCaption();return;}
 showCaption();$('captionStatus').textContent='Réglage enregistré ; fond de verrouillage mis à jour.';applyEffective();
}
$('prefLockCaption').addEventListener('change',e=>captionChanged(M.setLockCaption(state,e.target.checked)));
$('captionDisc').addEventListener('change',e=>captionChanged(M.setCaptionStyle(state,{disc:e.target.checked})));
$('captionPill').addEventListener('change',e=>captionChanged(M.setCaptionStyle(state,{pill:e.target.value})));
// The label follows the finger; the wallpaper is rewritten only on release.
$('captionAlpha').addEventListener('input',e=>{$('captionAlphaValue').textContent=e.target.value+' %';});
$('captionAlpha').addEventListener('change',e=>captionChanged(M.setCaptionStyle(state,{alpha:Number(e.target.value)})));
$('captionInk').addEventListener('change',e=>captionChanged(M.setCaptionStyle(state,{ink:e.target.value})));
function showPrefs(){showAutomation();if(!$('automationDate').dataset.initialized){try{suggestTestDate();$('automationDate').dataset.initialized='true';}catch{}}for(const [id,p] of Object.entries(prefControls))$(id).checked=M.pref(state,p);$('vespersTime').value=M.vespersTime(state);$('vespersTime').disabled=busy||!M.pref(state,'vespers');}
$('preferences').addEventListener('click',()=>{if(!busy){showPrefs();refreshBackupUi();$('devTools').hidden=!developerMode();$('preferencesDialog').hidden=false;}});
// Developer mode (hidden): diagnostics here and the test lock widgets; toggled by 7 taps on the version in À propos.
function developerMode(){try{return !!Native.developer();}catch{return false;}}
// Backup: export, restore (replaces everything after a safety backup), and return to the state before the last restore.
function refreshBackupUi(){
 let when='';
 try{when=Native.backupSafety();}catch{}
 $('backupUndo').hidden=!when;
 if(when)$('backupUndo').textContent='Revenir à l’état d’avant la dernière restauration ('+when+')';
 return when;
}
function backupBusy(text){$('backupStatus').textContent=text;for(const id of ['backupExport','backupRestore','backupUndo'])$(id).disabled=true;}
window.onBackupResult=text=>{$('backupStatus').textContent=text;for(const id of ['backupExport','backupRestore','backupUndo'])$(id).disabled=false;refreshBackupUi();};
$('backupExport').addEventListener('click',()=>{backupBusy('Choisir où enregistrer la sauvegarde…');Native.backupExport();});
$('backupRestore').addEventListener('click',async()=>{
 const text='Le fichier choisi remplacera les albums, leurs images, les cadrages, les repères et les réglages de l’application. Les fonds personnels seront conservés.\n\nAvant le remplacement, l’application créera une copie de sécurité. Pour revenir en arrière, utilisez « Revenir à l’état d’avant la dernière restauration ».';
 if(!await askAction('Restaurer une sauvegarde ?',text,'Choisir la sauvegarde'))return;
 backupBusy('Restauration en cours… L’application se recharge à la fin.');Native.backupRestore();
});
$('backupUndo').addEventListener('click',async()=>{
 const when=refreshBackupUi();
 if(!when)return;
 const text='La copie du '+when+' remplacera les albums, les images, les cadrages, les repères et les réglages actuels.\n\nL’état actuel deviendra la nouvelle sauvegarde de sécurité.';
 if(!await askAction('Revenir à l’état précédent ?',text,'Rétablir l’état précédent'))return;
 backupBusy('Retour en cours… L’application se recharge à la fin.');Native.backupUndo();
});
// Disk usage. Sizes are measured by Android, not inferred from thumbnail counts.
const storageFormat=n=>!Number.isFinite(n)||n<0?'Indisponible':n<1000?n+' o':n<1000000?(n/1000).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Ko':(n/1000000).toLocaleString('fr-FR',{maximumFractionDigits:2})+' Mo';
function storageWorking(message){
 storageBusy=true;$('storageStatus').textContent=message;
 for(const b of $('storageScreen').querySelectorAll('button,input'))b.disabled=true;
}
function storageDone(){
 storageBusy=false;for(const b of $('storageScreen').querySelectorAll('button,input'))b.disabled=false;
 if(storageData){
  $('storageClean').disabled=!storageData.orphans.count;$('storageDedup').disabled=!storageData.duplicates.count;
  $('storageOptimize').disabled=!storageData.liturgical.count;
 }
}
function storageRequest(action,id='',message='Mesure du stockage…'){
 if(storageBusy)return;storageWorking(message);Native.storageAction(action,id);
}
function openStorage(){
 if(busy||storageBusy)return;
 $('preferencesDialog').hidden=true;$('mainView').inert=true;$('storageScreen').hidden=false;
 $('storageOptimizeNew').checked=Native.optimizeNew();$('storageStatus').textContent='';storageRequest('stats');
}
function closeStorage(){
 if(storageBusy)return;$('storageScreen').hidden=true;$('mainView').inert=false;showPrefs();refreshBackupUi();$('preferencesDialog').hidden=false;renderPreviews();
}
$('storageOpen').addEventListener('click',openStorage);$('storageClose').addEventListener('click',closeStorage);
$('storageRefresh').addEventListener('click',()=>storageRequest('stats'));
$('storageOptimizeNew').addEventListener('change',e=>{if(!Native.setOptimizeNew(e.target.checked)){e.target.checked=Native.optimizeNew();$('storageStatus').textContent='Écriture refusée.';}});
$('storageClean').addEventListener('click',async()=>{
 const text='L’application supprimera les copies privées qui ne servent ni aux albums ni aux fonds personnels. Les images de la Galerie seront conservées.';
 if(await askAction('Supprimer les copies inutilisées ?',text,'Supprimer les copies'))storageRequest('orphans','','Nettoyage…');
});
$('storageDedup').addEventListener('click',async()=>{
 const text='L’application conservera un seul fichier pour les copies strictement identiques. Les images, les rotations et les cadrages de chaque album seront conservés.';
 if(await askAction('Réunir les doublons ?',text,'Réunir les copies'))storageRequest('dedup','','Déduplication…');
});
$('storageClearCache').addEventListener('click',()=>{thumbCache.clear();storageRequest('clearCache','','Vidage du cache des aperçus…');});
$('storageOptimize').addEventListener('click',()=>storageRequest('plan','','Calcul du gain possible…'));
function storageReferences(){
 const refs=new Map();
 for(const [key,a] of Object.entries(state.associations)){
  const [screen,...rest]=key.split('|'),slot=rest.join('|');
  a.photos.forEach((p,i)=>{if(!refs.has(p.id))refs.set(p.id,[]);refs.get(p.id).push(slotName(slot)+' · '+(screen==='both'?'Les deux écrans':screenNames[screen])+' · '+(i+1)+'/'+a.photos.length);});
 }
 return refs;
}
function renderStorage(data){
 const rows=[
  ['Fonds liturgiques',data.liturgical.bytes,data.liturgical.count],
  ['Fonds personnels',data.personal.bytes,data.personal.count],
  ['Fichiers partagés liturgiques / personnels',data.shared.bytes,data.shared.count],
  ['Images orphelines',data.orphans.bytes,data.orphans.count],
  ['Repères de cadrage',data.guides],['Sauvegarde de sécurité',data.safety],['Imports temporaires',data.pending],
  ['Autres données',data.other],['Cache',data.cache],['Application',data.app]
 ];
 const list=$('storageBreakdown');list.replaceChildren();
 for(const [label,bytes,count] of rows){
  const r=document.createElement('div'),name=document.createElement('span'),value=document.createElement('strong');
  name.textContent=label+(count===undefined?'':' ('+count+')');value.textContent=storageFormat(bytes);r.append(name,value);list.append(r);
 }
 $('storageTotal').textContent=data.data>=0?storageFormat(data.data+Math.max(0,data.app)):'—';
 $('storageMissing').hidden=!data.missing;$('storageMissing').textContent=data.missing+' fichier(s) référencé(s) manquant(s).';
 $('storageDedup').textContent='Réunir les doublons ('+storageFormat(data.duplicates.bytes)+')';
 $('storageClean').textContent='Nettoyer les orphelins ('+storageFormat(data.orphans.bytes)+')';
 $('storageOptimizeNew').checked=data.optimizeNew;
 const refs=storageReferences(),images=$('storageImages');images.replaceChildren();
 for(const f of data.images){
  const item=document.createElement('div');item.className='storageImage';
  const thumbnail=document.createElement('img');thumbnail.loading='lazy';thumbnail.src='/thumb/'+f.id;thumbnail.alt='';
  const desc=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('p');
  name.textContent=(refs.get(f.id)||['Image'])[0];
  const more=refs.get(f.id)?.slice(1)||[];if(more.length)name.textContent+=' (+ '+more.length+' association'+(more.length>1?'s':'')+')';
  meta.className='note';meta.textContent=storageFormat(f.bytes)+' · '+(f.width>0?f.width+' × '+f.height:'Dimensions inconnues')+(f.personal?' · Fond personnel protégé':'');
  desc.append(name,meta);if(more.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Autres associations';details.append(summary);for(const r of more){const p=document.createElement('p');p.className='note';p.textContent=r;details.append(p);}desc.append(details);}
  const button=document.createElement('button');button.textContent='Optimiser';button.className='secondary storageOne';button.disabled=f.personal;button.addEventListener('click',()=>storageRequest('plan',f.id,'Calcul du gain possible…'));
  // Protected references are never offered for recompression.
  item.append(thumbnail,desc);if(!f.personal)item.append(button);images.append(item);
 }
}
window.onStorageStats=payload=>{storageData=JSON.parse(payload);renderStorage(storageData);storageDone();if($('storageStatus').textContent.match(/^(Mesure du|Nettoyage|Déduplication|Vidage|Calcul|Optimisation…)/))$('storageStatus').textContent='Mesure actualisée.';};
window.onStorageError=error=>{storageDone();$('storageStatus').textContent='Erreur : '+error;};
window.onStorageLibrary=payload=>{state=JSON.parse(payload);thumbCache.clear();};
window.onStorageNotice=message=>{$('storageStatus').textContent='Espace récupéré : '+storageFormat(Number(message)) + '.';thumbCache.clear();};
window.onStoragePlan=async payload=>{
 const plan=JSON.parse(payload);
 let accepted=false;
 if(plan.count){
  const title=plan.count===1?'Optimiser une image ?':'Optimiser '+plan.count+' images ?';
  const sizes=storageFormat(plan.before)+' → '+storageFormat(plan.before-plan.bytes);
  const text='Gain : '+storageFormat(plan.bytes)+' ('+sizes+').\n\nL’optimisation des copies est définitive. Les images de la Galerie et les fonds personnels sont conservés.';
  accepted=await askAction(title,text,'Optimiser');
 }
 // Keep controls locked until Android applies the plan or discards the staged files.
 if(accepted)$('storageStatus').textContent='Optimisation…';
 else $('storageStatus').textContent=plan.count?'Optimisation annulée.':'Aucun gain significatif sans réduire la marge de cadrage.';
 Native.storageAction(accepted?'optimize':'cancel','');
};
// À propos: version, notices, privacy, licences; 7 taps on the version toggle the developer mode.
const appVersion=Native.appVersion?.()||'';
$('headerVersion').textContent=appVersion?' · V'+appVersion:'';
function renderAboutVersion(on){
 $('aboutVersion').textContent='Version '+appVersion+(on?' · mode développeur':'');
}
let aboutTaps=0;
function openAbout(){$('preferencesDialog').hidden=true;renderAboutVersion(developerMode());$('aboutDeveloper').textContent='';aboutTaps=0;$('mainView').inert=true;$('aboutScreen').hidden=false;}
function closeAbout(){$('aboutScreen').hidden=true;$('mainView').inert=false;}
$('aboutOpen').addEventListener('click',openAbout);
$('aboutClose').addEventListener('click',closeAbout);
$('aboutIssues').addEventListener('click',()=>Native.openLink('https://github.com/Selrak/LiturgicalWallpaper/issues'));
$('aboutVersion').addEventListener('click',()=>{
 if(++aboutTaps<7){if(aboutTaps>=4)$('aboutDeveloper').textContent=(7-aboutTaps)+' touchers de plus pour '+(developerMode()?'quitter':'activer')+' le mode développeur.';return;}
 aboutTaps=0;const on=!developerMode();
 try{Native.setDeveloper(on);}catch{}
 renderAboutVersion(on);
 $('aboutDeveloper').textContent=on?'Mode développeur activé : diagnostic dans les Préférences, widgets de test dans la liste des widgets.':'Mode développeur désactivé.';
});
$('gettingStartedAdd').addEventListener('click',()=>openFor('lock'));
function suggestTestDate(){
 const base=new Date(dateNow()+'T12:00:00');
 for(let i=0;i<32;i++){
  const d=new Date(base);d.setDate(d.getDate()+i+($('automationKind').value==='midnight'?1:0));
  const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  if($('automationKind').value==='midnight'||instant(date,M.vespersTime(state)).phase==='first-vespers'){$('automationDate').value=date;return;}
 }
 $('automationDate').value=dateNow();
}
$('automationDate').value=dateNow();
$('automationKind').addEventListener('change',()=>{try{suggestTestDate();}catch(e){status(e.message);}});
$('automationStart').addEventListener('click',async()=>{
 const date=$('automationDate').value,kind=$('automationKind').value,delay=Number($('automationDelay').value);
 if(!date)return;
 if(kind==='vespers'&&!M.pref(state,'vespers')){status('Activer les premières vêpres avant ce test.');return;}
 try{
  const time=kind==='vespers'?M.vespersTime(state):'00:00';
  const view=instant(date,time),after=M.realPlan(state,view,Liturgical,true);
  if(kind==='vespers'&&view.phase!=='first-vespers')throw Error('Cette date ne comporte pas de transition de premières vêpres à cette heure. Choisir une autre date.');
  const prev=new Date(date+'T'+time+':00');prev.setMinutes(prev.getMinutes()-1);
  const previousDate=[prev.getFullYear(),String(prev.getMonth()+1).padStart(2,'0'),String(prev.getDate()).padStart(2,'0')].join('-');
  const previousTime=String(prev.getHours()).padStart(2,'0')+':'+String(prev.getMinutes()).padStart(2,'0');
  const before=M.realPlan(state,instant(previousDate,previousTime),Liturgical,true);
  const hint=JSON.stringify(before.plan)===JSON.stringify(after.plan)?' Attention : les fonds avant et après sont identiques. Choisir deux images distinctes pour un test visuel.':'';
  const text='Dans '+delay+' min, l’application simulera le '+date+' à '+time+'. Après la programmation, fermez l’application et observez les fonds avant de la rouvrir.'+hint;
  if(!await askAction('Programmer le test des fonds ?',text,'Programmer le test'))return;
  if(!Native.automationTest(date,kind,delay))throw Error('Planification refusée');
  showAutomation();
 }catch(e){status(e.message);}
});
$('automationCancel').addEventListener('click',()=>{Native.automationCancel();showAutomation();});
$('automationRefresh').addEventListener('click',showAutomation);
$('closePreferences').addEventListener('click',()=>{$('preferencesDialog').hidden=true;});
for(const [id,p] of Object.entries(prefControls))$(id).addEventListener('change',async e=>{
 if(!commit(M.preference(state,p,e.target.checked))){showPrefs();return;}
 if(mode==='direct'&&confirmedDirect&&!M.available(state,confirmedDirect)){
  confirmedDirect=null;setMode('real');status('Catégorie désactivée ; retour à Aujourd’hui.');return;
 }
 if(p==='vespers')showPrefs();
 if(p==='gold'){refreshTheme();if(mode==='direct')setDirect();else renderDated();syncNotification();return;}
 await update(true);
});
$('vespersTime').addEventListener('change',()=>{try{if(commit(M.setVespersTime(state,$('vespersTime').value)))update(true);else showPrefs();}catch(e){showPrefs();status(e.message);}});
// Screen to reopen if the app may restart now for a launcher icon change; '' while editing or computing.
window.iconRestartScreen=()=>{
 if(!ready||draft||pending||busy||storageBusy||!$('storageScreen').hidden||menu||picker||guideDraft||calendarOpen())return '';
 return !$('notificationScreen').hidden?'notification':!$('captionScreen').hidden?'caption':!$('preferencesDialog').hidden?'preferences':'main';
};
window.refreshReal=()=>{
 if(!ready||window.webImportPending?.())return;
 showNotificationStatus();refreshTrial();Native.syncPersonal();
 if(calendarOpen()||!$('storageScreen').hidden||draft||pending||busy||menu||picker)return;
 if(mode==='real')update(true);
 else{
  try{refreshTheme();}catch(e){status(e.message);}
  if(mode==='direct'&&dateDetails)setNextDate();
  if(!trialActive)restoreToday();
 }
};
async function init(){try{
 if(libraryLoadError){$('mainView').inert=true;throw Error('Migration ou lecture de la bibliothèque impossible. Données conservées ; ne pas réinitialiser.');}
 const definitions=await Liturgical.definitions();
 all=[...Liturgical.seasons.map(id=>({id,key:'season:'+id,kind:'season',name:label(id,seasonLabels)})),...Liturgical.periods.map(id=>({id,key:'period:'+id,kind:'period',name:label(id,periodLabels)})),...definitions.map(d=>({...d,key:'day:'+d.id})).sort((a,b)=>a.name.localeCompare(b.name,'fr'))];
 const seasonColors={ADVENT:'PURPLE',CHRISTMAS_TIME:'WHITE',LENT:'PURPLE',PASCHAL_TRIDUUM:'RED',EASTER_TIME:'WHITE',ORDINARY_TIME:'GREEN'};
 all.forEach(entry=>{entry.genericDate=M.genericDate(entry);if(entry.kind)entry.colors=[seasonColors[entry.kind==='season'?entry.id:parents[entry.id]]||'WHITE'];});
 confirmedDirect=all.some(a=>a.key===state.ui.direct&&M.available(state,a.key))?state.ui.direct:null;ready=true;refreshTrial();showNotificationStatus();showPrefs();showPersonal();setMode(mode);
 if(mode!=='real'&&!trialActive&&!busy)restoreToday();
 const reopen=Native.reopenScreen?Native.reopenScreen():'';
 if(reopen==='notification')openNotification();else if(reopen==='caption')openCaption();else if(reopen==='preferences'){showPrefs();$('preferencesDialog').hidden=false;}
}catch(e){$('today').textContent='Moteur non chargé : '+e.message;status(e.message);}}
init();
// Foreground refresh complements the durable Android scheduler; do not touch simulations.
setInterval(()=>{if(!ready||window.webImportPending?.()||calendarOpen()||document.hidden||busy||draft||pending||menu||picker||!$('preferencesDialog').hidden||!$('storageScreen').hidden||listDrag)return;try{const now=instant(dateNow(),timeNow());const stamp=now.contextKey+'|'+now.phase,due=rotationDue&&dateNow()+'T'+timeNow()>=rotationDue;
 if(mode==='real'){if(datedContext?.date!==now.contextKey||datedContext?.phase!==now.phase||due)update(true);}
 else if((todayKey&&todayKey!==stamp)||due){refreshTheme();if(!trialActive)restoreToday();else syncNotification();}
 todayKey=stamp;}catch(e){status(e.message);}},15000);
