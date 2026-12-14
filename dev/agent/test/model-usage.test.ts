// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import test from 'node:test';
import assert from 'node:assert/strict';
import { modelLimits, modelQueue, modelStats, modelUsage } from '../src/model-usage.ts';
import { assistantBinding } from '../../ai-client/src/model-provider.mjs';

test('助手关闭推理时不被租户默认高档覆盖，手选和普通改稿保持原绑定', () => {
  const model = {baseURL: 'https://api.deepseek.com', effort: 'high', selection: {effort: ''}};
  const plan = {thinking: {type:'disabled'}, response_format: {type:'json_object'}};
  assert.equal(assistantBinding(model, plan).effort, '');
  assert.equal(model.effort, 'high');
  assert.equal(assistantBinding(model, {}), model);
  const explicit = {...model, selection:{effort:'high'}};
  assert.equal(assistantBinding(explicit, plan), explicit);
  const other = {...model, baseURL:'http://localhost'};
  assert.equal(assistantBinding(other, plan), other);
});

test('模型用量同时统计 JSON 与分块流，按最后一份回执计数且不记录内容', () => {
  const usage = modelUsage({calls: 0, tokens: 60});
  const normal = usage.begin(false), stream = usage.begin(true);
  assert.equal(usage.snapshot().peak, 2);
  normal.write(Buffer.from(JSON.stringify({choices:['私有脚本'],usage:{prompt_tokens:10, completion_tokens:6}})));
  normal.finish(true);
  normal.finish(false);
  const frame = 'data: {"choices":["现场点名"],"usage":null}\r\n\r\ndata: {"usage":{"prompt_tokens":39,"completion_tokens":5}}\n\ndata: [DONE]\n\n';
  for (const b of Buffer.from(frame)) stream.write(Buffer.from([b]));
  stream.finish(true);
  const result = usage.snapshot();
  assert.deepEqual([result.requests,result.completed,result.promptTokens,result.completionTokens,result.active],[2,2,49,11,0]);
  assert.throws(() => usage.begin(true), {status:429});
  assert.equal(usage.snapshot().blocked,1);
  assert.doesNotMatch(JSON.stringify(modelStats()), /私有脚本|现场点名/);
});

test('模型请求失败和回执缺失分别计数，单轮请求上限在转发前生效，下一轮隔离', () => {
  const controller = new AbortController();
  const usage = modelUsage({calls: 2,tokens: 0}, reason => controller.abort(reason));
  const empty = usage.begin(false);
  empty.write(Buffer.from('{"usage":{"prompt_tokens":-1,"completion_tokens":20}}'));
  empty.finish(true);
  const stalled = usage.begin(true);
  assert.throws(() => usage.begin(false), /上限/);
  assert.equal(controller.signal.reason.status,429);
  stalled.finish(false);
  const r = usage.snapshot();
  assert.deepEqual([r.failed,r.missingUsage,r.active,r.blocked],[1,2,0,1]);
  assert.equal(modelUsage().snapshot().requests,0);
  assert.throws(()=>modelLimits({KF_AGENT_MODEL_CALL_LIMIT:'-2'}));
  assert.throws(()=>modelLimits({KF_AGENT_MODEL_TOKEN_LIMIT:'1.2'}));
});

test('任务与上游请求分别排队，取消不会占用下一席，超时和重复释放不漏号', async () => {
  const queue = modelQueue(1);
  const first = new AbortController(), second = new AbortController(), third = new AbortController();
  const release = await queue.acquire(first.signal);
  const abandoned = queue.acquire(second.signal);
  const last = queue.acquire(third.signal);
  assert.equal(queue.stats().queued, 2);
  second.abort();
  await assert.rejects(abandoned, {name:'AbortError'});
  assert.equal(queue.stats().queued, 1);
  release();
  release();
  const done = await last;
  assert.equal(queue.stats().queued, 0);
  const waiting = queue.acquire(first.signal);
  assert.equal(queue.stats().queued, 1);
  done();
  (await waiting)();
  await assert.rejects(queue.acquire(second.signal), {name:'AbortError'});
  assert.equal(queue.stats().waited,3);
});

test('超大流事件不进入统计，后续合法用量回执仍可核对', () => {
  const usage = modelUsage();
  const call = usage.begin(true);
  call.write(Buffer.from('data: ' + 'x'.repeat(140000)));
  call.write(Buffer.from('\n\ndata: {"usage":{"prompt_tokens":1,"completion_tokens":2}}'));
  call.finish(true);
  assert.equal(usage.snapshot().completionTokens,2);
});
// end
