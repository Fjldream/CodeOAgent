// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
import type { DatabaseSync } from 'node:sqlite';
import { lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';

export function installDeletion(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS personal_conversations(owner TEXT PRIMARY KEY, chat TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS personal_plans(owner TEXT PRIMARY KEY, plan TEXT UNIQUE NOT NULL REFERENCES plans(id) ON DELETE CASCADE);
    INSERT OR IGNORE INTO personal_plans(owner,plan)
      SELECT i.owner,c.plan FROM personal_conversations i JOIN chats c ON c.id=i.chat JOIN visible_plans p ON p.id=c.plan AND p.owner=i.owner;
    CREATE TABLE IF NOT EXISTS pending_chat_files(chat TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS confirmed_plan_items(
      id TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, body TEXT NOT NULL,
      base INTEGER NOT NULL, version INTEGER NOT NULL, context TEXT NOT NULL, dependencies TEXT NOT NULL, sequence INTEGER NOT NULL);
    CREATE VIEW IF NOT EXISTS assistant_plan_items AS
      SELECT d.id,d.plan,c.id IS NOT NULL AS has_chat,d.run,d.body,d.base,d.status,d.version,r.context,r.dependencies,d.rowid AS sequence
      FROM proposals d JOIN runs r ON r.id=d.run LEFT JOIN visible_chats c ON c.id=r.chat
      WHERE d.status='confirmed' OR c.id IS NOT NULL
      UNION ALL
      SELECT id,plan,0,NULL,body,base,'confirmed',version,context,dependencies,sequence FROM confirmed_plan_items;
  `);
}

// Caller holds the write transaction and has checked ownership and active runs.
export function deleteItemRows(db: DatabaseSync, kind: 'plans' | 'chats', id: string): string[] {
  const chats = kind === 'chats' ? [id] : db.prepare('SELECT id FROM chats WHERE plan=?').all(id).map(row => String(row.id));
  if (kind === 'chats') {
    // Published items belong to the plan. Keep the permission scope, without retaining the run or transcript.
    db.prepare(`INSERT INTO confirmed_plan_items(id,plan,body,base,version,context,dependencies,sequence)
      SELECT d.id,d.plan,d.body,d.base,d.version,r.context,r.dependencies,d.rowid
      FROM proposals d JOIN runs r ON r.id=d.run WHERE r.chat=? AND d.status='confirmed'`).run(id);
  }
  for (const chat of chats) {
    db.prepare('INSERT INTO pending_chat_files(chat) VALUES(?)').run(chat);
    for (const table of ['automatic_chat_titles', 'task_memory', 'chat_task_focus', 'connection_receipts',
      'connection_versions', 'calc_captures', 'report_captures', 'scene_captures', 'alarm_captures', 'alarm_rule_captures']) {
      db.prepare(`DELETE FROM ${table} WHERE chat=?`).run(chat);
    }
    db.prepare('DELETE FROM removed_chats WHERE id=?').run(chat);
    db.prepare('DELETE FROM events WHERE run IN (SELECT id FROM runs WHERE chat=?)').run(chat);
    db.prepare('DELETE FROM proposals WHERE run IN (SELECT id FROM runs WHERE chat=?)').run(chat);
    db.prepare('DELETE FROM runs WHERE chat=?').run(chat); // Cascades to business_predictions.
    db.prepare('DELETE FROM chats WHERE id=?').run(chat); // Cascades to personal_conversations.
  }
  if (kind === 'plans') {
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    for (const table of ['ref_objects', 'plan_handoffs', 'handoff_observations', 'plan_goals', 'plan_task_focus', 'plan_tasks', 'plan_descriptions']) {
// end
      db.prepare(`DELETE FROM ${table} WHERE plan=?`).run(id);
    }
    db.prepare('DELETE FROM removed_plans WHERE id=?').run(id);
    db.prepare('DELETE FROM plans WHERE id=?').run(id);
  }
  return chats;
}

export function chatFileCleaner(db: DatabaseSync, home: string) {
  const parent = join(home, 'opencode');
  const inFlight = new Map<string, Promise<boolean>>();
  async function remove(chat: string) {
    try {
      // Only use an internal chat UUID and this service's own OpenCode root.
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(chat)) return false;
      if (!db.prepare('SELECT 1 FROM pending_chat_files WHERE chat=?').get(chat)) return true;
      const root = await lstat(parent).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
        return undefined;
      });
      if (root && !root.isDirectory()) return false;
      if (root) await rm(join(parent, chat), { recursive: true, force: true, maxRetries: 2 });
      db.prepare('DELETE FROM pending_chat_files WHERE chat=?').run(chat);
      return true;
    } catch {
      // Keep the durable queue entry for the next retry or service startup.
      return false;
    }
  }
  return async function clean(chats = db.prepare('SELECT chat FROM pending_chat_files').all().map(row => String(row.chat))) {
    let complete = true;
    for (const chat of chats) {
      let job = inFlight.get(chat);
      if (!job) {
        job = remove(chat).finally(() => inFlight.delete(chat));
        inFlight.set(chat, job);
      }
      if (!(await job)) complete = false;
    }
    return complete;
  };
}
// end
