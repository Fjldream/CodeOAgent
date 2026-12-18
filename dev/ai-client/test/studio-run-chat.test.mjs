// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// Compile the actual browser modules together so the test uses the same Vue
// reactivity instance. All requests, approvals and identities stay in memory.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
// end
import {fileURLToPath} from 'node:url';
import {loginPagePath,loginPageSource} from '../src/login-page.mjs';

const front = new URL('../../../devFront/',import.meta.url);
const {build} = createRequire(front)('esbuild');
const result = await build({
  stdin:{resolveDir:fileURLToPath(new URL('src/ai-client/',front)),contents:[
    "export {ref,nextTick} from 'vue'",
    "export {useStudioRunChat} from './studio-run-chat.js'",
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    "export {activityForTurn,activityAge,describeActivity} from './studio-run-activity.js'",
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    "export {activitySummary,compileFeedback} from './studio-run-activity.js'",
    // end
    // end
    "export {useStudioConversation} from './studio-conversation.js'",
  ].join('\n')},
  bundle:true,write:false,platform:'browser',format:'cjs',define:{'process.env.NODE_ENV':'"production"'}
});
const bundle = {exports:{}};
new Function('module',result.outputFiles[0].text)(bundle);
const {ref,nextTick,useStudioRunChat,useStudioConversation} = bundle.exports;

function fixture({run={},changes={},verifyBindings,lost=false}={}) {
  const operations = [],applied = [],compared = [],notifications = [],history = [];
  const conversation = useStudioConversation({put:record=>history.push(record)});
  const files = {'src/main.js':'host','src/App.vue':'<template>首页</template>'};
  const base = {files,bindings:'{"variables":[]}',folders:''};
  const state = {revision:'1'.repeat(64),base,current:structuredClone(base)};
  const model = {id:'a',provider:'workbuddy',version:'v7'};
  const selection = ref(model);
  let status;
  const chat = useStudioRunChat({
    options:{engines:['workbuddy'],modelSelection:true,credits:10,stopAtCredits:9},
    conversation,modelChoice:{selection,ready:ref(true),current:ref({modelId:'offline'})},
    snapshot:()=>structuredClone(state),memory:{context:()=>null},visible:()=>true,otherBusy:()=>false,blocking:ref(false),
    verifyBindings,display() {},notify:text=>notifications.push(text),
    compare:edit=>compared.push(edit),apply:edit=>applied.push(edit),
    async api(path,method,payload) {
      assert.ok(path.startsWith('/runs'));
      operations.push(payload || method);
      if (method==='GET') return status;
      if (payload.action==='review') return {conflicts:[],changes,revision:payload.revision,sourceRevision:payload.sourceRevision};
      status = {runId:payload.runId,engine:'workbuddy',modelName:'offline',attempt:'2'.repeat(32),
        draftRevision:state.revision,revision:'3'.repeat(64),seq:1,state:'completed',controls:{canContinue:true},...run};
      if (lost) throw Error('模拟发送后断开连接');
      return status;
    }
  });
  const submit = (login=false) => chat.submit({selection:model,userText:'修改外观',accepted() {},
    round:conversation.begin('修改外观',undefined,true),context:{goal:'修改外观',login}});
  return {chat,submit,state,operations,applied,compared,notifications,selection,history,conversation};
}

const reply = template => ['```vue',template,'```'].join('\n');
test('登录页仅经静态编译校验和手动审阅后写入编辑区',async () => {
  const template = loginPageSource().replace('KingFusion','演示门户');
  const {chat,submit,operations,applied,compared} = fixture({run:{reply:reply(template)}});
  assert.ok(await submit(true));
  assert.match(operations[0].prompt,/只处理运行登录页外观/);
  assert.ok(chat.canReview);
  await chat.check('inspect');
  assert.deepEqual(chat.review?.paths,[loginPagePath],chat.warning);
  await chat.check('compare');
  assert.equal(compared[0].login,true);
  assert.equal(applied.length,0);
  await chat.check('apply');
  assert.equal(applied[0].files[loginPagePath].trim(),template.trim());
  assert.equal(applied[0].files['src/main.js'],'host');
  assert.equal(chat.selected,'');
});

test('拒绝登录模板脚本、登录与业务混改以及多个候选模板',async () => {
  const template = loginPageSource();
  for (const options of [
    {run:{reply:reply(template+'\n<script>window.bad()</script>')}},
    {run:{reply:reply(template)},changes:{'src/App.vue':'bad'}},
    {run:{reply:reply(template)+'\n'+reply(template)}}
  ]) {
    const {chat,submit,applied} = fixture(options);
    await submit(true);
    await chat.check('inspect');
    assert.equal(chat.review,null);
    assert.ok(chat.warning);
    assert.equal(applied.length,0);
  }
});

