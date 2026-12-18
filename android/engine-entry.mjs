// Paths resolved by build-engine.mjs through esbuild's alias map.
import { Calendar, LiturgicalDayConfig, Romcal, RomcalConfig } from 'romcal-core';
import { France_Paris_Fr } from 'romcal-paris';
import { resolveAt } from '../romcal-extensions/vespers.mjs';

// The French national bundle includes a conditional solemnity for the own church.
// This app has diocesan scope, not the proper of a particular church.
const inputs = {...France_Paris_Fr.inputs};
const churchDedication = 'dedication_of_consecrated_churches';
const louise = 'louise_de_marillac_religious';
if (__LEGACY_PARIS_AUDIT__) {
  // Test-only reconstruction of the six-correction bundle; checked against
  // the original V0.7.2 digest across every definition, day and impediment.
  const entries = Array.isArray(inputs[louise]) ? inputs[louise] : [inputs[louise]];
  let restored = false;
  const legacy = entries.map(input => {
    if (String(input?.fromCalendarId || '').toLowerCase().replace(/[^a-z]/g,'') !== 'franceparis') return input;
    restored = true;
    return {...input, dateDef:{month:3,date:15}};
  });
  if (!restored) throw Error('Cannot reconstruct the legacy Paris definition of Louise');
  inputs[louise] = Array.isArray(inputs[louise]) ? legacy : legacy[0];
} else {
  delete inputs[churchDedication];
}
const config = new RomcalConfig({localizedCalendar: {...France_Paris_Fr,inputs}, scope: 'liturgical'});
for (const calendar of config.calendarsDef) calendar.buildAllDefinitions();

export const seasons = Romcal.SEASONS;
export const periods = Romcal.PERIODS;
export const nextYears = 8;
const cache = new Map();
const pack = d => ({
  id: d.id, name: d.name || d.id, rank: d.rank, rankName: d.rankName || d.rank,
  sourceCalendar: d.fromCalendarId || null,
  previousCalendars: (d.fromExtendedCalendars || []).map(x => ({
    id: x.fromCalendarId, fields: Object.keys(x).filter(k => k !== 'fromCalendarId'),
  })),
  precedence: d.precedence, seasons: d.seasons || [], seasonNames: d.seasonNames || [],
  periods: d.periods || [], colors: d.colors || [], colorNames: d.colorNames || [],
  date: d.date || null, optional: !!d.isOptional,
});
const catalogue = Object.values(config.liturgicalDayDef).map(d => ({
  ...pack(d), dateDef: d.dateDef, dateExceptions: d.dateExceptions,
  alternativeTransferDateDefs: d.alternativeTransferDateDefs,
}));
export const definitions = () => catalogue;

function add(index, key, value) {
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(value);
}

