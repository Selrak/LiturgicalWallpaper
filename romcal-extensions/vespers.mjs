/**
 * Roman rite (1969), office of Vespers, not the Mass obligation.
 * Pure resolver for two already-resolved civil dates. No Android, Paris,
 * network, clock or calendar mutation. Designed for upstream review.
 *
 * Normae universales 3, 11, 13, 59, 61; GILH 204, 208–213, 225, 231.
 * See README.md for references, known limitations and independent comparisons.
 */
export const DEFAULT_VESPERS_TIME='18:00';
const ALL_SOULS='commemoration_of_all_the_faithful_departed';
export function canonicalPrecedence(d){
 // The pinned Romcal catalogue wrongly assigns the Assumption to class 2.
 // Correct ONLY the comparison, never the underlying calendar or rank.
 if(d?.id==='assumption_of_the_blessed_virgin_mary'&&d.precedence==='PROPER_OF_TIME_SOLEMNITY_2')return 3;
 const match=String(d?.precedence||'').match(/_(\d+)[A-Z]?$/);
 const n=match?Number(match[1]):NaN;
 return Number.isInteger(n)&&n>=1&&n<=13?n:null;
}
export function hasFirstVespers(d,date){
 if(!d||d.optional||d.blocked||d.id===ALL_SOULS||d.id==='all_souls')return false;
 // Easter has the Vigil, not ordinary First Vespers. Triduum is special.
 if(d.precedence==='TRIDUUM_1'||d.precedence==='WEEKDAY_OF_EASTER_OCTAVE_2')return false;
 const n=canonicalPrecedence(d);
 if(n===null)return false;
 if(d.rank==='SUNDAY')return true;
 if(d.rank==='SOLEMNITY')return n>=2&&n<=4;
 // GILH 231: a feast of the Lord only when celebrated on Sunday.
 return d.rank==='FEAST'&&d.precedence==='GENERAL_LORD_FEAST_5'&&new Date(date+'T00:00:00Z').getUTCDay()===0;
}
export function resolveEvening(today,tomorrow,tomorrowDate){
 if(!today||!tomorrow||!hasFirstVespers(tomorrow,tomorrowDate))return {anticipate:false,reason:'no-first-vespers'};
 // UNLY 33/40: Christmas Time begins at First Vespers of the Nativity,
 // including when Dec 24 is the fourth Sunday of Advent (AELF 24 Dec 2023).
 if(tomorrow.id==='nativity_of_the_lord'&&tomorrowDate.endsWith('-12-25'))return {anticipate:true,reason:'christmas-start'};
 // Responsum 11 May 2020, Notitiae 56 (2020) 246–247, specifically for 2022.
 // In calendars where the Baptist is principal patron the order is reversed.
 if(tomorrowDate==='2022-06-24'&&[today.id,tomorrow.id].includes('nativity_of_john_the_baptist')&&[today.id,tomorrow.id].includes('most_sacred_heart_of_jesus'))return {anticipate:true,reason:'responsum-2022'};
 const a=canonicalPrecedence(today),b=canonicalPrecedence(tomorrow);
 if(a===null||b===null)return {anticipate:false,reason:'unknown-precedence'};
 // The octave Saturday's evening office is the following Sunday (GILH 204,
 // AELF 11 Apr 2026 and 3 Apr 2027); not an ordinary concurrence of solemnities.
 if(today.precedence==='WEEKDAY_OF_EASTER_OCTAVE_2'&&tomorrow.rank==='SUNDAY'&&tomorrow.seasons?.includes('EASTER_TIME'))return {anticipate:true,reason:'easter-octave-sunday'};
 return b<a?{anticipate:true,reason:'higher-precedence'}:{anticipate:false,reason:b===a?'equal-precedence':'current-precedence'};
}
export function validTime(value){
 return typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function nextCivilDate(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid civil date: '+date);
 const next=new Date(date+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);
 return next.toISOString().slice(0,10);
}
// Adapter: conventional local time is supplied, not calculated from a timezone.
// 'day' is a read-only callback providing the resolved celebrations on a civil date.
export function resolveAt(day,date,time,{enabled=true,vespersTime=DEFAULT_VESPERS_TIME}={}){
 const days=day(date),base={civilDate:date,date,contextKey:date,days,phase:'day',reason:'civil'};
 if(!enabled)return base; // EXACT previous calendar, including both Holy Thursday rows.
 const hour=validTime(vespersTime)?vespersTime:DEFAULT_VESPERS_TIME;
 const after=validTime(time)&&time>=hour;
 const supper=days.find(d=>d.id==='thursday_of_the_lords_supper');
 const thursday=days.find(d=>d.id==='holy_thursday');
 if(supper&&thursday){
  // UNLY 19/28: transition at Mass of the Lord's Supper, not First Vespers.
  // Use the chosen evening time only as an explicit app convention.
  return after?{...base,days:[supper],contextKey:date+'#supper',phase:'lords-supper',reason:'triduum-start'}:{...base,days:days.filter(d=>d!==supper)};
 }
 if(!after||date==='9999-12-31')return base;
 const next=nextCivilDate(date),tomorrow=day(next);
 const evening=resolveEvening(days[0],tomorrow[0],next);
 if(!evening.anticipate)return {...base,reason:evening.reason};
 return {civilDate:date,date:next,contextKey:next,days:tomorrow,phase:'first-vespers',reason:evening.reason};
}
