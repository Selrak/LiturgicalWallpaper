'use strict';
try{
 const input=JSON.parse(Native.input()),M=LibraryModel,state=M.migrate(JSON.parse(input.library));
 const view=Liturgical.at(input.date,input.time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
 const result=M.realPlan(state,view,Liturgical,input.test);
 let notice=null,noticeError='';
 try{notice=M.notificationDetails(state,view,CalendarModel,null,result.selected);}catch(e){noticeError=' ; notification : '+String(e);}
 Native.complete(JSON.stringify(result.plan),JSON.stringify(notice),input.date+' '+input.time+' → '+result.date+' '+result.phase+' '+result.selected+noticeError);
}catch(e){Native.failure(String(e));}
