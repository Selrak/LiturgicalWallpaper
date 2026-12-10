// Paths resolved by build-engine.mjs through esbuild's alias map.
import { Romcal } from 'romcal-core';
import { France_Paris_Fr } from 'romcal-paris';
const engine = new Romcal({localizedCalendar:France_Paris_Fr});
const pack=d=>({id:d.id,name:d.name||d.id,rank:d.rank,rankName:d.rankName||d.rank,
  sourceCalendar:d.fromCalendarId||null,
  previousCalendars:(d.fromExtendedCalendars||[]).map(x=>({id:x.fromCalendarId,fields:Object.keys(x).filter(k=>k!=='fromCalendarId')})),
  precedence:d.precedence,seasons:d.seasons||[],seasonNames:d.seasonNames||[],
  periods:d.periods||[],colors:d.colors||[],colorNames:d.colorNames||[],date:d.date||null});
export async function day(date){
  const year=Number(date.slice(0,4));
  const result=await engine.generateCalendar(year);
  const items=Object.values(result).flat().filter(d=>d.date===date);
  if(!items.length)throw Error('Date hors calendrier : '+date);
  return items.map(pack);
}
let catalogue;
export async function definitions(){
  if(!catalogue)catalogue=Object.values(await engine.getAllDefinitions()).flat().filter(d=>d&&d.id).map(pack);
  return catalogue;
}
export const seasons=Romcal.SEASONS;
export const periods=Romcal.PERIODS;
