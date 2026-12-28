'use strict';
// Imported images enter the same staging transaction as the file picker. An incoming
// share never navigates, commits or replaces an existing draft on its own.
let webRequest=null,shareWaiting=false;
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
 Native.browse(link,title==='Célébration inconnue'?'':title);
}
$('webPick').onclick=()=>{
 if(!picker||busy||picker.dest.personal)return;
 const request=picker;
 closePicker();startBrowser(request);
};
window.onWebCancelled=()=>{
 webRequest=null;
 if(draft)Native.fullscreen(true);
};
window.onWebError=e=>{
 window.onWebCancelled();
 webPrompt('Import interrompu',String(e));
};
function showWebQuality(size,image,crop){
 const [width,height]=size;
 const areaX=width*Math.min(crop.right-crop.left,sw/image.w);
 const areaY=height*Math.min(crop.bottom-crop.top,sh/image.h);
 const factor=Math.max(image.w/width,image.h/height);
 const note=$('webQuality');
 note.textContent=width+' × '+height+' px · zone utile '+Math.round(areaX)+' × '+Math.round(areaY)+
  (factor>1.001?' · agrandie ×'+factor.toFixed(2).replace('.',','):' · sans agrandissement');
 note.hidden=false;note.classList.toggle('low',factor>1.001);
}
window.onWebImage=async payload=>{
 const req=webRequest;webRequest=null;
 const p=JSON.parse(payload);
 if(!req||busy){Native.discardImage(p.id);if(draft)Native.fullscreen(true);return;}
 const sources=[];
 if(p.page){
  const search=/^https:\/\/(www\.)?(google\.[^/]+\/(search|imgres)|commons\.wikimedia\.org\/wiki\/Special:MediaSearch)/i.test(p.page);
  sources.push({kind:search?'search':'page',url:p.page});
 }
 if(p.image)sources.push({kind:'image',url:p.image});
 if(sources.length){
  const keep=await choose('Conserver la provenance ?',sources.map(s=>s.url).join('\n')+
   '\nCes adresses seront incluses dans les sauvegardes. Une adresse peut contenir des paramètres personnels.',
   [['keep','Cadrer avec les liens'],['omit','Cadrer sans liens']]);
  if(!keep){Native.discardImage(p.id);if(draft)Native.fullscreen(true);return;}
  if(keep==='omit')sources.length=0;
 }
 openEditor(req.dest,{id:p.id,x:0,y:0,z:1,sources,sourceSize:[p.width,p.height]});
};

function destinationNote(){
 const key=$('webSlot').value;
 const both=M.linked(state,key)||M.isNew(state,key);
 $('webLinked').textContent=!key?'Aucun résultat.':both?'Album commun aux deux écrans. Les cadrages restent indépendants.':'Ajout à l’écran sélectionné.';
 $('webButtons').firstElementChild.disabled=!key;
}
function listDestinations(){
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const q=norm($('webFilter').value);
 const options=new Map();
 if(slotKey())options.set(slotKey(),slotName(slotKey()));
 for(const item of all)if(M.available(state,item.key))options.set(item.key,slotName(item.key));
 $('webSlot').replaceChildren(...[...options].filter(([key,name])=>norm(name+' '+key).includes(q))
   .map(([key,name])=>new Option(name,key)));
 destinationNote();
}
$('webFilter').oninput=listDestinations;
$('webSlot').onchange=destinationNote;
window.showSharedImport=()=>{
 const link=Native.shareInfo();
 if(!link)return;
 if(!ready||busy||menu||draft||pending||picker||webRequest||webDialog.open||choiceEnd||
     document.querySelector('[aria-modal="true"]:not([hidden]):not(dialog)')){
  if(!shareWaiting){shareWaiting=true;setTimeout(()=>{shareWaiting=false;window.showSharedImport();},600);}
  return;
 }
 const stream=link==='image';
 $('webFilter').value='';
 webDialog.onclose=()=>{webDialog.onclose=null;Native.dismissShare();};
 webPrompt(stream?'Image partagée':'Lien partagé',stream?'Choisissez la destination. L’image sera lue sur ce téléphone.':link,
  [[stream?'Voir et cadrer':'Ouvrir ce lien',()=>{
   const request={dest:{slot:$('webSlot').value,screen:$('webScreen').value}};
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
 const labels={page:'Page de l’œuvre',image:'Fichier image',search:'Résultats de recherche'};
 for(const {url,kind} of links){
  actions.push([labels[kind]+' · '+new URL(url).hostname,()=>Native.sourceLink(url,false)]);
  actions.push(['Copier le lien · '+labels[kind],()=>Native.sourceLink(url,true)]);
 }
 const url=links.find(l=>l.kind==='image')?.url;
 for(const [name,site] of [['Retrouver en plus grand · TinEye','https://tineye.com/'],['Images similaires · Google Lens','https://lens.google.com/']]){
  actions.push([name,()=>{
   if(!confirm(url?'Copier l’URL du fichier et ouvrir '+site+' ? Collez le lien pour lancer la recherche.':'Ouvrir '+site+' ? Aucune photo locale ne sera transmise automatiquement.'))return;
   if(url)Native.sourceLink(url,true);
   Native.sourceLink(site,false);
  }]);
 }
 actions.push(['Partager une copie avec une appli de recherche…',()=>{
  if(confirm('Préparer une copie JPEG de cette photo (1 600 px maximum, sans métadonnées) ? L’application que vous choisirez pourra la transmettre à son service.'))Native.searchCopy(p.id);
 }]);
 if(links.length)actions.push(['Retirer les liens de cette photo',()=>{
  if(!confirm('Oublier les sources de cette entrée ?'))return;
  albumCommit(M.updatePhoto(state,menu.screen,menu.slot,p.pid,{...p,sources:[]}),'Liens retirés.');
 }]);
 webPrompt('Source de la photo',links.length?links.map(s=>s.url).join('\n'):'Aucun lien enregistré. Recherche manuelle dans le navigateur.',actions);
};
Native.shareReady();
