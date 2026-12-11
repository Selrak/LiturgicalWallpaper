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
 function search(items,query){
  const q=normalize(query),parts=q.split(/\s+/).filter(Boolean);
  return items.filter(a=>{const s=normalize(a.name+' '+a.id);return parts.every(w=>s.includes(w));}).sort((a,b)=>Number(normalize(b.name).includes(q))-Number(normalize(a.name).includes(q)));
 }
 const MIN_ZOOM=.000001;
 function enabled(state,screen){return state.ui?.use?.[screen]!==false;}
 function usage(state,screen,value){return {...state,ui:{...state.ui,use:{...state.ui?.use,[screen]:!!value}}};}
 function plan(state,slots){
  const out={};
  for(const screen of screens){
   const f=enabled(state,screen)?find(state,screen,slots):null;
   out[screen]=f?{record:f.record,rule:JSON.stringify([f.slot,f.record.id,f.record.x,f.record.y,f.record.z])}:{record:null,rule:'personal'};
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
 const ranks={SOLEMNITY:'S',FEAST:'F',WEEKDAY:'f',MEMORIAL:'M',OPTIONAL_MEMORIAL:'m',SUNDAY:'D'};
 const colors={WHITE:['#f5f5f5','#202020'],RED:['#a82b32','#fff'],GREEN:['#287543','#fff'],PURPLE:['#724095','#fff'],ROSE:['#df9aae','#222'],BLACK:['#171717','#fff'],GOLD:['#e4be60','#222']};
 function decoration(d){
  // The Easter octave has rank SOLEMNITY in Romcal, but its weekdays are not individual solemnities by title.
  let letter=ranks[d.rank]||'';
  if(d.precedence&&String(d.precedence).toLowerCase().replace(/[^a-z]/g,'').includes('easteroctave')&&d.rank!=='SUNDAY'&&!/easter_sunday/.test(d.id))letter='f';
  if(d.precedence==='COMMEMORATION_OF_ALL_THE_FAITHFUL_DEPARTED_3'||d.id==='commemoration_of_all_the_faithful_departed')letter='C';
  const palette=colors[d.colors?.[0]]||['#59616d','#fff'];
  return {letter,bg:palette[0],fg:palette[1],title:d.rankName||d.rank||''};
 }
 function provenance(d){
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
  const id=norm(d.sourceCalendar);
  return id==='franceparis'?'Paris':id==='france'?'France':'';
 }
 return {screens,valid,key,migrate,put,remove,find,orderedSlots,search,MIN_ZOOM,enabled,usage,plan,framing,decoration,provenance};
});
