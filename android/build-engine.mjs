import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {mkdirSync,copyFileSync,existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(process.argv[2]||'work/romcal');
const req=createRequire(resolve(root,'package.json'));
const esbuild=req('esbuild');
const dist=resolve(root,'rites/roman1969/dist');
const core=resolve(dist,'esm/romcal.js');
const paris=resolve(dist,'bundles/france.paris/esm/fr.js');
for(const f of [core,paris])if(!existsSync(f))throw Error('Missing compiled Romcal: '+f);
const outdir=resolve(here,'app/build/generated/romcalAssets');mkdirSync(outdir,{recursive:true});
const outfile=resolve(outdir,'engine.js');
await esbuild.build({entryPoints:[resolve(here,'engine-entry.mjs')],outfile,bundle:true,format:'iife',globalName:'Liturgical',platform:'browser',target:'es2022',alias:{'romcal-core':core,'romcal-paris':paris},legalComments:'inline',minify:true});
const ctx=vm.createContext({console,setTimeout,clearTimeout,Intl,Date});
vm.runInContext(readFileSync(outfile,'utf8'),ctx);
const e=ctx.Liturgical;
assert.equal((await e.day('2027-01-03'))[0].id,'epiphany_of_the_lord');
assert.equal((await e.day('2027-01-04'))[0].id,'genevieve_of_paris_virgin');
assert.equal((await e.day('2031-09-14'))[0].id,'exaltation_of_the_holy_cross');
const defs=await e.definitions();assert.ok(defs.some(d=>d.id==='genevieve_of_paris_virgin'&&d.name.includes('Geneviève')));
assert.ok(e.seasons.includes('ADVENT'));assert.ok(e.periods.includes('EASTER_OCTAVE'));
const source=d=>String(d.sourceCalendar||'').toLowerCase().replace(/[^a-z]/g,'');
for(const [id,expected] of [['genevieve_of_paris_virgin','franceparis'],['denis_of_paris_bishop','franceparis'],['joan_of_arc_virgin','france']]){
 const d=defs.find(x=>x.id===id);assert.ok(d,'Missing '+id);assert.equal(source(d),expected,id+' source calendar');
}
const universal=defs.find(x=>x.id==='exaltation_of_the_holy_cross');assert.ok(universal);assert.ok(!['france','franceparis'].includes(source(universal)));
console.log('Paris/France origin smoke tests OK.');
console.log('Bundle browser smoke tests OK; '+defs.length+' definitions.');
// Keep the upstream license with the distributed code.
const license=['LICENSE','LICENSE.md','LICENSE.txt'].map(n=>resolve(root,n)).find(existsSync);
if(!license)throw Error('Romcal license file not found');
copyFileSync(license,resolve(outdir,'ROMCAL-LICENSE.txt'));
