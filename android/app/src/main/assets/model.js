'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LibraryModel=api;})(globalThis,()=>{
 const screens=['home','lock'];
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const valid=r=>r&&uuid.test(r.id)&&Number.isFinite(r.x)&&Number.isFinite(r.y)&&Number.isFinite(r.z)&&r.z>=.1&&r.z<=4&&Math.abs(r.x)<=10&&Math.abs(r.y)<=10;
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
 return {screens,valid,key,migrate,put,remove,find,orderedSlots,search};
});
