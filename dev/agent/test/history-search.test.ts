// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import assert from 'node:assert/strict';
import test from 'node:test';
import { station } from './fixtures/handoff-station.ts';
import { project } from '../src/handoff-catalog.ts';
import { pendingByChat, searchHistory } from '../src/history-search.ts';
import { saveReviewState } from '../src/review-state.ts';

test('跨会话只检索当前用户仍可读的问答，待处理计数随确认、撤权和删除同步', async t => {
  const {owner, store, plan, permit, denied} = station(true);
  t.after(() => store.db.close());
  const extra = store.createPlan(owner, '另一个方案');
  const other = store.createPlan('other', '另一个用户');
  const search = (query:string, pendingOnly=false) => searchHistory(store, owner, permit, {query,pendingOnly});
  const count = () => pendingByChat(store, owner, permit);
  for (const [user, chat, runId] of [[owner,plan.chatId,'one'],[owner,extra.chatId,'two'],['other',other.chatId,'three']]) {
    store.start(user,chat,runId,'核对压力',project('alarm','alarm'),'ask');
    store.finish(runId,'done','说明'.repeat(60)+'P_OUT 50%');
    saveReviewState(store,{owner:user,chat,runId},'deferred');
  }
  assert.deepEqual((await search('压力')).results.map(row => row.runId), ['two','one']);
  const matches = await search('p_out 50%');
  assert.equal(matches.results[0].source, '回答');
  assert.match(matches.results[0].excerpt, /P_OUT/);
  assert.equal((await search('p%out')).results.length,0);
  assert.deepEqual(await count(),new Map([[plan.chatId,1],[extra.chatId,1]]));
  store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(
    JSON.stringify([{...project('datasource','rt'),runtimeApp:'app'}]),'two');
  denied.add('instance');
  assert.deepEqual((await search('',true)).results.map(row=>row.runId),['one']);
  assert.deepEqual(await count(),new Map([[plan.chatId,1]]));
  saveReviewState(store,{owner,chat:plan.chatId,runId:'one'},'resolved');
  assert.equal((await count()).size,0);
  assert.equal((await search('',true)).results.length,0);
  assert.equal((await search('压力')).results.length,1);
  store.manageItem(owner,'chats',plan.chatId);
  assert.equal((await search('压力')).results.length,0);
  await assert.rejects(search(''),{status:400});
  await assert.rejects(search('x'.repeat(121)),{status:400});
});

test('分页不会跳过被隐藏记录之间的可读消息，不返回隐藏记录游标', async t => {
  const {owner, store, plan, permit, denied} = station(true);
  t.after(() => store.db.close());
  denied.add('rt');
  for (let index=0;index<70;index++) {
    store.start(owner,plan.chatId,'run-'+index,'查询',index%2?project('datasource','rt'):project('alarm','alarm'),'ask');
    store.finish('run-'+index,'done','ok');
  }
  const first = await searchHistory(store, owner, permit, {query:'查询'});
  assert.equal(first.results.length,24);
  assert.equal(first.before,'run-22');
  const second = await searchHistory(store, owner, permit, {query:'查询',before:first.before});
  assert.equal(second.before,undefined);
  assert.equal(second.results.length,11);
  assert.equal(second.results[0].runId,'run-20');
});
// end
