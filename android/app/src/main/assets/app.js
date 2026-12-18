'use strict';
const $=id=>document.getElementById(id), M=LibraryModel;
const seasonLabels={ADVENT:'Avent',CHRISTMAS_TIME:'Temps de Noël',LENT:'Carême',PASCHAL_TRIDUUM:'Triduum pascal',EASTER_TIME:'Temps pascal',ORDINARY_TIME:'Temps ordinaire'};
const periodLabels={CHRISTMAS_OCTAVE:'Octave de Noël',DAYS_BEFORE_EPIPHANY:'Avant l’Épiphanie',DAYS_FROM_EPIPHANY:'À partir de l’Épiphanie',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Noël à la Présentation',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Présentation au Jeudi saint',HOLY_WEEK:'Semaine sainte',EASTER_OCTAVE:'Octave de Pâques',EARLY_ORDINARY_TIME:'Première période du temps ordinaire',LATE_ORDINARY_TIME:'Seconde période du temps ordinaire'};
const periodOrder=['CHRISTMAS_OCTAVE','EASTER_OCTAVE','HOLY_WEEK','DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME','CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY'];
const parents={CHRISTMAS_OCTAVE:'CHRISTMAS_TIME',DAYS_BEFORE_EPIPHANY:'CHRISTMAS_TIME',DAYS_FROM_EPIPHANY:'CHRISTMAS_TIME',EASTER_OCTAVE:'EASTER_TIME',EARLY_ORDINARY_TIME:'ORDINARY_TIME',LATE_ORDINARY_TIME:'ORDINARY_TIME',HOLY_WEEK:'LENT',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'CHRISTMAS_TIME',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'LENT'};
let state,personal={},ready=false,confirmedDirect=null,personalEpoch=0,applying=false,queuedPlan=false;
try{state=M.migrate(JSON.parse(Native.load()));}catch(e){state=M.migrate({});}
try{personal=JSON.parse(Native.personal())||{};}catch{}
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
function commit(next){try{if(!Native.save(JSON.stringify(next)))throw Error('Écriture refusée');state=next;return true;}catch(e){status('Erreur de sauvegarde : '+e.message);return false;}}
function remember(){if(!ready)return;commit({...state,ui:{...state.ui,mode,date:$('date').value,time:$('time').value,query:$('search').value,direct:confirmedDirect,slot:slotKey(),optional:selected?.id||null,context:slotKey()}});}
function setMode(m){mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));$('dateBox').hidden=m!=='date';$('directBox').hidden=m!=='direct';$('today').hidden=m==='direct';++dateRequest;update(true);}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(!busy)setMode(b.dataset.mode)}));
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
  if(entry.blocked.blocker)addDetail(content,'Empêchée par : '+entry.blocked.blocker,'dateLine');
  addDetail(content,entry.blocked.destination?(entry.blocked.provisional?'Report prévu au : ':'Reportée au : ')+formatDate(entry.blocked.destination):'Omise','dateLine');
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
 const color=M.themeColor(state,selected,realDay),p=themeColors[color];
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
 realDay=M.todayChoice(contextualEntries(now.days),state.ui,now.contextKey);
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
 const view=instant(date,time),days=view.days;
 return {date:view.contextKey,civilDate:date,effectiveDate:view.date,phase:view.phase,reason:view.reason,days,entries:contextualEntries(days),
  blocked:showBlocked?Liturgical.impeded(view.date).map(d=>({...d,key:'day:'+d.id})):[]};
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
 renderPreviews();remember();syncNotification();if(apply)applyEffective();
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
  const date=mode==='real'?dateNow():$('date').value;if(!date)return;
  const time=mode==='real'?timeNow():$('time').value;
  const context=buildDatedContext(date,time,mode==='date');if(turn!==epoch)return;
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
function slotName(k){return choices.find(a=>a.key===k)?.name||k;}
function paint(c,image,r){
 const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);
 if(!image||!r)return;const s=Math.max(c.width/image.naturalWidth,c.height/image.naturalHeight)*r.z,w=image.naturalWidth*s,h=image.naturalHeight*s;
 g.drawImage(image,c.width*(.5+r.x)-w/2,c.height*(.5+r.y)-h/2,w,h);
}
function inheritedFor(screen){return M.inheritedImage(state,screen,chain(),slotKey());}
function previewAvailability(screen,cap){
 const slot=slotKey();
 $('edit'+cap).disabled=busy||!slot;
 $('remove'+cap).disabled=busy||!state.associations[M.key(screen,slot)];
 $('use'+cap).disabled=busy;
 const inherited=inheritedFor(screen);
 $('editFallback'+cap).disabled=busy||!inherited;
 $('removeFallback'+cap).disabled=busy||!inherited;
}
function renderPreviews(){
 const turn=++renderEpoch,slot=slotKey();
 for(const screen of M.screens){
  const cap=screen==='home'?'Home':'Lock',c=$(screen+'Canvas'),r=state.associations[M.key(screen,slot)];
  c.width=240;c.height=Math.round(240*sh/sw);paint(c,null,null);
  previewAvailability(screen,cap);
  $(screen+'Empty').hidden=!!r;
  if(r){const i=new Image();i.onload=()=>{if(turn===renderEpoch)paint(c,i,r)};i.onerror=()=>{if(turn===renderEpoch){$(screen+'Empty').hidden=false;$(screen+'Empty').textContent='Image indisponible';}};i.src='/image/'+r.id;}else $(screen+'Empty').textContent='Aucun';
  const effective=M.effectiveImage(state,screen,chain());
  $(screen+'Effective').textContent=(!M.enabled(state,screen)?'Désactivé · fond personnel':effective?(effective.slot===slot?'Image propre':'Fond de repli : '+slotName(effective.slot)):M.pref(state,'missing')&&slot?'Fond manquant · PIP':'Fond personnel');
  const fallback=inheritedFor(screen),fc=$('fallback'+cap+'Canvas'),empty=$('fallback'+cap+'Empty');
  $('fallback'+cap).hidden=!fallback;
  empty.hidden=true;fc.width=240;fc.height=Math.round(240*sh/sw);paint(fc,null,null);
  if(fallback){
   const image=new Image();
   image.onload=()=>{if(turn===renderEpoch)paint(fc,image,fallback.record);};
   image.onerror=()=>{if(turn===renderEpoch)empty.hidden=false;};
   image.src='/image/'+fallback.record.id;
  }
  $('use'+cap).checked=M.enabled(state,screen);
 }
}
function setBusy(v){busy=v;$('mainView').classList.toggle('busy',v);for(const screen of M.screens)previewAvailability(screen,screen==='home'?'Home':'Lock');for(const id of ['date','time','openCalendar','search','preferences','notificationOpen','prefMissing','prefTraditional','prefSubdivisions','prefGold','prefThemeSelection','prefVespers','vespersTime','permission','syncPersonal','setHome','setLock','adopt'])$(id).disabled=v;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=v);$('searchResults').inert=v;$('vespersTime').disabled=v||!M.pref(state,'vespers');}
function openFor(screen,slot=slotKey()){
 if(busy||!slot)return;
 const r=state.associations[M.key(screen,slot)];
 const dest={screen,slot,personal:false};
 if(r){menu=dest;$('editMenuTitle').textContent=slot===slotKey()?'Image associée':'Fond de repli : '+slotName(slot);$('editMenu').hidden=false;}else openPicker(dest);
}
function openPicker(dest,replace=false){picker={dest,replace};$('picker').hidden=false;}
function closePicker(){$('picker').hidden=true;picker=null;}
$('cancelPicker').addEventListener('click',closePicker);
$('cancelMenu').addEventListener('click',()=>{$('editMenu').hidden=true;menu=null});
$('editExisting').addEventListener('click',()=>{const d=menu;$('editMenu').hidden=true;menu=null;if(d)openEditor(d,state.associations[M.key(d.screen,d.slot)]);});
$('newImage').addEventListener('click',()=>{const d=menu;$('editMenu').hidden=true;menu=null;if(d)openPicker(d);});
document.querySelectorAll('[data-picker]').forEach(b=>b.addEventListener('click',()=>{
 if(!picker||busy)return;pending=picker;closePicker();setBusy(true);Native.pick(b.dataset.picker);
}));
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
let guideHistory=null,guideSelected=-1,guideSelectionId=null,guideView={z:1,x:0,y:0},guidePinch=null,guideSkip=false,guideBeforeGesture=null;
const guidePointers=new Map();
const guideStage=guideTrace.parentElement;
let guideToolLayout=G.toolLayout({}),guideToolDrag=null,guideToastTimer=null,editorEdge=24;
window.onEditorEdge=dp=>{if(!Number.isFinite(dp)||dp<0)return;editorEdge=dp;document.documentElement.style.setProperty('--editor-edge',dp+'px');if(guideDraft)placeGuideTools();};
try{guideToolLayout=G.toolLayout(JSON.parse(Native.loadGuideTools()));}catch{}
function placeGuideTools(){
 const g=G.grid(stageBox(),editorEdge);$('guideTools').style.setProperty('--guide-button-width',g.width+'px');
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
function showGuideOverlay(){
 const g=guideOverlay.getContext('2d');g.clearRect(0,0,sw,sh);
 const p=draft&&guides[draft.dest.screen];
 if(p?.visible)G.draw(g,sw,sh,p.regions);
 $('guideOpen').setAttribute('aria-pressed',String(!!(p?.visible&&p.regions.length)));
 $('guideVisible').checked=!!p?.visible;
}
function guideControls(message){
 if(!guideDraft)return;
 const blocked=guideLoading||!!guideDrag||guidePointers.size>0;
 for(const id of G.tools)$(id).setAttribute('aria-disabled',String(id==='guideCancel'?false:blocked));
 $('guideDelete').setAttribute('aria-disabled',String(blocked||guideSelected<0));
 $('guideUndo').setAttribute('aria-disabled',String(blocked||!guideHistory.past.length));
 $('guideRedo').setAttribute('aria-disabled',String(blocked||!guideHistory.future.length));
 $('guideClear').setAttribute('aria-disabled',String(blocked||!guideHistory.current.length));
 if(message&&!/^(Chargement|Choix de la capture|Capture enregistrée pour cet écran|Import annulé)/.test(message))guideToast(message);
}
function drawGuideTrace(){
 const c=guideTrace,g=c.getContext('2d');
 g.fillStyle='#242424';g.fillRect(0,0,c.width,c.height);
 if(guideReference)g.drawImage(guideReference,0,0,c.width,c.height);
 if(!guideDraft)return;
 const regions=G.preview(guideHistory.current,guideDrag);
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
 guideHistory=G[direction](guideHistory);guideSelected=guideHistory.ids.indexOf(guideSelectionId);drawGuideTrace();guideControls();
}
function openGuides(){
 if(!draft||busy||guideDraft)return;finishRollback();
 guideDraft=G.profile(guides[draft.dest.screen]);guideHistory=G.history(guideDraft.regions);guideSelected=-1;guideSelectionId=null;guidePinch=null;guideSkip=false;guidePointers.clear();guideReference=null;guideDrag=null;guideLoading=false;
 $('guidePanel').hidden=false;
 for(const el of document.querySelectorAll('#editor > .editorTop,#editor > .editorBottom'))el.inert=true;
 canvas.inert=true;resetGuideView();placeGuideTools();guideToast('');guideControls();loadSavedGuideReference();
}
function closeGuides(){
 finishRollback();guideReturn=null;
 ++guideEpoch;guideRequest=0;guideDraft=null;guideHistory=null;guideSelected=-1;guideSelectionId=null;guidePinch=null;guideSkip=false;guidePointers.clear();guideReference=null;guideDrag=null;guideLoading=false;
 guideToolDrag=null;for(const id of G.tools)$(id).classList.remove('dragging');guideToast('');guideTrace.getContext('2d').clearRect(0,0,guideTrace.width,guideTrace.height);
 $('guidePanel').hidden=true;
 for(const el of document.querySelectorAll('#editor > .editorTop,#editor > .editorBottom'))el.inert=false;
 canvas.inert=false;try{Native.clearGuideReference();}catch{}showGuideOverlay();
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
$('guideClear').addEventListener('click',()=>{if(guideDraft&&!guideLoading&&!guideDrag&&confirm('Effacer tous les repères de cet écran ?')){const id=guideSelectionId;guideEdit([],-1,[]);guideSelectionId=id;}});
$('guideSave').addEventListener('click',()=>{
 if(!draft||!guideDraft||guideLoading||guideDrag)return;
 const screen=draft.dest.screen,next={...guides,[screen]:G.profile({visible:guides[screen].visible,regions:guideHistory.current})};
 try{if(!Native.saveGuides(JSON.stringify(next)))throw Error('Échec de sauvegarde des repères');guides=next;closeGuides();}
 catch(e){guideControls(e.message);}
});
function loadSavedGuideReference(){
 const screen=draft.dest.screen;
 try{if(!Native.hasSavedGuideReference(screen))return;}catch{return;}
 const epoch=++guideEpoch,i=new Image();guideLoading=true;guideControls('Chargement de la capture enregistrée…');
 i.onload=()=>{if(!guideDraft||epoch!==guideEpoch)return;guideLoading=false;if(G.compatible(i.naturalWidth,i.naturalHeight,sw,sh)){guideReference=i;drawGuideTrace();guideControls();}else guideControls('Capture enregistrée incompatible avec la résolution actuelle.');};
 i.onerror=()=>{if(guideDraft&&epoch===guideEpoch){guideLoading=false;guideControls('Capture enregistrée illisible.');}};
 i.src='/saved-guide-reference/'+screen+'?v='+epoch;
}
$('guideImport').addEventListener('click',()=>{
 if(!guideDraft||guideLoading||guideDrag)return;guideLoading=true;guideRequest=++guideEpoch;guideControls('Choix de la capture…');
 try{Native.pickGuideReference(guideRequest);}catch(e){guideLoading=false;guideControls(e.message);}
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
   if(!Native.saveGuideReference(draft.dest.screen,data.token))throw Error('Échec de sauvegarde de la capture');
   guideReference=i;drawGuideTrace();guideControls('Capture enregistrée pour cet écran.');
  }catch(e){guideControls(e.message);}finally{try{Native.clearGuideReference();}catch{}}
 };
 i.onerror=()=>{if(guideDraft&&epoch===guideEpoch){guideLoading=false;try{Native.clearGuideReference();}catch{}guideControls('Capture non décodable.');}};
 i.src='/guide-reference/'+data.token;
};
window.onGuideReferenceError=payload=>{let data;try{data=JSON.parse(payload);}catch{return;}if(guideDraft&&data.request===guideRequest){guideLoading=false;guideControls(data.message||'Import annulé.');}};
function guidePoint(e){return G.point(guideTrace.getBoundingClientRect(),sw,sh,e.clientX,e.clientY);}
function guidePair(){const [a,b]=[...guidePointers.values()];return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:null;}
guideStage.addEventListener('pointerdown',e=>{
 if(!guideDraft||guideLoading||guideToolDrag)return;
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
 draft={dest,record:{id:r.id,x:r.x,y:r.y,z:r.z}};editorImage=null;showGuideOverlay();
 $('mainView').hidden=true;$('editor').hidden=false;$('editorMessage').textContent='Chargement…';Native.fullscreen(true);
 const n=++imageEpoch,i=new Image();$('validate').disabled=true;paint(canvas,null,null);
 i.onload=()=>{if(draft&&n===imageEpoch){editorImage=i;paint(canvas,i,draft.record);$('validate').disabled=false;$('editorMessage').textContent='';}};
 i.onerror=()=>{if(draft&&n===imageEpoch)$('editorMessage').textContent='Image non décodable.';};i.src='/image/'+r.id;
}
function closeEditor(){finishRollback();if(guideDraft)closeGuides();++imageEpoch;draft=null;showGuideOverlay();editorImage=null;pointers.clear();previous=null;framingBeforeGesture=null;$('editor').hidden=true;$('mainView').hidden=false;Native.fullscreen(false);renderPreviews();}
$('cancel').addEventListener('click',closeEditor);
$('replace').addEventListener('click',()=>{if(draft&&!busy)openPicker(draft.dest,true)});
for(const [id,action] of [['reset','recenter'],['fit','fit'],['fill','fill']])$(id).addEventListener('click',()=>{if(draft&&editorImage){draft.record=M.framing(draft.record,action,sw,sh,editorImage.naturalWidth,editorImage.naturalHeight);paint(canvas,editorImage,draft.record);}});
$('validate').addEventListener('click',()=>{
 if(!draft||!editorImage||busy)return;const {dest,record}=draft;
 if(dest.personal){
  try{if(!Native.setPersonal(dest.screen,JSON.stringify(record)))throw Error('Écriture refusée ou changement externe');closeEditor();status('Référence personnelle enregistrée.');Native.syncPersonal();applyEffective();}catch(e){$('editorMessage').textContent=e.message;}
 }else{
  if(commit(M.put(state,dest.screen,dest.slot,record))){closeEditor();status('Association et cadrage enregistrés.');applyEffective();}
  else $('editorMessage').textContent='Échec de sauvegarde. Réessayer.';
 }
});
window.onNativePicked=id=>{
 const p=pending;pending=null;setBusy(false);if(!p)return;openEditor(p.dest,{id,x:0,y:0,z:1});
};
window.onNativeCancelled=()=>{pending=null;setBusy(false);if(draft)Native.fullscreen(true);};
window.onNativeError=e=>{pending=null;applying=false;queuedPlan=false;setBusy(false);if(draft){$('editorMessage').textContent='Erreur : '+e;Native.fullscreen(true);}else status('Erreur : '+e);Native.syncPersonal();};
window.onNativeApplied=s=>{applying=false;setBusy(false);status(s);Native.syncPersonal();if(queuedPlan){queuedPlan=false;applyEffective();}};
function remove(screen,slot=slotKey()){
 if(busy||!state.associations[M.key(screen,slot)])return;
 const prompt=slot===slotKey()?'Supprimer cette association ? Le fond de repli, le PIP ou le fond personnel sera utilisé.':'Supprimer l’association source « '+slotName(slot)+' » ? Les autres célébrations utilisant ce fond de repli seront aussi affectées.';
 if(confirm(prompt)&&commit(M.remove(state,screen,slot))){renderPreviews();status('Association retirée. Image originale conservée.');applyEffective();}
}
function applyEffective(){
 if(!ready||!selected||!choices.length||draft||pending||menu||picker)return;
 if(applying){queuedPlan=true;return;}if(busy)return;
 const plan=M.plan(state,chain());
 applying=true;setBusy(true);status('Vérification des fonds…');Native.applyPlan(JSON.stringify(plan));
}
for(const screen of M.screens){const c=screen==='home'?'Home':'Lock';$('edit'+c).addEventListener('click',()=>openFor(screen));$('remove'+c).addEventListener('click',()=>remove(screen));$('use'+c).addEventListener('change',e=>{if(commit(M.usage(state,screen,e.target.checked))){renderPreviews();applyEffective();}else renderPreviews();});
 $('editFallback'+c).addEventListener('click',()=>{const source=inheritedFor(screen);if(source)openFor(screen,source.slot);});
 $('removeFallback'+c).addEventListener('click',()=>{const source=inheritedFor(screen);if(source)remove(screen,source.slot);});
 $('set'+c).addEventListener('click',()=>{if(!busy&&confirm('Cette image doit représenter le fond personnel actuel de cet écran. Confirmer ?'))openPicker({screen,personal:true});});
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
$('adopt').addEventListener('click',()=>{if(confirm('Après une interruption, Android ne permet pas de savoir qui a modifié le fond. Confirmer uniquement si les deux fonds actuels sont bien personnels.'))Native.adopt();});
const pointers=new Map();let previous=null,framingBeforeGesture=null;
function gesture(){const a=[...pointers.values()];if(!a.length)return null;if(a.length===1)return {x:a[0].x,y:a[0].y,d:0,n:1};return {x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),n:2};}
function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
canvas.addEventListener('pointerdown',e=>{if(!pointers.size&&draft)framingBeforeGesture={...draft.record};canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});previous=gesture()});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture(),b=canvas.getBoundingClientRect();if(previous&&g&&g.n===previous.n&&draft&&editorImage&&!busy){const r=draft.record,ratio=g.n===2&&previous.d>1?clamp(r.z*g.d/previous.d,M.MIN_ZOOM,4)/r.z:1;const px=(previous.x-b.left)/b.width-.5,py=(previous.y-b.top)/b.height-.5;r.x=clamp(px+(r.x-px)*ratio+(g.x-previous.x)/b.width,-10,10);r.y=clamp(py+(r.y-py)*ratio+(g.y-previous.y)/b.height,-10,10);r.z=clamp(r.z*ratio,M.MIN_ZOOM,4);paint(canvas,editorImage,r);}previous=g;});
canvas.addEventListener('pointerup',e=>{pointers.delete(e.pointerId);previous=gesture();if(!pointers.size)framingBeforeGesture=null;});
for(const evt of ['pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{if(!pointers.has(e.pointerId))return;if(draft&&framingBeforeGesture){const from={...draft.record},to={...framingBeforeGesture},owner=draft;draft.record=to;animateRollback(t=>{if(draft===owner)paint(canvas,editorImage,G.interpolate(from,to,t));},()=>{if(draft===owner)paint(canvas,editorImage,draft.record);});}pointers.clear();previous=null;framingBeforeGesture=null;});
window.onSystemBack=()=>{if(guideDraft){closeGuides();return true;}if(calendarOpen()){closeCalendar();return true;}if(!$('notificationScreen').hidden){closeNotification();return true;}if(!$('preferencesDialog').hidden){$('preferencesDialog').hidden=true;return true;}if(picker){closePicker();return true;}if(menu){$('editMenu').hidden=true;menu=null;return true;}if(draft){closeEditor();return true;}return false;};
// Stateful native settings are independent of the wallpaper library and its Use switches.
let notificationConfig={enabled:false,importance:2,reminder:0,neutralMode:"native",emptyCross:false,disc:true};
function notificationPayload(){
 if(!selected)return null;
 const date=mode==='direct'?dateNow():(datedContext?.effectiveDate||dateNow());
 return M.notificationDetails(state,{date,days:datedContext?.days||[],contextKey:datedContext?.date||date},CalendarModel,selected);
}
function showNotificationStatus(){
 try{notificationConfig=JSON.parse(Native.notificationStatus());}catch{}
 const c=notificationConfig;
 $('notificationEnabled').checked=!!c.enabled;$('notificationImportance').value=String(c.importance===3?3:2);$('notificationReminder').value=String([1,8].includes(c.reminder)?c.reminder:0);
 $('notificationImportance').disabled=!c.enabled;$('notificationReminder').disabled=!c.enabled;
 $('notificationNeutralMode').value=['native','adaptive','opaque'].includes(c.neutralMode)?c.neutralMode:'native';
 $('notificationEmptyCross').value=String(!!c.emptyCross);$('notificationDisc').checked=c.disc!==false;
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
 const p=notificationPayload();$('notificationIcon').hidden=!p;$('notificationDiscPreview').hidden=!p||c.disc===false;
 if(p){
  const bg=p.bg.toLowerCase(),white=['#f5f5f5','#ffffff','#fff'].includes(bg),black=['#171717','#000000','#000'].includes(bg);
  const pure=(white||black)&&['adaptive','opaque'].includes(c.neutralMode);
  $('notificationIcon').textContent=p.letter||(c.emptyCross?'✝':'');
  $('notificationIcon').style.backgroundColor=pure?(white?'#fff':'#000'):p.bg;
  $('notificationIcon').style.boxShadow='none';
  $('notificationIcon').style.color=pure?(white?'#000':'#fff'):p.fg;
  // Native white/black plates are grayed by One UI; the disc carries the exact color.
  if((white||black)&&c.neutralMode==='native'){$('notificationIcon').style.backgroundColor='#757575';$('notificationIcon').style.color='#fff';}
  const disc=$('notificationDiscPreview');disc.textContent=p.letter||(c.emptyCross?'✝':'');disc.style.backgroundColor=p.bg;disc.style.color=p.fg;
 }
 $('notificationPreviewTitle').textContent=p?.title||'Sélection indisponible';$('notificationPreviewRank').textContent=p?.rank||'';
}
function syncNotification(manual=false){
 if(!ready)return;
 try{
  const p=notificationPayload();
  if(notificationConfig.enabled&&p){const ok=Native.notificationUpdate(JSON.stringify(p),manual);if(!ok&&(manual||(!($('notificationScreen').hidden)&&notificationConfig.allowed&&notificationConfig.channelEnabled))){showNotificationStatus();$('notificationStatus').textContent+=' Publication refusée.';return;}}
  if(!$('notificationScreen').hidden)showNotificationStatus();
 }catch(e){if(!$('notificationScreen').hidden)$('notificationStatus').textContent='Notification : '+e.message;}
}
window.refreshNotification=(manual=false)=>{showNotificationStatus();syncNotification(manual===true);};
function openNotification(){if(busy)return;showNotificationStatus();$('mainView').inert=true;$('notificationScreen').hidden=false;}
function closeNotification(){$('notificationScreen').hidden=true;$('mainView').inert=false;$('notificationOpen').focus({preventScroll:true});}
$('notificationOpen').addEventListener('click',openNotification);$('notificationClose').addEventListener('click',closeNotification);
for(const id of ['notificationEnabled','notificationImportance','notificationReminder','notificationNeutralMode','notificationEmptyCross','notificationDisc'])$(id).addEventListener('change',()=>{
 const enabled=$('notificationEnabled').checked,settings={enabled,importance:Number($('notificationImportance').value),reminder:Number($('notificationReminder').value),neutralMode:$('notificationNeutralMode').value,emptyCross:$('notificationEmptyCross').value==='true',disc:$('notificationDisc').checked};
 if(!Native.notificationConfigure(JSON.stringify(settings))){showNotificationStatus();$('notificationStatus').textContent='Préférences non enregistrées.';return;}
 showNotificationStatus();syncNotification();
 if(id==='notificationEnabled'&&enabled&&!notificationConfig.allowed)Native.notificationPermission();
});
$('notificationPublish').addEventListener('click',()=>syncNotification(true));
$('notificationPermission').addEventListener('click',()=>Native.notificationPermission());$('notificationAndroid').addEventListener('click',()=>Native.notificationSettings());
$('notificationDnd').addEventListener('click',()=>Native.notificationDndSettings());
const prefControls={prefMissing:'missing',prefTraditional:'traditional',prefSubdivisions:'subdivisions',prefGold:'gold',prefThemeSelection:'themeSelection',prefVespers:'vespers'};
function showAutomation(){try{const a=JSON.parse(Native.automationStatus());$('automationLog').textContent=a.text||'Aucune exécution enregistrée.';}catch(e){$('automationLog').textContent=e.message;}}
function showPrefs(){showAutomation();if(!$('automationDate').dataset.initialized){try{suggestTestDate();$('automationDate').dataset.initialized='true';}catch{}}for(const [id,p] of Object.entries(prefControls))$(id).checked=M.pref(state,p);$('vespersTime').value=M.vespersTime(state);$('vespersTime').disabled=busy||!M.pref(state,'vespers');}
$('preferences').addEventListener('click',()=>{if(!busy){showPrefs();$('preferencesDialog').hidden=false;}});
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
$('automationStart').addEventListener('click',()=>{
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
  if(!confirm('Programmer le test pour '+date+' à '+time+' (simulation), dans '+delay+' min ? Fermer ensuite l’application et observer les fonds avant de la rouvrir.'+hint))return;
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
 if(p==='themeSelection'){refreshTheme();return;}
 if(p==='vespers')showPrefs();
 if(p==='gold'){refreshTheme();if(mode==='direct')setDirect();else renderDated();syncNotification();return;}
 await update(true);
});
$('vespersTime').addEventListener('change',()=>{try{if(commit(M.setVespersTime(state,$('vespersTime').value)))update(true);else showPrefs();}catch(e){showPrefs();status(e.message);}});
window.refreshReal=()=>{if(!ready)return;showNotificationStatus();if(mode!=='real')syncNotification();Native.syncPersonal();if(!calendarOpen()&&!draft&&!pending&&!busy&&!menu&&!picker){if(mode==='real')update(true);else{try{refreshTheme();}catch(e){status(e.message);}if(mode==='direct'&&dateDetails)setNextDate();else if(mode==='date')applyEffective();}}};
async function init(){try{
 const definitions=await Liturgical.definitions();
 all=[...Liturgical.seasons.map(id=>({id,key:'season:'+id,kind:'season',name:label(id,seasonLabels)})),...Liturgical.periods.map(id=>({id,key:'period:'+id,kind:'period',name:label(id,periodLabels)})),...definitions.map(d=>({...d,key:'day:'+d.id})).sort((a,b)=>a.name.localeCompare(b.name,'fr'))];
 const seasonColors={ADVENT:'PURPLE',CHRISTMAS_TIME:'WHITE',LENT:'PURPLE',PASCHAL_TRIDUUM:'RED',EASTER_TIME:'WHITE',ORDINARY_TIME:'GREEN'};
 all.forEach(entry=>{entry.genericDate=M.genericDate(entry);if(entry.kind)entry.colors=[seasonColors[entry.kind==='season'?entry.id:parents[entry.id]]||'WHITE'];});
 confirmedDirect=all.some(a=>a.key===state.ui.direct&&M.available(state,a.key))?state.ui.direct:null;ready=true;showNotificationStatus();showPrefs();showPersonal();setMode(mode);
}catch(e){$('today').textContent='Moteur non chargé : '+e.message;status(e.message);}}
init();
// Foreground refresh complements the durable Android scheduler; do not touch simulations.
setInterval(()=>{if(!ready||calendarOpen()||document.hidden||mode!=='real'||busy||draft||pending||menu||picker||!$('preferencesDialog').hidden||listDrag)return;try{const now=instant(dateNow(),timeNow());if(datedContext?.date!==now.contextKey||datedContext?.phase!==now.phase)update(true);}catch(e){status(e.message);}},15000);
