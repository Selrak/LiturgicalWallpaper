'use strict';
// Image coordinates are pixels of the oriented source. Output coordinates may be physical or CSS pixels.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FillModel=api;
})(globalThis,()=>{
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const byte=n=>n.toString(16).padStart(2,'0').toUpperCase();
 function colorAt(source,x,y){
  const {data,width,height}=source;
  if(x<0||y<0||x>=width||y>=height)return null;
  const i=4*(y*width+x);
  return data[i+3]?'#'+byte(data[i])+byte(data[i+1])+byte(data[i+2]):null;
 }
 // Select pixel centres inside the crop. Even a subpixel crop has a nearest pixel.
 function limits(crop,width,height){
  function axis(a,b,size){
   const lo=Math.ceil(a*size-.5),hi=Math.ceil(b*size-.5)-1;
   if(hi<lo){const mid=clamp(Math.floor((a+b)*size/2),0,size-1);return [mid,mid];}
   return [lo,hi];
  }
  const [left,right]=axis(crop.left,crop.right,width),[top,bottom]=axis(crop.top,crop.bottom,height);
  return {left,right,top,bottom};
 }
 // A new stroke continues from the last sample, independent of where the finger lands.
 function cursor(start,down,point,rect){
  if(!start&&(point.x<rect.left||point.x>rect.right||point.y<rect.top||point.y>rect.bottom))return null;
  const x=start?start.x+(point.x-down.x)/5:point.x,y=start?start.y+(point.y-down.y)/5:point.y;
  return {x:clamp(x,rect.left,rect.right),y:clamp(y,rect.top,rect.bottom)};
 }
 function pixel(point,image,source,box){
  const x=Math.floor((point.x-image.left)*source.width/image.w);
  const y=Math.floor((point.y-image.top)*source.height/image.h);
  return {x:clamp(x,box.left,box.right),y:clamp(y,box.top,box.bottom)};
 }
 // Only seams facing a visible fill are relevant. Clip their length to the output screen.
 function seams(rect,W,H){
  const parts=[];
  for(const name of ['top','bottom','left','right']){
   const horizontal=name==='top'||name==='bottom';
   const length=horizontal?rect.w:rect.h,base=horizontal?rect.left:rect.top;
   const from=Math.max(base,0),to=Math.min(base+length,horizontal?W:H);
   if(rect[name]>0&&rect[name]<(horizontal?H:W)&&to>from)
    parts.push({name,from:(from-base)/length,to:(to-base)/length,length:to-from});
  }
  return parts;
 }
 // Perceptual distances in OKLab, with the sRGB transfer curve tabulated once.
 const linear=Array.from({length:256},(_,i)=>{
  const t=i/255;return t<=.04045?t/12.92:((t+.055)/1.055)**2.4;
 });
 function lab(r,g,b){
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
 }
 const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
 function samples(source,box,parts){
  const {data,width}=source,points=[];
  const w=box.right-box.left+1,h=box.bottom-box.top+1;
  const depth=clamp(Math.round(.02*Math.min(w,h)),1,12),rows=Math.min(5,depth);
  for(const {name,from,to,length} of parts){
   const horizontal=name==='top'||name==='bottom';
   const count=clamp(Math.ceil((to-from)*(horizontal?w:h)),1,240);
   for(let j=0;j<rows;j++){
    const inset=rows===1?0:Math.round(j*(depth-1)/(rows-1));
    let prev=null;
    for(let i=0;i<count;i++){
     const t=from+(to-from)*(i+.5)/count;
     const x=horizontal?box.left+Math.floor(t*w):name==='left'?box.left+inset:box.right-inset;
     const y=horizontal?(name==='top'?box.top+inset:box.bottom-inset):box.top+Math.floor(t*h);
     const k=4*(y*width+x),alpha=data[k+3];
     if(!alpha){prev=null;continue;}
     const c=lab(linear[data[k]],linear[data[k+1]],linear[data[k+2]]);
     const sample={c,x,y,weight:length/count/rows*alpha/255,contrast:0};
     if(prev){
      const diff=distance(prev.c,c);
      prev.contrast=Math.max(prev.contrast,diff);sample.contrast=diff;
     }
     points.push(sample);prev=sample;
    }
   }
  }
  for(const p of points)p.weight/=1+Math.min(7,40*p.contrast);
  return points;
 }
 function representative(points){
  // Use the densest neighbourhood rather than averaging opposing sides into a new hue.
  const bins=new Map(),scale=20;
  const key=(l,a,b)=>4096*l+64*a+b;
  for(const p of points){
   const [l,a,b]=p.c.map(v=>Math.round(v*scale)),k=key(l,a,b);
   if(!bins.has(k))bins.set(k,{l,a,b,mass:0});
   bins.get(k).mass+=p.weight;
  }
  let best=-1,seed;
  for(const {l,a,b} of bins.values()){
   let score=0;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const near=bins.get(key(l+i,a+j,b+k));
    if(near)score+=near.mass/(1+i*i+j*j+k*k);
   }
   if(score>best){best=score;seed=[l/scale,a/scale,b/scale];}
  }
  const group=[],rest=[];
  for(const p of points)(distance(p.c,seed)<=.085**2?group:rest).push(p);
  const mass=group.reduce((sum,p)=>sum+p.weight,0);
  const median=seed.map((_,axis)=>{
   group.sort((p,q)=>p.c[axis]-q.c[axis]);
   let left=mass/2;
   return group.find(p=>(left-=p.weight)<=0).c[axis];
  });
  const selected=group.reduce((a,b)=>distance(a.c,median)<=distance(b.c,median)?a:b);
  return {selected,mass,rest};
 }
 function contour(source,crop,rect,W,H){
  const box=limits(crop,source.width,source.height);
  let points=samples(source,box,seams(rect,W,H));
  if(!points.length){
   points=samples(source,box,['left','top','right','bottom'].map(name=>({
    name,from:0,to:1,length:name==='left'||name==='right'?rect.h:rect.w
   })));
  }
  const colors=[],total=points.reduce((sum,p)=>sum+p.weight,0);
  let mixed=false;
  while(points.length&&colors.length<3){
   const {selected,mass,rest}=representative(points);
   if(colors.length&&mass<.12*total)break;
   colors.push(colorAt(source,selected.x,selected.y));
   if(colors.length===1)mixed=mass<.6*total;
   if(!mixed)break;
   points=rest;
  }
  return {colors,mixed};
 }
 // Sample the area actually retained on the wallpaper, never the guides, margins or hidden crop.
 function composition(source,crop,rect,W,H){
  const area={...crop};
  for(const [lo,hi,size,screen] of [['left','right',rect.w,W],['top','bottom',rect.h,H]]){
   const span=crop[hi]-crop[lo];
   area[lo]=crop[lo]+span*clamp(-rect[lo]/size,0,1);
   area[hi]=crop[lo]+span*clamp((screen-rect[lo])/size,0,1);
   if(area[hi]<=area[lo])return [];
  }
  const {left,right,top,bottom}=limits(area,source.width,source.height);
  const w=right-left+1,h=bottom-top+1,cols=Math.min(w,128),rows=Math.min(h,128);
  const {data,width}=source,points=[];
  for(let j=0;j<rows;j++){
   const y=top+Math.floor(h*(j+.5)/rows);
   for(let i=0;i<cols;i++){
    const x=left+Math.floor(w*(i+.5)/cols),k=4*(y*width+x);
    if(!data[k+3])continue;
    const c=lab(linear[data[k]],linear[data[k+1]],linear[data[k+2]]);
    // Nearly invisible colours have little influence on the composite against an opaque fill.
    points.push({x,y,c,weight:(data[k+3]/255)**2});
   }
  }
  return points;
 }
 function wand(source,crop,rect,W,H){
  let points=composition(source,crop,rect,W,H);
  if(!points.length)return {colors:[],mixed:false};
  const total=points.reduce((sum,p)=>sum+p.weight,0);
  const edges=samples(source,limits(crop,source.width,source.height),seams(rect,W,H));
  const length=edges.reduce((sum,p)=>sum+p.weight,0);
  const palette=[];
  // Reuse the contour's OKLab groups and representative pixels. Surface area is primary.
  for(let i=0;i<8&&points.length;i++){
   const {selected,mass,rest}=representative(points);
   const area=mass/total;
   const near=length?edges.reduce((sum,p)=>{
    const similarity=1/(1+distance(p.c,selected.c)/.20**2);
    return sum+p.weight*similarity;
   },0)/length:0;
   const chroma=Math.hypot(selected.c[1],selected.c[2]);
   const quiet=1/(1+(chroma/.19)**2);
   // Square root tempers the advantage of a large group. Neutral tones remain eligible.
   const score=.65*Math.sqrt(area)+.23*near+.12*quiet;
   palette.push({score,area,c:selected.c,color:colorAt(source,selected.x,selected.y)});
   points=rest;
  }
  palette.sort((a,b)=>b.score-a.score);
  const choices=[];
  // Keep credible alternatives, including a large patch that is far from the seams.
  for(const p of palette){
   if(choices.length===3)break;
   if(p.score<.78*palette[0].score&&p.area<.30)continue;
   if(choices.every(q=>distance(p.c,q.c)>.09**2))choices.push(p);
  }
  return {colors:choices.map(p=>p.color),mixed:choices.length>1};
 }
 // HSV uses degrees clockwise from red at the right of the wheel.
 // Keep V in byte units so moving the brightness alone preserves the original RGB ratios.
 function fromHex(hex){
  const [r,g,b]=hex.slice(1).match(/../g).map(s=>parseInt(s,16));
  const v=Math.max(r,g,b),delta=v-Math.min(r,g,b);
  if(!delta)return {h:0,s:0,v};
  const sector=v===r?(g-b)/delta:v===g?2+(b-r)/delta:4+(r-g)/delta;
  return {h:(sector+6)%6*60,s:delta/v,v};
 }
 function toHex({h,s,v}){
  const channel=offset=>{
   const k=(offset+h/60)%6;
   return byte(Math.round(v*(1-s*clamp(Math.min(k,4-k),0,1))));
  };
  return '#'+channel(5)+channel(3)+channel(1);
 }
 function wheelPoint({h,s}){
  const a=h*Math.PI/180;
  return {x:Math.cos(a)*s,y:Math.sin(a)*s};
 }
 function wheelColor(hsv,x,y){
  const radius=Math.hypot(x,y);
  const h=radius<.02?hsv.h:(Math.atan2(y,x)*180/Math.PI+360)%360;
  // The centre deliberately snaps to grey. The rim is reachable even with a large finger.
  const s=radius<.02?0:Math.min(radius,1);
  return {h,s,v:hsv.v||255};
 }
 return {wand,fromHex,toHex,wheelColor,wheelPoint,limits,colorAt,cursor,pixel,seams,contour};
});
