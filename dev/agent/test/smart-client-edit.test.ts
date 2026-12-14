// modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
import assert from 'node:assert/strict';
import test from 'node:test';
import { editSmartClient } from '../src/smart-client-edit.ts';
import { applyFragmentChanges } from '../../ai-client/src/chat.mjs';
import type { Center } from '../src/center.ts';
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
test('共享助手可为未定制工程首次创建登录外观，交付前核对工程版本', async () => {
  const file='src/login/appearance.json', revision='1'.repeat(32);
  const request = {file,source:'{}',message:'登录表单居中',revision,selection:'',history:[]};
  const project = {name:'厂区',projectId:'station',template:2,revision,files:{'src/App.vue':'<template>厂区</template>'}};
  let checks=0;
  const center={call:async () => { checks++; return project; }} as unknown as Center;
  const reply = await editSmartClient(center,'session','owner','station',request,'mock',async input => {
    assert.equal(input.stage,'login-appearance');
    return {message:'登录表单已居中。',appearance:{layout:'center'}};
  });
  assert.equal(reply.file,file);
  assert.deepEqual(JSON.parse(reply.source!),{layout:'center'});
  assert.equal(checks,2);
  assert.equal(reply.revision,revision);
});
// end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
test('共享助手单文件先问影响结果的选择，收到答复后先说明计划再流出改动', async () => {
  const file = 'src/App.vue', source = '<h1>能源</h1>';
  const request = {file,source,selection:'',revision:'a'.repeat(32),message:'调整能源标题',history:[],planEvents:true};
  const project = {name:'能源',projectId:'energy',revision:request.revision,files:{[file]:source}};
  const center = {call:async () => project} as unknown as Center;
  const question = '要显示哪个时段？';
  const plan = '我会把当前标题改为「本月用电」。';
  const stages:string[] = [];
  // modified by jinlong.feng at 2026-12-13 旧工程长测与验收归档
  const usageCalls:number[] = [];
  const notify = (_:string, event?:{activity?:string;file?:string;usage?:{calls:number}}) => {
    if (event?.activity === 'task-usage') usageCalls.push(event.usage!.calls);
    else stages.push(event?.activity || event?.file || '');
  };
  // end
  const first = await editSmartClient(center,'user','owner','energy',request,'model',async input => {
    assert.equal(input.stage,'brief');
    return {intent:'clarify',message:question,choices:['本月','今日']};
  },notify);
  assert.equal(first.clarification.options[0].label,'本月');
  // modified by jinlong.feng at 2026-12-13 旧工程长测与验收归档
  assert.equal(usageCalls.at(-1),1);
  // end
  assert.deepEqual(stages,[]);
  const decisions = [{kind:'choice',key:question,picked:true,answer:'本月'}];
  const final = await editSmartClient(center,'user','owner','energy',{...request,decisions},'model',async input => {
    assert.match(String(input.message),/客户答复：本月/);
    if (input.stage === 'brief') return {intent:'edit',message:plan};
    assert.deepEqual(stages,['plan',file]);
    assert.match(String(input.message),/本月用电/);
    return {message:'已改标题',file,source:'<h1>本月用电</h1>'};
  },notify);
  assert.equal(final.source,'<h1>本月用电</h1>');
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
test('单文件改颜色遇到执行确认会自动重排，再显示计划并改稿',async () => {
  const file = 'src/App.vue', source = '<h1 style="color:red">能源</h1>';
  const request = {file,source,selection:'',revision:'a'.repeat(32),message:'把标题改成蓝色',history:[],planEvents:true};
  const center = {call:async () => ({name:'能源',projectId:'energy',revision:request.revision,files:{[file]:source}})} as unknown as Center;
  const stages:string[] = [], activities:string[] = [];
  const result = await editSmartClient(center,'user','owner','energy',request,'model',async input => {
    stages.push(String(input.stage || 'write'));
    if (stages.length === 1) return {intent:'clarify',message:'确认开始修改吗？',choices:['确认','取消']};
    if (input.stage === 'brief') {
      assert.match(String(input.message),/执行确认/);
      return {intent:'edit',message:'我会把能源标题改为蓝色。'};
    }
    return {file,source:source.replace('red','blue'),message:'标题已改为蓝色。'};
  // modified by jinlong.feng at 2026-12-13 旧工程长测与验收归档
  },(_:string,event?:{activity?:string}) => {
    if (event?.activity && event.activity !== 'task-usage') activities.push(event.activity);
  });
  // end
  assert.deepEqual(stages,['brief','brief','write']);
  assert.deepEqual(activities,['repair','plan']);
  assert.equal(result.source,source.replace('red','blue'));
});
// end

test('复用已有模型时只发送选区，写回草稿前再次核对 3.32 权限和版本', async () => {
  const fragment='<h2>进水</h2>', source='<main>'+fragment+'</main>';
  const request={file:'src/App.vue', source, selection:'card', revision:'a'.repeat(32),message:'改标题',history:[],range:{start:6,end:6+fragment.length}};
  const project={name:'供水站', projectId:'station',revision:request.revision, files:{'src/App.vue':source}};
  let checks=0;
  const center={call:async (token:string,path:string)=>{assert.equal(token,'user-session');assert.equal(path,'/ai-client/projects/station');checks++;return project;}} as Center;
  const result=await editSmartClient(center,'user-session','actor','station',request,'test-model',async input=>{
    assert.equal(input.source,fragment);assert.equal(input.fragment,true);assert(!('token' in input));
    return {message:'已改',file:request.file,source:'<h2>出水</h2>'};
  });
  assert.equal(checks,2);assert.equal(result.source,'<main><h2>出水</h2></main>');assert.equal(result.model,'test-model');assert(result.requestId);
  await assert.rejects(editSmartClient(center,'user-session','actor','station',request,'test-model',async()=>{
    project.revision='b'.repeat(32);return {message:'改稿',file:request.file,source:fragment};
  }),{status:409});
  project.revision=request.revision;
  await assert.rejects(editSmartClient(center,'user-session','actor','station',{...request,file:'other'},'test-model',async()=>{throw Error('不得调用');}),{status:404});
  await assert.rejects(editSmartClient(center,'user-session','actor','station',{...request,range:{start:1,end:1000}},'test-model'),{status:400});
});
test('选区替换要求原文唯一且范围不交叠，保留其余绑定和格式',()=>{
  const input='<div data-kf-edit-id="rate">流量 {{point.value}}</div>';
  assert.equal(applyFragmentChanges(input,[{before:'流量',after:'瞬时流量'}]),input.replace('流量','瞬时流量'));
  assert.throws(()=>applyFragmentChanges('abcabc',[{before:'abc',after:'x'}]),/唯一/);
  assert.throws(()=>applyFragmentChanges('abc',[{before:'abc',after:'x'},{before:'bc',after:'z'}]),/重叠/);
  assert.equal(applyFragmentChanges(input,[]),input);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
test('空工程可以讨论、生成新组件或点选未保存组件，模型不能覆盖客户的其他文件', async () => {
  const file = 'src/App.vue', child = 'src/components/Metric.vue';
  const request = {file,source:'<template><main/></template>',revision:'a'.repeat(32),message:'生成页面',selection:'',history:[],paths:[file]};
  const project = {template:2,name:'测试工程',projectId:'blank',revision:request.revision,files:{[file]:request.source}};
  const center = {call:async ()=>project} as unknown as Center;
  const invoke = (generate:Parameters<typeof editSmartClient>[6],input=request)=>editSmartClient(center,'session','owner','blank',input,'model',generate);
  const guidance = await invoke(async input=>{assert.equal(input.projectMode,true);return {message:'讨论'};});
  assert(!('source' in guidance));
  const component = '<template><h2>读数</h2></template>';
  const generated = await invoke(async ()=>({message:'生成',file,source:request.source,files:{[child]:component}}));
  assert.deepEqual(generated.files,{[child]:component});
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
  const page = 'src/views/energy/EnergyPage.vue';
  const pageEdit = await invoke(async () => ({message:'新增能源页',file,source:request.source,files:{[page]:component}}));
  assert.deepEqual(pageEdit.files,{[page]:component});
// end
  await assert.rejects(invoke(async ()=>({message:'覆盖',file,source:request.source,files:{[child]:component}}),{...request,paths:[file,child]}),{status:422});
  const scoped = await invoke(async input=>{
    assert.equal(input.projectMode,false); assert.equal(input.source,'<h2>读数</h2>'); return {message:'改稿',file:child,source:'<h2>数值</h2>'};
  },{...request,file:child,paths:[file,child],source:component,selection:'vue.0',range:{start:10,end:21}} as typeof request);
  assert.equal(scoped.source,component.replace('读数','数值'));
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
test('旧空白模板按本次生成的引用补入通用表单，保留现存文件，普通改标题不会添加依赖', async () => {
  const file = 'src/App.vue', source = '<template><main/></template>', revision = 'a'.repeat(32);
  const project = {template:2,name:'旧工程',projectId:'previous',revision,files:{[file]:source}};
  const center = {call:async () => project} as unknown as Center;
  const request = {file,source,revision,message:'生成本地配置',selection:'',history:[],paths:[file]};
  const generatedSource = '<script setup>import KfLocalForm from "./KfLocalForm.vue"</script><template><KfLocalForm :fields="[]"/></template>';
  const invoke = (paths:string[],body:string) => editSmartClient(center,'session','actor','previous',{...request,paths},'model',async input => {
    assert((input.paths as string[]).includes('src/KfLocalForm.vue'));
    return {message:'已完成',file,source:body};
  });
  const added = await invoke([file],generatedSource);
  assert.match(added.files?.['src/KfLocalForm.vue'] || '', /function commit\(/);
  assert.match(added.files?.['src/local-form.js'] || '', /function useLocalForm\(/);
  const partial = await invoke([file,'src/local-form.js'],generatedSource);
  assert.deepEqual(Object.keys(partial.files || {}),['src/KfLocalForm.vue']);
  const title = await invoke([file],'<template><h1>标题</h1></template>');
  assert(!('files' in title));
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
test('仅凭当前工程和登录态读取本轮图，下一轮文字不会带上旧附件', async () => {
  const id='a'.repeat(64), revision='b'.repeat(32);
  const request={file:'src/App.vue', source:'<template/>', selection:'',revision,message:'按图做',history:[]};
  const calls:string[]=[];
  const center={call:async (token:string,path:string,query?:{id:string})=>{
    assert.equal(token,'ordinary'); calls.push(path);
    if(path.endsWith('/reference-image')) { assert.equal(query?.id,id); return {encoded:'personal-image'}; }
    return {name:'测试',projectId:'station',revision,files:{'src/App.vue':request.source}};
  }} as Center;
  for(const withImage of [true,false]) {
    await editSmartClient(center,'ordinary','owner','station',{...request,...(withImage && {referenceId:id})},'model',async args=>{
      assert.equal(args.referenceImage,withImage?'personal-image':undefined);
      assert(!('token' in args)); return {message:'说明'};
    });
  }
  assert.equal(calls.filter(path=>path==='/ai-client/projects/station/reference-image').length,1);
});
// end
