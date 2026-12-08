import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url),src=await readFile(new URL('data.js',root),'utf8');
const rows=JSON.parse(src.trim().replace(/^window\.KANA_DATA = /,'').replace(/;$/,'')).characters;
const packs={};for(const [pack,fields] of [['audio',['audio','audioAlternative']],['strokes',['gif']]]){
 const files=[];for(const path of [...new Set(rows.flatMap(r=>fields.map(f=>r[f])).filter(Boolean))].sort()){
 if(!/^assets\/[\w-]+\/[\w.-]+$/.test(path))throw Error(path);const bytes=await readFile(new URL(path,root));files.push({path:'../'+path,bytes:bytes.length,hash:createHash('sha256').update(bytes).digest('hex')});}
 packs[pack]={files,bytes:files.reduce((n,f)=>n+f.bytes,0),version:createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,12)};
}
await writeFile('dist/offline-packs.json',JSON.stringify(packs));
