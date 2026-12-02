// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../src/store.ts';
import { chatFileCleaner } from '../src/physical-deletion.ts';

const context = {kind:'general' as const, projectId:'', object:'', dirty:false};

function fill(store: Store, owner: string) {
  const plan = store.createPlan(owner, '同名方案');
  const chat = plan.chatId, run = 'run-' + chat, db = store.db;
  store.start(owner, chat, run, '本段原始提问', context, 'ask');
  store.event(run, { type:'text', text:'回复片段' });
  store.recordBusinessPrediction(run, 'host', 'digest', {});
  store.finish(run, 'done', '本段原始答复', null, '正式方案条目');
  store.decide(owner, String(store.items(plan.id)[0].id), 'confirmed');
  db.prepare("INSERT INTO task_memory VALUES(?,'s','k','t','原话',?)").run(chat, run);
  db.prepare("INSERT INTO connection_receipts VALUES(?,'p','a','{}','[]','{}')").run(chat);
  db.prepare("INSERT INTO connection_versions VALUES(?,'p','a','s',1)").run(chat);
  db.prepare("INSERT INTO calc_captures VALUES(?,?,'k','p','s','{}','[]','{}')").run(chat,chat);
  for (const table of ['report_captures','scene_captures']) db.prepare(`INSERT INTO ${table} VALUES(?,?,'{}','[]','{}')`).run(chat,chat);
  db.prepare("INSERT INTO alarm_captures VALUES(?,?,'{}','[]','{}')").run(chat,chat);
  db.prepare("INSERT INTO alarm_rule_captures VALUES(?,?,'{}','[]','{}')").run(chat,chat);
  db.prepare("INSERT INTO ref_objects VALUES(?,'loc','now','{}',NULL)").run(plan.id);
  db.prepare("INSERT INTO ref_edges VALUES(?,'loc','endpoint','in')").run(plan.id);
  db.prepare("INSERT INTO plan_handoffs VALUES(?,1,'[]','[]','{}')").run(plan.id);
  db.prepare("INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,'k','s','now','{}','[]','{}')").run(plan.id);
  for (const table of ['plan_goals','plan_descriptions']) db.prepare(`INSERT INTO ${table} VALUES(?,1,'{}')`).run(plan.id);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  db.prepare("INSERT INTO plan_tasks VALUES(?,'t',1,'{}')").run(plan.id);
  db.prepare("INSERT INTO plan_task_focus VALUES(?,'t')").run(plan.id);
// end
  db.prepare("INSERT INTO chat_task_focus VALUES(?,?,'t')").run(chat,plan.id);
  return { ...plan, run };
}

test('删除范围包含原始表、已隐藏子对话及方案资料，保留相邻方案并允许其继续回复', () => {
  const s = new Store(':memory:');
  try {
    const target = fill(s,'me'), other = fill(s,'me'), foreign = fill(s,'another');
    const sibling = s.createChat('me',target.id);
    const waiting = 'live-' + sibling;
    s.start('me',sibling,waiting,'生成中',context,'ask');
    s.start('me',other.chatId,'live-other','生成中',context,'ask');
    assert.throws(() => s.manageItem('another','chats',target.chatId));
    assert.throws(() => s.manageItem('me','plans',target.id),/正在回复/);
    s.manageItem('me','chats',target.chatId);
    const checkCount = (table: string, key: string, id: string, expected: number) =>
      assert.equal(s.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${key}=?`).get(id)?.n,expected,table);
    checkCount('chats','id',target.chatId,0);
    for (const table of ['runs','task_memory','chat_task_focus','connection_receipts','connection_versions',
      'calc_captures','report_captures','scene_captures','alarm_captures','alarm_rule_captures','automatic_chat_titles'])
      checkCount(table,'chat',target.chatId,0);
    for (const table of ['events','proposals','business_predictions']) checkCount(table,'run',target.run,0);
    assert.equal(s.items(target.id)[0].body,'正式方案条目');
    assert.equal(s.items(target.id)[0].run,null);
    assert.equal(s.run('me',waiting).status,'active');
    s.finish(waiting,'done','已完成',null);
    s.db.prepare('INSERT INTO removed_chats VALUES(?)').run(sibling);
    s.manageItem('me','plans',target.id);
    for (const table of ['chats','confirmed_plan_items','ref_objects','ref_edges','plan_handoffs','handoff_observations','plan_tasks','plan_goals','plan_descriptions'])
      checkCount(table,'plan',target.id,0);
    checkCount('plans','id',target.id,0);
    checkCount('runs','id',waiting,0);
    checkCount('removed_chats','id',sibling,0);
    for (const [owner,untouched] of [['me',other],['another',foreign]] as const) {
      assert.equal(s.run(owner,untouched.run).answer,'本段原始答复');
      assert.equal(s.items(untouched.id)[0].status,'confirmed');
      checkCount('ref_edges','plan',untouched.id,1);
    }
    assert.equal(s.run('me','live-other').status,'active');
    s.finish('live-other','done','继续回复成功',null);
    assert.deepEqual(s.db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally { s.db.close(); }
});

test('删除中途失败时回滚问答、方案资料及文件清理队列', () => {
  const s = new Store(':memory:');
  try {
    const target = fill(s,'me');
    s.db.exec("CREATE TRIGGER simulate_failure BEFORE DELETE ON plans BEGIN SELECT RAISE(ABORT,'fixture'); END");
    assert.throws(() => s.manageItem('me','plans',target.id),/fixture/);
    assert.equal(s.run('me',target.run).answer,'本段原始答复');
    assert.equal(s.items(target.id)[0].run,target.run);
    assert.equal(s.db.prepare('SELECT count(*) AS n FROM pending_chat_files').get()?.n,0);
  } finally { s.db.close(); }
});

test('OpenCode 清理失败后重启可重试，仅移除目标对话目录', async () => {
  const home = await mkdtemp(join(tmpdir(),'kf-delete-test-')), path = join(home,'assistant.sqlite');
  let s = new Store(path);
  try {
    const target = fill(s,'me'), sibling = s.createChat('me',target.id);
    const root = join(home,'opencode'), external = join(home,'unrelated');
    await mkdir(external);
    await writeFile(join(external,'keep'),'unrelated');
    await symlink(external,root,'dir');
    const deleted = s.manageItem('me','chats',target.chatId);
    assert.equal(await chatFileCleaner(s.db,home)(deleted),false);
    s.db.close(); s = new Store(path);
    await rm(root);
    for (const id of [target.chatId,sibling]) {
      await mkdir(join(root,id),{recursive:true});
      await writeFile(join(root,id,'history'),'native');
    }
    await symlink(external,join(root,target.chatId,'reference'),'dir');
    assert.equal(await chatFileCleaner(s.db,home)(),true);
    assert.equal(await readFile(join(external,'keep'),'utf8'),'unrelated');
    assert.equal(await readFile(join(root,sibling,'history'),'utf8'),'native');
    await assert.rejects(readFile(join(root,target.chatId,'history')),{code:'ENOENT'});
    assert.deepEqual(s.db.prepare('SELECT * FROM pending_chat_files').all(),[]);
    assert.equal(await chatFileCleaner(s.db,home)(deleted),true);
  } finally { s.db.close(); await rm(home,{recursive:true,force:true}); }
});
// end
