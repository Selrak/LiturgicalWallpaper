'use strict';
try{
 const input=JSON.parse(Native.input()),M=LibraryModel,state=M.migrate(JSON.parse(input.library));
 let real={};try{real=JSON.parse(input.rotation||'{}')||{};}catch{}
 const view=Liturgical.at(input.date,input.time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
 const result=M.realPlan(state,view,Liturgical,input.test);
 // Albums advance at real deadlines only; a test shows the real current photos.
 const ctx={litDate:view.date,civilDate:input.date,time:input.time};
 const rotation=input.test?real:M.rotate(state,real,result.keys,ctx);
 const due=input.test?'':(M.nextDue(state,result.keys,ctx)||'');
 let notice=null,noticeError='';
 try{notice=M.notificationDetails(state,view,CalendarModel,null,result.selected);}catch(e){noticeError=' ; notification : '+String(e);}
 const plan=M.withCaption(state,M.plan(state,result.keys,rotation),notice);
 Native.complete(JSON.stringify(plan),JSON.stringify(notice),input.date+' '+input.time+' → '+result.date+' '+result.phase+' '+result.selected+(due?' ; rotation '+due:'')+noticeError,JSON.stringify(rotation),due);
}catch(e){Native.failure(String(e));}
