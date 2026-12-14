import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transform} from './apply.mjs';
const fixture={paris:[
'  inputs: Inputs = {',
'    louise_de_marillac_religious: {',
'      dateDef: { month: 3, date: 15 },',
'      commonsDef: Common.Religious,',
'    },',
'    madeleine_sophie_barat_virgin: {',
'    },',
'    germain_of_paris_bishop: {',
'    },',
'    dedication_of_the_notre_dame_de_paris_cathedral_paris_france: {',
'      precedence: Precedences.ProperFeast_DedicationOfTheCathedralChurch_8b,',
'      dateDef: { month: 6, date: 16 },',
'    },',
'    nicholas_barre_priest: {',
'    },',
'    all_saints_of_the_archdiocese_of_paris: {',
'    },',
'  };'].join('\n'),mart:'  catalog: {\n    vladimir_ghika_priest: {},\n  },',fr:'  names: {\n  },',en:'  names: {\n  },'};
const cases=[['jean_batiffol_jean_mestre_and_companions_martyrs',5,5],['vladimir_ghika_priest',5,16],['henri_planchat_and_companions_martyrs',5,27],['dedication_of_the_notre_dame_de_paris_cathedral_paris_france',6,1],['john_leonardi_priest',10,10],['martin_de_porres_religious',11,5]];
for(const [id,m,d] of cases)test('patch '+id,()=>{const p=transform(fixture).paris;const block=p.slice(p.indexOf('    '+id+': {')).split('\n    },')[0];assert.ok(block.includes('dateDef: { month: '+m+', date: '+d+' }'));});
test('adds French and English names and two martyrology records',()=>{const x=transform(fixture);for(const [id] of cases.slice(0,3))assert.ok(x.fr.includes(id+':'));for(const id of [cases[0][0],cases[2][0]]){assert.ok(x.mart.includes(id+':'));assert.ok(x.en.includes(id+':'));}assert.equal(x.mart.split('vladimir_ghika_priest:').length,2);});
test('fails on changed source or repeated transform',()=>{assert.throws(()=>transform({...fixture,paris:fixture.paris.replace('month: 6, date: 16','month: 6, date: 17')}));assert.throws(()=>transform(transform(fixture)));});

test('Louise inherits French date while preserving her Paris commons and ID',()=>{
 const p=transform(fixture).paris;
 const block=p.slice(p.indexOf('    louise_de_marillac_religious: {')).split('\n    },')[0];
 assert.ok(block.includes('commonsDef: Common.Religious'));assert.ok(!block.includes('dateDef'));
 assert.throws(()=>transform({...fixture,paris:fixture.paris.replace('month: 3, date: 15','month: 3, date: 16')}));
});
