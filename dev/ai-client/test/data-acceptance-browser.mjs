// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {connect,staticAsset,url,digest,live} from './independent/transport.mjs';
import {exercise} from './independent/flow.mjs';
import {modelFor} from './data-acceptance-model.mjs';
import {start} from './independent/service.mjs';

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const [output,bank,ui]=process.argv.slice(2);
assert.ok(output && ui && (!!bank===live));
const pilot=[
  {id:'QA01',kind:'simple',title:'金属备料',prompt:'做一张金属备料看板。合计 3.90 kg，铸造 2.4 kg，流转 1.5 kg。分项达到 2.4 kg 时显示「超限」。',
    metric:'合计',unit:'kg',value:'3.90',items:['铸造','流转'],values:[2.4,1.5],hints:['','超限',''],
    drafts:[{0:{unit:'g',text:'3.9'},1:{text:'2.1'}},{1:{hint:''},2:{hint:'超限'}}],
    expect:[{label:'合计',check:'单位'},{label:'铸造',check:'应显示'}]},
  {id:'QA02',kind:'simple',title:'班次计量',prompt:'做班次计量。早班 0.1 吨，晚班 0.2 吨。总量=早班+晚班。',
    metric:'总量',unit:'吨',value:0.3,items:['早班','晚班'],values:[0.1,0.2],
    drafts:[{0:{text:'0.31'}}],expect:[{label:'总量',check:'合计'}]}
];
const tasks=live?(await import(pathToFileURL(resolve(bank)))).tasks:
  process.env.KF_REPLAY_DATA==='1'?(await import('./independent/data-new.mjs')).tasks:pilot;
const entries=['native','assistant'];
const expected={};
for (const entry of entries) {
  expected[entry]=digest(await readFile(ui+'-'+entry+'/index.html'));
  assert.equal(digest((await staticAsset(entry,url(entry))).body),expected[entry]);
}
await mkdir(output);
const fixtureHash=digest(await readFile(new URL('./data-acceptance-model.mjs',import.meta.url)));
await writeFile(join(output,'baseline.json'),JSON.stringify({expected,live,fixtureHash,tasks,started:new Date()},null,2),{flag:'wx'});
function local() {
  let server,model;
  return {async call(name,...args) {
    if (name==='open') {
      const [entry,item,project]=args;
      model=modelFor(item);
      server=await start({native:resolve(process.env.KF_EVAL_SRC),assistant:resolve('dev/ai-client/src'),
        runtime:resolve('dev/ai-client/runtime'),entry,project,generate:model});
    } else if (name==='close') {await server?.close();server=null;return model?.calls || [];}
    else return server.request(...args);
  },async end(){await server?.close();}};
}
async function review(frame,item) {
  const actual=await frame.locator('.summary,.record').evaluateAll(list=>list.map(node=>({
    label:node.querySelector('.metric-label,.name').innerText,
    amount:node.querySelector('.metric-value,.value').innerText,unit:node.querySelector('.unit').innerText,
    hint:node.querySelector('em')?.innerText || ''
  })));
  assert.deepEqual(actual,[item.metric,...item.items].map((label,i)=>({label,
    amount:String([item.value,...item.values][i]),unit:item.unit,hint:item.hints?.[i] || ''})));
  return {pass:true,actual};
}
const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
async function lane(entry) {
  const worker=live?await connect():local();
  try {
    for (const item of tasks) {
      // Capture what the customer was told before save. A correct fixture by
      // itself cannot establish that all of its fields were actually checked.
      let receipt='';
      const observedBrowser={async newContext(options) {
        const context=await browser.newContext(options);
        context.on('page',page=>page.on('console',msg=>{
          if (msg.text().startsWith('kf-data-receipt ')) receipt=msg.text().slice(16);
        }));
        await context.addInitScript(()=>{
          if (top!==window) return;
          window.addEventListener('click',event=>{
            if (!event.target.closest('.draft-save')) return;
            console.log('kf-data-receipt '+document.body.innerText.split('\n').filter(line=>
              line.includes('已在模拟预览核对') || line.includes('请手动核对')).join(' '));
          },true);
        });
        return context;
      }};
      const result=await exercise({browser:observedBrowser,entry,item,worker,output,review});
      result.receipt=receipt;
      result.pass=receipt.includes('已在模拟预览核对 '+(item.items.length+1)+' 个字段') &&
        !receipt.includes('请手动核对') && (!item.hints || receipt.includes('阈值提示')) &&
        result.special?.pass===true && !result.exceptions.length && !result.problems.length &&
        result.edits.length===1+item.expect.length && result.edits.every(edit=>edit.type==='result') &&
        result.calls.filter(c=>c.stage==='patch').length===1+item.expect.length &&
        result.steps.at(-1)?.[0]==='end' && result.status?.status==='running';
      await writeFile(join(output,entry+'-'+item.id+'.json'),JSON.stringify(result,null,2),{flag:'wx'});
      console.log(entry,item.id,result.pass,result.ms,result.edits.length,receipt.slice(0,90),result.problems[0]?.reason?.slice(0,130) || '');
      if (!result.pass) process.exitCode=1;
    }
  } finally {await worker.end();}
}
try {
  const results=await Promise.allSettled(entries.map(lane));
  for(const result of results) if(result.status==='rejected') throw result.reason;
} finally {await browser.close();}
// end
