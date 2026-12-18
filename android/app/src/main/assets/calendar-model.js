'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CalendarModel=api;})(globalThis,()=>{
 // Display-only annotation for the seven privileged Advent ferias.
 const antiphons=Object.freeze({
  advent_december_17:'O Sapientia',advent_december_18:'O Adonai',
  advent_december_19:'O Radix Jesse',advent_december_20:'O Clavis David',
  advent_december_21:'O Oriens',advent_december_22:'O Rex Gentium',
  advent_december_23:'O Emmanuel',
 });
 function antiphon(d){return Object.hasOwn(antiphons,d?.id)?antiphons[d.id]:'';}
 function displayName(d){const suffix=antiphon(d);return d.name+(suffix?' - '+suffix:'');}
 function localDate(d){return [String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
 function marker(state,engine,date,time,M){
  const view=engine.at(date,time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
  const d=view.days[0];if(!d)throw Error('Jour indisponible');
  const decoration=M.decoration(d,state),phase=view.phase==='first-vespers'?' · Premières vêpres':view.phase==='lords-supper'?' · Entrée dans le Triduum':'';
  return {color:decoration.bg,letter:decoration.letter,label:displayName(d)+phase,phase:view.phase,id:d.id,effectiveDate:view.date};
 }
 return {localDate,marker,antiphon,displayName};
});
