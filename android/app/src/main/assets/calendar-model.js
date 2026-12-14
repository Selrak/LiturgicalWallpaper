'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CalendarModel=api;})(globalThis,()=>{
 function localDate(d){return [String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
 function marker(state,engine,date,time,M){
  const view=engine.at(date,time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
  const d=view.days[0];if(!d)throw Error('Jour indisponible');
  const decoration=M.decoration(d,state),phase=view.phase==='first-vespers'?' · Premières vêpres':view.phase==='lords-supper'?' · Entrée dans le Triduum':'';
  return {color:decoration.bg,letter:decoration.letter,label:d.name+phase,phase:view.phase,id:d.id,effectiveDate:view.date};
 }
 return {localDate,marker};
});
