// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dutyIntent,dutyKinds,resolveDutyTarget} from '../../../devFront/src/ai-client/duty-targets.mjs';
import {verifyWithRepairs} from '../../../devFront/src/ai-client/candidate-repair.js';
import {modelFor,dutyTask} from './duty-model.mjs';

const point={kind:'point',title:'配料设定值',source:'plant',alias:'temperature',unit:'℃',id:'TT01',fault:'none'};
const alarm={kind:'alarm',title:'温升告警',source:'boiler',id:'AA01',fault:'none'};
const fixture=item=>modelFor(dutyTask(item)).fixture.bindings;
test('独立于模型声明发现读写入口，登记身份优先于生成代码',()=>{
  assert.deepEqual(dutyKinds("import {writePoint as submit} from '@kf/client'"),['point']);
  assert.deepEqual(dutyKinds('sdk.ackAlarmCondition(source,event.id)'),['alarm']);
  assert.deepEqual(dutyKinds('usePoint("V")','查看实时值和历史报警'),[]);
  assert.deepEqual(dutyKinds('','删除报警确认按钮'),[]);
  const intent=dutyIntent('展示明细',[{text:'客户答复：修改 temperature 的设定值'}]);
  assert.deepEqual(dutyKinds('',intent),['point']);
  const bindings=fixture(point);
  const {target}=resolveDutyTarget('point',bindings,intent,'',['temperature_spare']);
  assert.equal(target.alias,point.alias);
  assert.equal(resolveDutyTarget('point',bindings,'','',[],target).target.alias,point.alias);
  assert.match(resolveDutyTarget('point',bindings,'','').manual,/多个/);
  bindings.variables[0].ref='swapped';
  assert.match(resolveDutyTarget('point',bindings,'','',[],target).manual,/缺少/);
  bindings.variables[0].sourceId='another';
  assert.match(resolveDutyTarget('point',bindings,'','',[],target).manual,/缺少/);
  const sources=fixture(alarm);
  assert.equal(resolveDutyTarget('alarm',sources,'只看 boiler','"boiler_standby"').target.source,'boiler');
  assert.equal(resolveDutyTarget('alarm',sources,'','"boiler_standby"').target.source,'boiler_standby');
  assert.match(resolveDutyTarget('alarm',sources,'','').manual,/多个/);
  const original=resolveDutyTarget('alarm',sources,'boiler','').target;
  sources.dataSources[0].liveAlarm.ref='new-ref';
  assert.match(resolveDutyTarget('alarm',sources,'','',[],original).manual,/缺少/);
});

