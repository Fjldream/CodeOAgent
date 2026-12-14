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
// modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
test('规划的格式和工程校验共享尝试次数，保留非编辑文件，计划通过后才写目标文件',async () => {
  const {ModelDocumentError} = await import('../src/chat.mjs');
  const main = 'src/main.js', missing = 'src/pages/Missing.vue';
  const draft = {...project,files:{...project.files,[main]:'// 工程入口'}};
  const request = {...input,paths:Object.keys(draft.files)};
  const receipt = {intent:'edit',message:'更新状态标题。',keep:[main],tasks:[task(card,'patch')]};
  const stages = [], repairs = [];
  const result = await generateWorkspaceEdit(async req => {
    stages.push(req.stage);
    if (stages.length === 1) throw new ModelDocumentError('规划 JSON 不完整。');
    if (stages.length === 2) return {...receipt,read:[missing]};
    if (stages.length === 3) {
      assert.match(req.message,/read.*Missing\.vue/);
      return receipt;
    }
    assert.equal(req.file,card);
    return {changes:[{before:'原标题',after:'设备状态'}]};
  },request,draft,(_,stage) => { if (stage?.activity === 'repair') repairs.push(stage); });
  assert.deepEqual(stages,['plan','plan','plan','patch']);
  assert.deepEqual(repairs.map(item => [item.attempt,item.previous.stage]),[[2,'plan'],[3,'plan']]);
  assert.deepEqual(Object.keys(result.updated),[card]);
  assert.equal(draft.files[main],'// 工程入口');
});

test('计划修正仍须保护已有文件，三次未通过交付逐次原因，取消和上游失败立即退出',async () => {
  let count = 0;
  await assert.rejects(call(async req => {
    assert.equal(req.stage,'plan');
    if (++count === 1) return {...plan,read:['src/pages/Unknown.vue'],keep:[card],tasks:[task(added,'create')]};
    return {...plan,keep:[]};
  }),error => {
    assert.equal(error.repairExhausted,true);
    assert.match(error.message,/尚未生成文件/);
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    assert.deepEqual(error.attempts.map(item => item.number),[1,2,3,4]);
    assert.match(error.attempts[0].reason,/Unknown\.vue/);
    assert.match(error.attempts[2].reason,/保留清单.*Status\.vue/);
    assert.equal(error.attempts[3].reason,error.attempts[1].reason);
    // end
    return true;
  });
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  assert.equal(count,4);
  // end
  const controller = new AbortController();
  let attempts = 0;
  await assert.rejects(generateWorkspaceEdit(async () => {
    attempts++;
    return {...plan,tasks:[]};
  },input,project,(_,event) => { if (event?.activity === 'repair') controller.abort(); },controller.signal),{name:'AbortError'});
  assert.equal(attempts,1);
  attempts = 0;
  await assert.rejects(call(async () => { attempts++; throw Object.assign(Error('服务暂不可用'),{status:503}); }),{status:503});
  assert.equal(attempts,1);
});

