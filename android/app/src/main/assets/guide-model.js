'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GuideModel=api;})(globalThis,()=>{
 const MAX=80,clamp=x=>Math.max(0,Math.min(1,x)),finite=Number.isFinite;
 function rect(a,b){
  if(!a||!b||![a.x,a.y,b.x,b.y].every(finite))return null;
  const x=clamp(Math.min(a.x,b.x)),y=clamp(Math.min(a.y,b.y));
  const w=clamp(Math.max(a.x,b.x))-x,h=clamp(Math.max(a.y,b.y))-y;
  return w>=.008-1e-10&&h>=.008-1e-10?{x,y,w,h}:null;
 }
 // Keep the OS coordinates. Only container selection and notification grouping change the set.
 function oneUiRegions(data,screen){
  if(!data)return {regions:[],hasNotifications:false};
  const {width:w,height:h,boxes}=data;
  if(!['home','lock'].includes(screen)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<w||!Array.isArray(boxes))return {regions:[],hasNotifications:false};
  const nodes=[],alerts=[];
  for(const entry of boxes){
   if(!Array.isArray(entry))continue;
   const [l,t,r,b,notification,clickable]=entry;
   if(![l,t,r,b].every(Number.isFinite)||l<0||t<0||r>w||b>h||r<=l||b<=t)continue;
   const region=rect({x:l/w,y:t/h},{x:r/w,y:b/h});
   if(!region||region.h>.55||region.w*region.h>.42)continue;
   const cell={l,t,r,b,region,clickable};
   if(screen==='lock'&&notification)alerts.push(cell);
   else nodes.push(cell);
  }
  const contains=(a,b)=>a.l<=b.l&&a.t<=b.t&&a.r>=b.r&&a.b>=b.b;
  const area=a=>(a.r-a.l)*(a.b-a.t);
  const out=[];
  let hasNotifications=false;
  if(alerts.length){
   // Prefer the stack itself. If only rows are available, take their union.
   const band={l:Math.min(...alerts.map(a=>a.l)),t:Math.min(...alerts.map(a=>a.t)),
    r:Math.max(...alerts.map(a=>a.r)),b:Math.max(...alerts.map(a=>a.b))};
   if(band.b-band.t<=h*.55){
    out.push(rect({x:band.l/w,y:band.t/h},{x:band.r/w,y:band.b/h}));
    hasNotifications=true;
    for(let i=nodes.length-1;i>=0;i--)if(contains(band,nodes[i])||contains(nodes[i],band))nodes.splice(i,1);
   }
  }
  // Prefer one clickable cell to its subviews. Otherwise retain leaf geometry.
  nodes.sort((a,b)=>Number(!!b.clickable)-Number(!!a.clickable)||(a.clickable?area(b)-area(a):area(a)-area(b)));
  const kept=[];
  for(const n of nodes){
   if(kept.some(k=>contains(k,n)||contains(n,k)))continue;
   kept.push(n);
   out.push(n.region);
  }
  return {regions:out,hasNotifications};
 }
 // One UI can expose the whole launcher cell, a compact shortcut or a dock
 // icon without its label. Compare centres in pixels rather than assuming
 // three contiguous equal-width cells and a single pitch for the entire page.
 function iconGrid(regions,width,height){
  const cells=regions.map(({x,y,w,h},i)=>({
   i,cx:(x+w/2)*width,cy:(y+h/2)*height,w:w*width,h:h*height
  })).filter(c=>c.w>=.065*width&&c.w<=.30*width&&c.h>=.065*width&&c.h<=.39*width&&
   c.w/c.h>=.44&&c.w/c.h<=1.55);
  // Gaps in a short row are justified by the same column centres elsewhere.
  const aligned=c=>cells.some(k=>Math.abs(k.cy-c.cy)>.7*c.h&&
   Math.abs(c.cx-k.cx)<=.16*c.w&&Math.min(k.w,c.w)>=.76*Math.max(k.w,c.w));
  const hits=[];
  for(const a of cells){
   const row=cells.filter(b=>Math.abs(a.cy-b.cy)<=.16*Math.max(a.h,b.h)&&
    Math.min(a.w,b.w)>=.72*Math.max(a.w,b.w)&&Math.min(a.h,b.h)>=.72*Math.max(a.h,b.h));
   const peer=row.some(b=>{
    const distance=Math.abs(a.cx-b.cx),mean=(a.w+b.w)/2;
    if(distance<.88*mean)return false;
    // The favourites row has its own pitch. It can leave wide gaps near the edges.
    if(row.length>=3)return true;
    if(distance<=1.60*mean)return true;
    // A sparse row can have vacant cells. Confirm its columns in another row.
    return aligned(a)&&aligned(b);
   });
   if(peer)hits.push(a.i);
  }
  return hits;
 }
 function insetIcons(current,original,indexes,percent,width,height){
  const adjusted=current.slice();
  for(const i of indexes){
   const r=original[i];
   const pixels=Math.min(r.w*width,r.h*height)*Math.max(0,Math.min(30,percent))/100;
   const dx=pixels/width,dy=pixels/height;
   adjusted[i]={x:r.x+dx,y:r.y+dy,w:r.w-2*dx,h:r.h-2*dy};
  }
  return adjusted;
 }
 function profile(raw){
  const regions=Array.isArray(raw?.regions)?raw.regions.slice(0,MAX).flatMap(r=>{
   if(!r||![r.x,r.y,r.w,r.h].every(finite)||r.w<=0||r.h<=0)return [];
   const q=rect({x:r.x,y:r.y},{x:r.x+r.w,y:r.y+r.h});return q?[q]:[];
  }):[];
  return {visible:raw?.visible!==false,regions};
 }
 function normalize(raw){return {home:profile(raw?.home),lock:profile(raw?.lock)};}
 function point(box,w,h,x,y){
  if(!box||![box.width,box.height,w,h,x,y,box.left,box.top].every(finite)||Math.min(box.width,box.height,w,h)<=0)return null;
  const scale=Math.min(box.width/w,box.height/h),dw=w*scale,dh=h*scale;
  return {x:(x-box.left-(box.width-dw)/2)/dw,y:(y-box.top-(box.height-dh)/2)/dh};
 }
 function inside(p){return !!p&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;}
 function compatible(w,h,sw,sh){return [w,h,sw,sh].every(v=>finite(v)&&v>0)&&Math.abs((w/h)/(sw/sh)-1)<=.03;}
 function draw(ctx,w,h,regions,zoom=1){
  const inv=1/Math.max(1,zoom);
  ctx.save();
  ctx.lineWidth=Math.max(2,w/190)*inv;ctx.setLineDash([w/85*inv,w/125*inv]);
  for(const r of regions){
   const x=r.x*w,y=r.y*h,rw=r.w*w,rh=r.h*h;
   ctx.fillStyle='rgba(30,30,30,.25)';ctx.fillRect(x,y,rw,rh);
   ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=Math.max(3,w/115)*inv;ctx.strokeRect(x,y,rw,rh);
   ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1.5,w/240)*inv;ctx.strokeRect(x,y,rw,rh);
  }
  ctx.restore();
 }
 // Geometry history excludes visibility; one entry per completed edit.
 const copy=rs=>rs.map(r=>({...r}));
 function history(regions=[]){return {past:[],current:copy(regions),ids:regions.map((_,i)=>i+1),serial:regions.length,future:[]};}
 const snapshot=h=>({regions:copy(h.current),ids:[...h.ids],ref:h.ref});
 function change(h,regions,ids){
  const next=profile({regions}).regions;
  if(next.length===h.current.length&&next.every((r,i)=>['x','y','w','h'].every(k=>Math.abs(r[k]-h.current[i][k])<1e-9))&&(!ids||ids.every((id,i)=>id===h.ids[i])))return h;
  let serial=h.serial;
  const nextIds=next.map((_,i)=>(ids?ids[i]:h.ids[i])??++serial);
  return {past:[...h.past.slice(-49),snapshot(h)],current:copy(next),ids:nextIds,serial,ref:h.ref,future:[]};
 }
 // Version of the background capture: a step of its own, without touching the rectangles.
 function changeReference(h,ref){return {...h,past:[...h.past.slice(-49),snapshot(h)],ref,future:[]};}
 function undo(h){if(!h.past.length)return h;const s=h.past.at(-1);return {...h,past:h.past.slice(0,-1),current:copy(s.regions),ids:[...s.ids],ref:s.ref,future:[snapshot(h),...h.future]};}
 function redo(h){if(!h.future.length)return h;const s=h.future[0];return {...h,past:[...h.past,snapshot(h)],current:copy(s.regions),ids:[...s.ids],ref:s.ref,future:h.future.slice(1)};}
 // Translation in CSS pixels, zoom relative to the fitted portrait.
 function viewport(box,w,h,v){
  const z=Math.max(1,Math.min(8,v.z)),fit=Math.min(box.width/w,box.height/h);
  const mx=Math.max(0,(w*fit*z-box.width)/2),my=Math.max(0,(h*fit*z-box.height)/2);
  return {z,x:Math.max(-mx,Math.min(mx,v.x)),y:Math.max(-my,Math.min(my,v.y))};
 }
 function zoomView(box,w,h,v,z,from,to=from){
  z=Math.max(1,Math.min(8,z));const k=z/v.z;
  const cx=box.left+box.width/2,cy=box.top+box.height/2;
  return viewport(box,w,h,{z,x:to.x-cx-(from.x-cx-v.x)*k,y:to.y-cy-(from.y-cy-v.y)*k});
 }
 function move(r,dx,dy){return {...r,x:Math.max(0,Math.min(1-r.w,r.x+dx)),y:Math.max(0,Math.min(1-r.h,r.y+dy))};}
 function resize(r,corner,p){
  const left=corner.includes('w'),top=corner.includes('n'),min=.008;
  const x=left?Math.max(0,Math.min(r.x+r.w-min,p.x)):r.x;
  const y=top?Math.max(0,Math.min(r.y+r.h-min,p.y)):r.y;
  const right=left?r.x+r.w:Math.min(1,Math.max(r.x+min,p.x));
  const bottom=top?r.y+r.h:Math.min(1,Math.max(r.y+min,p.y));
  return {x,y,w:right-x,h:bottom-y};
 }
 function corners(r){return [['nw',r.x,r.y],['ne',r.x+r.w,r.y],['sw',r.x,r.y+r.h],['se',r.x+r.w,r.y+r.h]];}
 function hit(regions,p,selected,tx,ty,forceNew=false){
  if(forceNew)return {kind:'new'};
  const s=regions[selected];
  if(s)for(const [corner,x,y] of corners(s))if(Math.abs(p.x-x)<=Math.min(tx,s.w*.30)&&Math.abs(p.y-y)<=Math.min(ty,s.h*.30))return {kind:'resize',index:selected,corner};
  // Give the selected region priority, then the topmost region at the point.
  const indexes=[selected,...regions.map((_,i)=>i).reverse().filter(i=>i!==selected)];
  for(const i of indexes){const r=regions[i];if(r&&p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)return {kind:'move',index:i};}
  return {kind:'new'};
 }
 function preview(regions,drag){
  if(!drag)return copy(regions);
  const a=copy(regions),p=drag.end;
  if(drag.kind==='new'){const q=rect(drag.start,p);if(q&&a.length<MAX)a.push(q);}
  else if(drag.kind==='move')a[drag.index]=move(drag.original,p.x-drag.start.x,p.y-drag.start.y);
  else if(drag.kind==='resize'){const [,x,y]=corners(drag.original).find(c=>c[0]===drag.corner);a[drag.index]=resize(drag.original,drag.corner,{x:x+p.x-drag.start.x,y:y+p.y-drag.start.y});}
  return a;
 }
 // A 3 x 11 grid restricted to its perimeter; slot indexes are stable across screen sizes.
 const tools=['guideImport','guideUndo','guideRedo','guideDelete','guideClear','guideCancel','guideSave','guideSuggest'];
 const defaults={guideImport:0,guideUndo:1,guideRedo:2,guideDelete:24,guideClear:26,guideCancel:30,guideSave:32,guideSuggest:3};
 const slots=Array.from({length:33},(_,i)=>i).filter(i=>i<3||i>=30||i%3!==1);
 function toolLayout(raw){
  const used=new Set(),out={};
  for(const id of tools){const n=raw?.[id];if(slots.includes(n)&&!used.has(n)){out[id]=n;used.add(n);}}
  for(const id of tools)if(out[id]===undefined){const n=used.has(defaults[id])?slots.find(v=>!used.has(v)):defaults[id];out[id]=n;used.add(n);}
  return out;
 }
 function grid(box,bottomInset=24){
  const width=Math.min(110,Math.max(1,(box.width-32)/3)),height=44;
  const left=8+width/2,right=box.width-left,top=22+height/2,bottom=box.height-Math.max(22,bottomInset+4)-height/2;
  return {width,height,points:slots.map(i=>({i,x:left+(right-left)*(i%3)/2,y:top+(bottom-top)*Math.floor(i/3)/10}))};
 }
 function snapTool(layout,id,slot){
  if(!tools.includes(id)||!slots.includes(slot))return layout;
  if(layout[id]===slot||tools.some(k=>k!==id&&layout[k]===slot))return layout;
  return {...layout,[id]:slot};
 }
 function nearestSlot(points,x,y){return points.reduce((best,p)=>!best||Math.hypot(p.x-x,p.y-y)<Math.hypot(best.x-x,best.y-y)?p:best,null)?.i;}
 const RETURN_MS=100;
 function returnProgress(elapsed){const t=Math.max(0,Math.min(1,elapsed/RETURN_MS));return 1-(1-t)**3;}
 function interpolate(from,to,t,keys=['x','y','z']){const out={...to};for(const k of keys)out[k]=from[k]+(to[k]-from[k])*t;return out;}
 return {MAX,rect,oneUiRegions,iconGrid,insetIcons,profile,normalize,point,inside,compatible,draw,history,change,changeReference,undo,redo,move,resize,corners,hit,preview,viewport,zoomView,tools,toolLayout,grid,snapTool,nearestSlot,RETURN_MS,returnProgress,interpolate};
});
