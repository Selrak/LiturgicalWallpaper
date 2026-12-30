'use strict';
// Imported images enter the same staging transaction as the file picker. An incoming
// share never navigates, commits or replaces an existing draft on its own.
let webRequest=null,webImage=null,shareWaiting=false;
window.webImportPending=()=>!!webRequest;
const webDialog=$('webDialog');
function webPrompt(title,hint,actions=[],destination=false){
 $('webTitle').textContent=title;
 $('webHint').textContent=hint;
 $('webDestination').hidden=!destination;
 $('webButtons').replaceChildren(...actions.map(([label,run])=>{
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=()=>{webDialog.close();run();};
  return button;
 }));
 if(!webDialog.open)webDialog.showModal();
}
$('webClose').onclick=()=>webDialog.close();
function startBrowser(request,link=''){
 if(busy||webRequest)return;
 webRequest=request;
 if(draft)Native.fullscreen(false);
 const title=request.dest.slot?slotName(request.dest.slot):'';
 if(request.lookup){Native.browsePhoto(request.lookup.id,request.lookup.tineye,title);return;}
 Native.browse(link,title==='Célébration inconnue'?'':title);
}
$('webPick').onclick=()=>{
 if(!picker||busy||picker.dest.personal)return;
 const request=picker;
 closePicker();startBrowser(request);
};
window.onWebCancelled=()=>{
 if(webImage)Native.discardImage(webImage.id);
 webImage=null;webRequest=null;
 if(draft)Native.fullscreen(true);
};
window.onWebError=e=>{
 window.onWebCancelled();
 webPrompt('Import interrompu',String(e));
};
window.onWebImage=payload=>{
 const p=JSON.parse(payload);
 if(!webRequest||webImage){
  Native.discardImage(p.id);
  if(!webRequest)window.onWebError('Destination perdue. Rouvrez l’import depuis la célébration.');
  return;
 }
 webImage=p;
 window.resumeWebImage();
};
// Android can return the result before or after onResume applies the real-day plan.
// Retain the staged file and its original destination until that operation finishes.
window.resumeWebImage=async()=>{
 if(!webImage||busy)return;
 if($('choice').open){
  $('choice').addEventListener('close',window.resumeWebImage,{once:true});return;
 }
 const req=webRequest,p=webImage;
 webImage=null;webRequest=null;
 const sources=[];
 if(p.page){
  const search=/^https:\/\/(www\.)?(google\.[^/]+\/(search|imgres)|commons\.wikimedia\.org\/wiki\/Special:MediaSearch)/i.test(p.page);
  sources.push({kind:search?'search':'page',url:p.page});
 }
 if(p.image)sources.push({kind:'image',url:p.image});
 if(req.keepSource===false||p.keep===false)sources.length=0;
 if(req.dest.shared&&draft){
  const owner=draft;
  const accepted=await askAction('Cadrer l’image partagée ?','Le cadrage actuel et les repères non enregistrés seront perdus.','Abandonner et ouvrir le partage','Garder le cadrage actuel');
  if(!accepted||draft!==owner){
   Native.discardImage(p.id);Native.fullscreen(true);return;
  }
  closeEditor();
 }
 openEditor(req.dest,{id:p.id,x:0,y:0,z:1,sources});
};