test('仅绑定变量也能审阅，应用前重新核对点位及草稿',async () => {
  const point = {alias:'进水压力',ref:'p1'};
  let checks = 0;
  const {chat,submit,applied} = fixture({run:{bindingPlan:[point]},async verifyBindings(plan,revision,base) {
    assert.deepEqual(base.variables,[]);
    assert.equal(revision,'1'.repeat(64));
    checks++;
    return {variables:plan};
  }});
  await submit();
  assert.equal(chat.canReview,true);
  await chat.check('inspect');
  assert.deepEqual(chat.review.points,['进水压力']);
  assert.equal(applied.length,0);
  await chat.check('apply');
  assert.equal(checks,2);
  assert.deepEqual(applied[0].bindings.variables,[point]);
  assert.ok(applied[0].bindingChange);
});

test('点位复核结果变化时保留原数据',async () => {
  let checks = 0;
  const {chat,submit,applied} = fixture({run:{bindingPlan:[{alias:'流量'}]},
    verifyBindings:async () => ({variables:[{tag:++checks}]})});
  await submit();
  await chat.check('inspect');
  await chat.check('apply');
  assert.match(chat.warning,/重新查看/);
  assert.equal(applied.length,0);
});

test('丢失发送响应后仅查询，恢复到当前对话并保留一份终态',async () => {
  const {submit,operations,conversation,history,chat} = fixture({lost:true,run:{reply:'仅讨论方案'}});
  await submit();
  await nextTick();
  assert.equal(operations.length,2);
  assert.equal(operations[0].action,'start');
  assert.equal(operations[1],'GET');
  assert.equal(chat.uncertain,false);
  assert.equal(conversation.turns.value.length,2);
  assert.equal(history.filter(row=>row.answer.status==='completed').length,1);
  assert.equal(chat.focused.text,'仅讨论方案');
});

test('过期模型选择在派发前被拒绝，原消息不会进入历史',async () => {
  const {selection,submit,operations,notifications,conversation} = fixture();
  selection.value = {...selection.value,version:'rebound'};
  assert.equal(await submit(),false);
  assert.deepEqual(operations,[]);
  assert.match(notifications[0],/模型已变化/);
  assert.equal(conversation.turns.value.length,0);
});

test('用户核对差异期间的手工修改不会被覆盖',async () => {
  const {chat,submit,state,applied} = fixture({run:{changed:true},changes:{'src/App.vue':'候选稿'}});
  await submit();
  await chat.check('inspect');
  state.current.files['src/App.vue'] = '手工稿';
  await chat.check('apply');
  assert.match(chat.warning,/编辑区已变化/);
  assert.equal(applied.length,0);
  assert.equal(state.current.files['src/App.vue'],'手工稿');
});

test('待回答时保留工作稿，不清除本次问题',async () => {
  const clarification = {title:'请选择范围',options:[{label:'全部',value:'all'}],mode:'choice'};
  const {chat,submit,applied} = fixture({run:{changed:true,clarification},changes:{'src/App.vue':'候选稿'}});
  await submit();
  await chat.check('inspect');
  await chat.check('apply');
  assert.equal(chat.focused.status,'waiting');
  assert.equal(chat.focused.clarification.developmentId,chat.selected);
  assert.match(chat.warning,/回答或停止/);
  assert.equal(applied.length,0);
});

test('未核实用量时禁止续改，重新读取状态不触发执行',async () => {
  const {chat,submit,operations} = fixture({run:{state:'paused',controls:{blocked:'usage-unknown',canContinue:false}}});
  await submit();
  assert.equal(chat.canSend,false);
  assert.match(chat.receipt.issue,/用量待核实/);
  assert.equal(await submit(),false);
  await chat.refresh();
  assert.deepEqual(operations.map(row=>row.action || row),['start','GET']);
});
// end

// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
test('执行记录只保留可显示的数据，过滤越界路径、异常时间和非递增事件',()=>{
  const {activityForTurn,activityAge,describeActivity} = bundle.exports;
  const rows = activityForTurn({activity:[
    {id:1,at:1,kind:'read',file:'src/App.vue',contents:'内容'},
    {id:1,at:2,kind:'compiled'},
    {id:2,at:3,kind:'read',file:'../private.js'},
    {id:3,at:Number.MAX_SAFE_INTEGER,kind:'mounted'},
    {id:4,at:4,kind:'tool',tool:'__proto__'},
    {id:5,at:5,kind:'tool-error',tool:'inspect_preview',message:'诊断'},
    {id:4,at:6,kind:'verified'}
  ]});
  assert.deepEqual(rows,[{id:1,at:1,kind:'read',file:'src/App.vue'},
    {id:5,at:5,kind:'tool-error',tool:'inspect_preview'}]);
  assert.equal(describeActivity(rows[1]),'查看预览检查结果未成功');
  assert.deepEqual([-1,59999,60000].map(activityAge),['刚刚','59 秒前','1 分 0 秒前']);
});

test('本轮执行过程保存在对话记录里，下一轮的模型上下文不包含执行日志',async()=>{
  const activity = [{id:1,at:1234,kind:'read',file:'src/views/HistoryOnly.vue'}];
  const {submit,history,conversation} = fixture({run:{activity,reply:'已完成外观修改'}});
  assert.ok(await submit());
  await conversation.flush();
  const record = history.find(row=>row.answer.status==='completed');
  assert.deepEqual(record.answer.developmentRun.activity,activity);
  const next = conversation.begin('继续优化',undefined,true);
  assert.doesNotMatch(JSON.stringify(next.history),/HistoryOnly|developmentRun|activity/);
});
// end

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
const {activitySummary,activityForTurn,compileFeedback} = bundle.exports;
const messages = (...activities)=>activityForTurn({activity:activities.map((entry,i)=>({id:i+1,at:i+1,...entry}))});
const compiler = {kind:'compile-error',file:'src/orders/List.vue',count:2,issue:{line:17,message:'缺少结束标签'}};
const progress = {kind:'progress',text:'我在检查订单列表的筛选条件。'};

test('工作台只提取公开进度文字与编译摘要，旧错误记录仍能展开',()=>{
  const rows=messages({...progress,prompt:'不保留',file:'src/App.vue'},
    {kind:'progress',text:' '.repeat(12)},{kind:'progress',text:'文'.repeat(241)},
    {kind:'progress',text:'中\u202e文'},{kind:'progress',text:12},
    {...compiler,source:'不保留',issue:{...compiler.issue,raw:'不保留'}},
    {kind:'compile-error',file:'../outside.vue',count:-1,issue:{line:-1,message:'不保留'}},
    {kind:'compile-error',file:'src/Old.vue'},
    {kind:'compile-error',issue:{line:0,message:'不保留\n多行'}},
    {kind:'compile-error',issue:{line:0,message:'文'.repeat(181)}});
  assert.equal(rows.length,6);
  assert.deepEqual(rows[0],{id:1,at:1,...progress});
  assert.deepEqual(rows[1],{id:6,at:6,...compiler});
  assert.equal(compileFeedback(rows[1]),'编译发现 2 个问题。src/orders/List.vue 第 17 行，缺少结束标签');
  assert.equal(compileFeedback(rows[2]),'编译发现问题。');
  assert.equal(compileFeedback(rows[3]),'编译发现问题。src/Old.vue');
  assert.ok(rows.slice(2).every(row=>!row.issue));
  assert.doesNotMatch(JSON.stringify(rows),/不保留|outside/);
});

test('最近的模型说明在编辑、编译失败和通过后保留，问题按最新结果替换',()=>{
  const edit = {kind:'edit',file:'src/App.vue'};
  const next = {...compiler,count:1,issue:{line:0,message:'导入失败'}};
  const timeline = [progress,edit,compiler,{kind:'build'}];
  const during=activitySummary(messages(...timeline),true);
  assert.equal(during.source,'WorkBuddy');
  assert.equal(during.text,progress.text);
  assert.deepEqual(during.problem.issue,compiler.issue);
  const replaced=activitySummary(messages(...timeline,next),true);
  assert.equal(compileFeedback(replaced.problem),'编译发现 1 个问题。src/orders/List.vue，导入失败');
  const passed=activitySummary(messages(...timeline,next,{kind:'compiled'}),true);
  assert.deepEqual(passed,{text:progress.text,source:'WorkBuddy',sentAt:1,problem:null});
  const retained=messages(progress,{kind:'build',id:400,at:1000});
  assert.equal(activitySummary(retained,true).sentAt,1);
  assert.deepEqual(retained.map(row=>row.id),[1,400]);
  const latest=messages(...timeline,{kind:'progress',text:'正在检查筛选结果。'},{kind:'compiled'});
  assert.equal(activitySummary(latest,true).text,'正在检查筛选结果。');
  assert.equal(activitySummary(latest,false).text,'');
});

