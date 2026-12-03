// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
import assert from 'node:assert/strict';
import test from 'node:test';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
const entry='src/App.vue', card='src/components/Status.vue', trend='src/pages/Trend.vue', added='src/pages/Brief.vue';
const project={template:2,name:'调度台',files:{[entry]:'<main><Status/></main>',[card]:'<p>原标题</p>',[trend]:'历史曲线'},bindings:{variables:[]}};
const input={file:entry,source:project.files[entry],paths:Object.keys(project.files),history:[],message:'新增交接页，更新状态标题，保留曲线',
  workspace:{outline:Object.keys(project.files).map(file=>({file,labels:[],uses:[],points:[]})),overrides:{[card]:'<p>原标题</p><!--未保存备注-->'}}};
const task=(file,kind)=>({file,kind,instruction:'完成该项修改',data:'none',points:[]});
const plan={intent:'edit',message:'交接页',keep:[trend],tasks:[task(added,'create'),task(card,'patch'),task(entry,'patch')]};
const call=(generate,request=input,signal)=>generateWorkspaceEdit(generate,request,project,undefined,signal);

test('仅对计划目标分文件生成，保留未保存原文和指定保留文件',async()=>{
  const stages=[];
  const result=await call(async req=>{
    stages.push(req.stage);
    if(req.stage==='plan'){assert.equal(req.source,'');assert.deepEqual(req.outline,input.workspace.outline);return plan;}
    assert.equal(req.historyAliases,undefined);assert.equal(req.source?.includes('历史曲线'),false);
    if(req.file===added)return {message:'新增',source:'<template>交接页</template>'};
    if(req.file===card){assert.match(req.source,/未保存备注/);return {message:'改标题',changes:[{before:'原标题',after:'状态'}]};}
    return {message:'挂载',changes:[{before:'<Status/>',after:'<Status/><Brief/>'}]};
  });
  assert.deepEqual(stages,['plan','create','patch','patch']);
  assert.deepEqual(result.files,{[added]:'<template>交接页</template>'});
  assert.equal(result.updated[card],'<p>状态</p><!--未保存备注-->');
  assert(!Object.hasOwn(result.updated,trend));
});
test('咨询只读相关文件，澄清或保留项冲突时不进入生成',async()=>{
  const result=await call(async req=>req.stage==='plan'?{intent:'answer',message:'解释曲线',read:[trend]}:
    (assert.deepEqual(req.related,{[trend]:'历史曲线'}),{message:'这是历史曲线。',source:'意外改写'}));
  assert.deepEqual(result,{message:'这是历史曲线。'});
  // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  assert.deepEqual(await call(async()=>({intent:'clarify',message:'请选目标页面'})),{message:'请选目标页面',clarification:{kind:'choice',key:'请选目标页面',options:[]}});
  // end
  await assert.rejects(call(async()=>({...plan,keep:[entry]})),/冲突/);
});
// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
test('规划只报告活动，咨询正文在完整回执前流出', async () => {
  const events = [];
  const receive = (text, meta) => events.push(meta || text);
  const result = await generateWorkspaceEdit(async request => {
    if (request.stage === 'plan') {
      assert.equal(request.onDelta, undefined);
      request.onProcessing('plan');
      return {intent:'answer', message:'计划内容', read:[trend]};
    }
    request.onDelta('{"message":"正在回答');
    return {message:'正在回答问题'};
  }, input, project, receive);
  assert.deepEqual(events, [{activity:'processing', operation:'plan'}, '{"message":"正在回答']);
  assert.deepEqual(result, {message:'正在回答问题'});
});
// end
test('中途停止、文件无法定位和选区越界不产生半份回执',async()=>{
  const stop=new AbortController();
  await assert.rejects(call(async req=>{
    if(req.stage==='plan')return plan;
    stop.abort();return {source:'部分',message:'忽略'};
  },input,stop.signal),{name:'AbortError'});
  await assert.rejects(call(async req=>req.stage==='plan'?plan:req.stage==='create'?{source:'新增',message:'新增'}:
    {changes:[{before:'不存在',after:'更改'}]}),/唯一定位/);
  await assert.rejects(call(async()=>plan,{...input,selection:'标题',range:{start:6,end:15}}),/冲突/);
  assert.equal(project.files[card],'<p>原标题</p>');
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
test('空工程从同一规划入口交付单文件或挂载后的多文件，交付清单仅覆盖本轮改动', async () => {
  const empty = {template:2, name:'新建工程', files:{[entry]:'<template><main /></template>'}, bindings:{variables:[]}};
  const request = {file:entry, source:empty.files[entry], paths:[entry], message:'值班台',
    workspace:{outline:[{file:entry,labels:[],uses:[],points:[]}], overrides:{}}};
  for (const complex of [false,true]) {
    const tasks = [...(complex ? [task(card,'create')] : []),task(entry,'patch')];
    const stages = [];
    const response = await generateWorkspaceEdit(async step => {
      stages.push(step.stage);
      if (step.stage==='plan') return {intent:'edit',message:'生成值班台',tasks};
      if (step.stage==='create') return {source:'<template><p>值班台</p></template>'};
      return {changes:[{before:'<main />',after:complex ? '<main><Status /></main>' : '<main>值班</main>'}]};
    },request,empty);
    assert.deepEqual(stages,complex ? ['plan','create','patch'] : ['plan','patch']);
    assert.deepEqual(Object.keys(response.files),complex ? [card] : []);
    assert.deepEqual(response.review,tasks.map(({file,data})=>({file,data,rawTrend:false})));
    assert.equal(empty.files[entry],request.source);
  }
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
test('仅重试格式错误的当前文件，保留已生成的兄弟文件，服务错误直接返回', async()=>{
  const {ModelDocumentError}=await import('../src/chat.mjs');
  const calls=[];
  const response=await call(async req=>{
    calls.push(req.stage==='plan'?'plan':req.file);
    if(req.stage==='plan')return plan;
    if(req.file===added)return {source:'<template>值班</template>'};
    if(req.file===card && calls.filter(x=>x===card).length===1)throw new ModelDocumentError('回复被截断');
    if(req.file===card){assert.match(req.message,/被截断/);return {changes:[{before:'原标题',after:'新标题'}]};}
    return {changes:[{before:'<Status/>',after:'<Brief/><Status/>'}]};
  });
  assert.deepEqual(calls,['plan',added,card,card,entry]);
  assert.match(response.files[added],/值班/);
  let attempts=0;
  await assert.rejects(call(async req=>{
    if(req.stage==='plan')return plan;
    attempts++;
    throw Error('上游不可用');
  }),/上游不可用/);
  assert.equal(attempts,1);
});
test('候选文件修正直接核对当前源码与目标，不能重排或改动其他组件',async()=>{
  const repair={...input,file:card,source:input.workspace.overrides[card],workspace:{...input.workspace,repairFile:card}};
  const response=await call(async r=>{assert.equal(r.stage,'patch');assert.equal(r.file,card);return {changes:[{before:'原标题',after:'修正'}]};},repair);
  assert.deepEqual(Object.keys(response.updated),[card]);
  await assert.rejects(call(()=>assert.fail(),{...repair,workspace:{...repair.workspace,repairFile:entry}}),/只能修正/);
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
test('工程变量澄清按真实来源列项，点击或手输后保持原需求与精确别名',async()=>{
  const {resolveQuestionPoints,plannerQuestion}=await import('../src/edit-clarification.mjs');
  const points=[{alias:'Tag1',tag:'Tag1',source:'东站'},{alias:'回水温度',tag:'Tag1',source:'西站'}];
  const message='首页显示 Tag1 的实时读数，标题用晨检';
  const request={...input,message};
  const response=await generateWorkspaceEdit(req=>{assert.equal(req.stage,'plan');return {intent:'edit',message:'显示读数',tasks:[{...task(entry,'patch'),data:'realtime',points:['Tag1']}]};},request,{...project,bindings:{variables:points}});
  const c=response.clarification;assert.deepEqual(c.options.map(o=>[o.label,o.detail]),[['Tag1','东站 / Tag1'],['回水温度','西站 / Tag1']]);
  for(const [answer,picked] of [['回水温度',true],['用西站的那个，数字加粗',false]]){
    const decisions=[{kind:'point',key:'Tag1',answer,picked}];let expectedGoal;
    const result=await generateWorkspaceEdit(async req=>{
      if(req.stage==='plan'){
        expectedGoal=req.message;assert.match(expectedGoal,/西站\/Tag1/);assert.match(expectedGoal,/标题用晨检/);
        if(!picked)assert.match(expectedGoal,/数字加粗/);
        return {intent:'edit',message:'更新首页',tasks:[{...task(entry,'patch'),data:'realtime',points:['Tag1']}]};
      }
      assert.equal(req.goal,expectedGoal);assert.match(req.message,/回水温度/);
      return {changes:[{before:request.source,after:'<script setup>import {usePoint} from "@kf/client";const p=usePoint("回水温度")</script><template><p>{{p?.value}}</p></template>'}]};
    },{...request,workspace:{...request.workspace,decisions}},{...project,bindings:{variables:points}});
    assert.match(result.source,/usePoint\("回水温度"\)/);
  }
  const styling=await generateWorkspaceEdit(async r=>r.stage==='plan'
    ? {intent:'edit',message:'标题',tasks:[task(entry,'patch')]}
    : {changes:[{before:'<Status/>',after:'<h1>交班</h1><Status/>'}]},
    {...request,message:'首页显示 Tag1 的实时读数，这次只把标题换成交班'}, {...project,bindings:{variables:points}});
  assert.match(styling.source,/交班/);
  assert(!resolveQuestionPoints(message,[points[0]],[]).question);
  assert(!resolveQuestionPoints('如何显示 Tag1 的实时读数',points,[]).question);
  assert.equal(resolveQuestionPoints('显示工程变量名为 Tag1 的实时值',points,[]).resolved[0].source,'东站');
  assert(!resolveQuestionPoints('显示西站 / Tag1 的实时数据',points,[]).question);
  assert.equal(resolveQuestionPoints(message,points,[{kind:'point',key:'Tag1',answer:'Tag1',picked:false}]).resolved[0].source,'东站');
  assert(resolveQuestionPoints(message,points,[{kind:'point',key:'Tag1',answer:'我没想好',picked:false}]).question);
  const options=plannerQuestion({message:'使用哪页？',choices:[entry,'src/pages/不存在.vue',entry]},new Map([[entry,{}]]));
  assert.deepEqual(options.clarification.options.map(o=>o.value),[entry]);
});
// end
