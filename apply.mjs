import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
export const COMMIT=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'romcal-revision.txt'),'utf8').trim();
const base='rites/roman1969/';
export const files={
 paris:[base+'src/calendars/countries/france/archdiocese-of-paris.ts','d891d931c016a1d08893f05b91461c22cb7d8132'],
 mart:[base+'src/catalog/martyrology.ts','40723f47112ef2631e7bd45863ac012ffca05d9c'],
 fr:[base+'src/locales/fr.ts','763171fe6d2fb7ca9512290ac8579d289c996b89'],
 en:[base+'src/locales/en.ts','c45c5fca9ada65bdb43ea10e72601313565e76fd']
};
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw new Error('Missing or ambiguous anchor: '+a);return s.replace(a,b);}
const bat='jean_batiffol_jean_mestre_and_companions_martyrs';
const pla='henri_planchat_and_companions_martyrs';
const ghi='vladimir_ghika_priest';
const memorial=(id,month,date,source)=>'    // src: '+source+'\n    '+id+': {\n      precedence: Precedences.OptionalMemorial_12,\n      dateDef: { month: '+month+', date: '+date+' },\n      commonsDef: Common.Martyrs,\n    },\n\n';
function transformLegacy(input){
 let {paris,mart,fr,en}=input;
 paris=replaceOnce(paris,'      dateDef: { month: 6, date: 16 },','      // src: https://dioceseparis.fr/dedicace-de-la-cathedrale.html\n      dateDef: { month: 6, date: 1 },');
 paris=replaceOnce(paris,'    madeleine_sophie_barat_virgin: {',memorial(bat,5,5,'https://dioceseparis.fr/bienheureux-jean-batiffol-pretre.html')+memorial(ghi,5,16,'https://dioceseparis.fr/bienheureux-vladimir-ghika.html')+'    madeleine_sophie_barat_virgin: {');
 paris=replaceOnce(paris,'    germain_of_paris_bishop: {',memorial(pla,5,27,'https://dioceseparis.fr/bienheureux-henri-planchat-et-ses.html')+'    germain_of_paris_bishop: {');
 paris=replaceOnce(paris,'    nicholas_barre_priest: {','    // src: https://dioceseparis.fr/saint-denys\n    john_leonardi_priest: {\n      dateDef: { month: 10, date: 10 },\n    },\n\n    nicholas_barre_priest: {');
 paris=replaceOnce(paris,'    all_saints_of_the_archdiocese_of_paris: {','    // src: https://dioceseparis.fr/saint-marcel-753\n    martin_de_porres_religious: {\n      dateDef: { month: 11, date: 5 },\n    },\n\n    all_saints_of_the_archdiocese_of_paris: {');
 const entry=(id,name,count,source)=>"    // src: "+source+"\n    "+id+": {\n      canonizationLevel: CanonizationLevels.Blessed,\n      name: '"+name+"',\n      count: "+count+",\n      titles: [Title.Martyr],\n      hideTitles: true,\n    },\n";
 mart=replaceOnce(mart,'  catalog: {\n','  catalog: {\n'+entry(bat,'Jean Batiffol, Jean Mestre and companions',50,'https://dioceseparis.fr/bienheureux-jean-batiffol-pretre.html')+entry(pla,'Henri Planchat and companions',5,'https://dioceseparis.fr/bienheureux-henri-planchat-et-ses.html'));
 fr=replaceOnce(fr,'  names: {\n',"  names: {\n    "+bat+": 'Bienheureux Jean Batiffol, prêtre, Jean Mestre et leurs compagnons, martyrs',\n    "+pla+": 'Bienheureux Henri Planchat et ses compagnons, martyrs',\n    "+ghi+": 'Bienheureux Vladimir Ghika, prêtre et martyr',\n");
 en=replaceOnce(en,'  names: {\n',"  names: {\n    "+bat+": 'Blessed Jean Batiffol, Priest, Jean Mestre and Companions, Martyrs',\n    "+pla+": 'Blessed Henri Planchat and Companions, Martyrs',\n");
 return {paris,mart,fr,en};
}
// The seventh Paris data correction is isolated from the app's diocesan-only scope.
export function transform(input){
 const changed=transformLegacy(input);
 changed.paris=replaceOnce(changed.paris,'    louise_de_marillac_religious: {\n      dateDef: { month: 3, date: 15 },\n      commonsDef: Common.Religious,','    // Inherit May 9 from France (Missel 2021; AELF 9 May 2026).\n    // https://www.aelf.org/2026-05-09/france/messe\n    louise_de_marillac_religious: {\n      commonsDef: Common.Religious,');
 return changed;
}
function blobHash(s){const bytes=Buffer.from(s);return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
export function apply(root){
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:32*1024*1024});
 const head=git('rev-parse','HEAD').trim();
 if(head!==COMMIT)throw new Error('Unexpected commit: '+head);
 const originals=Object.fromEntries(Object.entries(files).map(([key,[path,sha]])=>{const s=git('show','HEAD:'+path);if(blobHash(s)!==sha)throw new Error('Unexpected upstream file: '+path);return [key,s];}));
 const legacy=transformLegacy(originals),changed=transform(originals);
 const testPath=resolve(root,base+'__tests__/paris-local-corrections.test.ts');
 const testContent=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'paris-local-corrections.test.ts'),'utf8');
 // Allow repeated builds, but never overwrite unrelated user edits.
 for(const [key,[path]] of Object.entries(files)){
  const s=readFileSync(resolve(root,path),'utf8');
  if(s!==originals[key]&&s!==legacy[key]&&s!==changed[key])throw new Error('Unexpected local modification: '+path);
 }
 if(existsSync(testPath)){const old=readFileSync(testPath,'utf8');if(old!==testContent&&blobHash(old)!=='3a9aa0d2761f90c571757eb02201dccb251bdda6')throw Error('Test file already exists with different content');}
 for(const [key,[path]] of Object.entries(files))writeFileSync(resolve(root,path),changed[key]);
 writeFileSync(testPath,testContent);
 console.log('Sept corrections appliquées aux sources; tests installés.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw new Error('Usage: node apply.mjs /path/to/romcal');apply(resolve(process.argv[2]));}