function generate(year) {
  const traces = new Map();
  const rubrics = config.rubrics;
  const ldConfig = new LiturgicalDayConfig(config, year);
  let calendar;
  // Observe the last resolution of each date. The generator can resolve a day
  // again after an incoming transfer, so discard that day's earlier decisions.
  config.rubrics = {
    ...rubrics,
    resolveOccurrences(input) {
      const result = rubrics.resolveOccurrences(input);
      traces.set(input.date, {candidates: input.days, ...result});
      return result;
    },
  };
  try {
    calendar = new Calendar(config, ldConfig).generateCalendar();
  } finally {
    config.rubrics = rubrics;
  }

  const movements = new Map();
  const omissions = new Map();
  for (const [date, {candidates, onDate, transfers = []}] of traces) {
    const kept = new Set(onDate.map(d => d.id));
    const sent = new Set(transfers.map(t => t.day.id));
    const blocker = onDate[0]?.name || null;
    for (const {day, date: destination} of transfers) {
      if (calendar[destination]) movements.set(destination + '|' + day.id, {date, blocker});
    }
    for (const d of candidates) {
      if (!kept.has(d.id) && !sent.has(d.id) && onDate.length) {
        add(omissions, 'day:' + d.id, {date, blocker});
      }
    }
  }

  // Date exceptions, such as the Annunciation during Holy Week, are resolved
  // by Romcal before its precedence pass. Use the same date builder both ways.
  const exceptions = new Map();
  for (const d of Object.values(config.liturgicalDayDef)) {
    if (!d.dateExceptions.length) continue;
    for (const offset of [-1, 0]) {
      const base = ldConfig.buildDate({dateDef: d.dateDef, dateExceptions: []}, offset);
      const adjusted = ldConfig.buildDate(d, offset);
      if (!base || !adjusted || base.getTime() === adjusted.getTime()) continue;
      const date = base.toISOString().slice(0, 10);
      const target = adjusted.toISOString().slice(0, 10);
      if (calendar[target]) {
        const blockers = calendar[date]?.filter(item => !item.isOptional && item.id !== d.id);
        exceptions.set(target + '|' + d.id, {date, blocker: blockers?.map(item => item.name).join(' / ') || null});
      }
    }
  }

  const byDate = new Map();
  const byKey = new Map();
  const blockedByDate = new Map();
  let active = new Set();
  for (const date of Object.keys(calendar).sort()) {
    const days = calendar[date].map(d => {
      let origin = movements.get(date + '|' + d.id);
      // A transfer can itself be transferred. Follow the settled chain back
      // to the original date, including an earlier definition exception.
      while (origin && movements.has(origin.date + '|' + d.id)) {
        origin = movements.get(origin.date + '|' + d.id);
      }
      origin = exceptions.get((origin?.date || date) + '|' + d.id) || origin;
      const item = {...pack(d), moved: origin || null};
      add(byKey, 'day:' + d.id, {date, optional: item.optional, moved: item.moved});
      return item;
    });
    byDate.set(date, days);
    const next = new Set();
    for (const d of days.filter(item => !item.optional)) {
      for (const s of d.seasons) next.add('season:' + s);
      for (const p of d.periods) next.add('period:' + p);
    }
    for (const key of next) if (!active.has(key)) add(byKey, key, {date});
    active = next;
  }
  // Index impediments separately: the selectable resolved calendar is untouched.
  const recorded = new Set();
  function recordBlocked(date,d,blocker,destination=null,provisional=false){
    if(!byDate.has(date)||byDate.get(date).some(x=>x.id===d.id))return;
    const token=date+'|'+d.id;
    if(recorded.has(token))return;
    recorded.add(token);
    add(blockedByDate,date,{...d,moved:null,blocked:{blocker,destination,provisional}});
  }
  // Start with actual, settled transfers (including exceptions to nominal dates).
  for(const [date,days] of byDate)for(const d of days){
    if(d.moved)recordBlocked(d.moved.date,d,d.moved.blocker,date);
  }
  const outgoing=new Map();
  for(const [date,{transfers=[]}] of traces)
    for(const t of transfers)outgoing.set(date+'|'+t.day.id,t.date);
  for(const [date,{candidates,onDate,transfers=[]}] of traces){
    const blocker=onDate[0]?.name||null;
    const kept=new Set(onDate.map(d=>d.id));
    const sent=new Set(transfers.map(t=>t.day.id));
    for(const t of transfers){
      let destination=t.date;
      const visited=new Set([date]);
      while(outgoing.has(destination+'|'+t.day.id)&&!visited.has(destination)){
        visited.add(destination);
        destination=outgoing.get(destination+'|'+t.day.id);
      }
      const settled=byDate.get(destination)?.some(d=>d.id===t.day.id);
      recordBlocked(date,pack(t.day),blocker,destination,!settled);
    }
    for(const d of candidates)
      if(!kept.has(d.id)&&!sent.has(d.id)&&onDate.length)
        recordBlocked(date,pack(d),blocker);
  }
  return {byDate, byKey, omissions, blockedByDate};
}

function annual(year) {
  if (cache.has(year)) {
    const entry = cache.get(year);
    cache.delete(year);
    cache.set(year, entry);
    return entry;
  }
  const entry = generate(year);
  cache.set(year, entry);
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  return entry;
}

function liturgicalYear(date) {
  const year = Number(date.slice(0, 4));
  const advent = new LiturgicalDayConfig(config, year + 1).dates.firstSundayOfAdvent(year);
  return date < advent.toISOString().slice(0, 10) ? year : year + 1;
}

export function day(date) {
  const items = annual(liturgicalYear(date)).byDate.get(date);
  if (!items?.length) throw Error('Date hors calendrier : ' + date);
  return items;
}

// Separate hour-aware view. day(), definitions(), impeded(), upcoming() stay unchanged.
export function at(date,time,options){return resolveAt(day,date,time,options);}

// The UI only requests this supplementary information in the simulated-date mode.
export function impeded(date) {
  return annual(liturgicalYear(date)).blockedByDate.get(date)||[];
}

export async function upcoming(key, from, isCurrent = () => true) {
  const start = liturgicalYear(from);
  const endDate = String(Math.min(Number(from.slice(0, 4)) + nextYears - 1, 9999)) + '-12-31';
  const omitted = [];
  for (let year = start; year <= Math.min(liturgicalYear(endDate), 9999); year++) {
    // Let Android draw the list and handle a new selection between cache misses.
    if (!cache.has(year)) await new Promise(resolve => setTimeout(resolve, 0));
    if (!isCurrent()) return null;
    const index = annual(year);
    const occurrence = index.byKey.get(key)?.find(d => d.date >= from && d.date <= endDate) || null;
    const end = occurrence?.date || endDate;
    for (const d of index.omissions.get(key) || []) {
      if (d.date >= from && d.date < end) omitted.push(d);
    }
    if (occurrence) return {occurrence, omitted, endDate};
  }
  return {occurrence: null, omitted, endDate};
}
