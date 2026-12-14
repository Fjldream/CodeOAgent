// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {directory} from './transport.mjs';

const [source,target]=process.argv.slice(2);
const {overview,score,primary,cross,bank,recheck}=JSON.parse(await readFile(join(target,'receipts.json'),'utf8'));
const shots={};
for (const batch of ['score','challenge','cross','recheck']) {
  for(const path of await readdir(join(source,batch))) {
    const match=path.match(/^(assistant|native)-([A-Z][0-9]{2})-(preview|runtime|specific|mobile|failure)\.png$/);
    if(!match)continue;
    const [,entry,id,stage]=match;
    const key=(batch==='recheck'?'new':'')+entry+id;
    shots[key]??={};
    shots[key][stage]=(await readFile(join(source,batch,path))).toString('base64');
  }
}
for(const row of recheck.mobile){
  const key=(row.batch==='updated'?'new':'')+row.entry+row.id;
  shots[key]??={};
  shots[key].exact=(await readFile(join(source,'mobile',row.batch,row.entry,'375.png'))).toString('base64');
}
const data={overview,shots,bank,rows:score.rows,extra:[...primary.rows,...cross.rows],recheck,
  version:score.baseline.hashes};
const template=await readFile(join(directory,'report.html'),'utf8');
await writeFile(join(target,'index.html'),template.replace('/*RESULTS*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
// end