function destinationNote(){
 const key=$('webSlot').value;
 const fresh=!!key&&M.isNew(state,key),screen=$('webScreen');
 const previous=screen.value;
 if(fresh&&!$('webBoth')){
  const both=new Option('Les deux','both');
  both.id='webBoth';screen.add(both);
 }else if(!fresh&&$('webBoth'))$('webBoth').remove();
 if(previous==='both'&&!fresh)screen.value=draft?.dest.screen||menu?.screen||'lock';
 if(fresh&&previous!=='both'&&!screen.dataset.chosen)screen.value='both';
 $('webLinked').textContent=!key?'Aucun résultat.':screen.value==='both'?
  'Album commun. Vous pourrez cadrer chaque écran avant de valider.':
  M.linked(state,key)?'Album commun aux deux écrans. Les cadrages restent indépendants.':'Ajout à l’écran sélectionné.';
 $('webButtons').firstElementChild.disabled=!key;
}
function listDestinations(){
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const q=norm($('webFilter').value);
 const options=new Map();
 if(draft?.dest.slot)options.set(draft.dest.slot,slotName(draft.dest.slot));
 if(menu)options.set(menu.slot,slotName(menu.slot));
 if(slotKey())options.set(slotKey(),slotName(slotKey()));
 for(const item of all)if(M.available(state,item.key))options.set(item.key,slotName(item.key));
 $('webSlot').replaceChildren(...[...options].filter(([key,name])=>norm(name+' '+key).includes(q))
   .map(([key,name])=>new Option(name,key)));
 destinationNote();
}
$('webFilter').oninput=listDestinations;
$('webSlot').onchange=destinationNote;
$('webScreen').onchange=()=>{
 $('webScreen').dataset.chosen='yes';
 destinationNote();
};
window.showSharedImport=()=>{
 const link=Native.shareInfo();
 if(!link)return;
 // Native HTML dialog sits above every app screen. Only a transaction which
 // could race the staged file or replace the library can defer the request.
 if(!ready||busy||pending||webRequest||storageBusy){
  if(!shareWaiting){shareWaiting=true;setTimeout(()=>{shareWaiting=false;window.showSharedImport();},600);}
  return;
 }
 const stream=link==='image';
 if(webDialog.open&&webDialog.onclose)return;
 $('webFilter').value='';
 delete $('webScreen').dataset.chosen;
 $('webScreen').value=draft?.dest.screen||menu?.screen||'lock';
 $('webKeep').checked=true;
 $('webProvenance').hidden=stream&&!Native.shareLink();
 webDialog.onclose=()=>{webDialog.onclose=null;Native.dismissShare();};
 webPrompt(stream?'Image partagée':'Lien partagé',stream?'Choisissez la destination. L’image sera lue sur ce téléphone.':link,
  [[stream?'Voir et cadrer':'Ouvrir ce lien',()=>{
   const screen=$('webScreen').value;
   const dest={slot:$('webSlot').value,screen:screen==='both'?'lock':screen,shared:true,both:screen==='both'};
   const request={dest,keepSource:$('webKeep').checked};
   webDialog.onclose=null;
   if(stream){webRequest=request;Native.acceptShare();}
   else{Native.dismissShare();startBrowser(request,link);}
  }]],true);
 listDestinations();
};

$('webOrigin').onclick=()=>{
 if(!menu||albumSelection.size!==1||busy)return;
 const p=M.album(state,menu.screen,menu.slot)?.photos.find(photo=>albumSelection.has(photo.pid));
 if(!p)return;
 const links=M.provenanceLinks(p).sources||[];
 const actions=[];
 const dest={slot:menu.slot,screen:menu.screen};
 for(const [name,tineye] of [['Envoyer l’image à Google Lens',false],['Envoyer l’image à TinEye',true]]){
  actions.push([name,()=>startBrowser({dest,lookup:{id:p.id,tineye}})]);
 }
 const labels={page:'Page de l’œuvre',image:'Fichier image',search:'Résultats de recherche'};
 for(const {url,kind} of links){
  actions.push([labels[kind]+' · '+new URL(url).hostname,()=>Native.sourceLink(url,false)]);
  actions.push(['Copier le lien · '+labels[kind],()=>Native.sourceLink(url,true)]);
 }
 const url=links.find(l=>l.kind==='image')?.url;
 if(url){
  for(const [name,tineye] of [['TinEye · par adresse',true],['Google Lens · par adresse',false]]){
   actions.push([name,async()=>{
    const service=tineye?'TinEye':'Google Lens';
    if(await askAction('Envoyer le lien à '+service+' ?','Pour rechercher cette image, '+service+' recevra son adresse.\n\n'+url,'Envoyer le lien'))
     startBrowser({dest},(tineye?'https://tineye.com/search?url=':'https://lens.google.com/uploadbyurl?url=')+encodeURIComponent(url));
   }]);
  }
 }
 for(const lens of Native.hasLens()?[true,false]:[false]){
  const label=lens?'Google Lens · application externe':'Envoyer une copie à une autre application…';
  actions.push([label,async()=>{
   const to=lens?'Google Lens':'l’application choisie';
   if(await askAction('Envoyer une copie de l’image ?','Une copie sera transmise à '+to+' pour la recherche.','Envoyer la copie'))Native.searchCopy(p.id,lens);
  }]);
 }
 if(links.length)actions.push(['Retirer les liens de cette image',async()=>{
  const owner=menu;
  const accepted=await askAction('Retirer les liens de cette image ?','Les liens enregistrés pour cette image dans cet album seront effacés. L’image et son cadrage seront conservés.','Retirer les liens');
  if(!accepted||menu!==owner)return;
  albumCommit(M.updatePhoto(state,menu.screen,menu.slot,p.pid,{...p,sources:[]}),'Liens retirés.');
 }]);
 webPrompt('Source de l’image',links.map(s=>s.url).join('\n')+(url?'':'\nRecherche par fichier depuis la copie de l’album.'),actions);
};
Native.shareReady();
