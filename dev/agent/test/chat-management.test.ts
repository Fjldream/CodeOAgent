// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.ts';

test('对话自动标题只取第一条自由提问，手动改名后保留', () => {
  const store = new Store(':memory:');
  try {
    const plan = store.createPlan('one', '方案');
    const named = store.createChat('one', plan.id, '原有名称');
    const chat = plan.chatId;
    assert.equal(store.chat('one', chat).title, '新对话');
    for (const [id, target, intent] of [['a', chat, 'lookup'], ['b', chat, 'ask'], ['c', chat, 'ask'], ['d', named, 'ask']]) {
      store.start('one', target, id, id, {kind:'general', projectId:'', object:'', dirty:false}, intent);
      store.db.prepare("UPDATE runs SET status='done' WHERE id=?").run(id);
    }
    assert.deepEqual(store.titleSources('one').map(row => row.question), ['b']);
    assert.deepEqual(store.titleSources('two'), []);
    store.manageItem('one', 'chats', chat, '新对话');
    assert.deepEqual(store.titleSources('one'), []);
    assert.equal(store.chat('one', named).title, '原有名称');
  } finally { store.db.close(); }
});

test('跨账号不可管理，活跃对话受保护，删除后旧地址和列表均不可见', () => {
  const store = new Store(':memory:');
  try {
    const { id, chatId } = store.createPlan('one', '个人方案');
    const sibling = store.createChat('one', id);
    for (const [kind, key] of [['plans', id], ['chats', chatId]] as const) {
      assert.throws(() => store.manageItem('two', kind, key));
      assert.throws(() => store.manageItem('two', kind, key,'改名'));
    }
    store.start('one', chatId, 'r', '检查', {kind:'general', projectId:'', object:'', dirty:false}, 'ask');
    assert.throws(() => store.manageItem('one', 'plans', id), /正在回复/);
    assert.throws(() => store.manageItem('one', 'chats', chatId), /正在回复/);
    store.manageItem('one', 'plans', id, '改名');
    store.manageItem('one', 'chats', sibling);
    assert.equal(store.workspace('one')[0].title, '改名');
    assert.throws(() => store.chat('one', sibling));
    store.db.prepare("UPDATE runs SET status='done' WHERE id='r'").run();
    store.manageItem('one', 'chats', chatId);
    assert.throws(() => store.run('one', 'r'));
    assert.deepEqual(store.workspace('one')[0].chats, []);
    const fresh = store.createChat('one', id);
    store.manageItem('one', 'plans', id);
    assert.deepEqual(store.workspace('one'), []);
    assert.throws(() => store.chat('one', fresh));
    assert.throws(() => store.createChat('one', id));
  } finally { store.db.close(); }
});

test('个人对话删除后复用可见方案，删除整个方案后可重新开始', () => {
  const store = new Store(':memory:');
  try {
    const first = store.createPlan('one', '个人对话', true);
    store.manageItem('one', 'chats', first.chatId);
    const next = store.createPlan('one', '个人对话', true);
    assert.equal(next.id, first.id);
    assert.notEqual(next.chatId, first.chatId);
    store.manageItem('one', 'plans', next.id);
    const fresh = store.createPlan('one', '个人对话', true);
    assert.notEqual(fresh.id, next.id);
    assert.deepEqual(fresh, store.createPlan('one', '个人对话', true));
  } finally { store.db.close(); }
});
// end
