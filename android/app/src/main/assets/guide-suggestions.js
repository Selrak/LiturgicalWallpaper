'use strict';
// A screenshot is supplied by the editor. Only geometric proposals leave this module.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GuideSuggestions=api;
})(globalThis,()=>{
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const middle=(a,b)=>(a+b)/2;
 function box(l,t,r,b){
  return {l,t,r,b,w:r-l,h:b-t,cx:middle(l,r),cy:middle(t,b)};
 }
 const join=items=>box(Math.min(...items.map(a=>a.l)),Math.min(...items.map(a=>a.t)),
  Math.max(...items.map(a=>a.r)),Math.max(...items.map(a=>a.b)));
 function overlaps(a,b){
  const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
  const h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  return w>0&&h>0?w*h:0;
 }
 function additions(current,candidates,limit){
  const added=[];
  for(const b of candidates){
   if(current.length+added.length>=limit)break;
   const candidateArea=b.w*b.h;
   const duplicate=a=>{
    const intersection=overlaps(a,b);
    return intersection>=.85*candidateArea||intersection>=.58*(candidateArea+a.w*a.h-intersection);
   };
   if(!current.some(duplicate)&&!added.some(duplicate))added.push(b);
  }
  return added;
 }

 // Components of light or dark ink (clock, labels) and of abrupt colour changes (tiles).
 // 8-connectivity tolerates the anti-aliased rims of One UI's rounded icons.
 function shapes({data,width:w,height:h}){
  const count=w*h,ink=new Uint8Array(count),edges=new Uint8Array(count);
  const diff=(i,j)=>Math.max(Math.abs(data[i]-data[j]),Math.abs(data[i+1]-data[j+1]),Math.abs(data[i+2]-data[j+2]));
  for(let n=0;n<count;n++){
   const k=n*4;
   if(data[k+3]<128)continue;
   const lo=Math.min(data[k],data[k+1],data[k+2]),hi=Math.max(data[k],data[k+1],data[k+2]);
   if(lo>=176&&hi-lo<74)ink[n]=1;
   else if(hi<=82)ink[n]=2;
   if((n%w&&diff(k,k-4)>44)||(n>=w&&diff(k,k-4*w)>44))edges[n]=1;
  }
  const queue=new Int32Array(count),found=[];
  for(const mask of [ink,edges]){
   for(let n=0;n<count;n++){
    const kind=mask[n];if(!kind)continue;
    let l=w,t=h,r=0,b=0,size=1;
    mask[n]=0;queue[0]=n;
    for(let i=0;i<size;i++){
     const index=queue[i],x=index%w,y=Math.floor(index/w);
     l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
     for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++){
      for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
       const k=v*w+u;
       if(mask[k]===kind){mask[k]=0;queue[size++]=k;}
      }
     }
    }
    const a=box(l,t,r+1,b+1);
    if(size<5||a.h<4||a.w<2||a.w>.98*w||a.h>.42*h||a.cy<.035*h||a.cy>.98*h)continue;
    if(size>=Math.max(a.w,a.h)*.9)found.push(a);
   }
  }
  // Opposite pigment masks and an outline can describe the very same object.
  found.sort((a,b)=>b.w*b.h-a.w*a.h);
  const unique=[];
  for(const item of found){
   if(unique.every(q=>Math.abs(q.cx-item.cx)>3||Math.abs(q.cy-item.cy)>3||
       Math.abs(q.w-item.w)>5||Math.abs(q.h-item.h)>5))unique.push(item);
   if(unique.length===400)break;
  }
  return unique;
 }
 function rows(parts,gap,dy){
  const lines=[];
  for(const b of [...parts].sort((a,b)=>a.l-b.l||b.h-a.h)){
   const row=lines.find(r=>b.l>=r.right-2&&b.l<=r.right+gap&&Math.abs(b.cy-r.y)<=dy&&
    Math.min(r.h,b.h)>=.65*Math.max(r.h,b.h));
   if(row){row.items.push(b);row.right=b.r;}
   else lines.push({y:b.cy,h:b.h,right:b.r,items:[b]});
  }
  return lines;
 }
 function tiles(parts,w){
  const icons=[];
  for(const b of parts){
   if(b.w<.077*w||b.w>.196*w||b.h<.077*w||b.h>.196*w||Math.abs(b.w-b.h)>.19*b.h)continue;
   if(icons.some(q=>Math.abs(q.cx-b.cx)<w*.045&&Math.abs(q.cy-b.cy)<w*.045))continue;
   icons.push(b);
  }
  return icons;
 }
 function home(parts,w,h){
  const icons=tiles(parts,w),hits=new Set();
  // Require a row with at least three observed cells, or two pairs sharing a column.
  // Never extrapolate a rectangle for a vacant cell of the grid.
  for(let cols=3;cols<=7;cols++){
   const pitch=.94*w/cols;
   const pairs=[];
   for(const a of icons){
    const row=icons.filter(b=>{
     const dx=Math.abs(b.cx-a.cx),n=Math.round(dx/pitch);
     return b!==a&&n>=1&&n<cols&&Math.abs(dx-n*pitch)<.14*pitch&&
      Math.abs(b.cy-a.cy)<.022*w&&Math.abs(b.h-a.h)<.024*w;
    });
    if(row.length>=2){hits.add(a);for(const b of row)hits.add(b);}
    else if(row.length&&a.cx<row[0].cx)pairs.push([a,row[0]]);
   }
   for(const pair of pairs)if(pairs.some(next=>Math.abs(pair[0].cy-next[0].cy)>.10*w&&
    pair.some(a=>next.some(b=>Math.abs(a.cx-b.cx)<.024*w))))for(const b of pair)hits.add(b);
  }
  const cells=[...hits].map(a=>{
   const labels=parts.filter(b=>b.t>=a.b-1&&b.b<=a.b+.087*w&&b.h<=.057*w&&
    b.l>=a.cx-.114*w&&b.r<=a.cx+.114*w);
   return labels.length?join([a,...labels]):a;
  });
  const panels=parts.filter(p=>p.w>=.34*w&&p.h>=.09*w&&p.h<=.38*h&&p.w>=p.h*1.35&&
   cells.every(b=>b.cx<p.l||b.cx>p.r||b.cy<p.t||b.cy>p.b));
  return [...cells,...panels];
 }
 function lock(parts,w,h){
  const out=[],icons=tiles(parts,w);
  const corners=icons.filter(p=>p.cy>.83*h&&Math.min(p.cx,w-p.cx)<.22*w);
  for(const a of corners){
   if(corners.some(b=>Math.abs(b.cx-a.cx)>.50*w&&Math.abs(b.cy-a.cy)<.036*w&&
      Math.abs(b.h-a.h)<.035*w))out.push(a);
  }
  // Search for actual aligned glyphs. Do not assume a fixed clock location or font.
  const digits=parts.filter(p=>p.cy<.67*h&&p.h>=.074*w&&p.h<=.42*w&&p.w<p.h*1.4);
  const clocks=rows(digits,.12*w,.03*w).filter(line=>line.items.length>=2&&line.items.length<=6)
   .map(line=>join(line.items)).filter(r=>r.w>=.15*w).sort((a,b)=>b.h-a.h);
  if(clocks.length){
   const clock=clocks[0];
   out.push(clock);
   const stacked=clocks.find(b=>Math.abs(b.cx-clock.cx)<.09*w&&Math.abs(b.cy-clock.cy)>clock.h*.72&&
    Math.abs(b.cy-clock.cy)<clock.h*1.65&&Math.abs(b.h-clock.h)<.21*clock.h);
   if(stacked)out.push(stacked);
   const letters=parts.filter(p=>p.h<.065*w&&p.w<.09*w&&p.t>=clock.t-.15*w&&
    p.b<=(stacked?Math.max(clock.b,stacked.b):clock.b)+.15*w&&(p.b<=clock.t||p.t>=clock.b));
   for(const row of rows(letters,.05*w,.015*w)){
    if(row.items.length<5)continue;
    const line=join(row.items);
    if(line.w>.16*w&&line.l<clock.r&&line.r>clock.l)out.push(line);
   }
  }
  return out;
 }
 function suggest(image,screen){
  const {width:w,height:h}=image;
  if(!['home','lock'].includes(screen)||w<80||h<w||image.data.length!==w*h*4)return [];
  const parts=shapes(image),regions=screen==='home'?home(parts,w,h):lock(parts,w,h);
  const padded=regions.map(({l,t,r,b})=>{
   const x=clamp(l-3,0,w)/w,y=clamp(t-3,0,h)/h;
   return {x,y,w:clamp(r+3,0,w)/w-x,h:clamp(b+3,0,h)/h-y};
  });
  return additions([],padded,80);
 }
 return {suggest,additions};
});
