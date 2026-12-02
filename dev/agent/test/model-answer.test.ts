// modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveModelAnswer } from '../src/model-answer.ts';

const facts = { read_client_variables: '本地核对的变量清单' };
const resolve = (draft: string, review: unknown) =>
  resolveModelAnswer(draft, facts, 'test-model', Object.keys(facts), false, async () =>
    JSON.stringify(review),
  );
test('模型正文按原顺序交付，实名字段按模型引用在本机插入', async () => {
  const result = await resolve('先核对已有变量。\n[[read_client_variables]]\n然后核对连接。', {
    kind: 'approve',
    basis: ['step:clientSource', 'read_client_variables'],
  });
  assert.equal(result.answer, '先核对已有变量。\n本地核对的变量清单\n然后核对连接。');
  assert.equal(result.source.kind, 'model-text');
});
test('草稿无依据只允许一次核验或修正，不能回退成变量清单', async () => {
  const fixed = await resolve('点击不存在的操作', { kind: 'clarify', fields: ['source'] });
  assert.equal(fixed.source.check, 'review-correction');
  assert.doesNotMatch(fixed.answer, /不存在的操作|本地核对的变量清单/);
  for (const [draft, verdict] of [
    ['声称已运行', { kind: 'unverified' }],
    [
      '错误推论：[[read_client_variables]]，因此上游没有点。',
      { kind: 'approve', basis: ['read_client_variables'] },
    ],
    ['假装有运行读数', { kind: 'approve', basis: ['read_runtime'] }],
    ['[[read_runtime]]', { kind: 'approve', basis: ['step:monitor'] }],
    ['历史上已经发布', { kind: 'approve', basis: ['history'] }],
    ['{"kind":"clarify","fields":["错字段"]}', { kind: 'approve', basis: ['user'] }],
  ] as const)
    await assert.rejects(resolve(draft, verdict), /缺少可核验/);
});
test('核验可保留有依据的原文段落，连续对话只继承最终交付的内容', async () => {
  const result = await resolve(
    '根据变量表推测进程已停止。\n\n[[read_client_variables]]\n\n如果要看运行状态，需检查目标实例。',
    { kind: 'approve', keep: [1, 2], basis: ['read_client_variables', 'step:deployment'] },
  );
  assert.equal(result.answer, '本地核对的变量清单\n\n如果要看运行状态，需检查目标实例。');
  assert.match(result.source.continuity!, /\[\[read_client_variables\]\]/);
  assert.doesNotMatch(result.source.continuity!, /已停止|本地核对的变量清单/);
  await assert.rejects(resolve('原段', { kind: 'approve', keep: [1], basis: ['user'] }));
});
test('逐步指导保留简短正文，明确复核的完整说明可以展开', async () => {
  const walkthrough = '按相应工程的操作资料核对已保存配置。'.repeat(35);
  await assert.rejects(resolve(walkthrough, { kind: 'approve', basis: ['step:clientPoint'] }));
  assert.equal(
    (await resolve(walkthrough, { kind: 'approve', scope: 'detailed', basis: ['step:clientPoint'] })).answer,
    walkthrough,
  );
  await assert.rejects(resolve('参见 step:clientPoint', { kind: 'approve', basis: ['step:clientPoint'] }));
});
test('核验纠正使用模型选定的有序资料，格式错误最多再校正一次', async () => {
  let calls = 0;
  const result = await resolveModelAnswer(
    '不可核实的原稿',
    facts,
    'model',
    Object.keys(facts),
    false,
    async (_draft, options, repair) => {
      calls++;
      if (!repair) return '{"kind":"clarify","fields":["完整的一句话"]}';
      return JSON.stringify({
        choices: ['step:clientPoint', 'ask:pointName'].map((key) => ({ index: options.indexOf(key) })),
      });
    },
  );
  assert.equal(calls, 2);
  assert.deepEqual(result.source.basis, ['step:clientPoint', 'ask:pointName']);
  // modified by jinlong.feng at 2026-11-21 KF助手工程指导文风
  assert.match(result.answer, /快速添加[\s\S]*请提供目标点名/);
  // end
  assert.doesNotMatch(result.answer, /本地核对的变量清单/);
  calls = 0;
  await assert.rejects(
    resolveModelAnswer('无资料', {}, 'model', [], false, async () => {
      calls++;
      return '{"kind":"unverified"}';
    }),
  );
  assert.equal(calls, 1);
});
test('使用历史快照时不标成本轮已查', async () => {
  const key = 'history:read_client_variables';
  const result = await resolveModelAnswer(
    '[[history:read_client_variables]]',
    { [key]: '上次读回的配置（时间）' },
    'model',
    [],
    true,
    async () => JSON.stringify({ kind: 'approve', basis: [key] }),
  );
  assert.deepEqual(result.source.tools, []);
  assert.deepEqual(result.source.basis, [key]);
  assert.match(result.answer, /上次读回/);
});
// modified by jinlong.feng at 2026-11-21 KF助手模型统一答复
test('修正按原样选取具名操作材料，未知名字不能落入其他操作', async () => {
  const corrected = await resolve('失去依据的长说明', { select: ['step:clientSource', 'step:clientPoint'] });
  assert.match(corrected.answer, /数据源管理[\s\S]*快速添加/);
  assert.equal(corrected.source.kind, 'model-guide');
  await assert.rejects(resolve('失去依据的长说明', { select: ['step:unknown'] }));
});
// end
// end

// modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
test('本轮已经通过检查的模型正文直接交付，历史稿不会被误当成当前产物', async () => {
  const script='request · 完整 JS 候选（静态检查）\nOutParam.result=42;\nendResponse(RequestID);';
  const tools=['inspect_script_environment','check_script_drafts'];
  const response=await resolveModelAnswer('{"kind":"facts","tools":["inspect_script_environment"]}',
    {inspect_script_environment:'工程摘要', check_script_drafts:script},'test-model',tools,false,
    async()=>{throw Error('已经完成的候选正文无需模型再择材');});
  assert.equal(response.answer,script);
  assert.deepEqual(response.source.basis,['check_script_drafts']);
  const prior=await resolveModelAnswer('{"kind":"facts","tools":["inspect_script_environment"]}',
    {inspect_script_environment:'工程摘要','history:check_script_drafts':script},'test-model',tools,true,async()=>'');
  assert.equal(prior.answer,'工程摘要');
});
// end
// modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
import {canUseTool, reviewModelDraft, type ModelRun} from '../src/opencode.ts';
import {HttpError} from '../src/shared.ts';
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
import {planningHistory, planningExcerpt, type PriorTurn} from '../src/authoring-intent.ts';
import {coverRequestedOutputs} from '../src/task-memory.ts';

test('两次意图判定分歧时，已确认的方案选项继续交付设计，独立的工程查询保留原意', () => {
  const output = {quote:'先看夜班',result:'在既有历史数据中核对夜班产量',example:false,planTurn:2};
  const raw = {kind:'plan-guide',questionRef:'current',turns:[2]};
  assert.deepEqual(coverRequestedOutputs(raw,[output]),{kind:'plan-design',planScope:'targeted',quote:output.quote,turns:[2]});
  assert.equal(coverRequestedOutputs({...raw,kind:'runtime'},[output]).kind,'runtime');
  assert.equal(coverRequestedOutputs(raw,[{...output,planTurn:undefined}]).kind,'plan-guide');
});

test('方案分支只继承本轮引用的原话，改选和新话题分别处理', () => {
  const first:PriorTurn = {entry:'general',projectId:'',delivery:'plan-design',basis:['plan_solution'],question:'已有历史记录，想看各班次产量'};
  const second:PriorTurn = {...first,question:'做对比图',planningHistory:[first.question]};
  const decision = {kind:'plan-design' as const,turns:[1]};
  assert.deepEqual(planningHistory(decision,[first,second]),[first.question,second.question]);
  assert.equal(planningHistory(decision,[]),undefined);
  assert.equal(planningHistory({...decision,systemRoadmap:true},[first]),undefined);
  assert.equal(planningHistory({...decision,kind:'runtime'},[first]),undefined);
  assert.ok(planningExcerpt('方案正文'.repeat(500)+'优先哪一种？',700).endsWith('优先哪一种？'));
});

