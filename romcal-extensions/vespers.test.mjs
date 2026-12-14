import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalPrecedence,hasFirstVespers,resolveEvening,resolveAt,nextCivilDate,validTime} from './vespers.mjs';
const d=(id,rank,precedence,extra={})=>({id,rank,precedence,...extra});
const feria=d('feria','WEEKDAY','WEEKDAY_13'),sunday=d('sunday','SUNDAY','UNPRIVILEGED_SUNDAY_6');
const christmas=d('nativity_of_the_lord','SOLEMNITY','PROPER_OF_TIME_SOLEMNITY_2');
const privileged=d('advent_sunday','SUNDAY','PRIVILEGED_SUNDAY_2');
const saint=d('saint','SOLEMNITY','GENERAL_SOLEMNITY_3');
const paris=d('patron','SOLEMNITY','PROPER_SOLEMNITY__PRINCIPAL_PATRON_4A');
const feast=d('cross','FEAST','GENERAL_LORD_FEAST_5');
const octave=d('easter_saturday','SOLEMNITY','WEEKDAY_OF_EASTER_OCTAVE_2');
const easter=d('easter_sunday','SOLEMNITY','TRIDUUM_1');
const allSouls=d('commemoration_of_all_the_faithful_departed','SOLEMNITY','GENERAL_SOLEMNITY_3');
test('canonical group and tie, not internal enumeration order',()=>{
 assert.equal(canonicalPrecedence(paris),4);assert.equal(canonicalPrecedence(d('x','SOLEMNITY','PROPER_SOLEMNITY__TITLE_OF_THE_OWN_CHURCH_4C')),4);
 assert.equal(canonicalPrecedence(d('x','WEEKDAY','UNKNOWN')),null);
 assert.equal(resolveEvening(privileged,christmas,'2028-12-25').reason,'christmas-start');
 const another=d('epiphany_of_the_lord','SOLEMNITY','PROPER_OF_TIME_SOLEMNITY_2');assert.equal(resolveEvening(privileged,another,'2027-01-03').reason,'equal-precedence');
 assert.equal(resolveEvening(saint,paris,'2027-01-03').anticipate,false);
 assert.equal(resolveEvening(paris,saint,'2027-01-03').anticipate,true);
 assert.equal(resolveEvening(feria,sunday,'2027-01-03').anticipate,true);
 assert.equal(resolveEvening(sunday,saint,'2027-01-04').anticipate,true);
 assert.equal(resolveEvening(privileged,saint,'2027-01-04').anticipate,false);
 assert.equal(resolveEvening(feria,d('x','SOLEMNITY','UNKNOWN'),'2027-01-03').anticipate,false);
});
test('eligibility excludes octave weekdays, All Souls, Easter vigil, non-Sunday Lord feast',()=>{
 assert.equal(hasFirstVespers(octave,'2027-04-03'),false);
 assert.equal(hasFirstVespers(allSouls,'2025-11-02'),false);
 assert.equal(hasFirstVespers(easter,'2027-03-28'),false);
 assert.equal(hasFirstVespers(feast,'2031-09-14'),true);
 assert.equal(hasFirstVespers(feast,'2027-09-14'),false);
 assert.equal(hasFirstVespers({...saint,optional:true},'2027-09-14'),false);
 assert.equal(resolveEvening(allSouls,sunday,'2024-11-03').anticipate,false);
 assert.equal(resolveEvening(octave,{...privileged,seasons:['EASTER_TIME']},'2027-04-04').reason,'easter-octave-sunday');
 assert.equal(resolveEvening(octave,saint,'2027-04-04').anticipate,false);
});
test('Assumption workaround never changes source object',()=>{const assumption=Object.freeze(d('assumption_of_the_blessed_virgin_mary','SOLEMNITY','PROPER_OF_TIME_SOLEMNITY_2'));assert.equal(canonicalPrecedence(assumption),3);assert.equal(assumption.precedence,'PROPER_OF_TIME_SOLEMNITY_2');});
test('hour adapter, disabled identity, civil date boundaries and no lookahead before time',()=>{
 const today=Object.freeze([Object.freeze(feria)]),tomorrow=Object.freeze([Object.freeze(christmas)]);
 let calls=0;const day=date=>{calls++;return date==='2026-12-24'?today:tomorrow;};
 assert.strictEqual(resolveAt(day,'2026-12-24','23:59',{enabled:false}).days,today);assert.equal(calls,1);
 assert.strictEqual(resolveAt(day,'2026-12-24','17:59').days,today);assert.equal(calls,2);
 const eve=resolveAt(day,'2026-12-24','18:00');assert.strictEqual(eve.days,tomorrow);assert.equal(eve.date,'2026-12-25');assert.equal(eve.phase,'first-vespers');
 assert.strictEqual(resolveAt(day,'2026-12-24','18:00',{vespersTime:'19:30'}).days,today);
 assert.equal(nextCivilDate('2026-12-31'),'2027-01-01');assert.equal(nextCivilDate('2028-02-28'),'2028-02-29');assert.equal(validTime('24:00'),false);
});
test('Holy Thursday uses separate phase, disabled preserves both rows',()=>{
 const thursday=d('holy_thursday','WEEKDAY','WEEKDAY_OF_HOLY_WEEK_2'),supper=d('thursday_of_the_lords_supper','WEEKDAY','TRIDUUM_1');
 const days=Object.freeze([Object.freeze(thursday),Object.freeze(supper)]),day=()=>days;
 assert.strictEqual(resolveAt(day,'2027-03-25','20:00',{enabled:false}).days,days);
 assert.deepEqual(resolveAt(day,'2027-03-25','17:59').days,[thursday]);
 const evening=resolveAt(day,'2027-03-25','18:00');assert.deepEqual(evening.days,[supper]);assert.equal(evening.phase,'lords-supper');assert.equal(evening.contextKey,'2027-03-25#supper');
});

test('specific 2022 Responsum applies only to its named concurrence',()=>{const john=d('nativity_of_john_the_baptist','SOLEMNITY','GENERAL_SOLEMNITY_3'),heart=d('most_sacred_heart_of_jesus','SOLEMNITY','GENERAL_SOLEMNITY_3');assert.equal(resolveEvening(john,heart,'2022-06-24').reason,'responsum-2022');assert.equal(resolveEvening(heart,john,'2022-06-24').anticipate,true);assert.equal(resolveEvening(john,heart,'2042-06-24').reason,'equal-precedence');});
