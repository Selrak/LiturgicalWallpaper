'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GuideModel=api;})(globalThis,()=>{
 const MAX=80,clamp=x=>Math.max(0,Math.min(1,x)),finite=Number.isFinite;
 function rect(a,b){
  if(!a||!b||![a.x,a.y,b.x,b.y].every(finite))return null;
  const x=clamp(Math.min(a.x,b.x)),y=clamp(Math.min(a.y,b.y));
  const w=clamp(Math.max(a.x,b.x))-x,h=clamp(Math.max(a.y,b.y))-y;
  return w>=.008&&h>=.008?{x,y,w,h}:null;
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
 function draw(ctx,w,h,regions){
  ctx.save();
  ctx.lineWidth=Math.max(2,w/190);ctx.setLineDash([w/85,w/125]);
  for(const r of regions){
   const x=r.x*w,y=r.y*h,rw=r.w*w,rh=r.h*h;
   ctx.fillStyle='rgba(30,30,30,.25)';ctx.fillRect(x,y,rw,rh);
   ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=Math.max(3,w/115);ctx.strokeRect(x,y,rw,rh);
   ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1.5,w/240);ctx.strokeRect(x,y,rw,rh);
  }
  ctx.restore();
 }
 return {MAX,rect,profile,normalize,point,inside,compatible,draw};
});
