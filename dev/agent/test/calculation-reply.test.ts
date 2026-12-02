// modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
import assert from 'node:assert/strict';
import test from 'node:test';
import { projectVariableList } from '../src/calc-config.ts';
import { canUseTool, type ModelRun } from '../src/opencode.ts';
import { resolveModelAnswer } from '../src/model-answer.ts';
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
import { extractMemory, asksUptimeWindow, uptimeDecision } from '../src/task-memory.ts';
// end
import { Store } from '../src/store.ts';
import { clarifyFormula } from '../src/formula.ts';

test('项目变量清单读取所有分组，保留第 25 项以后的名称和各自类型', async () => {
  const rows = Array.from({length: 32}, (_, index) => ({name: 'Tag' + index, type: index % 2 ? 'Number' : 'IO_String'}));
  const list = await projectVariableList(async (path, params) => {
    assert.equal(path, '/calculation/projectJsonData');
    assert.deepEqual(params, {type: 'globalVars', groupId: '-1'});
    return rows;
  });
  assert.equal(list.count, 32);
  assert.equal(list.evidence.facts.length, 32);
  assert.match(list.answer, /Tag0（IO_String）/);
  assert.match(list.answer, /Tag31（Number）$/);
  const db = new Store(':memory:');
  try {
    const plan = db.createPlan('ordinary', '个人方案');
    db.indexEvidence(plan.id, {kind: 'request', projectId: 'calc', object: 'selected-api', dirty: false}, list.evidence);
    assert.equal(db.db.prepare('SELECT COUNT(*) AS total FROM ref_objects').get()!.total, 0);
  } finally {
    db.db.close();
  }
  assert.match((await projectVariableList(async () => [])).answer, /没有已保存的变量/);
  await assert.rejects(projectVariableList(async () => ({})), /格式待核对/);
});

test('计算专项与两种总览分别选择工具，保留脚本编写和显式总览能力', () => {
  const run = {contextKind: 'calculation', tools: 0, observations: {}} as ModelRun;
  for (const scope of ['variables', 'script', 'uptime-window', 'focused', 'project-overview', 'solution-overview'] as const) {
    run.replyScope = scope;
    assert.equal(canUseTool(run, 'inspect_project_overview'), scope === 'project-overview');
    assert.equal(canUseTool(run, 'inspect_solution_overview'), scope === 'solution-overview');
    assert.ok(canUseTool(run, 'inspect_calc_config'));
    assert.ok(canUseTool(run, 'inspect_script_environment'));
  }
});

test('脚本业务追问保留到下一轮，用户给定口径后清除追问并保留目标', async t => {
  const goal = '我要写周期性脚本统计设备在线时长';
  const question = '周期性脚本统计本次开机时长，还是多次开机累计时长？';
  const choice = '只统计本次开机时长';
  let first = true;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const prompt = JSON.parse(JSON.parse(String(options.body)).messages[1].content);
    if (!first) assert.equal(prompt.previousQuestion, question);
    return Response.json({choices: [{message: {content: JSON.stringify({
      clauses: [{n: 1, action: first ? 'goal' : 'rule', topic: first ? '脚本目标' : '统计范围'}],
      focus: first ? [] : [1], replyScope: 'script', replyQuote: prompt.question, ...(first && {businessQuestion: question}),
    })}}]});
  });
  const settings = {url: 'http://localhost/model', key: '', model: 'fixture'};
  const signal = new AbortController().signal;
  const initial = await extractMemory(settings, signal, goal, [], undefined, undefined, undefined, true);
  const draft = JSON.stringify({kind: 'clarify_goal', question: initial.businessQuestion});
  const reply = await resolveModelAnswer(draft, {}, 'fixture', [], false, async () => '{"kind":"approve_clarification"}');
  assert.equal(reply.source.pendingClarification, true);
  first = false;
  const next = await extractMemory(settings, signal, choice, initial.relevant, reply.source.continuity, goal, undefined, true);
  assert.equal(next.replyScope, 'script');
  assert.equal(next.businessQuestion, undefined);
  assert.deepEqual(next.relevant.map(item => item.quote), [goal, choice]);
});

