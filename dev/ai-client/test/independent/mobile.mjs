// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// Separate reproduction, using both F04 inputs with the updated workbench.
// Never replace first-run receipts. Match sources before associating these checks with them.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {connect,staticAsset,url,digest,live} from './transport.mjs';
import {exercise} from './flow.mjs';
import {dimensions,checkPage} from './checks.mjs';
import {faults} from './faults.mjs';
import {otherFaults} from './other-faults.mjs';

assert.ok(live && process.argv[2]);
const {chromium}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
const root=resolve(process.argv[2]);
const load=async(file)=>JSON.parse(await readFile(join(root,file),'utf8'));
const {expected}=await load('recheck/baseline.json');
const output=join(root,'mobile');
await mkdir(output);
for(const entry of Object.keys(expected)) assert.equal(digest((await staticAsset(entry,url(entry))).body),expected[entry]);
const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
async function lane(entry){
  const worker=await connect();
  try {
    for(const [batch,bank] of [['original',faults],['updated',otherFaults]]){
      const item=bank.find(i=>i.id==='F04');
      const folder=join(output,batch,entry);
      await mkdir(folder,{recursive:true});
      const initial=await load(batch==='updated'?'recheck/'+entry+'-F04.json':
        (entry==='native'?'cross':'challenge')+'/F04.json');
      assert.equal(initial.entry,entry);
      const review=async frame=>{
        const page=frame.locator('main').page();
        await page.setViewportSize({width:375,height:812});
        const size=await dimensions(frame,375);
        const details=await checkPage(frame,item);
        const clipped=await frame.locator('.record, .record span, .record strong').evaluateAll(nodes=>
          nodes.filter(node=>node.scrollWidth>node.clientWidth+1 && node.clientWidth>0 ||
            node.scrollHeight>node.clientHeight+1 && node.clientHeight>0).map(node=>node.innerText));
        assert.deepEqual(clipped,[]);
        await page.screenshot({path:join(folder,'375.png'),fullPage:true});
        return {pass:true,size,details,clipped};
      };
      const result=await exercise({browser,entry,item,worker,output:folder,review});
      result.identicalSource=initial.sourceHash===result.sourceHash && !!initial.sourceHash;
      await writeFile(join(folder,'result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
      console.log(batch,entry,result.identicalSource,result.special,result.problems);
      assert.ok(result.identicalSource && result.special?.pass && !result.problems.length);
    }
  } finally {await worker.end();}
}
try {
  for(const result of await Promise.allSettled(Object.keys(expected).map(lane)))
    if(result.status==='rejected') throw result.reason;
} finally {await browser.close();}
// end
