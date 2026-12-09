'use strict';
const $=id=>document.getElementById(id);
const seasonLabels={ADVENT:'Avent',CHRISTMAS_TIME:'Temps de Noël',LENT:'Carême',PASCHAL_TRIDUUM:'Triduum pascal',EASTER_TIME:'Temps pascal',ORDINARY_TIME:'Temps ordinaire'};
const periodLabels={CHRISTMAS_OCTAVE:'Octave de Noël',DAYS_BEFORE_EPIPHANY:'Avant l’Épiphanie',DAYS_FROM_EPIPHANY:'À partir de l’Épiphanie',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Noël à la Présentation',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Présentation au Jeudi saint',HOLY_WEEK:'Semaine sainte',EASTER_OCTAVE:'Octave de Pâques',EARLY_ORDINARY_TIME:'Première période du temps ordinaire',LATE_ORDINARY_TIME:'Seconde période du temps ordinaire'};
let library={};try{library=JSON.parse(Native.load())||{}}catch{}
let mode='real',all=[],current=[],choices=[],selected=null,record=null,img=null,epoch=0,imgEpoch=0,pending=null,busy=false,dirty=false;
const [sw,sh]=Native.screen().split('x').map(Number);
const canvas=$('canvas'),ctx=canvas.getContext('2d');
canvas.width=sw;canvas.height=sh;
$('preview').style.aspectRatio=sw+'/'+sh;
const status=s=>{$('status').textContent=s};
const label=(v,map)=>map[v]||v;
function option(select,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}
function dateNow(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function timeNow(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
$('date').value=dateNow();$('time').value=timeNow();
function key(){return $('target').value+'|'+$('slot').value}
function persist(){Native.save(JSON.stringify(library))}
function save(silent=false){if(!record||!dirty)return;library[key()]={...record};persist();dirty=false;if(!silent)status('Cadrage mémorisé.');}
function switchMode(m){save(true);mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));$('dateBox').hidden=m!=='date';$('directBox').hidden=m!=='direct';update()}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
function setDirect(){
 const prior=$('direct').value;
 const q=$('search').value.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu,'');
 $('direct').replaceChildren();
 for(const a of all){if(!q||(a.name+' '+a.id).toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu,'').includes(q))option($('direct'),a.key,a.name)}
 if(Array.from($('direct').options).some(o=>o.value===prior))$('direct').value=prior;
}
function daySlots(d){return [{key:'day:'+d.id,name:d.name},...(d.periods||[]).map(p=>({key:'period:'+p,name:label(p,periodLabels)})),...(d.seasons||[]).map(s=>({key:'season:'+s,name:label(s,seasonLabels)}))]}
function present(d,dayList){
 selected=d; $('today').replaceChildren();
 const strong=document.createElement('strong');strong.textContent=d.name;$('today').append(strong);
 const p=document.createElement('div');p.textContent=[d.rankName,d.date,mode==='date'?$('time').value:null,...(d.seasonNames||[]),...(d.colorNames||[])].filter(Boolean).join(' · ');$('today').append(p);
 choices=d.kind?[{key:d.key,name:d.name}]:daySlots(d);
 const target=$('target').value;
 let chosen=choices.find(a=>library[target+'|'+a.key]);
 $('slot').replaceChildren();
 for(const a of choices)option($('slot'),a.key,a.name);
 if(chosen)$('slot').value=chosen.key;
 loadSlot();
}
async function update(){
 const turn=++epoch;
 try{
  if(mode==='direct'){
   $('optionalBox').hidden=true;
   const d=all.find(a=>a.key===$('direct').value);
   if(d)present(d,[]);else{$('today').textContent='Aucun résultat';$('slot').replaceChildren();loadSlot();}
   return;
  }
  const date=mode==='real'?dateNow():$('date').value;
  if(!date)return;
  const result=await Liturgical.day(date);
  if(turn!==epoch)return;
  current=result;$('optional').replaceChildren();
  result.forEach((d,i)=>option($('optional'),String(i),d.name+(i?' (proposée)':'')));
  $('optionalBox').hidden=result.length<2;
  present(result[0],result);
 }catch(e){if(turn===epoch){$('today').textContent='Erreur du moteur : '+e.message;$('slot').replaceChildren();loadSlot();}}
}
$('date').addEventListener('change',()=>{save(true);update()});
$('time').addEventListener('change',()=>{save(true);update()});
$('search').addEventListener('input',()=>{save(true);setDirect();update()});
$('direct').addEventListener('change',()=>{save(true);update()});
$('optional').addEventListener('change',()=>{save(true);present(current[Number($('optional').value)],current)});
let activeKey=null;
function savePrevious(){if(record&&dirty&&activeKey){library[activeKey]={...record};persist();dirty=false;}}
$('slot').addEventListener('change',()=>{savePrevious();loadSlot()});
$('target').addEventListener('change',()=>{savePrevious();loadSlot()});
function loadSlot(){
 const k=key();activeKey=k;
 const n=++imgEpoch;record=library[k]?{...library[k]}:null;img=null;dirty=false;
 $('source').textContent=record?'Image associée et enregistrée sur le téléphone.':'Aucune image associée à ce choix.';
 draw();
 if(record){const i=new Image();i.onload=()=>{if(n===imgEpoch){img=i;draw()}};i.onerror=()=>{if(n===imgEpoch)status('Aperçu indisponible : essayer une image JPEG ou PNG.')};i.src='/image/'+record.id;}
 sync();
}
function sync(){
 const valid=!!record&&!!img&&!busy;
 for(const id of ['reset','save','remove','apply','zoom'])$(id).disabled=!valid;
 $('pick').disabled=busy||!$('slot').value;
 $('zoom').value=record?record.z:1;$('zoomText').textContent=(record?record.z:1).toFixed(2)+'×';
 $('empty').hidden=!!img;
}
function draw(){
 ctx.fillStyle='#000';ctx.fillRect(0,0,sw,sh);
 if(img&&record){const s=Math.max(sw/img.naturalWidth,sh/img.naturalHeight)*record.z;const w=img.naturalWidth*s,h=img.naturalHeight*s;ctx.drawImage(img,sw*(.5+record.x)-w/2,sh*(.5+record.y)-h/2,w,h);}
 sync();
}
function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
function change(x,y,z){if(!record||!img||busy)return;record.x=clamp(x,-10,10);record.y=clamp(y,-10,10);record.z=clamp(z,.1,4);dirty=true;draw()}
$('zoom').addEventListener('input',e=>change(record.x,record.y,Number(e.target.value)));
$('reset').addEventListener('click',()=>change(0,0,1));
$('save').addEventListener('click',()=>{save();status('Cadrage mémorisé.')});
$('remove').addEventListener('click',()=>{if(!record)return;delete library[activeKey];persist();loadSlot();status('Association retirée. Image originale conservée.')});
$('pick').addEventListener('click',()=>{save(true);pending=key();busy=true;sync();Native.pick()});
window.onNativePicked=id=>{
 if(pending){library[pending]={id,x:0,y:0,z:1};persist()}
 pending=null;busy=false;loadSlot();status('Image importée. Ajuster puis appliquer.');
};
window.onNativeCancelled=()=>{pending=null;busy=false;sync()};
window.onNativeError=e=>{pending=null;busy=false;sync();status('Erreur : '+e)};
window.onNativeApplied=s=>{busy=false;sync();status(s)};
$('apply').addEventListener('click',()=>{if(!record||!img||busy)return;save(true);busy=true;sync();status('Application…');Native.apply(JSON.stringify({...record,target:$('target').value}))});
const pointers=new Map();let previous=null;
function gesture(){
 const a=[...pointers.values()];
 if(!a.length)return null;
 if(a.length===1)return {x:a[0].x,y:a[0].y,d:0,n:1};
 return {x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),n:2};
}
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});previous=gesture()});
canvas.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 const g=gesture(),b=canvas.getBoundingClientRect();
 if(previous&&g&&g.n===previous.n&&record&&img&&!busy){
  const ratio=g.n===2&&previous.d>1?clamp(record.z*g.d/previous.d,.1,4)/record.z:1;
  const px=(previous.x-b.left)/b.width-.5,py=(previous.y-b.top)/b.height-.5;
  change(px+(record.x-px)*ratio+(g.x-previous.x)/b.width,py+(record.y-py)*ratio+(g.y-previous.y)/b.height,record.z*ratio);
 }
 previous=g;
});
for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{pointers.delete(e.pointerId);previous=gesture();if(!pointers.size)save(true)});
window.refreshReal=()=>{if(mode==='real'){save(true);update()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)save(true);else window.refreshReal()});
async function init(){
 try{
  const definitions=await Liturgical.definitions();
  all=[...Liturgical.seasons.map(id=>({id,key:'season:'+id,kind:'season',name:label(id,seasonLabels)})),...Liturgical.periods.map(id=>({id,key:'period:'+id,kind:'period',name:label(id,periodLabels)})),...definitions.map(d=>({...d,key:'day:'+d.id})).sort((a,b)=>a.name.localeCompare(b.name,'fr'))];
  setDirect();switchMode('real');
 }catch(e){$('today').textContent='Moteur non chargé : '+e.message;status(e.message)}
}
init();
