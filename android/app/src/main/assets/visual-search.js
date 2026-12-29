// Evaluated only on the chosen service's entry page after native confirmation.
// A probe (no JPEG) waits for the site's own input. No Android bridge or file path.
(function visualSearch(tineye, jpeg, attempt) {
 'use strict';
 function allowed(){
  return window===window.top && (tineye?
   (location.origin==='https://tineye.com'||location.origin==='https://www.tineye.com')&&location.pathname==='/':
   location.origin==='https://www.google.com'&&['/imghp','/imghp/'].includes(location.pathname));
 }
 if(!allowed())return 'stop';
 try{
  const input=[...document.querySelectorAll('input[type="file"]')].find(el=>
   !el.disabled && (!el.accept || /image\/|\.jpe?g|\*\/\*/i.test(el.accept)));
  if(!input){
   // The camera is sometimes rendered before Google attaches its listeners.
   // Try again only while the file control and dialog are both absent.
   if(!tineye && [0,4,10,20].includes(attempt||0)){
    const lens=document.querySelector('[aria-label*="Rechercher par image" i],[aria-label*="Recherche par image" i],[aria-label*="Search by image" i],[aria-label*="Google Lens" i]:not(input),.nDcEnd');
    if(lens&&!document.querySelector('[role="dialog"]:not([aria-hidden="true"])'))lens.click();
   }
   return 'wait';
  }
  if(!jpeg)return 'ready';
  if(!allowed()||!input.isConnected)return 'stop';
  const binary=atob(jpeg);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
  const file=new File([bytes],'recherche.jpg',{type:'image/jpeg'});
  const data=new DataTransfer();
  data.items.add(file);
  input.files=data.files;
  if(input.files.length!==1||input.files[0].size!==bytes.length)return 'manual';
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
  return 'sent';
 }catch{return 'manual';}
})
