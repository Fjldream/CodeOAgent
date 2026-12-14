// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {connect,staticAsset,url,digest,directory,live} from './transport.mjs';
import {exercise} from './flow.mjs';
import {pilot} from './pilot.mjs';

const {chromium}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
const [mode,dir,filter]=process.argv.slice(2);
assert.ok(dir && ['pilot','score','challenge','cross'].includes(mode));
const output=resolve(dir);
const score=mode==='score';
const challenge=['challenge','cross'].includes(mode);
if(score || challenge) assert.ok(live && !filter);
const items=score ? (await import('./cases.mjs')).cases : challenge ? (await import('./faults.mjs')).faults : pilot.filter(i=>!filter || filter.split(',').includes(i.id));
const review=score ? (await import('./special.mjs')).review : undefined;
await mkdir(output,{recursive:true});
const entries=['native','assistant'];
const expected={native:'6261165248e46dcb1592519da02ed24ed0aa204db3124f455d42702d0447f28d',
  assistant:'fb4d9423f5f22b7c558ab4e8b3a140eab73b4e1e5d3160722481dbcb515057f1'};
const hashes={};
for (const entry of entries) assert.equal(digest((await staticAsset(entry,url(entry))).body),expected[entry]);
for(const name of ['pilot','checks','run','worker','simulator','service','transport','flow',...(score?['cases','special']:challenge?['faults']:[])])
  hashes[name]=digest(await readFile(join(directory,name+'.mjs')));
if (challenge) assert.equal(hashes.faults,'65208ae536b0a61cbc4a3ceee1d2f894f9a09664450db61141fbed4418a3febd');
if (score) {
  assert.equal(hashes.cases,'6696a8915153378fffcd5c78e8968463775ddfd339ddf49fd0c76aac3fcdfe03');
  assert.equal(hashes.simulator,'746b4331d18350ba1a218c05577c7988026dbf84e43c643d0b44ef3d75cf08d2');
  assert.equal(items.length,100);
  assert.equal(new Set(items.map(i=>i.id)).size,100);
  assert.equal(new Set(items.map(i=>i.prompt)).size,100);
  for (const [kind,n] of Object.entries({simple:15,multi:15,turn:15,image:10,trend:15,alarm:10,long:10,interaction:10}))
    assert.equal(items.filter(i=>i.kind===kind).length,n);
}
const queue=items.map((item,k)=>({entry:entries[(k+Number(mode==='cross'))%2],item}));
const plan=queue.map(({item,entry})=>[item.id,entry,digest(item.prompt)]);
await writeFile(join(output,'baseline.json'),JSON.stringify({mode,live,expected,hashes,plan},null,2)+'\n',{flag:'wx'});
const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
async function lane(){
  const worker=await connect();
  try {
    while(queue.length) {
      const {item,entry}=queue.shift();
      const r=await exercise({browser,entry,item,worker,output,review});
      await writeFile(join(output,item.id+'.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});
      console.log(item.id,entry,r.ms,r.steps.at(-1)?.[0],r.tokens,r.special?.pass,
        r.problems.map(i=>i.where+' '+i.reason.slice(0,95)).join(', '),r.exceptions[0] || '');
    }
  } finally {await worker.end();}
}
try {
  const all=await Promise.allSettled(Array.from({length:Math.min(3,items.length)},lane));
  for (const result of all) if (result.status==='rejected') throw result.reason;
} finally {await browser.close();}
// end
