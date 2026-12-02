// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
import assert from 'node:assert/strict';
import test from 'node:test';
import {generatePointEdit} from '../src/point-edit.mjs';

const file = 'src/App.vue', source = '<template><main/></template>';
const project = {template:2, files:{[file]:source},bindings:{variables:[
  {alias:'温度', source:'A', tag:'Tag1', ref:'private', appId:'private'},
  {alias:'湿度', source:'B', tag:'Tag1'}, {alias:'Tag10',source:'A',tag:'Tag10'}
]}};
const component = alias => '<script setup>import {usePoint as point} from "@kf/client"; const sample=point(' +
  JSON.stringify(alias) + ')</script><template>{{ sample?.value }} {{ sample?.sourceTime }}</template>';
const run = (message, generate, current = project) => generatePointEdit(generate,{message,file,source},current);

test('精确工程名、来源限定名称和多变量分别核对，仅向模型提供工程目录字段', async()=>{
  for (const [message,alias] of [['显示温度的实时数据','温度'],['显示 A/Tag1 的实时数据','温度'],['显示 Tag10 的实时数据','Tag10']]) {
    const reply = await run(message,async input=>{
      assert.deepEqual(Object.keys(input.projectPoints[0]), ['alias','tag','source']);
      return {message:'好了',file,source:component(alias)};
    });
    assert.equal(reply.source,component(alias));
  }
  const reply = await run('显示温度和湿度的实时数据',async()=>({message:'已经绑定',file,source:component('温度')}));
  assert.equal(reply.source,undefined);assert.match(reply.message,/未通过/);
});
test('原始点重名或缺失时不应用改稿，提供准确候选或补点入口',async()=>{
  for (const [message,pattern] of [['显示 Tag1 的实时数据',/温度（A）.*湿度（B）/],['显示 Missing 的实时数据',/找不到「Missing」/]]) {
    const reply=await run(message,async()=>({message:'已绑',file,source:component('温度')}));
    assert.match(reply.message,pattern);assert.equal(reply.file,undefined);
  }
  const chinese=await run('把冷冻柜的温度接到卡片上',async()=>({message:'完成',realtimePoints:['冷冻柜温度'],file,source}));
  assert.match(chinese.message,/找不到「冷冻柜温度」/);
});
test('默认点、历史调用、注释、未使用的变量和孤立组件均不能成为实时引用凭据',async()=>{
  for (const bad of [
    '<template>温度 {{42}}</template>',
    component('温度').replace('usePoint as','queryHistory as'), component('温度').replaceAll('sample?.','other?.'),
    '<script setup>import {usePoint} from "@kf/client"; /* usePoint("温度") */</script><template/>',
    '<script setup>import {usePoint} from "@kf/client"; usePoint("温度");</script><template/>',
    '<script setup>import {useClientData} from "./client-data.js";const {point}=useClientData()</script><template>{{point?.value}}</template>']) {
    let calls=0;
    const reply=await run('显示温度的实时数据',async()=>{calls++;return {message:'已绑定',file,source:bad,files:{'src/components/Unused.vue':component('温度')}}});
    assert.equal(calls,2);assert.equal(reply.source,undefined);assert.match(reply.message,/未通过/);
  }
  const child = 'src/components/Card.vue';
  const reply = await run('显示温度的实时数据',async input=>input.pointCorrection ?
    {message:'修正',file,source:'<script setup>import Card from "./components/Card.vue"</script><template><Card/></template>',files:{[child]:component('温度')}} :
    {message:'已完成',file,source});
  assert.equal(reply.files[child],component('温度'));
});
test('指导、纯样式和旧的默认点模板保留原有行为',async()=>{
  const advice={message:'指导'};
  assert.deepEqual(await run('如何显示温度的实时数据',async()=>advice),advice);
  assert.deepEqual(await run('把温度字体放大',async()=>advice),advice);
  assert.deepEqual(await run('显示 Tag1 的实时数据',async input=>{assert.equal(input.projectPoints,undefined);return advice;},{template:1}),advice);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
import {readVariableSamples} from '../src/native-data.mjs';
test('KingSCADA 文本质量及毫秒源时间可以读取，逐点错误和权限拒绝不伪造样本',()=>{
  const points=[{alias:'冷库温度',tag:'Probe',type:'3',unit:'°C'}];
  const row={N:'Probe',T:'2026-12-02 10:20:30.123',V:0,Q:'Good',ErrCode:0};
  const read = r=>readVariableSamples({errorCode:0,data:[r]},points,'+08:00')['冷库温度'];
  assert.deepEqual(read(row),{value:0,quality:'Good',unit:'°C',sourceTime:'2026-12-02T02:20:30.123Z'});
  assert.equal(read({...row,ErrCode:9}).value,null);
  assert.throws(()=>readVariableSamples({errorCode:-1,message:'授权信息异常'},points,'+08:00'),/授权/);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
test('已有的其他区域和只导入但未渲染的卡片不能替新区域证明已绑点',async()=>{
  const child='src/components/Existing.vue';
  const root='<script setup>import Existing from "./components/Existing.vue"</script><template><Existing/></template>';
  const current={...project,files:{[file]:root,[child]:component('温度')}};
  const wrong=root.replace('<Existing/>','<Existing/><span>42</span>');
  const reply=await generatePointEdit(async()=>({message:'新区域已绑定',file,source:wrong}),{message:'新区域显示温度的实时数据',file,source:root},current);
  assert.equal(reply.file,undefined);
  const unused=await run('显示温度的实时数据',async()=>({message:'已绑定',file,source:root.replace('<Existing/>','<span>42</span>'),files:{[child]:component('温度')}}));
  assert.equal(unused.file,undefined);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
test('复合改稿保留其他交付的说明，只为已核对的实时引用出具回执',async()=>{
  const reply=await run('显示温度的实时数据并调整导航',async()=>({file,source:component('温度'),message:'已调整导航。已经帮你绑定了点位。'}));
  assert.match(reply.message,/已调整导航/);assert.match(reply.message,/引用工程变量 温度/);
  assert.doesNotMatch(reply.message,/绑定了点位/);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
import {historyEditTargets} from '../../../devFront/src/ai-client/variable-usage.js';
import {requestsHistoryData} from '../src/history-edit.mjs';
import {applyFragmentChanges} from '../src/chat.mjs';

test('历史请求定位实际渲染的曲线，多个候选保留选择，新增和咨询不接手旧曲线', () => {
  const child = 'src/components/Temperature.vue';
  const second = 'src/components/Humidity.vue';
  const plot = alias => component(alias).replace('</template>','<svg><polyline/></svg></template>');
  const root = '<script setup>import T from "./components/Temperature.vue";import H from "./components/Humidity.vue"</script><template><T/></template>';
  const files = {[file]:root,[child]:plot('温度'),[second]:plot('湿度')};
  const ask = '曲线按历史数据查询接口查上来';
  assert.ok(requestsHistoryData(ask));
  assert.equal(requestsHistoryData('历史曲线的颜色改为红色'),false);
  assert.equal(requestsHistoryData('如何查询历史数据'),false);
  assert.equal(requestsHistoryData('把历史查询按钮的颜色改成蓝色'),false);
  assert.equal(requestsHistoryData('可以查询历史数据吗'),false);
  assert.deepEqual(historyEditTargets(files,file,project.bindings.variables,ask),[child]);
  files[file]=root.replace('<T/>','<T/><H/>');
  assert.deepEqual(historyEditTargets(files,file,project.bindings.variables,ask),[child,second]);
  assert.deepEqual(historyEditTargets(files,file,project.bindings.variables,'温度的曲线按历史数据查询'),[child]);
  assert.deepEqual(historyEditTargets(files,file,project.bindings.variables,'再添加历史曲线'),[]);
});

test('历史查询按已选曲线的变量和范围核查，实时数据、虚构函数和未消费的查询不能交付', async () => {
  const original = component('温度');
  const input = {file,source:original,message:'曲线按历史数据查询接口查上来'};
  const current = {...project,files:{[file]:original}};
  const query = '<script setup>import {queryHistory as history} from "@kf/client";' +
    'const load=async(start,end)=>{const response=await history("温度",start,end);return response.points}</script><template><button @click="load"/></template>';
  const candidate = async src => generatePointEdit(async req=>{
    assert.deepEqual(req.historyAliases,['温度']);
    return {file,source:src,message:'已接入'};
  },input,current);
  for (const bad of [original,query.replace('"温度"','"湿度"'),query.replace(',start,end);',');'),
      query.replace('return response.points','return []'),query.replace('@kf/client','./other')]) {
    assert.equal((await candidate(bad)).source,undefined);
  }
  assert.equal((await candidate(query)).source,query);
  const unknown = await run('显示 Unregistered 的历史数据',async()=>assert.fail());
  assert.match(unknown.message,/找不到「Unregistered」/);
  assert.equal(applyFragmentChanges('one\ntwo\nthree\nfour',[{before:'one',through:'three',after:'new'}]),'new\nfour');
  assert.throws(()=>applyFragmentChanges('one two two',[{before:'one',through:'two',after:'new'}]),/唯一定位/);
});
// end
