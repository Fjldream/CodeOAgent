// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy连续改稿验证
import assert from 'node:assert/strict';
import test from 'node:test';
import {revisionLimits, revisionOptions, canReviseSales} from './revision.mjs';

const session = '11111111-1111-4111-8111-111111111111';
const options = () => ({cwd:'/work',abortController:new AbortController(),
  hooks:{PreToolUse:[{hooks:[async event => event.session_id === session ? {} : {decision:'block'}]}]}});
const revision = 'f'.repeat(64), compiler = 'a'.repeat(64);
const status = {engine:'workbuddy',state:'completed',execution:'completed',changed:true,revision,
  lastCompiled:revision,build:{revision,status:'compiled'},controls:{attempts:1,blocked:null,unsettled:false},
  usage:{requests:1,pending:0,credits:2.1}};
const report = {ok:true,stale:false,stage:'complete',round:'edit',revision,compiler,compiled:true,
  views:['desktop','narrow'].map(name => ({name,ok:true,flow:{ok:true},filters:{ok:true},edits:{ok:true},
    chartOK:true,independent:true,fits:true,errors:0,blocked:0}))};

test('两次显式派发共享预算，继承原始工具权限，禁止重试及替换模型', () => {
  assert.equal(revisionLimits.credits,10);
  assert.equal(revisionLimits.attempts,2);
  assert.equal(revisionLimits.concurrency,1);
  assert.ok(Object.isFrozen(revisionLimits));
  const config = revisionOptions({...options(),model:'other',maxTurns:100},{tools:[]},'sales-edit');
  assert.equal(config.model,'deepseek-v4.1-flash');
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  assert.equal(Object.hasOwn(config,'maxTurns'),false);
  // end
  assert.equal(config.persistSession,true);
  assert.deepEqual(config.tools,['Read','Write','Edit','Glob']);
  assert.equal(config.env.CODEBUDDY_MAX_RETRIES,'0');
  assert.equal(config.env.CODEBUDDY_MODEL_401_MAX_RETRIES,'0');
  assert.equal(config.resume,undefined);
});

test('只能首轮新建、次轮显式续接，阻止缺失或不合法的会话', async () => {
  for (const [phase,resume] of [['sales-edit',session],['other',null],['sales-followup',null],
    ['sales-followup','../other'],['sales-followup','']])
    assert.throws(() => revisionOptions({...options(),resume},{tools:[]},phase));
  const metrics = {tools:[]};
  const config = revisionOptions({...options(),resume:session},metrics,'sales-followup');
  assert.equal(config.resume,session);
  const guard = config.hooks.PreToolUse[0].hooks[0];
  const read = session_id => guard({cwd:'/work',tool_name:'Read',tool_input:{file_path:'src/App.vue'},
    session_id,hook_event_name:'PreToolUse',tool_use_id:'x'},'x');
  assert.equal((await read('different')).decision,'block');
  assert.deepEqual(await read(session),{});
  assert.deepEqual(metrics.tools,['Read']);
});

test('首稿必须完成并结算，不能绕过同一任务的派发与积分限制', () => {
  assert.equal(canReviseSales(status,report,compiler),true);
  for (const patch of [{changed:false},{state:'failed'},{execution:'running'},{lastCompiled:'old'},
    ...[{pending:1},{credits:10},{credits:NaN},{credits:null},{requests:0}].map(c => ({usage:{...status.usage,...c}})),
    ...[{attempts:2},{blocked:'budget'},{unsettled:true}].map(c => ({controls:{...status.controls,...c}}))])
    assert.equal(canReviseSales({...status,...patch},report,compiler),false);
});

test('拒绝旧版、漏验、不同编译器、未通过旧功能回归或新交互检查的稿件', () => {
  for (const patch of [{stale:true},{revision:'other'},{compiler:'other'},{round:'followup'},{views:[]},
    {views:[report.views[0],report.views[0]]},
    ...[{edits:null},{flow:{ok:false}},{filters:null},{errors:1},{blocked:1},{chartOK:false},
      {fits:false},{independent:false}].map(c=>({views:[report.views[0],{...report.views[1],...c}]}))])
    assert.equal(canReviseSales(status,{...report,...patch},compiler),false);
});
// end
