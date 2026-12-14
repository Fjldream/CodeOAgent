// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { station } from './fixtures/handoff-station.ts';
import { project } from '../src/handoff-catalog.ts';
import { chatReviews, readableReview, saveReviewState, startReviewedTurn } from '../src/review-state.ts';

test('稍后处理跟随工程、对话及原轮次，重开数据库、切换用户和撤权后仍按历史可见性读取', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'kf-review-'));
  const f = station(true, join(dir, 'assistant.sqlite'));
  t.after(() => { f.store.db.close(); rmSync(dir, {recursive:true, force:true}); });
  const {owner, plan, permit} = f;
  const chat = plan.chatId;
  const other = f.store.createChat(owner, plan.id);
  const entry = project('datasource', 'rt');
  const review = (id: string) => readableReview(f.store, owner, chat, id, permit, entry, plan.id);
  for (const id of ['a', 'b']) {
    f.store.start(owner, chat, id, '请核对点位', entry, 'ask');
    await assert.rejects(review(id), {status:409});
    f.store.finish(id, 'done', '请选择', null);
    const item = await review(id);
    f.store.transaction(() => saveReviewState(f.store, item, 'deferred'));
  }
  f.reopen();
  const states = () => chatReviews(f.store, chat);
  assert.equal(states().get('a'), 'deferred');
  assert.equal(chatReviews(f.store, other).size, 0);
  await assert.rejects(readableReview(f.store, owner, other, 'a', permit), {status:404});
  await assert.rejects(readableReview(f.store, 'other', chat, 'a', permit), {status:404});
  await assert.rejects(readableReview(f.store, owner, chat, 'a', permit, project('alarm','alarm')), {status:404});
  f.denied.add('rt');
  await assert.rejects(review('a'), {status:404});
  f.denied.clear();
  const saved = await f.confirm();
  const choice = {chatId:chat, reviewRunId:'a', version:saved.version, point:'P_OUT', output:'P_AVG', appId:'calc-app'};
  await assert.rejects(f.run('datasource', 'focus', {...choice, appId:'missing'}));
  assert.equal(states().get('a'), 'deferred');
  const target = await f.run('datasource', 'focus', choice);
  assert.equal(target.point, 'P_OUT');
  f.reopen();
  assert.equal(states().get('a'), 'resolved');
  assert.equal(states().get('b'), 'deferred');
  const late = await review('a');
  assert.equal(f.store.transaction(() => saveReviewState(f.store, late, 'deferred')).reviewState, 'resolved');
  await assert.rejects(f.run('datasource', 'focus', {...choice, version:target.version}), {status:409});
  f.store.manageItem(owner, 'chats', chat);
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM review_states').get()?.n, 0);
});

test('同名点追问写入与确认原子提交，重复请求幂等，旧窗口不能重复追问或恢复标记', async t => {
  const f = station(true);
  const {store, owner, plan, permit} = f;
  t.after(() => store.db.close());
  const chat = plan.chatId;
  const start = (id: string) => store.start(owner, chat, id, '请核对来源', project('alarm','alarm'), 'ask');
  start('origin');
  store.finish('origin','done','请选择', null);
  const review = await readableReview(store, owner, chat, 'origin', permit);
  store.transaction(() => saveReviewState(store, review, 'deferred'));
  start('in-progress');
  assert.throws(() => startReviewedTurn(store, review, () => start('next')), {status:409});
  assert.equal(chatReviews(store,chat).get('origin'),'deferred');
  store.finish('in-progress','done','完成',null);
  assert.equal(startReviewedTurn(store, review, () => start('next')),true);
  assert.equal(startReviewedTurn(store, review, () => start('next')),false);
  store.finish('next','done','已受理',null);
  assert.throws(() => startReviewedTurn(store, review, () => start('duplicate')), {status:409});
  assert.equal(store.histories(chat).length,3);
  assert.equal(chatReviews(store, chat).get('origin'), 'resolved');
  store.manageItem(owner, 'plans', plan.id);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM review_states').get()?.n, 0);
});
// end