test('不同岗位故障继续修，同一问题的文案变化不重置上限',async()=>{
  let fixes=0;
  await assert.rejects(verifyWithRepairs({canRepair:()=>true,signal:new AbortController().signal,checkCurrent(){},
    inspect:async iteration=>[{file:'src/App.vue',signature:'duty/home/point/'+(['permission','target'][iteration-1] || 'readback'),
      message:'岗位操作核对失败'+iteration}],repair:()=>{fixes++;}}),/已尝试修复 3 次/u);
  assert.equal(fixes,5);
});

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const url=process.env.KF_WORKBENCH_URL;
test('隔离岗位核对与续改保护',{skip:!url || !process.env.KF_AI_CHROME,timeout:80000},async t=>{
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/duty-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>原工程</main>'}));
  await page.goto(new URL('/duty-test',url).href);
  const invalid='<script setup>import {getSetpointPermission as grant, writePoint} from "@kf/client";'+
    'import {onMounted} from "vue";onMounted(()=>grant("plant","temperature"))</script>'+
    '<template><main><input type="number" aria-label="设定值"><button>提交设定值</button></main></template>';
  async function review(source,previous,abort=false,bindings=fixture(point),shared=false) {
    return page.evaluate(async ({source,previous,abort,bindings,shared})=>{
      const {createDutyAcceptance}=await import('/src/ai-client/duty-review.js');
      const files={'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');",
        'src/App.vue':'<script setup>import Panel from "./Panel.vue"</script><template><Panel/></template>',
        'src/Panel.vue':source};
      if (shared) Object.assign(files,{
        'src/App.vue':'<script setup>import Panel from "./Panel.vue";import {pages,defaultPageId} from "./pages.js";</script>'+
          '<template><Panel/><component :is="pages[0].component"/></template>',
        'src/pages.js':"import Home from './Home.vue';export const defaultPageId='overview';export const pages=[{id:'overview',title:'总览',component:Home}];",
        'src/Home.vue':'<template><main>内容区</main></template>',
      });
      const acceptance=createDutyAcceptance({goal:'核对一下 temperature',previous});
      window.bridges=0;
      const count=event=>{if(event.data?.channel==='kf-public-operation') window.bridges++;};
      window.addEventListener('message',count);
      const control=new AbortController();
      const pending=acceptance.inspect(files,['src/Panel.vue'],bindings,control.signal,()=>{});
      if (abort) control.abort();
      const findings=await pending.catch(error=>{if (error.name==='AbortError') return ['aborted'];throw error;});
      window.removeEventListener('message',count);
      return {findings,notes:acceptance.notes,expected:acceptance.expected,bridges:window.bridges,frames:document.querySelectorAll('iframe').length};
    },{source,previous,abort,bindings,shared});
  }
  await t.test('未声明的错误权限归属子组件，接回后删除入口不能过关',async()=>{
    const result=await review(invalid);
    assert.match(result.findings[0].signature,/^duty\/.*\/point\/permission/u);
    assert.equal(result.findings[0].file,'src/Panel.vue');
    assert.equal(result.bridges,0);
    const missing=await review('<template><main>无入口</main></template>',result.expected);
    assert.equal(missing.findings[0].file,'src/Panel.vue');
    assert.match(missing.findings[0].message,/岗位操作核对.*权限/u);
    assert.equal(missing.frames,0);
  });
  await t.test('覆盖公共布局，来源名唯一时接受名称，不允许同名误授权',async()=>{
    const bindings=fixture(point);
    bindings.dataSources[0].source='配料站';
    const source=invalid.replace('"plant"','"配料站"');
    const result=await review(source,undefined,false,bindings,true);
    assert.match(result.findings[0].signature,/^duty\/overview\/point\/permission/u);
    bindings.dataSources[1].source='配料站';
    const other=await review(source,undefined,false,bindings,true);
    assert.match(other.findings[0].signature,/target/u);
  });
  await t.test('未登记目标只说明待核对，关闭时回收临时预览',async()=>{
    const missing=await review(invalid,undefined,false,{});
    assert.match(missing.notes.join(''),/以下岗位操作待手动核对/u);
    assert.deepEqual(missing.findings,[]);
    const stopped=await review(invalid,undefined,true);
    assert.deepEqual(stopped.findings,['aborted']);
    assert.equal(stopped.frames,0);
    assert.equal(await page.locator('body').innerText(),'原工程');
  });
  await t.test('替身不能挂到普通模拟页、真实页或比较页',async()=>{
    assert.equal(await page.evaluate(async()=>{
      const {buildPreviewDocument}=await import('/src/ai-client/preview-build.js');
      const files={'src/main.js':"import {writePoint} from '@kf/client';"};
      const build=(live,verify,compare,enable)=>buildPreviewDocument(files,'guard',{},live,verify,undefined,compare,enable);
      const normal=build(undefined,false);
      if (normal.issues.length || normal.html.includes('window.__KF_DUTY_API__')) return false;
      return [[undefined,false],[{mode:'kf'},true],[undefined,true,{time:1,samples:new Map()}]].every(args=>{
        try {build(args[0],args[1],args[2],true);return false;} catch(error){return /隔离模拟/u.test(error.message);}
      });
    }),true);
  });
});
// end
