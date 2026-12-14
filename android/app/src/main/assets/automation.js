'use strict';
try{
 const input=JSON.parse(Native.input()),M=LibraryModel,state=M.migrate(JSON.parse(input.library));
 const view=Liturgical.at(input.date,input.time,{enabled:M.pref(state,'vespers'),vespersTime:M.vespersTime(state)});
 const result=M.realPlan(state,view,Liturgical,input.test);
 Native.complete(JSON.stringify(result.plan),input.date+' '+input.time+' → '+result.date+' '+result.phase+' '+result.selected);
}catch(e){Native.failure(String(e));}
