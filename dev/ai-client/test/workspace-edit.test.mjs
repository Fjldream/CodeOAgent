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
  assert.deepEqual(await call(async()=>({intent:'clarify',message:'请选目标页面'})),{message:'请选目标页面'});
  await assert.rejects(call(async()=>({...plan,keep:[entry]})),/冲突/);
});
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
