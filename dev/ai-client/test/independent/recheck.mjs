// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {connect,staticAsset,url,digest,directory,live} from './transport.mjs';
import {exercise} from './flow.mjs';
import {fresh} from './fresh.mjs';
import {otherFaults} from './other-faults.mjs';

const {chromium}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
assert.ok(live && process.argv[2]);
const output=resolve(process.argv[2]);
await mkdir(output,{recursive:true});
const expected={
  native:'f797c013c1314fb477ceb603b11e4df0223ec34bc6bc474f77a012ee06cc1ab5',
  assistant:'ece4e8500b6616aa263da61d36b518c61e2c4b1305f69ed5fc369986fcea14e5'
};
const entries=Object.keys(expected);
for (const entry of entries) assert.equal(digest((await staticAsset(entry,url(entry))).body),expected[entry]);
const hashes={};
for(const name of ['recheck','transport','worker','service','simulator','faults','flow','checks','fresh','other-faults'])
  hashes[name]=digest(await readFile(join(directory,name+'.mjs')));
assert.equal(hashes.fresh,'b642dcbd2408260ab5ba80f687c4bf7e29217e8b222774881cd9b1174b703a46');
assert.equal(hashes['other-faults'],'e9a985ffb01e124cafe89726cfc228ea191727119aa55902e8523403b3e2a759');
assert.equal(hashes.simulator,'746b4331d18350ba1a218c05577c7988026dbf84e43c643d0b44ef3d75cf08d2');
const queue=[
  ...fresh.map((item,k)=>({entry:entries[k%2],item})),
  ...otherFaults.flatMap(item=>entries.map(entry=>({entry,item})))
];
const plan=queue.map(({item,entry})=>[item.id,entry,digest(item.prompt)]);
await writeFile(join(output,'baseline.json'),JSON.stringify({mode:'recheck',live,expected,hashes,plan},null,2)+'\n',{flag:'wx'});
const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
async function lane(){
  const worker=await connect();
  try {
    while(queue.length) {
      const {item,entry}=queue.shift();
      const r=await exercise({browser,entry,item,worker,output});
      await writeFile(join(output,entry+'-'+item.id+'.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});
      console.log(item.id,entry,r.ms,r.steps.at(-1)?.[0],r.tokens,
        r.problems.map(i=>i.where+' '+i.reason.slice(0,95)).join(', '),r.exceptions[0] || '');
    }
  } finally {await worker.end();}
}
try {
  const all=await Promise.allSettled(Array.from({length:3},lane));
  for (const result of all) if (result.status==='rejected') throw result.reason;
} finally {await browser.close();}
// end