test('无文字时按真实活动归纳，意图、落盘、编译和启动互相独立',()=>{
  const summary=entry=>activitySummary(messages(entry),true);
  assert.equal(activitySummary([],true).text,'');
  assert.equal(summary({kind:'unknown'}).text,'');
  assert.equal(summary({kind:'edit',file:'src/App.vue'}).source,'KF 进度');
  assert.match(summary({kind:'edit',file:'src/App.vue'}).text,/开始编辑/);
  assert.match(summary({kind:'update',file:'src/App.vue'}).text,/写入工作稿/);
  assert.match(summary({kind:'compiled'}).text,/已通过编译/);
  assert.doesNotMatch(summary({kind:'compiled'}).text,/启动|交互/);
  assert.match(summary({kind:'runtime-error'}).text,/启动失败/);
  assert.match(summary({kind:'verification-error'}).text,/未通过/);
  assert.match(summary({kind:'tool-error',tool:'read_project'}).text,/遇到了问题/);
  assert.equal(summary({kind:'read',file:'../x'}).text,'');
});

test('128 项窗口和真实会话恢复不把公开进度、编译问题放入下一轮提示词',async()=>{
  const entries=messages(...Array.from({length:130},()=>({kind:'read',file:'src/inventory.vue'})),progress,compiler);
  assert.equal(entries.length,128);
  assert.equal(entries[0].id,5);
  const {submit,history,chat,operations} = fixture({run:{activity:entries,reply:'已核对订单。'}});
  assert.ok(await submit());
  const record=history.find(row=>row.answer.status==='completed');
  assert.deepEqual(record.answer.developmentRun.activity,entries);
  const restored=useStudioConversation({page:async()=>({records:[record]})});
  await restored.load();
  const last=restored.turns.value.at(-1);
  assert.equal(last.text,'已核对订单。');
  assert.deepEqual(last.developmentRun.activity,entries);
  for (const workBuddy of [true,false])
    assert.doesNotMatch(JSON.stringify(restored.begin('核对数量',undefined,workBuddy).history),
      /缺少结束标签|筛选条件|inventory\.vue|developmentRun|activity/);
  await chat.select('',false);
  assert.ok(await submit());
  const sent=operations.filter(row=>row.action==='start').at(-1);
  assert.match(sent.prompt,/已核对订单/);
  assert.doesNotMatch(sent.prompt,/缺少结束标签|筛选条件|inventory\.vue|developmentRun|activity/);
});
// end

// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
const digestOf = files => createHash('sha256')
  .update(JSON.stringify(Object.fromEntries(Object.keys(files).sort().map(key=>[key,files[key]])))).digest('hex');
const home = 'src/App.vue';
const edited = '<template>已改页面</template>';
const manual = '<template>手工输入</template>';

