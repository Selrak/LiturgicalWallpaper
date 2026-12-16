'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LibraryModel=api;})(globalThis,()=>{
 const screens=['home','lock'];
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const valid=r=>r&&uuid.test(r.id)&&Number.isFinite(r.x)&&Number.isFinite(r.y)&&Number.isFinite(r.z)&&r.z>=.000001&&r.z<=4&&Math.abs(r.x)<=10&&Math.abs(r.y)<=10;
 const key=(screen,slot)=>screen+'|'+slot;
 const validSlot=s=>typeof s==='string'&&/^(day|period|season):[A-Za-z0-9_]+$/.test(s);
 function migrate(raw){
  const source=raw&&typeof raw==='object'?raw:{};
  const old=source.version===2?source.associations:source;
  const associations={};
  if(old&&typeof old==='object'){
   for(const [k,v] of Object.entries(old)){
    const [screen,slot,...rest]=k.split('|');
    if(rest.length||!validSlot(slot)||!valid(v))continue;
    if(screen==='both'){for(const t of screens)if(!associations[key(t,slot)])associations[key(t,slot)]={...v};}
    else if(screens.includes(screen))associations[key(screen,slot)]={...v};
   }
  }
  const ui=source.version===2&&source.ui&&typeof source.ui==='object'?{...source.ui}:{};
  return {version:2,associations,ui};
 }
 function put(state,screen,slot,record){
  if(!screens.includes(screen)||!validSlot(slot)||!valid(record))throw Error('Association invalide');
  return {...state,associations:{...state.associations,[key(screen,slot)]:{id:record.id,x:record.x,y:record.y,z:record.z}}};
 }
 function remove(state,screen,slot){const a={...state.associations};delete a[key(screen,slot)];return {...state,associations:a};}
 function find(state,screen,slots){for(const slot of slots){const r=state.associations[key(screen,slot)];if(valid(r))return {slot,record:r};}return null;}
 function orderedSlots(slots,selected){const i=slots.indexOf(selected);return i<0?[]:slots.slice(i);}
 function normalize(s){return String(s||'').toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim();}
 function search(items,query,nameFor=entry=>entry.name){
  const q=normalize(query).replace(/\s+/g,' '),parts=q.split(' ').filter(Boolean);
  return items.flatMap(entry=>{
   const name=normalize(nameFor(entry)),id=normalize(entry.id);
   const idFragments=parts.filter(fragment=>!name.includes(fragment));
   if(!idFragments.every(fragment=>id.includes(fragment)))return [];
   return [{entry,idFragments,priority:idFragments.length?2:name.includes(q)?0:1}];
  }).sort((a,b)=>a.priority-b.priority);
 }
 const months=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 const weekdays=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
 const ordinal=n=>n===1?'1ᵉʳ':n+'ᵉ';
 const calendarDate=(day,month)=>(day===1?'1ᵉʳ':day)+' '+months[month-1];
 const boundaries={
  ADVENT:'Du premier dimanche de l’Avent au 24 décembre',
  CHRISTMAS_TIME:'Du 25 décembre au Baptême du Seigneur',
  LENT:'Des Cendres au Jeudi saint, avant la messe du soir',
  PASCHAL_TRIDUUM:'De la messe du Jeudi saint au dimanche de Pâques',
  EASTER_TIME:'De Pâques à la Pentecôte',
  ORDINARY_TIME:'Après le Baptême du Seigneur jusqu’aux Cendres, puis après la Pentecôte jusqu’à l’Avent',
  CHRISTMAS_OCTAVE:'Du 25 décembre au 1ᵉʳ janvier',
  DAYS_BEFORE_EPIPHANY:'Du 2 janvier à la veille de l’Épiphanie, si l’intervalle existe',
  DAYS_FROM_EPIPHANY:'De l’Épiphanie au Baptême du Seigneur',
  CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Du 25 décembre au Baptême du Seigneur selon Romcal',
  PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Des Cendres au Jeudi saint selon Romcal',
  HOLY_WEEK:'Du dimanche des Rameaux au Samedi saint',
  EASTER_OCTAVE:'De Pâques au dimanche de la Divine Miséricorde',
  EARLY_ORDINARY_TIME:'Du lendemain du Baptême du Seigneur à la veille des Cendres',
  LATE_ORDINARY_TIME:'Du lundi de Pentecôte à la veille de l’Avent',
 };
 const anchors={
  ashWednesday:'mercredi des Cendres', palmSunday:'dimanche des Rameaux', easterSunday:'dimanche de Pâques',
  holyThursday:'Jeudi saint', goodFriday:'Vendredi saint', holySaturday:'Samedi saint',
  secondSundayAfterChristmas:'Deuxième dimanche après Noël, si prévu au calendrier',
  epiphany:'Dimanche entre le 2 et le 8 janvier à Paris',
  baptismOfTheLord:'Dimanche après l’Épiphanie, ou le lundi si elle tombe le 7 ou le 8 janvier',
  divineMercySunday:'Dimanche après Pâques', ascension:'Jeudi, 39 jours après Pâques',
  pentecostSunday:'49 jours après Pâques', trinitySunday:'Dimanche après la Pentecôte',
  corpusChristi:'Deuxième dimanche après la Pentecôte à Paris',
  mostSacredHeartOfJesus:'Vendredi, 68 jours après Pâques',
  holyFamily:'Dimanche après Noël, ou le 30 décembre si Noël tombe un dimanche',
  maryMotherOfTheChurch:'Lundi après la Pentecôte',
  immaculateHeartOfMary:'Samedi après le Sacré-Cœur de Jésus',
 };
 function genericDate(entry){
  if(entry.kind)return boundaries[entry.id];
  const d=entry.dateDef||{}, [first,second]=d.dateArgs||[];
  if(d.month&&d.date)return calendarDate(d.date,d.month);
  if(d.lastDayOfWeekInMonth!=null)return 'Dernier '+weekdays[d.lastDayOfWeekInMonth]+' du mois de '+months[d.month-1];
  if(d.nthWeekInMonth)return ordinal(d.nthWeekInMonth)+' '+weekdays[d.dayOfWeek]+' du mois de '+months[d.month-1];
  switch(d.dateFn){
   case 'christmas': return calendarDate(25,12);
   case 'maryMotherOfGod': return calendarDate(1,1);
   case 'weekdayBeforeEpiphany': return calendarDate(first,1)+' avant l’Épiphanie';
   case 'privilegedWeekdayOfAdvent': return calendarDate(first,12);
   case 'weekdayWithinOctaveOfChristmas': return calendarDate(24+first,12)+' dans l’octave, selon l’année';
   case 'weekdayAfterEpiphany': return weekdays[first]+' après l’Épiphanie, avant le Baptême du Seigneur';
   case 'sundayOfAdvent': return ordinal(first)+' dimanche de l’Avent';
   case 'unprivilegedWeekdayOfAdvent': return weekdays[first]+' de la semaine '+second+' de l’Avent, avant le 17 décembre';
   case 'weekdayOrSundayOfEasterTime': return weekdays[first]+' de la semaine '+second+' du temps pascal';
   case 'dateOfOrdinaryTime': return weekdays[first]+' de la semaine '+second+' du temps ordinaire';
  }
  const anchor=anchors[d.dateFn];
  if(anchor&&d.addDay)return d.addDay+' jour'+(d.addDay===1?'':'s')+' après le '+anchor;
  if(anchor&&d.subtractDay)return d.subtractDay+' jour'+(d.subtractDay===1?'':'s')+' avant le '+anchor;
  return anchor||'Règle de date Romcal non décrite';
 }
 const MIN_ZOOM=.000001;
 function enabled(state,screen){return state.ui?.use?.[screen]!==false;}
 function usage(state,screen,value){return {...state,ui:{...state.ui,use:{...state.ui?.use,[screen]:!!value}}};}
 const traditional=new Set(['CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY']);
 const subdivisions=new Set(['DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME']);
 function category(slot){const id=String(slot).replace(/^period:/,'');return traditional.has(id)?'traditional':subdivisions.has(id)?'subdivisions':null;}
 function pref(state,name){return state?.ui?.prefs?.[name]!==false;}
 function vespersTime(state){const value=state?.ui?.prefs?.vespersTime;return typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?value:'18:00';}
 function setVespersTime(state,value){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Heure invalide');return {...state,ui:{...state.ui,prefs:{...state.ui?.prefs,vespersTime:value}}};}
 function preference(state,name,value){return {...state,ui:{...state.ui,prefs:{...state.ui?.prefs,[name]:!!value}}};}
 function available(state,slot){const c=category(slot);return !c||pref(state,c);}
 function eligible(state,slots){return slots.filter(s=>available(state,s));}
 function contextChoice(entries,key){return entries.find(e=>!e.blocked&&e.key===key)||entries.find(e=>!e.blocked)||null;}
 function realCelebration(days,saved,date){return (saved?.date===date&&days.find(d=>d.id===saved.id))||days[0]||null;}
 // One source of truth for the real date, including its non-day entries.
 function todayChoice(entries,ui,date){
  if(ui.realChoice?.date===date)return contextChoice(entries,ui.realChoice.key);
  if(!ui.realChoice&&ui.realCelebration?.date===date)return contextChoice(entries,'day:'+ui.realCelebration.id);
  if(!ui.realChoice&&!ui.realCelebration&&ui.mode==='real'&&ui.optional)return contextChoice(entries,'day:'+ui.optional);
  return contextChoice(entries,null);
 }
 const greatTemporalIds=new Set(['nativity_of_the_lord','epiphany_of_the_lord','ascension_of_the_lord','pentecost_sunday']);
 function isGreatSolemnity(d){
  return !!d&&!d.kind&&((d.precedence==='PROPER_OF_TIME_SOLEMNITY_2'&&greatTemporalIds.has(d.id))||(d.id==='easter_sunday'&&d.precedence==='TRIDUUM_1'));
 }
 function isAllSouls(d){
  return !!d&&!d.kind&&(d.id==='commemoration_of_all_the_faithful_departed'||d.precedence==='COMMEMORATION_OF_ALL_THE_FAITHFUL_DEPARTED_3');
 }
 // Romcal deliberately provides no colors for memorials on privileged weekdays.
 // Add presentation context only to resolved, selectable dated entries.
 // Do not infer a color for a standalone definition or other colorless day.
 function datedEntries(days){
  const feria=days.find(d=>!d.optional&&d.rank==='WEEKDAY'&&d.precedence==='PRIVILEGED_WEEKDAY_9');
  const feriaColor=feria?.colors?.[0];
  return days.map(d=>{
   const entry={...d,key:'day:'+d.id};
   if(feria&&d!==feria&&!d.blocked&&['MEMORIAL','OPTIONAL_MEMORIAL'].includes(d.rank)&&Array.isArray(d.colors)&&!d.colors.length&&Object.hasOwn(colors,feriaColor)){
    entry.commemorationColor=feriaColor;
   }
   return entry;
  });
 }
 function isCommemoration(d){return !!d&&!d.kind&&!d.blocked&&['MEMORIAL','OPTIONAL_MEMORIAL'].includes(d.rank)&&Array.isArray(d.colors)&&!d.colors.length&&Object.hasOwn(colors,d.commemorationColor);}
 function colorFor(d,state){
  const prescribed=isAllSouls(d)?'BLACK':isCommemoration(d)?d.commemorationColor:d?.colors?.[0];
  if(pref(state,'gold')&&isGreatSolemnity(d)&&['WHITE','RED','GREEN','GOLD'].includes(prescribed))return 'GOLD';
  return Object.prototype.hasOwnProperty.call(colors,prescribed)?prescribed:'NEUTRAL';
 }
 // A simulation affects only the visual palette when explicitly enabled.
 function themeColor(state,selected,today){
  const color=colorFor(pref(state,'themeSelection')&&selected?selected:today,state);
  return color==='NEUTRAL'?'WHITE':color;
 }
 // Match the pinned Romcal Calendar.#fromProperOfTime rule, including extensions.
 function isTemporal(d){
  return !!d&&!d.kind&&(d.sourceCalendar==='ProperOfTime'||d.previousCalendars?.[0]?.id==='ProperOfTime');
 }
 function fallbackSlots(d,context){
  if(!d||d.blocked)return [];
  return d.kind||isTemporal(d)?context:context.filter(s=>s.key==='day:'+d.id);
 }
 // Measure the visible fraction of the list's own rectangle, not its scrollable content.
 function listScrollTarget(rect,viewport,scrollHeight,clientHeight,obstruction=null){
  const area=(r)=>Math.max(0,r.right-r.left)*Math.max(0,r.bottom-r.top);
  const intersect=(a,b)=>({left:Math.max(a.left,b.left),right:Math.min(a.right,b.right),top:Math.max(a.top,b.top),bottom:Math.min(a.bottom,b.bottom)});
  const full=area(rect),visible=intersect(rect,viewport);
  const exposed=Math.max(0,area(visible)-(obstruction?area(intersect(visible,obstruction)):0));
  return full>0&&scrollHeight>clientHeight&&exposed/full>=.9?'list':'page';
 }
 function beginDrag(pointerId,y,target){
  return {pointerId,startY:y,lastY:y,target,dragging:false};
 }
 function moveDrag(drag,y){
  if(!drag.dragging&&Math.abs(y-drag.startY)<6)return {drag,delta:0};
  return {drag:{...drag,lastY:y,dragging:true},delta:drag.lastY-y};
 }
 function effectiveImage(state,screen,slots){
  return enabled(state,screen)?find(state,screen,eligible(state,slots)):null;
 }
 function inheritedImage(state,screen,slots,selected){
  const image=effectiveImage(state,screen,slots);
  return image&&image.slot!==selected?image:null;
 }
 function plan(state,slots){
  const out={};
  for(const screen of screens){
   const f=effectiveImage(state,screen,slots);
   out[screen]=f?{record:f.record,rule:JSON.stringify([f.slot,f.record.id,f.record.x,f.record.y,f.record.z])}:enabled(state,screen)&&pref(state,'missing')&&slots.length?{record:{pip:true},rule:'pip:v1'}:{record:null,rule:'personal'};
  }
  return out;
 }
 function framing(record,action,W,H,w,h){
  if(action==='recenter')return {...record,x:0,y:0};
  if(action==='fill')return {...record,x:0,y:0,z:1};
  if(action==='fit'&&[W,H,w,h].every(n=>Number.isFinite(n)&&n>0)){
   const a=W/w,b=H/h;return {...record,x:0,y:0,z:Math.max(MIN_ZOOM,Math.min(a,b)/Math.max(a,b))};
  }
  return {...record};
 }
 const periodOrder=['CHRISTMAS_OCTAVE','EASTER_OCTAVE','HOLY_WEEK','DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME','CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY'];
 const parents={CHRISTMAS_OCTAVE:'CHRISTMAS_TIME',DAYS_BEFORE_EPIPHANY:'CHRISTMAS_TIME',DAYS_FROM_EPIPHANY:'CHRISTMAS_TIME',EASTER_OCTAVE:'EASTER_TIME',EARLY_ORDINARY_TIME:'ORDINARY_TIME',LATE_ORDINARY_TIME:'ORDINARY_TIME',HOLY_WEEK:'LENT',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'CHRISTMAS_TIME',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'LENT'};
 function contextKeys(state,d){
  if(d.kind==='season')return [d.key];
  if(d.kind==='period')return [d.key,...(parents[d.id]?['season:'+parents[d.id]]:[])].filter(k=>available(state,k));
  const order=x=>{const i=periodOrder.indexOf(x);return i<0?99:i;};
  return [...new Set(['day:'+d.id,...[...(d.periods||[])].sort((a,b)=>order(a)-order(b)).map(x=>'period:'+x),...(d.seasons||[]).map(x=>'season:'+x)])].filter(k=>available(state,k));
 }
 function realPlan(state,view,engine,ignoreSaved=false){
  const entries=datedEntries(view.days),seen=new Set(entries.map(d=>d.key));
  for(const d of view.days)for(const k of contextKeys(state,d)){
   if(seen.has(k))continue;
   const [kind,id]=k.split(':');
   if((kind==='period'&&engine.periods.includes(id))||(kind==='season'&&engine.seasons.includes(id))){
    entries.push({kind,id,key:k});seen.add(k);
   }
  }
  const d=ignoreSaved?contextChoice(entries,null):todayChoice(entries,state.ui,view.contextKey);
  let keys=d?fallbackSlots(d,contextKeys(state,d).map(key=>({key}))).map(e=>e.key):[];
  if(d?.kind){const source=contextKeys(state,view.days[0]),i=source.indexOf(d.key);if(i>=0)keys=source.slice(i);}
  return {plan:plan(state,keys),keys,selected:d?.key||null,phase:view.phase,date:view.date};
 }
 const ranks={SOLEMNITY:'S',FEAST:'F',WEEKDAY:'f',MEMORIAL:'M',OPTIONAL_MEMORIAL:'m',SUNDAY:'D'};
 const colors={WHITE:['#f5f5f5','#202020'],RED:['#a82b32','#fff'],GREEN:['#287543','#fff'],PURPLE:['#724095','#fff'],ROSE:['#df9aae','#222'],BLACK:['#171717','#fff'],GOLD:['#e4be60','#222']};
 function decoration(d,state){
  // Presentation only: never change the engine rank, precedence or Vespers eligibility.
  let letter=ranks[d.rank]||'',title=d.rankName||d.rank||'',emptyDisc=false;
  if(d.id==='holy_thursday'){letter='f';title='Férie de la Semaine sainte';}
  if(d.id==='thursday_of_the_lords_supper'){letter='S';title='Solennité';}
  if(d.id==='friday_of_the_passion_of_the_lord'||d.id==='holy_saturday'){
   letter='';title='Triduum pascal';emptyDisc=true;
  }
  if(d.id==='easter_sunday'){letter='S';title='Solennité';}
  if(d.precedence==='WEEKDAY_OF_EASTER_OCTAVE_2'){letter='S';title='Célébré comme solennité du Seigneur';}
  if(isCommemoration(d)){letter='m';title='mémoire facultative — commémoration uniquement';}
  if(isAllSouls(d)){letter='';emptyDisc=true;title='Commémoration des fidèles défunts';}
  const palette=colors[colorFor(d,state)]||['#59616d','#fff'];
  return {letter,bg:palette[0],fg:palette[1],title,emptyDisc};
 }
 // The same presentation and selection drive the notification and the wallpaper.
 const notificationSeasons={ADVENT:['Avent','PURPLE'],CHRISTMAS_TIME:['Temps de Noël','WHITE'],LENT:['Carême','PURPLE'],PASCHAL_TRIDUUM:['Triduum pascal','RED'],EASTER_TIME:['Temps pascal','WHITE'],ORDINARY_TIME:['Temps ordinaire','GREEN']};
 const notificationPeriods={CHRISTMAS_OCTAVE:'Octave de Noël',DAYS_BEFORE_EPIPHANY:'Avant l’Épiphanie',DAYS_FROM_EPIPHANY:'À partir de l’Épiphanie',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Noël à la Présentation',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Présentation au Jeudi saint',HOLY_WEEK:'Semaine sainte',EASTER_OCTAVE:'Octave de Pâques',EARLY_ORDINARY_TIME:'Première période du temps ordinaire',LATE_ORDINARY_TIME:'Seconde période du temps ordinaire'};
 function notificationDetails(state,view,calendar,entry=null,selectedKey=null){
  const days=datedEntries(view.days||[]).filter(x=>!x.blocked);
  let d=entry||days.find(x=>x.key===selectedKey);
  if(!d&&selectedKey){
   const [kind,id]=selectedKey.split(':');
   const season=notificationSeasons[kind==='period'?parents[id]:id];
   if(season&&(kind==='season'||kind==='period')&&available(state,selectedKey))d={kind,id,key:selectedKey,name:kind==='season'?season[0]:notificationPeriods[id],colors:[season[1]]};
  }
  if(!d)d=todayChoice(days,state.ui,view.contextKey||view.date);
  if(!d||d.blocked)return null;
  const v=decoration(d,state),p=provenance(d);
  return {date:view.date,id:d.key||d.id,title:calendar.displayName(d)+(p?' ('+p+')':''),rank:d.kind?(d.kind==='season'?'Temps liturgique':'Période liturgique'):v.title,letter:v.letter,bg:v.bg,fg:v.fg};
 }
 function provenance(d){
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
  const id=norm(d.sourceCalendar);
  return id==='franceparis'?'Paris':id==='france'?'France':'';
 }
 return {screens,valid,key,migrate,put,remove,find,orderedSlots,search,genericDate,MIN_ZOOM,enabled,usage,plan,framing,decoration,provenance,category,pref,preference,available,eligible,contextChoice,realCelebration,todayChoice,isGreatSolemnity,colorFor,themeColor,isTemporal,fallbackSlots,listScrollTarget,beginDrag,moveDrag,effectiveImage,inheritedImage,vespersTime,setVespersTime,contextKeys,realPlan,datedEntries,isCommemoration,notificationDetails};
});
