// Evaluated only on the chosen service's entry page after the explicit send action.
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
   if(!tineye){
    // Google also keeps hidden panels in the DOM. Only a visible dialog
    // should block a retry while the camera handler is still loading.
    const visible=el=>el.getClientRects().length>0 && getComputedStyle(el).visibility!=='hidden';
    const modal=[...document.querySelectorAll('[role="dialog"]:not([aria-hidden="true"])')].some(visible);
    if(modal)return 'dialog';
    const camera='[aria-label*="Rechercher par image" i],[aria-label*="Recherche par image" i],[aria-label*="Search by image" i],[aria-label*="Search by photo" i],[aria-label*="Google Lens" i]:not(input),[title*="Rechercher par image" i],.nDcEnd';
    const lens=[...document.querySelectorAll(camera)].find(visible);
    if(lens){
     if([0,4,10,20].includes(attempt||0))lens.click();
     return 'camera';
    }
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
