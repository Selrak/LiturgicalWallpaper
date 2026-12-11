'use strict';
const $=id=>document.getElementById(id), M=LibraryModel;
const seasonLabels={ADVENT:'Avent',CHRISTMAS_TIME:'Temps de Noël',LENT:'Carême',PASCHAL_TRIDUUM:'Triduum pascal',EASTER_TIME:'Temps pascal',ORDINARY_TIME:'Temps ordinaire'};
const periodLabels={CHRISTMAS_OCTAVE:'Octave de Noël',DAYS_BEFORE_EPIPHANY:'Avant l’Épiphanie',DAYS_FROM_EPIPHANY:'À partir de l’Épiphanie',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'Noël à la Présentation',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'Présentation au Jeudi saint',HOLY_WEEK:'Semaine sainte',EASTER_OCTAVE:'Octave de Pâques',EARLY_ORDINARY_TIME:'Première période du temps ordinaire',LATE_ORDINARY_TIME:'Seconde période du temps ordinaire'};
const periodOrder=['CHRISTMAS_OCTAVE','EASTER_OCTAVE','HOLY_WEEK','DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME','CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY'];
const parents={CHRISTMAS_OCTAVE:'CHRISTMAS_TIME',DAYS_BEFORE_EPIPHANY:'CHRISTMAS_TIME',DAYS_FROM_EPIPHANY:'CHRISTMAS_TIME',EASTER_OCTAVE:'EASTER_TIME',EARLY_ORDINARY_TIME:'ORDINARY_TIME',LATE_ORDINARY_TIME:'ORDINARY_TIME'};
let state,personal={},ready=false,confirmedDirect=null,personalEpoch=0,applying=false,queuedPlan=false;
try{state=M.migrate(JSON.parse(Native.load()));}catch(e){state=M.migrate({});}
try{personal=JSON.parse(Native.personal())||{};}catch{}
let mode=['real','date','direct'].includes(state.ui.mode)?state.ui.mode:'real',all=[],current=[],choices=[],selected=null,epoch=0,renderEpoch=0,busy=false,pending=null,draft=null,menu=null,picker=null,editorImage=null,imageEpoch=0;
const [sw,sh]=Native.screen().split('x').map(Number);
const canvas=$('editorCanvas'),ctx=canvas.getContext('2d');canvas.width=sw;canvas.height=sh;
const status=s=>{$('status').textContent=s};
const label=(v,map)=>map[v]||v;
const longDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'full',timeZone:'UTC'});
const formatDate=date=>longDate.format(new Date(date+'T00:00:00Z'));
let resultButtons=new Map(),dateDetails=null,dateRequest=0;
function option(select,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}
function dateNow(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function timeNow(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
$('date').value=state.ui.date||dateNow();$('time').value=state.ui.time||timeNow();$('search').value=state.ui.query||'';
function commit(next){try{if(!Native.save(JSON.stringify(next)))throw Error('Écriture refusée');state=next;return true;}catch(e){status('Erreur de sauvegarde : '+e.message);return false;}}
function remember(){if(!ready)return;commit({...state,ui:{...state.ui,mode,date:$('date').value,time:$('time').value,query:$('search').value,direct:confirmedDirect,slot:$('slot').value,optional:selected?.id||null,context:selected?.key||selected?.id||null}});}
function setMode(m){mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));$('dateBox').hidden=m!=='date';$('directBox').hidden=m!=='direct';$('today').hidden=m==='direct';++dateRequest;
 if(m==='direct'){refreshDirectButtons();revealDirect();}
 update(m!=='direct');}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(!busy)setMode(b.dataset.mode)}));
