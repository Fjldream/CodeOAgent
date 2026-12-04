// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { projectConversation } from '../src/project-conversation.mjs';
import { topicContext, summarizeRound } from '../../../devFront/src/ai-client/studio-topic-context.js';

const topic = 'initial';
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
test('失败回执先落库，慢速进度同步不会挡住立即刷新的续改入口', async () => {
  const {useStudioConversation} = await import('../../../devFront/src/ai-client/studio-conversation.js');
  const started = Promise.withResolvers(), finish = Promise.withResolvers();
  const statuses = [];
  const conversation = useStudioConversation({put:async record => {
    statuses.push(record.answer.status);
    if (record.answer.status === 'active') { started.resolve(); await finish.promise; }
  }});
  const round = conversation.begin('补齐四个页面');
  const answer = {role:'assistant',text:'',status:'active',steps:[]};
  const first = round.snapshot(answer);
  await started.promise;
  const progress = round.snapshot({...answer,fileProgress:{count:2,total:5}});
  await round.snapshot({...answer,status:'failed',resume:{checkpoint:{files:['a','b']}}});
  assert.deepEqual(statuses,['active','failed']);
  finish.resolve();
  await Promise.all([first,progress]);
  assert.deepEqual(statuses,['active','failed']);
});
// end
const key = index => String(1800000000000 + index) + '-' + '0'.repeat(32);
function round(index) {
  const id = key(index);
  return {kind:'round', id, topicId:topic, question:'要求 ' + index,
    answer:{role:'assistant', text:'结果 ' + index, status:'completed', steps:[],
      created:new Date().toISOString(), completedAt:Date.now()}};
}
test('同一用户同一工程分页恢复，迟到的开始记录不能覆盖完成记录', async t => {
  const root = mkdtempSync(join(tmpdir(), 'kf-conversation-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const user = projectConversation(join(root, 'project-a'), 'alice');
  for (let i = 0; i < 16; i++) await user.put(round(i));
  const start = round(15);
  start.answer.status = 'active';
  start.answer.text = '';
  await user.put(start);
  const recent = await projectConversation(join(root, 'project-a'), 'alice').page();
  assert.equal(recent.records.length, 12);
  assert.equal(recent.records.at(-1).answer.text, '结果 15');
  assert.deepEqual((await user.page(recent.before)).records.map(x => x.id), [0,1,2,3].map(key));
  assert.deepEqual((await projectConversation(join(root, 'project-a'), 'bob').page()).records, []);
  assert.deepEqual((await projectConversation(join(root, 'project-b'), 'alice').page()).records, []);
  assert.equal(readFileSync(join(root, 'project-a/conversations/history.sqlite')).subarray(0,15).toString(), 'SQLite format 3');
  assert.throws(() => user.page('../'), /格式无效/);
});
test('模型只收到本话题较早摘要和最近两轮的文字', () => {
  const turns = [];
  let summary;
  for (let i = 0; i < 30; i++) {
    const {id, question, answer} = round(i);
    answer.text += '\n~~~vue\n<template>旧源码</template>\n~~~';
    answer.blocks = [{file:'src/A.vue', code:'旧代码块'}];
    summary = summarizeRound(summary, question, answer);
    turns.push({roundId:id, topicId:topic, role:'user', text:question},
      {...answer, roundId:id, topicId:topic, summary});
  }
  const {history} = topicContext(turns, topic);
  assert.equal(history.length, 5);
  assert.match(history[0].text, /最初要求：要求 0/);
  assert.match(history[1].text, /要求 28/);
  assert.match(history[3].text, /要求 29/);
  assert.doesNotMatch(JSON.stringify(history), /旧源码|旧代码块/);
  assert.deepEqual(topicContext(turns, key(31)).history, []);
});
// end
