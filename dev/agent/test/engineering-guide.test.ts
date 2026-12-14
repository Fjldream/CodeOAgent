// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import assert from 'node:assert/strict';
import test from 'node:test';
import { engineeringGuide } from '../src/engineering-guide.ts';
import { topicGuide, type GuideTopic } from '../src/skills.ts';

const help = (module: GuideTopic['module'], question: string, entry = 'general') =>
  engineeringGuide(topicGuide({module}), {module}, entry, question);

test('新看板按智能客户端核对数据，原生明示或页面上下文保留原入口', () => {
  const question = '页面点位显示零，怎么检查质量？';
  const guide = help('page', question);
  assert.match(guide.title, /智能客户端/);
  assert.match(guide.steps.join(' '), /usePoint.*缺值.*质量 192/);
  for (const native of [help('page', question, 'page'), help('page', '原生二维' + question)]) {
    assert.match(native.title, /二维/);
    assert.match(native.steps.join(' '), /工程变量名可以与数采点名不同/);
  }
  const topic: GuideTopic = {module: 'calculation', symbol: 'KIOQueryDatas'};
  const specific = topicGuide(topic);
  assert.equal(engineeringGuide(specific, topic, 'general', '如何排查写回'), specific);
  const inferred = {module:'calculation', symbol:'KHGetCurrentValue'} as const;
  const reference = topicGuide(inferred);
  const diagnosis = engineeringGuide(reference, inferred, 'general', '定时任务一直读到旧值，如何验证？');
  assert.match(diagnosis.steps.join(' '), /触发时间.*输入点.*写回.*返回码.*下一周期/);
  assert.doesNotMatch(diagnosis.steps.join(' '), /KHGetCurrentValue/);
  assert.equal(engineeringGuide(reference, inferred, 'general', '如何验证周期任务的 KHGetCurrentValue？'), reference);
});

test('报警、计算和运行核对要求观察实际结果', () => {
  assert.match(help('alarm', '网络模式下没有报警事件').steps.join(' '), /MQTT.*订阅.*事件 ID/);
  const reference = topicGuide({module:'alarm'});
  assert.equal(engineeringGuide(reference, {module:'alarm'}, 'general', '词典如何编辑优先级'), reference);
  assert.match(help('runtime', '同名实例选择').steps.join(' '), /节点 ID.*App ID.*配对/);
  assert.match(help('calculation', '结果不变').steps.join(' '), /KIOQueryDatas.*KIOUpdateDatas.*下一周期/);
  assert.match(help('datasource', '数采和数据源').steps.join(' '), /寄存器地址.*数采工程和实例/);
});
// end