function displayName(d){const p=M.provenance(d);return d.name+(p?' ('+p+')':'');}
function badge(d){const v=M.decoration(d);if(!v.letter)return null;const el=document.createElement('span');el.className='rankDisc';el.textContent=v.letter;el.style.backgroundColor=v.bg;el.style.color=v.fg;el.title=v.title;return el;}
function textWithBadge(el,d){const b=badge(d);if(b)el.append(b);const s=document.createElement('span');s.className='entryText';s.textContent=displayName(d);el.append(s);}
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
function setDirect(){
 const results=M.search(all,$('search').value),list=document.createDocumentFragment();
 resultButtons=new Map();
 for(const {entry,idFragments} of results){
  const button=document.createElement('button');button.type='button';
  const disc=badge(entry);if(disc)button.append(disc);
  const content=document.createElement('span');content.className='resultContent';
  const name=document.createElement('span');name.className='entryText';name.textContent=displayName(entry);
  content.append(name);
  addDetail(content,entry.genericDate,'genericDate');
  if(idFragments.length)appendReason(content,entry.id,idFragments);
  button.append(content);
  button.addEventListener('click',()=>chooseDirect(entry.key));
  resultButtons.set(entry.key,{button,content});
  list.append(button);
 }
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
function daySlots(d){
 const slots=[];
 if(d.kind==='season')return [{key:d.key,name:d.name}];
 if(d.kind==='period'){slots.push({key:d.key,name:d.name});if(parents[d.id])slots.push({key:'season:'+parents[d.id],name:label(parents[d.id],seasonLabels)});return slots;}
 slots.push({key:'day:'+d.id,name:displayName(d)});
 const p=[...(d.periods||[])].sort((a,b)=>{const ia=periodOrder.indexOf(a),ib=periodOrder.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)});
 for(const v of p)slots.push({key:'period:'+v,name:label(v,periodLabels)});
 for(const v of d.seasons||[])slots.push({key:'season:'+v,name:label(v,seasonLabels)});
 return slots.filter((a,i)=>slots.findIndex(b=>b.key===a.key)===i);
}
function present(d,apply=false){
 const prior=selected?.key||selected?.id;
 const context=d.key||d.id;
 const keep=context===prior?$('slot').value:context===state.ui.context?state.ui.slot:null;
 selected=d;$('today').replaceChildren();
 if(mode!=='direct'){
  const strong=document.createElement('strong');strong.className='calendarTitle';textWithBadge(strong,d);$('today').append(strong);
  const p=document.createElement('div');
  p.textContent=[d.rankName,d.optional&&d.rank!=='OPTIONAL_MEMORIAL'?'Facultative':null,mode==='real'?d.date:null,...(d.seasonNames||[]),...(d.colorNames||[])].filter(Boolean).join(' · ');
  $('today').append(p);
  if(d.moved){
   addDetail($('today'),'Date initiale · '+formatDate(d.moved.date),'dateLine');
   if(d.moved.blocker)addDetail($('today'),'Empêchée par '+d.moved.blocker,'dateLine');
  }
 }
 choices=daySlots(d);$('slot').replaceChildren();for(const a of choices)option($('slot'),a.key,a.name);
 if(choices.some(a=>a.key===keep))$('slot').value=keep;
 renderPreviews();remember();if(apply)applyEffective();
}
async function update(apply=false){
 const turn=++epoch;
 try{
  if(mode==='direct'){
   $('optionalBox').hidden=true;const d=all.find(a=>a.key===confirmedDirect);
   if(d)present(d,apply);else{selected=null;choices=[];$('today').replaceChildren();$('slot').replaceChildren();renderPreviews();remember();}
   return;
  }
  const date=mode==='real'?dateNow():$('date').value;if(!date)return;
  const result=await Liturgical.day(date);if(turn!==epoch)return;
  const prior=selected?.date===date?selected.id:state.ui.optional;
  current=result;$('optional').replaceChildren();
  result.forEach((d,i)=>option($('optional'),String(i),displayName(d)+(d.optional?' — facultative':'')));
  $('optionalBox').hidden=result.length<2;
  const index=Math.max(0,result.findIndex(d=>d.id===prior));$('optional').value=String(index);present(result[index],apply);
 }catch(e){if(turn===epoch){selected=null;choices=[];$('today').textContent='Erreur du moteur : '+e.message;$('slot').replaceChildren();renderPreviews();}}
}
$('date').addEventListener('change',()=>update(true));$('time').addEventListener('change',()=>update(true));
$('search').addEventListener('input',()=>{setDirect();remember()});
$('optional').addEventListener('change',()=>present(current[Number($('optional').value)],true));
$('slot').addEventListener('change',()=>{renderPreviews();remember()});
function chain(){return M.orderedSlots(choices.map(a=>a.key),$('slot').value);}
function slotName(k){return choices.find(a=>a.key===k)?.name||k;}
function paint(c,image,r){
 const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);
 if(!image||!r)return;const s=Math.max(c.width/image.naturalWidth,c.height/image.naturalHeight)*r.z,w=image.naturalWidth*s,h=image.naturalHeight*s;
 g.drawImage(image,c.width*(.5+r.x)-w/2,c.height*(.5+r.y)-h/2,w,h);
}
function previewAvailability(screen,cap){
 const slot=$('slot').value;
 $('edit'+cap).disabled=busy||!slot;
 $('remove'+cap).disabled=busy||!state.associations[M.key(screen,slot)];
 $('use'+cap).disabled=busy;
}
function renderPreviews(){
 const turn=++renderEpoch,slot=$('slot').value;
 for(const screen of M.screens){
  const cap=screen==='home'?'Home':'Lock',c=$(screen+'Canvas'),r=state.associations[M.key(screen,slot)];
  c.width=240;c.height=Math.round(240*sh/sw);paint(c,null,null);
  previewAvailability(screen,cap);
  $(screen+'Empty').hidden=!!r;
  if(r){const i=new Image();i.onload=()=>{if(turn===renderEpoch)paint(c,i,r)};i.onerror=()=>{if(turn===renderEpoch){$(screen+'Empty').hidden=false;$(screen+'Empty').textContent='Image indisponible';}};i.src='/image/'+r.id;}else $(screen+'Empty').textContent='Aucun';
  const effective=M.find(state,screen,chain());
  $(screen+'Effective').textContent=(!M.enabled(state,screen)?'Désactivé · fond personnel':effective?(effective.slot===slot?'Image propre':'Héritage : '+slotName(effective.slot)):'Fond personnel');
  $('use'+cap).checked=M.enabled(state,screen);
 }
}
function setBusy(v){busy=v;for(const screen of M.screens)previewAvailability(screen,screen==='home'?'Home':'Lock');for(const id of ['date','time','search','slot','optional','permission','syncPersonal','setHome','setLock','adopt'])$(id).disabled=v;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=v);$('searchResults').inert=v;}
function openFor(screen){
 if(busy||!$('slot').value)return;
 const slot=$('slot').value,r=state.associations[M.key(screen,slot)];
 const dest={screen,slot,personal:false};
 if(r){menu=dest;$('editMenu').hidden=false;}else openPicker(dest);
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
function openEditor(dest,r){
 draft={dest,record:{id:r.id,x:r.x,y:r.y,z:r.z}};editorImage=null;
 $('mainView').hidden=true;$('editor').hidden=false;$('editorMessage').textContent='Chargement…';Native.fullscreen(true);
 const n=++imageEpoch,i=new Image();$('validate').disabled=true;paint(canvas,null,null);
 i.onload=()=>{if(draft&&n===imageEpoch){editorImage=i;paint(canvas,i,draft.record);$('validate').disabled=false;$('editorMessage').textContent='';}};
 i.onerror=()=>{if(draft&&n===imageEpoch)$('editorMessage').textContent='Image non décodable.';};i.src='/image/'+r.id;
}
function closeEditor(){++imageEpoch;draft=null;editorImage=null;pointers.clear();previous=null;$('editor').hidden=true;$('mainView').hidden=false;Native.fullscreen(false);renderPreviews();}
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
function remove(screen){const slot=$('slot').value;if(!state.associations[M.key(screen,slot)])return;if(confirm('Supprimer cette association ? Le fond hérité ou personnel sera utilisé.')){if(commit(M.remove(state,screen,slot))){renderPreviews();status('Association retirée. Image originale conservée.');applyEffective();}}}
function applyEffective(){
 if(!ready||!selected||!choices.length||draft||pending||menu||picker)return;
 if(applying){queuedPlan=true;return;}if(busy)return;
 // Editing a season in the association dropdown is not a change of actual liturgy.
 const plan=M.plan(state,choices.map(a=>a.key));
 applying=true;setBusy(true);status('Vérification des fonds…');Native.applyPlan(JSON.stringify(plan));
}
for(const screen of M.screens){const c=screen==='home'?'Home':'Lock';$('edit'+c).addEventListener('click',()=>openFor(screen));$('remove'+c).addEventListener('click',()=>remove(screen));$('use'+c).addEventListener('change',e=>{if(commit(M.usage(state,screen,e.target.checked))){renderPreviews();applyEffective();}else renderPreviews();});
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
const pointers=new Map();let previous=null;
function gesture(){const a=[...pointers.values()];if(!a.length)return null;if(a.length===1)return {x:a[0].x,y:a[0].y,d:0,n:1};return {x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),n:2};}
function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});previous=gesture()});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture(),b=canvas.getBoundingClientRect();if(previous&&g&&g.n===previous.n&&draft&&editorImage&&!busy){const r=draft.record,ratio=g.n===2&&previous.d>1?clamp(r.z*g.d/previous.d,M.MIN_ZOOM,4)/r.z:1;const px=(previous.x-b.left)/b.width-.5,py=(previous.y-b.top)/b.height-.5;r.x=clamp(px+(r.x-px)*ratio+(g.x-previous.x)/b.width,-10,10);r.y=clamp(py+(r.y-py)*ratio+(g.y-previous.y)/b.height,-10,10);r.z=clamp(r.z*ratio,M.MIN_ZOOM,4);paint(canvas,editorImage,r);}previous=g;});
for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{pointers.delete(e.pointerId);previous=gesture()});
window.onSystemBack=()=>{if(picker){closePicker();return true;}if(menu){$('editMenu').hidden=true;menu=null;return true;}if(draft){closeEditor();return true;}return false;};
window.refreshReal=()=>{if(!ready)return;Native.syncPersonal();if(!draft&&!pending&&!busy&&!menu&&!picker){if(mode==='real')update(true);else if(mode==='direct'&&dateDetails)setNextDate();else if(mode==='date')applyEffective();}};
async function init(){try{
 const definitions=await Liturgical.definitions();
 all=[...Liturgical.seasons.map(id=>({id,key:'season:'+id,kind:'season',name:label(id,seasonLabels)})),...Liturgical.periods.map(id=>({id,key:'period:'+id,kind:'period',name:label(id,periodLabels)})),...definitions.map(d=>({...d,key:'day:'+d.id})).sort((a,b)=>a.name.localeCompare(b.name,'fr'))];
 all.forEach(entry=>{entry.genericDate=M.genericDate(entry);});
 confirmedDirect=all.some(a=>a.key===state.ui.direct)?state.ui.direct:null;setDirect();ready=true;showPersonal();setMode(mode);
}catch(e){$('today').textContent='Moteur non chargé : '+e.message;status(e.message);}}
init();
