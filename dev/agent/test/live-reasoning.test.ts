// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
import assert from 'node:assert/strict';
import test from 'node:test';
import { readProviderRound } from '../src/opencode.ts';
import { turnProgress, type Activity } from '../src/query-activity.ts';

test('首个推理增量立即发状态，结束沿用同一步；正文和进度均不带推理文字', async () => {
  const events: Activity[] = [];
  const started = Promise.withResolvers<void>();
  const progress = turnProgress(event => {
    events.push(event);
    if (event.state === 'running') started.resolve();
  });
  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const result = readProviderRound(readable, progress.thinking);
  const send = (delta: object) => writer.write(Buffer.from(
    'data: ' + JSON.stringify({choices:[{index:0, delta}]}) + '\n\n',
  ));
  await send({reasoning_content:'private-draft'});
  await started.promise;
  assert.equal(events.length, 1);
  await send({reasoning:'private-draft'});
  await send({content:'答复'});
  await writer.write(Buffer.from('data: [DONE]\n\n'));
  const round = await result;
  assert.equal(round.text, '答复');
  assert.deepEqual(events.map(event => event.state), ['running','done']);
  assert.equal(events[0].step, events[1].step);
  assert.doesNotMatch(JSON.stringify([events, round.events]), /private-draft/);
});

test('无推理事件的普通回复不显示思考，退回原因保留在对应版本', async () => {
  const events: Activity[] = [];
  const progress = turnProgress(event => events.push(event));
  const bytes = Buffer.from('data: {"choices":[{"delta":{"content":"完成"}}]}\n\ndata: [DONE]\n\n');
  await readProviderRound(new ReadableStream({start(controller) {
    controller.enqueue(bytes);
    controller.close();
  }}), progress.thinking);
  assert.equal(events.length, 0);
  progress.revision('第 2 版退回重写', ['未设置所需触发时刻', '未设置所需触发时刻']);
  assert.equal(events[0].detail, '未设置所需触发时刻');
  assert.equal(events[0].label, '第 2 版退回重写');
});

test('模型流中断会结束思考状态，不能记录为已完成', async () => {
  const events: Activity[] = [];
  const progress = turnProgress(event => events.push(event));
  const bytes = Buffer.from('data: {"choices":[{"delta":{"reasoning":"private"}}]}\n\n');
  await assert.rejects(readProviderRound(new ReadableStream({start(controller) {
    controller.enqueue(bytes);
    controller.close();
  }}), progress.thinking), /模型事件不完整/);
  assert.deepEqual(events.map(event => event.state), ['running', 'failed']);
});
// end
