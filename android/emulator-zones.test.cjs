const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');

test('every emulator test belongs to exactly one zone, and no zone is empty',()=>{
 const script=read('../test-emulator.sh');
 const zones=[script.match(/^SOCLE='(.+)'$/m)[1],...[...script.matchAll(/ zone='(.+)';;/g)].map(m=>m[1])].map(z=>new RegExp(z));
 const names=[...read('test-tools/emulator.test.mjs').matchAll(/^test\('(.+?)',/gm)].map(m=>m[1]);
 assert.ok(names.length>=15);
 for(const name of names)assert.equal(zones.filter(z=>z.test(name)).length,1,name);
 for(const zone of zones)assert.ok(names.some(n=>zone.test(n)),String(zone));
});
