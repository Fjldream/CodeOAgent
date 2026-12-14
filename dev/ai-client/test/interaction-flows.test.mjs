// modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateWorkspaceEdit,planPrompt} from '../src/workspace-edit.mjs';
import {normalizeInteraction,withInteractionChecks} from '../src/interaction-checks.mjs';
import {list,detail,filters,summary,original,broken,valid,goal,review,faults,generateFixture} from './interaction-flow-fixture.mjs';

const frontend=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;
const checks=review.flatMap(item=>item.checks || []);
test('多步验收计划有界，不接受脚本、重复样本、任意选择器和写入按钮',async ()=>{
  const [pagination,route,combined,linkage]=checks;
  const reply=await generateFixture(generateWorkspaceEdit);
  assert.deepEqual(reply.review.flatMap(item=>item.checks || []),checks);
  assert.deepEqual({...reply.updated,[reply.file]:reply.source},broken);
  for (const check of checks) assert(planPrompt.includes(check.kind));
  for (const malformed of [
    {...pagination,before:pagination.expect},{...pagination,steps:['run']},{...route,key:'__proto__'},
    {...route,samples:Array(2).fill(route.samples[0])},{...route,samples:[{row:'a',value:'1',expect:'ok',selector:'body'},route.samples[1]]},
    {...combined,submit:'确认写入'},{...combined,conditions:[null,{}]},
    {...linkage,states:[...linkage.states,...linkage.states]},{...linkage,regions:['区域','区域']},
    {...linkage,states:[{target:'查询',expect:['只有一个']},linkage.states[1]]}
  ]) assert.equal(normalizeInteraction(malformed),undefined);
  const bounded=withInteractionChecks([{file:list,checks},{file:detail,checks}]);
  assert.equal(bounded[1].checks.length,2);
  assert.equal(bounded[1].unverifiedInteraction,true);
});

async function preview(t) {
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/flow-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>原始工作台</main>'}));
  await page.goto(new URL('/flow-test',frontend).href);
  return page;
}

const browserOptions={skip:!frontend || !executablePath,timeout:120000};
test('实点四项交互，逐次修复五处独立问题，接回保留已修内容并按原条件复验',browserOptions,async t=>{
  const page=await preview(t);
  const result=await page.evaluate(async ({original,broken,review,faults,goal,list})=>{
    const {reviewInteractions}=await import('/src/ai-client/interaction-review.js');
    const {verifyWithRepairs,checkpointCandidate,restoreCandidate}=await import('/src/ai-client/candidate-repair.js');
    const signal=new AbortController().signal;
    let edits={...broken},reply={file:list,workspaceResult:true,review},last,checkpoint;
    const calls=[];
    const inspect=async()=>{
      last=await reviewInteractions({...original,...edits},{schema:2},reply.review,goal,signal);
      return last.findings;
    };
    const run=()=>verifyWithRepairs({signal,checkCurrent(){},inspect,sourceFor:path=>edits[path],
      canRepair:path=>Object.hasOwn(edits,path),
      checkpoint:findings=>{
        checkpoint=checkpointCandidate(reply,edits,original,original,'bindings',findings);
        if (calls.length===2 && !paused) throw new Error('模拟断线');
      },
      repair:async(file,message)=>{
        const fault=faults[calls.length];
        if (!fault || fault.file!==file || !message.includes(fault.hint) ||
            last.findings[0].signature!=='interaction/'+fault.signature) throw Error(JSON.stringify({calls,last}));
        calls.push(file);
        edits[file]=edits[file].replace(fault.wrong,fault.correct);
      }});
    let paused=false;
    try { await run(); } catch (error) {
      if (error.message!=='模拟断线') throw error;
      paused=true;
      reply=restoreCandidate(JSON.parse(JSON.stringify(checkpoint)),original,original,'bindings');
      edits={...reply.updated,[reply.file]:reply.source};
      await run();
    }
    return {calls,paused,edits,last,frames:document.querySelectorAll('iframe').length,body:document.body.innerText};
  },{original,broken,review,faults,goal,list});
  assert.deepEqual(result.calls,[list,list,detail,filters,summary]);
  assert.equal(result.paused,true);
  assert.deepEqual(result.edits,valid);
  assert.deepEqual(result.last.findings,[]);
  assert.match(result.last.notes.join(''),/返回原页.*deviceId.*逐项撤销.*同步变化/);
  assert.equal(result.frames,0);
  assert.equal(result.body,'原始工作台');
});

