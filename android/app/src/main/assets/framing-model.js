'use strict';
// All distances are in the same canvas coordinate system. This module has no DOM/native dependency.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FramingModel=api;})(globalThis,()=>{
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n)),EPS=1e-8;
 const full=()=>({left:0,top:0,right:1,bottom:1}),crop=r=>r.crop||full();
 const edges=['left','top','right','bottom'];
 const bounds=(l,t,r,b)=>({left:l,top:t,right:r,bottom:b,w:r-l,h:b-t});
 const thresholds=(W,H)=>({enter:.02*Math.min(W,H),exit:.04*Math.min(W,H)});
 const imageRect=(r,W,H,w,h)=>{
  const s=Math.max(W/w,H/h)*r.z,cx=W*(.5+r.x),cy=H*(.5+r.y);
  return bounds(cx-w*s/2,cy-h*s/2,cx+w*s/2,cy+h*s/2);
 };
 const cropRect=(c,i)=>bounds(i.left+c.left*i.w,i.top+c.top*i.h,i.left+c.right*i.w,i.top+c.bottom*i.h);
 const viewRect=(view,W,H,w,h)=>{
  const s=Math.min(W/w,H/h)*view.z,cx=W*(.5+view.x),cy=H*(.5+view.y);
  return bounds(cx-w*s/2,cy-h*s/2,cx+w*s/2,cy+h*s/2);
 };
 function outputFrame(image,normal,W,H){
  return bounds(image.left-normal.left/normal.w*image.w,image.top-normal.top/normal.h*image.h,
   image.left+(W-normal.left)/normal.w*image.w,image.top+(H-normal.top)/normal.h*image.h);
 }
 function handles(r,W,H){
  const out=[],inside=(x,y)=>x>=0&&x<=W&&y>=0&&y<=H;
  for(const [name,x,y] of [['left-top',r.left,r.top],['right-top',r.right,r.top],['right-bottom',r.right,r.bottom],['left-bottom',r.left,r.bottom]])if(inside(x,y))out.push({name,x,y,corner:true});
  for(const name of edges){
   if(name==='left'||name==='right'){
    const x=r[name],a=Math.max(0,r.top),b=Math.min(H,r.bottom);
    if(x>=0&&x<=W&&b>a)out.push({name,x,y:(a+b)/2,corner:false});
   }else{
    const y=r[name],a=Math.max(0,r.left),b=Math.min(W,r.right);
    if(y>=0&&y<=H&&b>a)out.push({name,x:(a+b)/2,y,corner:false});
   }
  }
  return out;
 }
 function hit(r,W,H,x,y,radius){
  // Closest visible handle wins; corner priority only on an exact tie.
  return handles(r,W,H).map(h=>({...h,d:Math.hypot(h.x-x,h.y-y)})).filter(h=>h.d<=radius)
   .sort((a,b)=>a.d-b.d||Number(b.corner)-Number(a.corner)||a.name.localeCompare(b.name))[0]||null;
 }
 const axisOf=e=>e==='left'||e==='right'?'x':'y';
 const span=(i,a)=>a==='x'?i.w:i.h;
 const side=(a,first)=>a==='x'?(first?'left':'right'):(first?'top':'bottom');
 // Minimum remains strictly positive, but an existing smaller crop can always be edited/expanded.
 function limits(c,i){return {x:Math.min(c.right-c.left,Math.max(1e-6,Math.min(.02,12/i.w))),y:Math.min(c.bottom-c.top,Math.max(1e-6,Math.min(.02,12/i.h)))};}
 function resize(c,name,dx,dy,i,min=limits(c,i)){
  const q={...c};
  if(name==='move'){
   const x=clamp(dx/i.w,-c.left,1-c.right),y=clamp(dy/i.h,-c.top,1-c.bottom);
   return {left:c.left+x,right:c.right+x,top:c.top+y,bottom:c.bottom+y};
  }
  const moving=name.split('-');
  if(moving.includes('left'))q.left=clamp(c.left+dx/i.w,0,c.right-min.x);
  if(moving.includes('right'))q.right=clamp(c.right+dx/i.w,c.left+min.x,1);
  if(moving.includes('top'))q.top=clamp(c.top+dy/i.h,0,c.bottom-min.y);
  if(moving.includes('bottom'))q.bottom=clamp(c.bottom+dy/i.h,c.top+min.y,1);
  return q;
 }
 const valid=c=>c.left>=0&&c.top>=0&&c.right<=1&&c.bottom<=1&&c.left<c.right&&c.top<c.bottom;
 const ratioMatches=(c,w,h,W,H)=>Math.abs((c.right-c.left)*w*H-(c.bottom-c.top)*h*W)<=EPS*Math.max(w*H,h*W);
 function candidatePick(list,held,t){
  const eligible=list.filter(c=>Math.abs(c.delta)<=(c.key===held?t.exit:t.enter)+EPS);
  return eligible.sort((a,b)=>Number(b.key===held)-Number(a.key===held)||a.priority-b.priority||Math.abs(a.delta)-Math.abs(b.delta)||a.key.localeCompare(b.key))[0];
 }
 function overlap(e,c){
  const lo=e.axis==='x'?c.top:c.left,hi=e.axis==='x'?c.bottom:c.right;
  return Math.max(0,Math.min(e.end,hi)-Math.max(e.start,lo))/(hi-lo);
 }
 // Aspect correction is achieved by adjusting one moving side, never by stretching the image.
 function ratioOptions(c,name,i,W,H,min){
  if(name==='move')return [];
  const desired=W/H*i.h/i.w,options=[];
  for(const e of name.split('-')){
   const q={...c},a=axisOf(e),length=a==='x'?(c.bottom-c.top)*desired:(c.right-c.left)/desired;
   if(e==='left')q.left=c.right-length;if(e==='right')q.right=c.left+length;
   if(e==='top')q.top=c.bottom-length;if(e==='bottom')q.bottom=c.top+length;
   if(valid(q)&&q.right-q.left>=min.x-EPS&&q.bottom-q.top>=min.y-EPS)
    options.push({key:'ratio:'+e,priority:0,delta:(q[e]-c[e])*span(i,a),q});
  }
  return options;
 }
 // Crop snapping: raw remains clamped but UNsnapped; hysteresis does not accumulate from the visible crop.
 function snapCrop(raw,name,i,W,H,lines=[],held={},enabled=true,min=limits(raw,i)){
  if(!enabled)return {crop:raw,held:{},guides:[]};
  const t=thresholds(W,H),q={...raw};let next={},guides=[];
  const ratio=candidatePick(ratioOptions(raw,name,i,W,H,min),held.ratio,t);
  if(ratio){Object.assign(q,ratio.q);next.ratio=ratio.key;}
  for(const a of ['x','y']){
   const moving=name==='move'?[side(a,true),side(a,false)]:name.split('-').filter(e=>axisOf(e)===a);
   const options=[];
   for(const e of moving)for(const edge of lines){
    if(edge.axis!==a||overlap(edge,q)<.15)continue;
    const delta=(edge.pos-q[e])*span(i,a);
    const changed=resize(q,name,a==='x'?delta:0,a==='y'?delta:0,i,min);
    if(Math.abs(changed[e]-edge.pos)>EPS||!valid(changed))continue;
    if(ratio&&!ratioMatches(changed,i.w,i.h,W,H))continue;
    options.push({key:e+':'+edge.pos,priority:1,delta,q:changed,edge});
   }
   const best=candidatePick(options,held[a],t);
   if(best){Object.assign(q,best.q);next[a]=best.key;guides.push({axis:a,pos:i[side(a,true)]+best.edge.pos*span(i,a),start:i[side(a==='x'?'y':'x',true)]+best.edge.start*span(i,a==='x'?'y':'x'),end:i[side(a==='x'?'y':'x',true)]+best.edge.end*span(i,a==='x'?'y':'x'),kind:'content'});}
  }
  return {crop:q,held:next,guides};
 }
 function panZoom(r,previous,g,W,H,minZ=.000001,maxZ=4){
  const ratio=g.n===2&&previous.d>1?clamp(r.z*g.d/previous.d,minZ,maxZ)/r.z:1;
  const px=previous.x/W-.5,py=previous.y/H-.5;
  return {...r,x:clamp(px+(r.x-px)*ratio+(g.x-previous.x)/W,-10,10),
   y:clamp(py+(r.y-py)*ratio+(g.y-previous.y)/H,-10,10),z:clamp(r.z*ratio,minZ,maxZ)};
 }
 function axisLock(start,g,W,H,held,enabled){
  if(!enabled||held==='free')return 'free';
  const dx=Math.abs(g.x-start.x),dy=Math.abs(g.y-start.y),t=thresholds(W,H);
  if(held==='x'||held==='y')return (held==='x'?dy:dx)>t.exit?'free':held;
  if(Math.hypot(dx,dy)<t.enter*.6)return null;
  if(dy<=dx*.23)return 'x';if(dx<=dy*.23)return 'y';return 'free';
 }
 function placementOptions(r,W,H,w,h,lines,a){
  const i=imageRect(r,W,H,w,h),c=crop(r),b=cropRect(c,i),size=a==='x'?W:H,lo=side(a,true),hi=side(a,false);
  const out=[{key:lo,delta:-b[lo],target:0,kind:'border',priority:0},{key:hi,delta:size-b[hi],target:size,kind:'border',priority:0},
   {key:'center',delta:size/2-(b[lo]+b[hi])/2,target:size/2,kind:'center',priority:0}];
  const other=a==='x'?'y':'x',ol=side(other,true),oh=side(other,false),otherSize=a==='x'?H:W;
  for(const e of lines){
   if(e.axis!==a||e.pos<c[lo]||e.pos>c[hi]||overlap(e,c)<.15)continue;
   const start=Math.max(0,b[ol],i[ol]+e.start*span(i,other)),end=Math.min(otherSize,b[oh],i[ol]+e.end*span(i,other));
   if(end-start<.08*Math.min(W,H))continue;
   const pos=i[lo]+e.pos*span(i,a);
   for(const target of [0,size])out.push({key:'edge:'+e.pos+':'+target,delta:target-pos,target,priority:1,kind:'border',content:true,start,end});
  }
  return out;
 }
 // A pinch may snap to the exact uniform scale of two opposite crop borders.
 function snapPlacement(raw,W,H,w,h,lines=[],held={},enabled=true,pinch=false,anchor={x:W/2,y:H/2},axis=null){
  if(!enabled)return {record:raw,held:{},guides:[]};
  const t=thresholds(W,H),c=crop(raw),r={...raw},i=imageRect(raw,W,H,w,h),b=cropRect(c,i);
  let next={},guides=[];
  if(pinch){
   const options=[];
   for(const a of ['x','y']){
    const lo=side(a,true),hi=side(a,false),size=a==='x'?W:H,len=b[hi]-b[lo],z=raw.z*size/len;
    if(z<.000001||z>4)continue;
    const correction=Math.max(Math.abs(b[lo]),Math.abs(b[hi]-size));
    options.push({key:a,priority:0,delta:correction,z});
   }
   const scale=candidatePick(options,held.scale,t);
   if(scale){
    const ratio=scale.z/raw.z,px=anchor.x/W-.5,py=anchor.y/H-.5;
    r.x=clamp(px+(raw.x-px)*ratio,-10,10);r.y=clamp(py+(raw.y-py)*ratio,-10,10);r.z=scale.z;
    // The pair of opposite borders on this axis is exact, regardless of the free pinch origin.
    const rect=cropRect(c,imageRect(r,W,H,w,h)),a=scale.key,lo=side(a,true),size=a==='x'?W:H;
    r[a]=clamp(r[a]-rect[lo]/size,-10,10);next.scale=a;
   }
  }
  for(const a of ['x','y']){
   const size=a==='x'?W:H,opts=placementOptions(r,W,H,w,h,lines,a)
    .filter(o=>Math.abs(r[a]+o.delta/size)<=10&&(!axis||axis==='free'||axis===a||Math.abs(o.delta)<EPS));
   // When opposite borders are scale-snapped, don't move that axis to an unrelated target.
   const best=next.scale===a?null:candidatePick(opts,held[a],t);
   if(best){r[a]+=best.delta/size;next[a]=best.key;}
   const satisfied=placementOptions(r,W,H,w,h,lines,a).filter(o=>Math.abs(o.delta)<EPS);
   const shown=best?satisfied.filter(o=>o.key===best.key||(!o.content&&o.kind==='border'&&best.kind==='border')):next.scale===a?satisfied.filter(o=>!o.content&&o.kind==='border'):opts.filter(o=>Math.abs(o.delta)<EPS);
   // One centre line or each physically satisfied border; no guide for a merely nearby candidate.
   const unique=new Set();
   for(const o of shown){if(unique.has(o.target))continue;unique.add(o.target);guides.push({axis:a,pos:o.target,kind:o.kind});}
  }
  return {record:r,held:next,guides};
 }
 function interpolate(a,b,t){
  const r={...b,crop:{}};for(const k of ['x','y','z'])r[k]=a[k]+(b[k]-a[k])*t;
  for(const k of edges)r.crop[k]=crop(a)[k]+(crop(b)[k]-crop(a)[k])*t;
  return r;
 }
 return {full,crop,bounds,imageRect,cropRect,viewRect,outputFrame,handles,hit,resize,limits,valid,ratioMatches,thresholds,snapCrop,panZoom,axisLock,snapPlacement,interpolate};
});