function continuityFixture(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let local;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>local,setItem:(key,value)=>{ local = value; },
  }});
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  });
  const history = new Map(),requests = [],alerts = [],displays = [],feedback = [];
  const base = {files:{'src/main.js':'host',[home]:'初始版本'},bindings:'{}',folders:'src'};
  const state = {revision:'a'.repeat(64),base,current:structuredClone(base)};
  const selection = ref({provider:'workbuddy',id:'id-a',version:'1'}),model = ref({modelId:'offline'});
  const server = {changes:{[home]:edited},status:null,fail:false};
  let number = 0;
  const store = {page:async()=>({records:[...history.values()]}),put:async record=>history.set(record.id,record)};
  async function api(path,method,payload) {
    requests.push(payload || method);
    if (method==='GET') {
      if (path.includes('view=')) return {revision:server.status.revision,html:'<main />'};
      return structuredClone(server.status);
    }
    if (payload.action==='review') return {changes:server.changes,conflicts:[],
      revision:state.revision,sourceRevision:payload.sourceRevision};
    if (server.fail) throw Object.assign(Error('原会话不可用'),{status:409});
    const files = state.current.files;
    const source = payload.action==='start' || payload.editor ? digestOf(files) : server.status.base;
    const revision = digestOf({...files,...server.changes});
    server.status = {runId:payload.runId,engine:'workbuddy',modelName:model.value.modelId,
      attempt:String(++number).padStart(32,'0'),seq:number,createdAt:1,state:'completed',
      controls:{canContinue:true},draftRevision:state.revision,base:source,revision,changed:revision!==source,
      reply:'第'+number+'轮已核对。'};
    return structuredClone(server.status);
  }
  async function open() {
    const conversation = useStudioConversation(store);
    const chat = useStudioRunChat({options:{engines:['workbuddy'],modelSelection:true,credits:null,stopAtCredits:null},
      conversation,modelChoice:{selection,ready:ref(true),current:model},blocking:ref(false),visible:()=>true,
      snapshot:()=>structuredClone(state),storageKey:'fixture',api,otherBusy:()=>false,memory:{context:()=>null},
      notify:message=>alerts.push(message),display:item=>displays.push(item),apply:({files})=>{ state.current.files=files; },
      buildFeedback(files,version) {
        feedback.push({files,version});
        return files ? '编辑区预览构建反馈。src/App.vue 模板错误。' : '';
      }});
    await conversation.load();
    await nextTick();
    for (let i=0;chat.loading && i<100;i++) await wait(2);
    assert.equal(chat.loading,false);
    function send(goal='继续调整',login=false) {
      return chat.submit({selection:selection.value,userText:goal,accepted() {},
        round:conversation.begin(goal,undefined,true),context:{goal,login}});
    }
    async function apply(revision) {
      await chat.check('inspect',revision);
      assert.ok(chat.review,chat.warning);
      await chat.check('apply',revision);
      assert.equal(chat.warning,'');
    }
    async function save() {
      state.base = structuredClone(state.current);
      state.revision='b'.repeat(64);
      await chat.saved(state.base.files);
    }
    return {conversation,chat,send,apply,save};
  }
  return {open,model,state,server,requests,history,displays,alerts,feedback,
    index:()=>JSON.parse(local),replace:value=>{local=JSON.stringify(value);}};
}

test('最新工作稿应用后沿用任务，同一话题带上未保存改动，历史回执保持独立',async t=>{
  const f = continuityFixture(t);
  const {chat,send,apply,conversation} = await f.open();
  assert.ok(await send('改首页'));
  const prior = f.server.status;
  f.state.current.files['src/manual.vue'] = manual;
  await apply();
  assert.equal(chat.applied,true);
  assert.equal(chat.canReview,false);
  assert.equal(chat.target,null);
  assert.equal(chat.review,null);
  assert.equal(chat.selected,prior.runId);
  assert.equal(f.displays.at(-1),null);
  assert.doesNotMatch(JSON.stringify(f.index()),/已改页面|手工输入|src\/|继续调整/);
  f.state.current.files[home] = manual;
  f.server.changes = {[home]:'下一版'};
  assert.ok(await send());
  const sent = f.requests.at(-1);
  assert.equal(sent.action,'followup');
  assert.equal(sent.runId,prior.runId);
  assert.equal(sent.attempt,prior.attempt);
  assert.equal(sent.sourceRevision,prior.revision);
  assert.equal(sent.revision,f.state.revision);
  assert.deepEqual(sent.editor,{edits:{[home]:manual,'src/manual.vue':manual},digest:digestOf(f.state.current.files)});
  assert.match(sent.prompt,/^继续调整[\s\S]+编辑区预览构建反馈/);
  assert.doesNotMatch(sent.prompt,/改首页|第1轮/);
  assert.equal(chat.applied,false);
  assert.equal(chat.canReview,true);
  assert.equal(conversation.turns.value[1].developmentRun.attempt,prior.attempt);
  assert.equal(conversation.turns.value[1].text,'第1轮已核对。');
  assert.equal(chat.focused.text,'第2轮已核对。');
});

test('应用、手工编辑、保存、刷新后只查询，讨论后仍可继续同步编辑区',async t=>{
  const f = continuityFixture(t);
  const first = await f.open();
  await first.send();
  const prior = f.server.status;
  await first.apply();
  f.state.current.files[home] = manual;
  await first.save();
  const count = f.requests.length;
  const restored = await f.open();
  assert.deepEqual(f.requests.slice(count),['GET']);
  assert.equal(restored.chat.applied,true);
  assert.equal(restored.chat.canReview,false);
  f.server.changes = {};
  assert.ok(await restored.send('只讨论'));
  const sent = f.requests.at(-1);
  assert.deepEqual(sent.editor,{edits:{},digest:digestOf(f.state.current.files)});
  assert.equal(sent.runId,prior.runId);
  assert.equal(sent.revision,'b'.repeat(64));
  assert.equal(sent.sourceRevision,prior.revision);
  assert.equal(restored.chat.applied,false);
  f.state.current.files[home] = '讨论后再改';
  assert.ok(await restored.send());
  assert.equal(f.requests.at(-1).editor.edits[home],'讨论后再改');
});