test('同一文件中的局部保留可经重排解决，原来的保留内容仍存在',async () => {
  const stages = [];
  const result = await call(async request => {
    stages.push(request.stage);
    if (request.stage === 'plan') return {intent:'edit',message:'只改标题并保留备注',
      keep:stages.length === 1 ? [card] : [],tasks:[{...task(card,'patch'),instruction:'修改原标题，保留手工备注'}]};
    return {changes:[{before:'原标题',after:'晨检'}]};
  });
  assert.deepEqual(stages,['plan','plan','patch']);
  assert.equal(result.updated[card],'<p>晨检</p><!--未保存备注-->');
});
// end
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
test('八个文件在第三个生成时服务被终止，接回及并发观察复用已落盘的计划和文件', {timeout:20000}, async t => {
  const {fork} = await import('node:child_process');
  const {once} = await import('node:events');
  const {mkdtemp,rm} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const directory = await mkdtemp(join(tmpdir(),'kf-long-task-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const pages = Array.from({length:8},(_,i) => 'src/pages/Shift'+i+'.vue');
  const request = {...input,workspace:{...input.workspace,retainCompleted:true,taskId:'f'.repeat(32)}};
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  const plan = {intent:'edit',message:'新增八张交接页。',tasks:[...pages.map(file => task(file,'create')),task(entry,'patch')]};
  const imports = pages.map((file,i) => "import Shift"+i+" from './"+file.slice(4)+"'").join('\n');
  const views = pages.map((_,i) => '<Shift'+i+' v-if="active === '+i+'"/>').join('');
  const host = '<script setup>import {ref} from "vue"\n'+imports+'\nconst active = ref(0)</script>'+
    '<template><main><Status/><nav><button v-for="n in 8" @click="active = n-1">{{ n }}</button></nav>'+views+'</main></template>';
  const source = file => file === entry ? {changes:[{before:request.source,after:host}]} :
    {source:'<template><main>'+file+'</main></template>'};
  // end
  const child = fork(new URL('./fixtures/long-workspace-worker.mjs',import.meta.url),[],{execArgv:[]});
  t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
  async function advance(reply,expected) {
    const next = once(child,'message');
    child.send(reply);
    const [step] = await next;
    assert.equal(step.file || step.stage,expected);
  }
  await advance({directory,input:request,project},entry);
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  await advance({...plan,tasks:plan.tasks.slice(0,-1)},entry);
  // end
  await advance(plan,pages[0]);
  await advance(source(pages[0]),pages[1]);
  await advance(source(pages[1]),pages[2]);
  const exited = once(child,'exit');
  child.kill('SIGKILL');
  await exited;

  const checkpoints = editCheckpoints(directory,['test','project']);
  const run = (model,receive,original=request) => generateWorkspaceEdit(model,original,project,receive,undefined,checkpoints);
  const started = Promise.withResolvers(), release = Promise.withResolvers(), joined = Promise.withResolvers();
  const calls = [], counts = [];
  const first = run(async ({file}) => {
    calls.push(file);
    if (file === pages[2]) { started.resolve(); await release.promise; }
    return source(file);
  });
  await started.promise;
  const observer = (_,stage) => {
    if (stage?.activity === 'files-completed') { counts.push(stage.count); joined.resolve(); }
  };
  const unexpected = () => assert.fail('重新观察触发了模型调用');
  const second = run(unexpected,observer);
  await joined.promise;
  await assert.rejects(run(unexpected,undefined,{...request,source:request.source+' '}),{status:409});
  release.resolve();
  const result = await first;
  assert.deepEqual(await second,result);
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  assert.deepEqual(counts,[2,3,4,5,6,7,8,9]);
  assert.deepEqual(calls,[...pages.slice(2),entry]);
  const {mountedVueFiles} = await import('../../../devFront/src/ai-client/variable-usage.js');
  const mounted = mountedVueFiles({...project.files,...result.files,...result.updated},entry);
  assert.ok(pages.every(file => mounted.has(file)));
  // end
  assert.deepEqual(Object.keys(result.files),pages);
  assert.deepEqual(await run(unexpected),result);
  await assert.rejects(run(unexpected,undefined,{...request,message:'不同的需求'}),{status:409});
});
// end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
test('只在明确范围后播报一次计划，各文件的进度紧跟实际生成', async () => {
  const timeline = [];
  const receive = (_,event) => timeline.push(event.activity || event.file);
  const generate = async req => {
    timeline.push(req.stage);
    if (req.stage === 'plan') return {intent:'edit',message:'我会新增交接页并在首页添加入口。',
      tasks:[task(added,'create'),task(entry,'patch')]};
    return req.stage === 'create' ? {source:'<template>交接</template>'}
      : {changes:[{before:'<Status/>',after:'<Status/><Brief/>'}]};
  };
  await generateWorkspaceEdit(generate,input,project,receive);
  assert.deepEqual(timeline,['plan','plan',added,'create',entry,'patch']);
  timeline.length = 0;
  const clarify = await generateWorkspaceEdit(async () => ({intent:'clarify',message:'分析哪个指标？',
    choices:['用电趋势','设备能耗对比']}),input,project,receive);
  assert.equal(clarify.clarification.options[1].value,'设备能耗对比');
  assert.deepEqual(timeline,[]);
  const answered = {...input,workspace:{...input.workspace,decisions:[
    {kind:'choice',key:'分析哪个指标？',answer:'设备能耗对比',picked:true}]}};
  await generateWorkspaceEdit(req => {
    if (req.stage === 'plan') assert.match(req.message,/客户答复：设备能耗对比/);
    return generate(req);
  },answered,project,receive);
  assert.deepEqual(timeline,['plan','plan',added,'create',entry,'patch']);
});
// end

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
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  assert.deepEqual(await call(async()=>({intent:'clarify',decisionKind:'target',message:'请选目标页面'})),{message:'请选目标页面',clarification:{kind:'choice',key:'请选目标页面',options:[]}});
  // end
  // end
  await assert.rejects(call(async()=>({...plan,keep:[entry]})),/冲突/);
});
// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
test('执行确认、文件选择和已回答的问题退回规划，实际展示范围的选择交给用户',async () => {
  const businessQuestion = {intent:'clarify',decisionKind:'scope',message:'是否显示已恢复的告警？',choices:['是','否']};
  const answered = {kind:'choice',key:businessQuestion.message,answer:'只看当前告警',picked:false};
  for (const question of [
    {intent:'clarify',message:'我会改好标题。可以开始修改吗？'},
    {intent:'clarify',message:'这样可以吗？',choices:['是','否']},
    {intent:'clarify',message:'由哪个文件维护？',choices:[card,entry]},
    {intent:'clarify',message:'要如何拆分内部模块？',decisionKind:'implementation'},
    businessQuestion
  ]) {
    const request = {...input,workspace:{...input.workspace,decisions:[answered]}};
    const stages = [];
    const result = await call(async req => {
      stages.push(req.stage);
      if (stages.length === 1) return question;
      if (req.stage === 'plan') {
        assert.match(req.message,/上次未通过/);
        return {intent:'edit',message:'调整当前告警的标题。',tasks:[task(card,'patch')]};
      }
      return {changes:[{before:'原标题',after:'当前告警'}]};
    },request);
    assert.deepEqual(stages,['plan','plan','patch']);
    assert.deepEqual(Object.keys(result.updated),[card]);
  }
  const fresh = await call(req => { assert.equal(req.stage,'plan'); return businessQuestion; });
  assert.deepEqual(fresh.clarification.options.map(option => option.value),['是','否']);
});
// end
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
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
    const tasks = [...(complex ? [{...task(card,'create'),extraction:'interaction',instruction:'封装巡检选择与详情切换'}] : []),task(entry,'patch')];