test('翻页返回、撤销单个筛选、状态切回均需实际恢复，拒绝伪详情、写入和错误页码',browserOptions,async t=>{
  const page=await preview(t);
  const result=await page.evaluate(async ({original,valid,checks,list,filters,summary})=>{
    const {reviewInteractions}=await import('/src/ai-client/interaction-review.js');
    const run=(file,code,check)=>reviewInteractions({...original,...valid,[file]:code},{schema:2},
      [{file,checks:[check]}],'',new AbortController().signal);
    const [pagination,route,combined,linkage]=checks;
    const element=valid[list].replace("import {ref,inject} from 'vue'", "import {ref,inject} from 'vue';import {ElPagination} from 'element-plus';import 'element-plus/dist/index.css'")
      .replace(/<button :disabled="page===1"[\s\S]*?下一页<\/button>/,
        '<ElPagination v-model:current-page="page" :page-size="2" :total="3" layout="prev, pager, next" />');
    const elementResult=await run(list,element,pagination);
    const back=await run(list,valid[list].replace('@click="page=1"','@click="page=2"'),pagination);
    const number=await run(list,valid[list].replace('{{page}}','1'),pagination);
    const wrongRoute=await run(list,valid[list].replace("visit('detail'","visit('devices'"),route);
    const reset=await run(filters,valid[filters].replace('v-model="type"', `@change="type='水泵'"`),combined);
    const stale=await run(summary,valid[summary].replace('period=i','period=i || period'),linkage);
    const unsafe=await run(list,valid[list].replace('>下一页<','>确认报警<'),{...pagination,target:'确认报警'});
    const unsupported=await run(list,valid[list],{...route,destination:'other'});
    const repeated=await run(filters,valid[filters],{...combined,expect:'不存在的记录'});
    return {elementResult,back,number,wrongRoute,reset,stale,unsafe,unsupported,repeated,frames:document.querySelectorAll('iframe').length};
  },{original,valid,checks,list,filters,summary});
  assert.deepEqual(result.elementResult.findings,[]);
  assert.match(result.elementResult.notes.join(''),/返回原页/);
  assert.match(result.back.findings[0].signature,/pagination\/0\/back/);
  assert.match(result.number.findings[0].signature,/pagination\/0\/next/);
  assert.match(result.wrongRoute.findings[0].signature,/drilldown\/0\/route/);
  assert.match(result.reset.findings[0].signature,/combined\/0\/remove1/);
  assert.match(result.stale.findings[0].signature,/linkage\/0\/state3-/);
  for (const report of [result.unsafe,result.unsupported,result.repeated]) {
    assert.deepEqual(report.findings,[]);
    assert.match(report.notes.join(''),/手动核对/);
    assert.doesNotMatch(report.notes.join(''),/已在模拟预览中验证/);
  }
  assert.equal(result.frames,0);
});

test('当前空工程的 usePageNavigation 实传 filters，Element Plus 组合筛选可以按原条件恢复',browserOptions,async t=>{
  const page=await preview(t);
  const {readFile}=await import('node:fs/promises');
  const files={...original,...valid};
  for (const name of ['App.vue','main.js','layouts/AppLayout.vue','styles/base.css','styles/theme.css','composables/usePageNavigation.js']) {
    files['src/'+name]=await readFile(new URL('../blank/application/'+name,import.meta.url),'utf8');
  }
  for (const name of [list,detail]) {
    files[name]=files[name].replace('<script setup>',`<script setup>
      import {usePageNavigation} from '../../composables/usePageNavigation.js'`)
      .replace("inject('visit')","usePageNavigation().navigate");
  }
  files[filters]=files[filters]
    .replace('<input aria-label="所在区域" v-model="area">','<el-input aria-label="所在区域" v-model="area"/>')
    .replace(/<select .*?<\/select>/,'<el-select aria-label="设备类型" v-model="type"><el-option label="全部" value="全部"/><el-option label="水泵" value="水泵"/></el-select>');
  const report=await page.evaluate(async ({files,review,goal})=>{
    const {reviewInteractions}=await import('/src/ai-client/interaction-review.js');
    return reviewInteractions(files,{schema:2},review,goal,new AbortController().signal);
  },{files,review,goal});
  assert.deepEqual(report.findings,[]);
  assert.match(report.notes.join(''),/返回原页.*deviceId.*逐项撤销.*同步变化/);
});
// end