test('续问的复核须覆盖选择、来源、业务目标和下一步，通用步骤不参与纠正', async () => {
  const scope = {kind:'plan-design' as const,entry:'alarm',planContinuation:true};
  const run = {delivery:'plan-design',planContinuation:true,contextKind:'alarm',tools:0,observations:{}} as unknown as ModelRun;
  assert.ok(canUseTool(run,'plan_solution'));
  assert.equal(canUseTool(run,'inspect_report_dataset'),false);
  const facts = {plan_solution:'在已有历史库按班次查询并对账'};
  const answer = ['选班次对比图。','复用历史库。','按班次汇总产量。','用同一班次的原始记录复算。'].join('\n\n');
  const result = await resolveModelAnswer('改为数采建点',facts,'模型',['plan_solution'],true,async (candidate,options,repair) => {
    assert.deepEqual(options,['plan_solution']);
    if (!repair) return JSON.stringify({kind:'revise_plan',text:answer});
    assert.equal(candidate,answer);
    return JSON.stringify({kind:'approve',coverage:{choice:0,input:1,goal:2,next:3}});
  },undefined,scope);
  assert.equal(result.answer,answer);
  assert.deepEqual(result.source.basis,['user','history','plan_solution']);
  const rejected = await resolveModelAnswer('新建设备',facts,'模型',['plan_solution'],true,async () =>
    JSON.stringify({select:['step:datasource','step:publish']}),undefined,scope);
  assert.equal(rejected.answer,facts.plan_solution);
});
test('方案续答的登记名和 OpenCode 工具名引用等价，未知工具引用仍不能交付', async () => {
  const facts = {plan_solution:'可用的规划资料'};
  const scope = {kind:'plan-design' as const, entry:'general', planContinuation:true};
  const draft = '沿用已有来源，核对本班次的汇总。';
  for (const reference of ['plan_solution','kf_plan_solution','unknown_tool']) {
    const result = await resolveModelAnswer(draft + '\n\n[[' + reference + ']]',facts,'模型',['plan_solution'],true,
      async () => JSON.stringify({kind:'approve',coverage:{choice:0,input:0,goal:0,next:0}}),undefined,scope);
    assert.equal(result.answer,reference === 'unknown_tool' ? facts.plan_solution : draft);
  }
});
// end

test('整套系统的复核请求符合 JSON 模式，复核服务不可用时交付本轮规划材料', async t => {
  const run = {systemRoadmap:true, question:'整套如何建设？', history:[], observations:{plan_solution:{input:'unknown'}}} as unknown as ModelRun;
  assert.equal(canUseTool(run,'inspect_report_dataset'),false);
  t.mock.method(globalThis,'fetch',async (_url,init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.response_format.type,'json_object');
    assert.match(body.messages[0].content,/JSON/);
    return Response.json({choices:[{message:{content:'{"kind":"unverified"}'}}]});
  });
  for (const repair of [false,true]) {
    assert.equal(await reviewModelDraft(run,'草稿',['plan_solution'],repair,
      {url:'https://api.deepseek.com/v1/chat/completions',model:'model',key:''}), '{"kind":"unverified"}');
  }
  const reply = await resolveModelAnswer('未经核验的正文',{plan_solution:'本轮完整路线'},'model',['plan_solution'],false,
    async () => {throw new HttpError(502,'复核服务不可用');},undefined,{kind:'plan-design',entry:'general',systemRoadmap:true});
  assert.equal(reply.answer,'本轮完整路线');
});

test('整套系统复核拒绝局部操作替代路线，修订正文须再次核验再交付', async () => {
  const facts = {plan_solution:'完整的条件路线和样本验收'};
  const scope = {kind:'plan-design' as const,entry:'alarm',systemRoadmap:true};
  const tools = ['get_context','plan_solution'];
  for (const verdict of [{select:['step:project','step:device','step:point']},
    {kind:'approve',coverage:{purpose:0,input:8,implementation:0,acceptance:0}}]) {
    const reply = await resolveModelAnswer('建点',facts,'model',tools,false,async () => JSON.stringify(verdict),undefined,scope);
    assert.equal(reply.answer,facts.plan_solution);
    assert.deepEqual(reply.source.basis,['plan_solution']);
  }
  const revised = ['管理水位','有点就复用，未接入就采集','发布水位趋势','以同一时刻的标尺读数核对趋势值'].join('\n\n');
  const coverage = {purpose:0,input:1,implementation:2,acceptance:3};
  const reply = await resolveModelAnswer('仅建点',facts,'model',tools,false,async (draft,options,repair) => {
    assert.deepEqual(options,['plan_solution']);
    assert.equal(draft,repair ? revised : '仅建点');
    return JSON.stringify(repair ? {kind:'approve',coverage} : {kind:'revise_plan',text:revised+'\n\n**资料来源**\n\n[[plan_solution]]'});
  },undefined,scope);
  assert.equal(reply.answer,revised);
  assert.equal(reply.source.check,'review-correction');
  await assert.rejects(resolveModelAnswer(revised,{},'model',[],false,async () => '',undefined,scope),/规划资料/);
});
// end
