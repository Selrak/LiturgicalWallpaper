'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LibraryModel=api;})(globalThis,()=>{
 const screens=['home','lock'];
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const fullCrop=()=>({left:0,top:0,right:1,bottom:1});
 const validCrop=c=>!!c&&['left','top','right','bottom'].every(k=>Number.isFinite(c[k])&&c[k]>=0&&c[k]<=1)&&c.left<c.right&&c.top<c.bottom;
 const cropRect=r=>r?.crop===undefined?fullCrop():{left:r.crop.left,top:r.crop.top,right:r.crop.right,bottom:r.crop.bottom};
 const fillColor=r=>r?.fillColor===undefined?'#000000':r.fillColor.toUpperCase();
 const isFullCrop=c=>c.left===0&&c.top===0&&c.right===1&&c.bottom===1;
 const frameData=r=>({x:r.x,y:r.y,z:r.z,crop:cropRect(r),fillColor:fillColor(r)});
 const valid=r=>r&&uuid.test(r.id)&&Number.isFinite(r.x)&&Number.isFinite(r.y)&&Number.isFinite(r.z)&&r.z>=.000001&&r.z<=4&&Math.abs(r.x)<=10&&Math.abs(r.y)<=10&&(r.crop===undefined||validCrop(r.crop))&&(r.fillColor===undefined||typeof r.fillColor==='string'&&/^#[0-9a-f]{6}$/i.test(r.fillColor));
 const key=(screen,slot)=>screen+'|'+slot;
 const validSlot=s=>typeof s==='string'&&/^(day|period|season):[A-Za-z0-9_]+$/.test(s);
 // V0.13 albums: one or more photos per screen and target, each with its own framing.
 const MODES=['fixed','occurrence','daily','hours'],ORDERS=['sequential','random'],HOURS=[1,2,3,4,6,8,12],MAX_PHOTOS=300;
 const validPid=p=>typeof p==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(p);
 // Source belongs to this album photo, not to the shared, deduplicated image file.
 function provenanceLinks(...photos){
  const links=[];
  for(const p of photos){
   if(!Array.isArray(p?.sources))continue;
   for(const link of p.sources){
    if(!['page','image','search'].includes(link?.kind)||typeof link.url!=='string'||link.url.length>4096)continue;
    try{
     const u=new URL(link.url);
     if(u.protocol!=='https:'||u.username||u.password||u.port)continue;
     u.hash='';
     if(!links.some(x=>x.url===u.href))links.push({kind:link.kind,url:u.href});
    }catch{}
    if(links.length===8)break;
   }
   if(links.length===8)break;
  }
  return links.length?{sources:links}:{};
 }
 const strip=p=>({id:p.id,...frameData(p),...provenanceLinks(p)});
 function newPid(){return 'p'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);}
 // Days are fixed by default; continuous seasons and periods rotate daily.
 function defaultMode(slot){return String(slot).startsWith('day:')?'fixed':'daily';}
 // Deterministic pids for migrated records: the background job migrates without saving.
 function normalAlbum(slot,v){
  if(valid(v))return {photos:[{pid:'m0',...strip(v)}],mode:defaultMode(slot),order:'sequential',hours:6};
  if(!v||typeof v!=='object'||!Array.isArray(v.photos))return null;
  const seen=new Set(),photos=[];
  v.photos.slice(0,MAX_PHOTOS).forEach((p,i)=>{
   if(!valid(p))return;let pid=validPid(p.pid)?p.pid:'m'+i;
   while(seen.has(pid))pid+='_';seen.add(pid);photos.push(p.skip===true?{pid,...strip(p),skip:true}:{pid,...strip(p)});
  });
  if(!photos.length)return null;
  const album={photos,mode:MODES.includes(v.mode)?v.mode:defaultMode(slot),order:ORDERS.includes(v.order)?v.order:'sequential',hours:HOURS.includes(v.hours)?v.hours:6};
  if(validPid(v.fixed)&&seen.has(v.fixed))album.fixed=v.fixed;
  return album;
 }
 // V0.14 linked album: one album for both screens, stored under 'both|slot'; each photo keeps one framing
 // per screen ({pid,id,skip?,lock:{x,y,z},home:{x,y,z}}). Linked and per-screen albums never coexist for a slot.
 const LINKED='both';
 const other=screen=>screen==='lock'?'home':'lock';
 const crop=frameData;
 function normalLinked(slot,v){
  if(!v||typeof v!=='object'||!Array.isArray(v.photos))return null;
  const seen=new Set(),photos=[];
  v.photos.slice(0,MAX_PHOTOS).forEach((p,i)=>{
   if(!p||!screens.every(t=>valid({id:p.id,...(p[t]||{})})))return;
   let pid=validPid(p.pid)?p.pid:'m'+i;while(seen.has(pid))pid+='_';seen.add(pid);
   const q={pid,id:p.id,...provenanceLinks(p),lock:crop(p.lock),home:crop(p.home)};if(p.skip===true)q.skip=true;photos.push(q);
  });
  if(!photos.length)return null;
  const a={photos,mode:MODES.includes(v.mode)?v.mode:defaultMode(slot),order:ORDERS.includes(v.order)?v.order:'sequential',hours:HOURS.includes(v.hours)?v.hours:6};
  if(validPid(v.fixed)&&seen.has(v.fixed))a.fixed=v.fixed;
  return a;
 }
 // Per-screen view of a linked album: the shape every album operation works on.
 function view(rec,screen){
  const {photos,...settings}=rec;
  return {...settings,photos:photos.map(p=>{const q={pid:p.pid,id:p.id,...provenanceLinks(p),...p[screen]};if(p.skip)q.skip=true;return q;})};
 }
 // Union of two per-screen albums: the primary keeps its pids, order, settings and masks; the same image
 // found on both sides becomes one photo with both framings; a photo from one side only copies its framing.
 function union(slot,albums,primary){
  const a=albums[primary],b=albums[other(primary)];
  if(!a||!b){const only=a||b;return {...only,photos:only.photos.map(p=>{const q={pid:p.pid,id:p.id,...provenanceLinks(p),lock:crop(p),home:crop(p)};if(p.skip)q.skip=true;return q;})};}
  const pool=[...b.photos],used=new Set(a.photos.map(p=>p.pid)),photos=[];
  for(const p of a.photos){
   const i=pool.findIndex(q=>q.id===p.id),match=i>=0?pool.splice(i,1)[0]:null;
   const q={pid:p.pid,id:p.id,...provenanceLinks(p,match),[primary]:crop(p),[other(primary)]:crop(match||p)};if(p.skip)q.skip=true;photos.push(q);
  }
  for(const p of pool){
   let pid=p.pid;while(used.has(pid))pid+='_';used.add(pid);
   const q={pid,id:p.id,...provenanceLinks(p),lock:crop(p),home:crop(p)};if(p.skip)q.skip=true;photos.push(q);
  }
  if(photos.length>MAX_PHOTOS)throw Error('Album limité à '+MAX_PHOTOS+' images');
  const {photos:_,...settings}=a;return {...settings,photos};
 }
 const sameImages=(a,b)=>a.photos.length===b.photos.length&&JSON.stringify(a.photos.map(p=>p.id).sort())===JSON.stringify(b.photos.map(p=>p.id).sort());
 function migrate(raw){
  const source=raw&&typeof raw==='object'?raw:{};
  const versioned=[2,3,4].includes(source.version),old=versioned?source.associations:source;
  const ui=versioned&&source.ui&&typeof source.ui==='object'?{...source.ui}:{};
  // Retire the old browsing preference, including in restored libraries.
  if(Object.prototype.hasOwnProperty.call(ui.prefs||{},'themeSelection')){
   ui.prefs={...ui.prefs};
   delete ui.prefs.themeSelection;
  }
  const associations={};
  // A v4 library is already structured. Fail closed instead of silently discarding an invalid entry,
  // and add the two fields without changing identity, order, settings or unknown existing metadata.
  if(source.version===4){
   if(!old||typeof old!=='object'||Array.isArray(old))throw Error('Bibliothèque invalide');
   for(const [k,a] of Object.entries(old)){
    const [screen,slot,...rest]=k.split('|');
    if(rest.length||!validSlot(slot)||![...screens,LINKED].includes(screen)||!Array.isArray(a?.photos)||!a.photos.length||a.photos.length>MAX_PHOTOS)throw Error('Association invalide : '+k);
    if(screen===LINKED&&screens.some(t=>Object.hasOwn(old,key(t,slot))))throw Error('Association liée contradictoire : '+k);
    const ids=new Set();
    const photos=a.photos.map(p=>{
     if(!p||!validPid(p.pid)||ids.has(p.pid))throw Error('Identifiant d’image invalide : '+k);
     ids.add(p.pid);
     if(screen===LINKED){
      if(!screens.every(t=>valid({id:p.id,...p[t]})))throw Error('Cadrage lié invalide : '+k);
      return {...p,lock:{...p.lock,...crop(p.lock)},home:{...p.home,...crop(p.home)}};
     }
     if(!valid(p))throw Error('Cadrage invalide : '+k);return {...p,...strip(p)};
    });
    if(!MODES.includes(a.mode)||!ORDERS.includes(a.order)||!HOURS.includes(a.hours)||a.fixed!==undefined&&!ids.has(a.fixed))throw Error('Réglages d’album invalides : '+k);
    associations[k]={...a,photos};
   }
   return {...source,associations,ui};
  }
  if(old&&typeof old==='object'){
   for(const [k,v] of Object.entries(old)){
    const [screen,slot,...rest]=k.split('|');
    if(rest.length||!validSlot(slot))continue;
    if(screen===LINKED&&source.version===4){const a=normalLinked(slot,v);if(a){associations[key(LINKED,slot)]=a;for(const t of screens)delete associations[key(t,slot)];}continue;}
    if(associations[key(LINKED,slot)])continue;
    const album=normalAlbum(slot,v);if(!album)continue;
    if(screen===LINKED){for(const t of screens)if(!associations[key(t,slot)])associations[key(t,slot)]=structuredClone(album);}
    else if(screens.includes(screen))associations[key(screen,slot)]=album;
   }
  }
  // Before V0.14: identical albums on both screens become one linked album (lock rotation and settings kept).
  if(source.version!==4)for(const k of Object.keys(associations)){
   const [screen,slot]=k.split('|');if(screen!=='lock')continue;
   const l=associations[k],h=associations[key('home',slot)];
   if(h&&sameImages(l,h)){associations[key(LINKED,slot)]=union(slot,{lock:l,home:h},'lock');delete associations[k];delete associations[key('home',slot)];}
  }
  return {version:4,associations,ui};
 }
 function linked(state,slot){return !!state.associations[key(LINKED,slot)];}
 function album(state,screen,slot){
  const l=state.associations[key(LINKED,slot)];
  return l?view(l,screen):state.associations[key(screen,slot)]||null;
 }
 // Writes go through the per-screen view; a linked album keeps the other screen's framings, and a new photo
 // gets the same framing on both screens.
 function withAlbum(state,screen,slot,a){
  if(!screens.includes(screen)||!validSlot(slot))throw Error('Association invalide');
  const associations={...state.associations},lk=key(LINKED,slot),stored=associations[lk];
  if(stored){
   if(!a||!a.photos.length){delete associations[lk];return {...state,associations};}
   const before=new Map(stored.photos.map(p=>[p.pid,p]));
   const {photos,...settings}=a;
   associations[lk]={...settings,photos:photos.map(p=>{const o=before.get(p.pid),q={pid:p.pid,id:p.id,...provenanceLinks(p),[screen]:crop(p),[other(screen)]:o&&o.id===p.id?o[other(screen)]:crop(p)};if(p.skip)q.skip=true;return q;})};
   return {...state,associations};
  }
  if(a&&a.photos.length)associations[key(screen,slot)]=a;else delete associations[key(screen,slot)];
  return {...state,associations};
 }
 // A new album (none on either screen yet) is linked by default: the app links it right after creating it.
 function isNew(state,slot){return !linked(state,slot)&&!state.associations[key('lock',slot)]&&!state.associations[key('home',slot)];}
 function create(state,screen,slot,make){const fresh=isNew(state,slot),next=make(state);return fresh&&!isNew(next,slot)?link(next,slot,screen):next;}
 // Link: one side only extends to the other screen; two albums are united (nothing lost), primary settings kept.
 function link(state,slot,primary='lock'){
  if(linked(state,slot))return state;
  const albums={lock:album(state,'lock',slot),home:album(state,'home',slot)};
  if(!albums.lock&&!albums.home)throw Error('Album absent');
  const associations={...state.associations};
  associations[key(LINKED,slot)]=union(slot,albums,albums[primary]?primary:other(primary));
  delete associations[key('lock',slot)];delete associations[key('home',slot)];
  return {...state,associations};
 }
 // Unlink: 'copy' gives two identical independent albums; 'lock' or 'home' keeps it on that screen only.
 function unlink(state,slot,keep='copy'){
  const l=state.associations[key(LINKED,slot)];if(!l)return state;
  const associations={...state.associations};delete associations[key(LINKED,slot)];
  for(const t of screens)if(keep==='copy'||keep===t)associations[key(t,slot)]=view(l,t);
  return {...state,associations};
 }
 // Rotation state of a linked album is shared under 'both|slot'; before its first save, the lock state is used.
 function rotationKey(state,screen,slot){return linked(state,slot)?key(LINKED,slot):key(screen,slot);}
 function rotationOf(rotation,state,screen,slot){
  if(!rotation)return undefined;
  return linked(state,slot)?rotation[key(LINKED,slot)]??rotation[key('lock',slot)]:rotation[key(screen,slot)];
 }
 function linkRotation(rotation,slot,primary){
  const out={...(rotation||{})},r=out[key(primary,slot)];
  if(r)out[key(LINKED,slot)]=r;else delete out[key(LINKED,slot)];
  return out;
 }
 function unlinkRotation(rotation,slot){
  const out={...(rotation||{})},r=out[key(LINKED,slot)]??out[key('lock',slot)];
  delete out[key(LINKED,slot)];
  for(const t of screens){if(r)out[key(t,slot)]=r;else delete out[key(t,slot)];}
  return out;
 }
 // Framing of the same photo on the other screen of a linked album (editor: take the other screen's framing).
 function otherCrop(state,screen,slot,pid){
  const p=state.associations[key(LINKED,slot)]?.photos.find(q=>q.pid===pid);
  return p?{id:p.id,...p[other(screen)]}:null;
 }
 function blank(slot){return {photos:[],mode:defaultMode(slot),order:'sequential',hours:6};}
 // Single-photo album, keeping the album settings.
 function put(state,screen,slot,record){
  if(!screens.includes(screen)||!validSlot(slot)||!valid(record))throw Error('Association invalide');
  const old=album(state,screen,slot),{fixed,...settings}=old||blank(slot);
  return withAlbum(state,screen,slot,{...settings,photos:[{pid:old?.photos[0]?.pid||newPid(),...strip(record)}]});
 }
 function addPhotos(state,screen,slot,records,makePid=newPid){
  if(!records.length||!records.every(valid))throw Error('Image invalide');
  const old=album(state,screen,slot)||blank(slot);
  if(old.photos.length+records.length>MAX_PHOTOS)throw Error('Album limité à '+MAX_PHOTOS+' images');
  const used=new Set(old.photos.map(p=>p.pid));
  const added=records.map(r=>{let pid=makePid();while(used.has(pid))pid=makePid();used.add(pid);return {pid,...strip(r)};});
  return withAlbum(state,screen,slot,{...old,photos:[...old.photos,...added]});
 }
 function replacePhoto(photo,record){
  const next={...photo,id:record.id,...frameData(record)};
  if(record.id!==photo.id||record.sources){
   delete next.sources;
   Object.assign(next,provenanceLinks(record));
  }
  return next;
 }
 function updatePhoto(state,screen,slot,pid,record){
  const old=album(state,screen,slot);
  if(!old||!valid(record)||!old.photos.some(p=>p.pid===pid))throw Error('Image introuvable');
  return withAlbum(state,screen,slot,{...old,photos:old.photos.map(p=>p.pid===pid?replacePhoto(p,record):p)});
 }
 // An ignored photo stays in the album but the rotation skips it.
 function setSkip(state,screen,slot,pids,skip){
  const old=album(state,screen,slot);if(!old)return state;
  const set=new Set(pids);
  return withAlbum(state,screen,slot,{...old,photos:old.photos.map(p=>{if(!set.has(p.pid))return p;const {skip:_,...rest}=p;return skip?{...rest,skip:true}:rest;})});
 }
 // Removing the last photo removes the association: empty equals absent.
 function removePhotos(state,screen,slot,pids){
  const old=album(state,screen,slot);if(!old)return state;
  const gone=new Set(pids),next={...old,photos:old.photos.filter(p=>!gone.has(p.pid))};
  if(gone.has(next.fixed))delete next.fixed;
  return withAlbum(state,screen,slot,next);
 }
 function movePhoto(state,screen,slot,from,to){
  const old=album(state,screen,slot);if(!old)return state;
  const photos=[...old.photos];if(from<0||from>=photos.length||to<0||to>=photos.length)return state;
  const [p]=photos.splice(from,1);photos.splice(to,0,p);
  return withAlbum(state,screen,slot,{...old,photos});
 }
 function configure(state,screen,slot,settings){
  const old=album(state,screen,slot);if(!old)throw Error('Album absent');
  const next={...old};
  if(settings.mode!==undefined){if(!MODES.includes(settings.mode))throw Error('Mode invalide');next.mode=settings.mode;}
  if(settings.order!==undefined){if(!ORDERS.includes(settings.order))throw Error('Ordre invalide');next.order=settings.order;}
  if(settings.hours!==undefined){if(!HOURS.includes(settings.hours))throw Error('Intervalle invalide');next.hours=settings.hours;}
  if(settings.fixed!==undefined){if(!old.photos.some(p=>p.pid===settings.fixed))throw Error('Image introuvable');next.fixed=settings.fixed;}
  return withAlbum(state,screen,slot,next);
 }
 function remove(state,screen,slot){const a={...state.associations};if(a[key(LINKED,slot)])delete a[key(LINKED,slot)];else delete a[key(screen,slot)];return {...state,associations:a};}
 // Rotation state lives outside the library: {'screen|slot':{cur,idx,perm,mark}}.
 const active=a=>a.photos.filter(p=>!p.skip);
 const rotates=a=>!!a&&a.mode!=='fixed'&&active(a).length>1;
 // Rotation with every photo hidden: an error, treated as no association (fallback, PIP or personal).
 const broken=a=>!!a&&a.mode!=='fixed'&&a.photos.length>0&&!active(a).length;
 // Full order (ignored photos keep their place in a random permutation), then the rotation order.
 function fullSequence(a,r){
  const pids=a.photos.map(p=>p.pid);
  if(a.order!=='random'||!Array.isArray(r?.perm))return pids;
  const kept=r.perm.filter(p=>pids.includes(p));
  return [...kept,...pids.filter(p=>!kept.includes(p))];
 }
 function sequence(a,r){const on=new Set(active(a).map(p=>p.pid));return fullSequence(a,r).filter(p=>on.has(p));}
 function shownIndex(a,r){
  const seq=sequence(a,r),i=seq.indexOf(r?.cur);
  return {seq,i:i>=0?i:Number.isInteger(r?.idx)?((r.idx%seq.length)+seq.length)%seq.length:0};
 }
 function currentPhoto(a,r){
  if(!a?.photos.length||broken(a))return null;
  if(a.mode==='fixed')return a.photos.find(p=>p.pid===a.fixed)||active(a)[0]||a.photos[0];
  const {seq,i}=shownIndex(a,r);return a.photos.find(p=>p.pid===seq[i]);
 }
 function adventStart(year){const c=new Date(Date.UTC(year,11,25)),wd=c.getUTCDay();return Date.UTC(year,11,25-(wd===0?7:wd)-21);}
 function liturgicalYear(date){const t=Date.parse(date+'T00:00:00Z'),y=new Date(t).getUTCFullYear();return t>=adventStart(y)?y+1:y;}
 // Deadline identity: a second run for the same deadline never advances again.
 function deadline(a,slot,ctx){
  if(a.mode==='daily')return 'd:'+ctx.litDate;
  if(a.mode==='occurrence')return 'o:'+(String(slot).startsWith('day:')?ctx.litDate:liturgicalYear(ctx.litDate));
  if(a.mode==='hours')return 'h'+a.hours+':'+ctx.civilDate+'#'+Math.floor(Number(ctx.time.slice(0,2))/a.hours);
  return null;
 }
 function shuffle(list,random){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
 function rotateAlbum(a,slot,r,ctx,random=Math.random){
  if(!rotates(a))return r;
  const mark=deadline(a,slot,ctx);let next={...(r||{})};
  if(a.order==='random'&&!Array.isArray(next.perm))next.perm=shuffle(a.photos.map(p=>p.pid),random);
  const {seq,i}=shownIndex(a,next);
  if(a.order==='random')next.perm=fullSequence(a,next);
  // First use, or a new mode/interval: start here without consuming a photo.
  const family=m=>String(m||'').split(':')[0];
  const step=r?.mark&&r.mark!==mark&&family(r.mark)===family(mark)?1:0;
  if(r?.mark===mark&&r.cur===seq[i]&&next.perm===r.perm)return r;
  const k=(i+step)%seq.length;next.cur=seq[k];next.idx=k;next.mark=mark;
  return next;
 }
 // Advance only the albums effectively used now (real time only, never simulations).
 function rotate(state,rotation,slots,ctx,random=Math.random){
  const out={...(rotation||{})},done=new Set();
  for(const screen of screens){
   const f=effectiveImage(state,screen,slots);if(!f)continue;
   const k=rotationKey(state,screen,f.slot);if(done.has(k))continue;done.add(k);
   const a=album(state,screen,f.slot),next=rotateAlbum(a,f.slot,rotationOf(out,state,screen,f.slot),ctx,random);
   if(next)out[k]=next;
  }
  return out;
 }
 function nextDue(state,slots,ctx){
  let best=null;
  for(const screen of screens){
   const f=effectiveImage(state,screen,slots),a=f&&album(state,screen,f.slot);
   if(!rotates(a)||a.mode!=='hours')continue;
   const h=(Math.floor(Number(ctx.time.slice(0,2))/a.hours)+1)*a.hours;
   let due;
   if(h>=24){const d=new Date(ctx.civilDate+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);due=d.toISOString().slice(0,10)+'T00:00';}
   else due=ctx.civilDate+'T'+String(h).padStart(2,'0')+':00';
   if(!best||due<best)best=due;
  }
  return best;
 }
 function find(state,screen,slots,rotation){
  for(const slot of slots){
   const a=album(state,screen,slot);
   const p=a&&currentPhoto(a,rotationOf(rotation,state,screen,slot));
   if(p)return {slot,record:strip(p),pid:p.pid,album:a};
  }
  return null;
 }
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
 function themeColor(state,celebration){
  const color=colorFor(celebration,state);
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
 // Shared by the two previews and the explicit one-minute trial. Never save this view.
 function trialState(state){
  return {...state,ui:{...state.ui,use:{lock:true,home:true}}};
 }
 function effectiveImage(state,screen,slots,rotation){
  return enabled(state,screen)?find(state,screen,eligible(state,slots),rotation):null;
 }
 function inheritedImage(state,screen,slots,selected,rotation){
  const image=effectiveImage(state,screen,slots,rotation);
  return image&&image.slot!==selected?image:null;
 }
 // Nearest inherited source for the preview, even in error, so that it stays visible and editable.
 function fallbackSource(state,screen,slots,selected,rotation){
  if(!enabled(state,screen))return null;
  for(const slot of eligible(state,slots)){
   const a=album(state,screen,slot);
   if(slot===selected){if(a&&!broken(a))return null;continue;}
   if(!a)continue;
   if(broken(a))return {slot,album:a,broken:true,record:strip(a.photos[0])};
   return find(state,screen,[slot],rotation);
  }
  return null;
 }
 // Experimental lock caption (off by default): the day's title drawn into the lock wallpaper above the clock.
 function lockCaption(state){return state?.ui?.prefs?.lockCaption===true;}
 function setLockCaption(state,value){return {...state,ui:{...state.ui,prefs:{...state.ui?.prefs,lockCaption:!!value}}};}
 // Look of the caption: disc, pill (none, liturgical colour or neutral), pill opacity and text colour.
 function captionStyle(state){
  const s=state?.ui?.prefs?.lockCaptionStyle||{};
  return {disc:s.disc!==false,pill:['none','liturgical','neutral'].includes(s.pill)?s.pill:'none',alpha:Number.isInteger(s.alpha)&&s.alpha>=0&&s.alpha<=100?s.alpha:100,ink:['auto','white','black'].includes(s.ink)?s.ink:'auto'};
 }
 function setCaptionStyle(state,patch){
  const next={...captionStyle(state),...patch};
  if(typeof next.disc!=='boolean'||!['none','liturgical','neutral'].includes(next.pill)||!(Number.isInteger(next.alpha)&&next.alpha>=0&&next.alpha<=100)||!['auto','white','black'].includes(next.ink))throw Error('Réglage invalide');
  return {...state,ui:{...state.ui,prefs:{...state.ui?.prefs,lockCaptionStyle:next}}};
 }
 function withCaption(state,p,notice){
  const lock=p?.lock;
  if(!lockCaption(state)||!notice||!lock?.record)return p;
  const caption={title:String(notice.title).slice(0,300),letter:notice.letter||'',bg:notice.bg,fg:notice.fg,style:captionStyle(state)};
  return {...p,lock:{record:{...lock.record,caption},rule:lock.rule+'|caption:'+JSON.stringify(caption)}};
 }
 function plan(state,slots,rotation){
  const out={};
  for(const screen of screens){
   const f=effectiveImage(state,screen,slots,rotation);
   out[screen]=f?{record:f.record,rule:imageRule(f.slot,f.record)}:enabled(state,screen)&&pref(state,'missing')&&slots.length?{record:{pip:true},rule:'pip:v1'}:{record:null,rule:'personal'};
  }
  return out;
 }
 function imageRule(slot,r){
  const c=cropRect(r),color=fillColor(r),base=[slot,r.id,r.x,r.y,r.z];
  if(!isFullCrop(c)||color!=='#000000')base.push(c.left,c.top,c.right,c.bottom,color);
  return JSON.stringify(base);
 }
 function framing(record,action,W,H,w,h){
  const c=cropRect(record);
  if(![W,H,w,h].every(n=>Number.isFinite(n)&&n>0))return {...record};
  const base=Math.max(W/w,H/h),cw=(c.right-c.left)*w,ch=(c.bottom-c.top)*h;
  let z=record.z;
  if(action==='fit'||action==='fill'){
   const a=W/cw,b=H/ch;
   z=Math.min(4,Math.max(MIN_ZOOM,(action==='fit'?Math.min(a,b):Math.max(a,b))/base));
  }else if(action!=='recenter')return {...record};
  const clamp=v=>Math.max(-10,Math.min(10,v));
  return {...record,x:clamp(-(c.left+c.right-1)*w*base*z/(2*W))||0,y:clamp(-(c.top+c.bottom-1)*h*base*z/(2*H))||0,z};
 }
 const periodOrder=['CHRISTMAS_OCTAVE','EASTER_OCTAVE','HOLY_WEEK','DAYS_BEFORE_EPIPHANY','DAYS_FROM_EPIPHANY','EARLY_ORDINARY_TIME','LATE_ORDINARY_TIME','CHRISTMAS_TO_PRESENTATION_OF_THE_LORD','PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY'];
 const parents={CHRISTMAS_OCTAVE:'CHRISTMAS_TIME',DAYS_BEFORE_EPIPHANY:'CHRISTMAS_TIME',DAYS_FROM_EPIPHANY:'CHRISTMAS_TIME',EASTER_OCTAVE:'EASTER_TIME',EARLY_ORDINARY_TIME:'ORDINARY_TIME',LATE_ORDINARY_TIME:'ORDINARY_TIME',HOLY_WEEK:'LENT',CHRISTMAS_TO_PRESENTATION_OF_THE_LORD:'CHRISTMAS_TIME',PRESENTATION_OF_THE_LORD_TO_HOLY_THURSDAY:'LENT'};
 function contextKeys(state,d){
  if(d.kind==='season')return [d.key];
  if(d.kind==='period')return [d.key,...(parents[d.id]?['season:'+parents[d.id]]:[])].filter(k=>available(state,k));
  const order=x=>{const i=periodOrder.indexOf(x);return i<0?99:i;};
  return [...new Set(['day:'+d.id,...[...(d.periods||[])].sort((a,b)=>order(a)-order(b)).map(x=>'period:'+x),...(d.seasons||[]).map(x=>'season:'+x)])].filter(k=>available(state,k));
 }
 // When the temporal day (feria or Sunday) is impeded by a non-temporal celebration, its seasons
 // and periods are impeded with it: choosing them would mean celebrating the impeded day.
 function blockSeasons(entries,impeded,days){
  const feria=(impeded||[]).find(isTemporal),winner=(days||[]).find(d=>!d.blocked&&!d.optional);
  if(!feria||!winner||isTemporal(winner))return entries;
  return entries.map(e=>e.kind?{...e,blocked:{blocker:feria.blocked?.blocker||winner.name||'',season:true}}:e);
 }
 function realPlan(state,view,engine,ignoreSaved=false,rotation){
  let entries=datedEntries(view.days);const seen=new Set(entries.map(d=>d.key));
  for(const d of view.days)for(const k of contextKeys(state,d)){
   if(seen.has(k))continue;
   const [kind,id]=k.split(':');
   if((kind==='period'&&engine.periods.includes(id))||(kind==='season'&&engine.seasons.includes(id))){
    entries.push({kind,id,key:k});seen.add(k);
   }
  }
  entries=blockSeasons(entries,engine.impeded?engine.impeded(view.date):[],view.days);
  const d=ignoreSaved?contextChoice(entries,null):todayChoice(entries,state.ui,view.contextKey);
  let keys=d?fallbackSlots(d,contextKeys(state,d).map(key=>({key}))).map(e=>e.key):[];
  if(d?.kind){const source=contextKeys(state,view.days[0]),i=source.indexOf(d.key);if(i>=0)keys=source.slice(i);}
  return {plan:plan(state,keys,rotation),keys,selected:d?.key||null,phase:view.phase,date:view.date};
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
 return {provenanceLinks,screens,valid,validCrop,fullCrop,cropRect,fillColor,frameData,isFullCrop,imageRule,key,migrate,linked,link,isNew,create,unlink,rotationKey,rotationOf,linkRotation,unlinkRotation,otherCrop,put,remove,find,album,addPhotos,updatePhoto,removePhotos,movePhoto,configure,setSkip,broken,fallbackSource,blockSeasons,lockCaption,setLockCaption,withCaption,captionStyle,setCaptionStyle,currentPhoto,rotates,rotateAlbum,rotate,nextDue,liturgicalYear,defaultMode,MODES,ORDERS,HOURS,MAX_PHOTOS,newPid,orderedSlots,search,genericDate,MIN_ZOOM,enabled,usage,trialState,plan,framing,decoration,provenance,category,pref,preference,available,eligible,contextChoice,realCelebration,todayChoice,isGreatSolemnity,colorFor,themeColor,isTemporal,fallbackSlots,listScrollTarget,beginDrag,moveDrag,effectiveImage,inheritedImage,vespersTime,setVespersTime,contextKeys,realPlan,datedEntries,isCommemoration,notificationDetails};
});