// end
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

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
test('改稿连续失败后切换策略，到达上限保留输入并返回可继续的错误',async()=>{
  const {repairDocument,ModelDocumentError}=await import('../src/chat.mjs');
  const attempts=[],updates=[];
  const source={file:card,message:'调整排版',source:'保留客户内容'};
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  await assert.rejects(repairDocument(async req=>{
    attempts.push(req);
    throw new ModelDocumentError('JSON 语法无效（字符位置 '+attempts.length+'）。');
  },source,(_,event)=>updates.push(event)),e=>e.repairExhausted && /三次/.test(e.message));
  assert.deepEqual(updates.map(e=>[e.attempt,e.compact]),[[2,false],[3,true]]);
  assert.match(attempts[1].message,/字符位置 1/);
  assert.match(attempts[2].message,/字符位置 2/);
  // end
  assert.equal(attempts[2].compactRepair,true);
  assert.equal(source.message,'调整排版');
  assert(attempts.every(r=>r.source===source.source));
});
// end

// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
test('同一文件每次解决旧问题后，可继续修正新问题并正常交付', async () => {
  const {repairDocument,ModelDocumentError} = await import('../src/chat.mjs');
  const issues = ['缺少文件说明', '起始文字重复', '结束文字未找到', '改稿范围重叠'];
  const versions = [];
  const result = await repairDocument(async request => {
    request.onValidate();
    if (versions.length <= issues.length) throw new ModelDocumentError(issues[versions.length-1]);
    return {source:'最终候选稿'};
  }, {stage:'patch',file:card,message:'修改状态卡'}, (_, event) => {
    if (event.activity === 'validate') versions.push(event.version);
  });
  assert.deepEqual(versions,[1,2,3,4,5]);
  assert.equal(result.source,'最终候选稿');
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
test('单次应用 34 个独立改动，任一锚点冲突即保留原稿', async () => {
  const changes = Array.from({length:34}, (_, index) => ({
    before:'.channel-' + index + ' { color: green; }',
    after:'.channel-' + index + ' { color: blue; }',
  }));
  const page = rules => '<template><main>值班台</main></template>\n<style>\n' + rules.join('\n') + '\n</style>';
  const source = page(changes.map(item => item.before));
  const fixture = {...project, files:{[entry]:source}};
  const request = {...input, source, paths:[entry], workspace:{outline:[input.workspace.outline[0]], overrides:{}}};
  let patchAttempts = 0;
  const run = replacements => generateWorkspaceEdit(async step => {
    if (step.stage === 'plan') return {intent:'edit',message:'调整配色',tasks:[task(entry,'patch')]};
    patchAttempts++;
    return {changes:replacements};
  },request,fixture);
  const result = await run([...changes].reverse());
  assert.equal(result.source,page(changes.map(item => item.after)));
  assert.equal(patchAttempts,1);
  await assert.rejects(run([...changes,changes[0]]),/范围重叠/);
  await assert.rejects(run([...changes,{before:'.not-present',after:''}]),/无法唯一定位/);
  assert.equal(fixture.files[entry],source);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
test('已有页面的视觉改稿省略大段脚本，可按需补读，最终基于含手工编辑的完整文件生成补丁', async () => {
  const source = '<script setup>\nconst detail = "' + '手工编辑'.repeat(400) + '";\n</script>\n' +
    '<template><h1>原标题</h1></template>\n<style scoped>h1 { color: navy; }</style>';
  const request = {...input,message:'更新现有标题样式',workspace:{...input.workspace,overrides:{[card]:source}}};
  for (const mode of ['excerpt','full','crossing']) {
    let writes = 0;
    const result = await call(async req => {
      if (req.stage === 'plan') return {intent:'edit',message:'调整标题样式',tasks:[{...task(card,'patch'),sourceScope:'presentation'}]};
      writes++;
      if (writes === 1) {
        assert.equal(req.source,undefined);
        assert.ok(req.sourceSections.some(section=>section.includes('color: navy')));
        assert.ok(req.sourceSections.every(section=>!section.includes('手工编辑')));
        if (mode === 'full') return {message:'需要脚本',needsFullSource:true};
        if (mode === 'crossing') return {changes:[{before:'<script setup>',through:'<h1>',after:'危险的跨段替换'}]};
      } else assert.equal(req.source,source);
      return {changes:[{before:'color: navy',after:'color: blue'}]};
    },request);
    assert.equal(writes,mode === 'excerpt' ? 1 : 2);
    assert.equal(result.updated[card],source.replace('color: navy','color: blue'));
  }
});
// end
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
test('沿用上一版候选计划和文件，无法定位的替换仅需补定位文字', async () => {
  const previousPlan = {...plan,tasks:[task(added,'create'), {...task(card,'patch'),data:false},task(entry,'patch')]};
  let plans = 0, patches = 0, created = 0;
  const response = await call(async request => {
    if (request.stage === 'plan') {
      if (++plans === 1) return previousPlan;
      assert.deepEqual(request.draftRepair.document, previousPlan);
      return {...previousPlan,tasks:plan.tasks};
    }
    if (request.stage === 'create') {
      created++;
      return {source:'<template>交接页</template>'};
    }
    if (request.file === entry) return {changes:[{before:'<Status/>',after:'<Brief/><Status/>'}]};
    if (++patches === 1) return {changes:[
      {before:'原标题',after:'设备状态'},
      {before:'不存在的备注',after:'新备注'}
    ]};
    assert.match(request.draftRepair.pending[0].reason,/未找到/);
    assert.equal(request.draftRepair.pending.length,1);
    assert.equal(request.draftRepair.pending[0].change.after,'新备注');
    return {changes:[{before:'未保存备注'}]};
  });
  assert.equal(response.updated[card],'<p>设备状态</p><!--新备注-->');
  assert.equal(response.files[added],'<template>交接页</template>');
  assert.deepEqual([plans,patches,created],[2,2,1]);
  assert.equal(input.workspace.overrides[card],'<p>原标题</p><!--未保存备注-->');
});
// end
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
test('多处定位失败逐版收窄，最后一版沿用先前两版已核对的改动',async () => {
  let attempts = 0;
  const response = await call(async request => {
    if (request.stage === 'plan') return {intent:'edit',message:'修订卡片',tasks:[task(card,'patch')]};
    attempts++;
    if (attempts === 1) return {changes:[
      {before:'原标题',after:'已完成标题'},
      {before:'错误备注',after:'已完成备注'},
      {before:'错误的开始标签',after:'<section>'}
    ]};
    if (attempts === 2) {
      assert.equal(request.draftRepair.pending.length,2);
      return {changes:[{before:'未保存备注'},{before:'仍然不存在'}]};
    }
    assert.deepEqual(request.draftRepair.pending.map(row=>row.change),[
      {before:'仍然不存在',after:'<section>'}
    ]);
    return {changes:[{before:'<p>',after:'<p class="checked">'}]};
  });
  assert.equal(response.updated[card],'<p class="checked">已完成标题</p><!--已完成备注-->');
  assert.equal(attempts,3);
});
// end