test('P8 清空选中任务的历史仅在最后一轮、模型与编辑区版本均吻合时接回',async t=>{
  const f = continuityFixture(t);
  const first = await f.open();
  await first.send();
  await first.apply();
  await first.save();
  const prior = f.server.status;
  const legacy = {selected:'',history:[{id:prior.runId,engine:prior.engine,topic:'initial'}]};
  f.replace(legacy);
  const restored = await f.open();
  assert.equal(restored.chat.selected,prior.runId);
  assert.equal(restored.chat.applied,true);
  f.replace(legacy);
  f.server.status.attempt = 'e'.repeat(32);
  assert.equal((await f.open()).chat.selected,'');
  f.replace(legacy);
  f.server.status.attempt = restored.chat.current.attempt;
  f.state.current.files[home] = manual;
  assert.equal((await f.open()).chat.selected,'');
  assert.equal(f.requests.filter(row=>row.action==='start').length,1);
  assert.ok(!f.requests.some(row=>row.action==='followup'));
});

test('刷新丢失未保存文件后保留原工作稿，不以编辑区覆盖或混入编辑区诊断',async t=>{
  const f = continuityFixture(t);
  const first = await f.open();
  await first.send();
  await first.apply();
  f.state.current = structuredClone(f.state.base);
  const restored = await f.open();
  assert.equal(restored.chat.applied,false);
  assert.equal(restored.chat.canReview,true);
  const version = f.server.status.revision;
  assert.ok(await restored.send());
  const sent = f.requests.at(-1);
  assert.equal(sent.action,'followup');
  assert.equal(sent.editor,undefined);
  assert.equal(sent.sourceRevision,version);
  assert.doesNotMatch(sent.prompt,/编辑区预览构建反馈/);
  assert.deepEqual(f.feedback.at(-1),{files:null,version});
});

test('撤销、选用旧工作稿或主动从编辑区开始时，刷新也不会接回该任务',async t=>{
  for (const mode of ['undo','fallback','manual']) {
    const f = continuityFixture(t);
    const {chat,send,apply} = await f.open();
    await send();
    await apply(mode==='fallback' ? 'c'.repeat(64) : undefined);
    if (mode==='undo') chat.undone(chat.focused);
    if (mode==='manual') await chat.select('');
    assert.equal(chat.selected,'');
    const count = f.requests.length;
    assert.equal((await f.open()).chat.selected,'');
    assert.equal(f.requests.length,count);
  }
});

test('新话题、切换模型与登录页改稿不会带走原任务和上一版编辑区反馈',async t=>{
  for (const mode of ['topic','model','login']) {
    const f = continuityFixture(t);
    const {chat,conversation,send,apply} = await f.open();
    await send('改首页');
    const id = chat.selected;
    await apply();
    if (mode==='model') f.model.value = {modelId:'offline-2'};
    if (mode==='topic') {
      conversation.startTopic();
      assert.equal(chat.selected,'');
      assert.equal((await f.open()).chat.selected,'');
    }
    assert.ok(await send('新要求',mode==='login'));
    const sent = f.requests.at(-1);
    assert.equal(sent.action,'start');
    assert.notEqual(sent.runId,id);
    assert.equal(sent.editor,undefined);
    if (mode==='topic') assert.doesNotMatch(sent.prompt,/改首页|第1轮/);
    if (mode==='login') assert.doesNotMatch(sent.prompt,/编辑区预览构建反馈/);
  }
});

test('未应用的手工冲突、失效会话都不会自动重发或创建替代任务',async t=>{
  const f = continuityFixture(t);
  const {chat,send,apply} = await f.open();
  await send();
  const id = chat.selected;
  f.state.current.files[home] = manual;
  assert.equal(await send(),false);
  assert.match(f.alerts.at(-1),/编辑区有本任务以外/);
  f.state.current.files[home] = f.state.base.files[home];
  await apply();
  f.server.fail = true;
  assert.equal(await send(),false);
  assert.match(f.alerts.at(-1),/原会话不可用/);
  assert.equal(chat.selected,id);
  assert.equal(chat.applied,true);
  assert.deepEqual(f.requests.map(item=>item.action),['start','review','review','followup']);
});
// end