test('模型若用上一轮变量问题作依据，不能据此再次交付变量清单', async t => {
  const previous = '请列出词典变量';
  const current = '我想写周期脚本';
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({choices: [{message: {content: JSON.stringify({
    clauses: [{n: 1, action: 'goal', topic: '脚本目标'}], focus: [], replyScope: 'variables', replyQuote: previous,
  })}}]}));
  const result = await extractMemory({url: 'http://localhost/model', key: '', model: 'fixture'}, new AbortController().signal,
    current, [], undefined, previous, undefined, true);
  assert.equal(mock.mock.callCount(), 2);
  assert.equal(result.replyScope, 'focused');
  assert.equal(result.relevant[0].quote, current);
});

test('待确认的工程计时边界独立交付，历史清单和工程总览均不能覆盖', async () => {
  const question = clarifyFormula({missing: ['uptimeWindow']}).lines[0];
  const facts = {clarify_calculation_contract: question, inspect_project_overview: '不相关的总览'};
  const result = await resolveModelAnswer('[[clarify_calculation_contract]]', facts, 'fixture',
    ['clarify_calculation_contract'], true, async () => assert.fail('已核对的业务追问无需再次选材'));
  assert.equal(result.answer, question);
  assert.match(result.answer, /本次启动.*跨重启/);
  assert.equal(result.source.continuity, question);
  assert.equal(result.source.pendingClarification, true);
});
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
test('配置完成后保留用户选择，拦截同义重复追问；真正缺少单位时仍可询问', async t => {
  const q = '已经建好了，脚本应该怎么写';
  const known = [{slot:'choice',kind:'rule' as const,topic:'运行时长起算口径',quote:'本次启动'}];
  for (const quote of ['本次启动','每次启动重新计时','跨重启累计']) assert.ok(uptimeDecision([{...known[0],quote}]));
  assert.equal(uptimeDecision([{...known[0],quote:'本次启动还是跨重启累计？'}]), undefined);
  const duplicate = '每次启动重新计时，还是跨重启累计？';
  assert.ok(asksUptimeWindow(duplicate));
  assert.equal(asksUptimeWindow('运行时长需要秒还是毫秒？'), false);
  let scope = 'uptime-window';
  t.mock.method(globalThis, 'fetch', async () => Response.json({choices:[{message:{content:JSON.stringify({
    clauses:[{n:1,action:'skip'},{n:2,action:'skip'}],focus:[1],replyQuote:q,replyScope:scope,businessQuestion:duplicate,
  })}}]}));
  for (scope of ['uptime-window','script']) {
    const result = await extractMemory({url:'http://localhost/model',key:'',model:'fixture'}, new AbortController().signal,
      q, known, undefined, undefined, undefined, true);
    assert.equal(result.replyScope,'script');
    assert.equal(result.businessQuestion, undefined);
  }
});
test('续写目标须来自本工程已经提及的引用；模型猜测的变量不能直接进入写稿', async t => {
  const q='已经建好，继续写';
  const ref='@variable:123456789abcdef0';
  let targets=[ref];
  t.mock.method(globalThis, 'fetch', async () => Response.json({choices:[{message:{content:JSON.stringify({
    clauses:[{n:1,action:'skip'},{n:2,action:'skip'}],focus:[],replyQuote:q,replyScope:'resume-script',draftTargets:targets,
  })}}]}));
  const lookup=()=>extractMemory({url:'http://localhost/model',key:'',model:'fixture'},new AbortController().signal,
    q,[],undefined,undefined,undefined,true,['请建立 '+ref+' 保存计时结果。']);
  assert.deepEqual((await lookup()).draftTargets,[ref]);
  targets=[ref,'@variable:0000000000000000'];
  assert.deepEqual((await lookup()).draftTargets,[]);
});
// end
// end
