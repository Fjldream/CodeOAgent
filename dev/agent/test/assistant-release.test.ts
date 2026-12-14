// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readSmartClient} from '../runtime-observer/read-smart-client.js';
import {projectVariableReport, smartFilter} from '../src/smart-client-trace.ts';
import {smartClientGuide} from '../src/smart-client-guide.ts';
import {HttpError} from '../src/shared.ts';

const target = {origin:'https://app.example.test',projectId:'view',appId:'panel',nodeId:'node'};
const installed = {...target,releaseId:'v2'};
async function capture(selection:unknown) {
  return runInNewContext('(' + readSmartClient.toString() + ')(target,selection)', {
    target,selection,URL,AbortSignal,location:{origin:target.origin,pathname:'/'},
    sessionStorage:{getItem:()=> 'a'.repeat(64)},
    fetch:async (url:URL) => ({ok:true,json:async () => url.pathname === '/installed' ? installed :
      url.pathname === '/operation' ? {...installed,revision:'v2',value:{id:'17'}} :
        {...installed,mode:'kf',
          variables:Object.fromEntries(Array.from({length:25},(_,i)=>['V'+(i+1),{value:i===12 ? 0 : i}])),
          events:Array.from({length:11},(_,i)=>({point:'P'+(i+1),onset:'2026-12-12T09:00:00Z'}))}}),
  });
}
test('已配对运行页按当前对象取第 13 个变量与第 9 条报警，翻页无重复',async()=>{
  const focus = {aliases:['V13','V24'],points:['P9','P11']};
  const first = (await capture(focus)).snapshot;
  assert.equal(first.variables[0].alias,'V13');
  assert.equal(first.variables[0].value,0);
  assert.equal(first.events[0].point,'P9');
  const next = (await capture({...focus,page:2})).snapshot;
  const last = (await capture({...focus,page:3})).snapshot;
  assert.equal(new Set([...first.variables,...next.variables,...last.variables].map(item=>item.alias)).size,25);
  assert.equal(new Set([...first.events,...next.events].map(item=>item.point)).size,11);
  const selected = (await capture({...focus,term:'P9'})).snapshot;
  assert.equal(selected.variables.length,2);
  assert.equal(selected.events.length,2);
  const unknown = (await capture({term:'missing'})).snapshot;
  assert.equal(unknown.variables.length,0);
  assert.equal(unknown.events.length,0);
});

test('全工程变量按已保存引用分页，动态变量仅报告待核查，撤权丢弃结果',async()=>{
  const context={kind:'smart-client' as const,projectId:'view',object:'',dirty:true,
    smartClient:{file:'src/App.vue',revision:'v2'}};
  const draft = {projectId:'view',kind:'kf-ai-client',revision:'v2',
    files:{'src/App.vue':'<script setup>import {usePoint} from "@kf/client"; usePoint(name);</script>',
      'src/Pump.vue':'<script setup>import {usePoint} from "@kf/client"; usePoint("V13");</script>'},
    bindings:{variables:Array.from({length:32},(_,i)=>({alias:'V'+(i+1),tag:'hiddenTag'}))}};
  const reader={call:async()=>draft,require:async()=>{},allowed:async()=>false};
  const report=await projectVariableReport(reader,'t',context,false);
  assert.equal(report.total,32);
  assert.equal(report.partial,true);
  assert.ok(report.hasMore);
  assert.match(report.lines.join('\n'),/V13 · src\/Pump.vue:1/);
  assert.doesNotMatch(report.lines.join('\n'),/hiddenTag/);
  const missing=await projectVariableReport(reader,'t',context,true,smartFilter({page:2}));
  assert.equal(missing.total,31);
  assert.match(missing.lines.join('\n'),/V32 .*核实动态/);
  assert.throws(()=>smartFilter({page:-1}),{status:400});
  let count=0;
  await assert.rejects(projectVariableReport({...reader,require:async()=>{
    if (++count===2) throw new HttpError(403,'权限已回收');
  }},'t',context,false),{status:403});
});

test('工作台新入口与接手旧工作台均可找到联调方式',()=>{
  assert.match(smartClientGuide().steps.join('\n'),/草稿联调/);
  assert.match(smartClientGuide(['editing']).steps.join('\n'),/运行登录页/);
});
// end
