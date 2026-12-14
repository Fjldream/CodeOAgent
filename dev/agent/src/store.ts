// modified by jinlong.feng at 2026-11-20 KF开发助手M1
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { HttpError, missing, type Context, type Evidence } from './shared.ts';
// modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
import type { Guidance } from './next-step.ts';
// end

// modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
import type { AnswerSource } from './model-answer.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
import {installMemory, commitMemory, type MemoryChange} from './task-memory.ts';
// end
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import {installHandoff} from './plan-handoff.ts';
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
import { installDeletion, deleteItemRows } from './physical-deletion.ts';
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {initializeBackground} from './plan-background.ts';
export class Store {
// end
  db: DatabaseSync;
  // modified by jinlong.feng at 2026-11-24 KF业务预期逐项复核
  recordBusinessPrediction(run:string, host:string, digest:string, report:unknown) {
    this.db.prepare('INSERT INTO business_predictions(run,host,digest,report) VALUES(?,?,?,?)')
      .run(run,host,digest,JSON.stringify(report));
  }
  // end
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
    // modified by jinlong.feng at 2026-11-24 KF业务预期逐项复核
    this.db.exec('CREATE TABLE IF NOT EXISTS business_predictions(id INTEGER PRIMARY KEY,run TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,host TEXT NOT NULL,digest TEXT NOT NULL,report TEXT NOT NULL)');
    // end
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,owner TEXT NOT NULL,title TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0);' +
        'CREATE INDEX IF NOT EXISTS plans_owner ON plans(owner);' +
        'CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,plan TEXT NOT NULL REFERENCES plans(id),title TEXT NOT NULL,native TEXT);' +
        "CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,chat TEXT NOT NULL REFERENCES chats(id),question TEXT NOT NULL,context TEXT NOT NULL,intent TEXT NOT NULL,status TEXT NOT NULL,answer TEXT NOT NULL DEFAULT '',evidence TEXT,dependencies TEXT NOT NULL DEFAULT '[]',created TEXT NOT NULL);" +
        "CREATE UNIQUE INDEX IF NOT EXISTS one_run ON runs(chat) WHERE status='active';" +
        'CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT,run TEXT NOT NULL REFERENCES runs(id),data TEXT NOT NULL);' +
        'CREATE INDEX IF NOT EXISTS run_events ON events(run,seq);' +
        'CREATE TABLE IF NOT EXISTS proposals(id TEXT PRIMARY KEY,plan TEXT NOT NULL REFERENCES plans(id),run TEXT UNIQUE NOT NULL REFERENCES runs(id),body TEXT NOT NULL,base INTEGER NOT NULL,status TEXT NOT NULL,version INTEGER);',
    );
// modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
    this.db.exec(`CREATE TABLE IF NOT EXISTS connection_receipts(chat TEXT NOT NULL REFERENCES chats(id),project TEXT NOT NULL,alias TEXT NOT NULL,context TEXT NOT NULL,dependencies TEXT NOT NULL,result TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS connection_lookup ON connection_receipts(chat,project,alias);
      CREATE TABLE IF NOT EXISTS connection_versions(chat TEXT NOT NULL REFERENCES chats(id),project TEXT NOT NULL,alias TEXT NOT NULL,signature TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(chat,project,alias));`);
// end
    this.db.exec(`CREATE TABLE IF NOT EXISTS calc_captures(id TEXT PRIMARY KEY,chat TEXT NOT NULL REFERENCES chats(id),kind TEXT NOT NULL,project TEXT NOT NULL,script TEXT NOT NULL,context TEXT NOT NULL,dependencies TEXT NOT NULL,result TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS calc_captures_chat ON calc_captures(chat);`);
// end
// modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
// modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
    this.db.exec(`CREATE TABLE IF NOT EXISTS scene_captures(id TEXT PRIMARY KEY,chat TEXT NOT NULL REFERENCES chats(id),context TEXT NOT NULL,dependencies TEXT NOT NULL,result TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS scene_captures_chat ON scene_captures(chat);`);
// end
    this.db.exec(`CREATE TABLE IF NOT EXISTS report_captures(id TEXT PRIMARY KEY, chat TEXT NOT NULL REFERENCES chats(id), context TEXT NOT NULL, dependencies TEXT NOT NULL, result TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS report_captures_chat ON report_captures(chat);`);
// end
    // modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS alarm_captures(chat TEXT PRIMARY KEY REFERENCES chats(id), id TEXT NOT NULL, context TEXT NOT NULL, dependencies TEXT NOT NULL, batch TEXT NOT NULL)',
    );
    // end
// modified by jinlong.feng at 2026-11-22 KF报警规则回读
    this.db.exec(`CREATE TABLE IF NOT EXISTS alarm_rule_captures(chat TEXT NOT NULL REFERENCES chats(id),id TEXT PRIMARY KEY,context TEXT NOT NULL,dependencies TEXT NOT NULL,batch TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS alarm_rule_chat ON alarm_rule_captures(chat);
      CREATE TRIGGER IF NOT EXISTS archive_rule_capture AFTER INSERT ON alarm_captures
      WHEN json_type(NEW.batch,'$.ruleSnapshot')='object' BEGIN
        INSERT INTO alarm_rule_captures(chat,id,context,dependencies,batch) VALUES(NEW.chat,NEW.id,NEW.context,NEW.dependencies,NEW.batch);
        DELETE FROM alarm_rule_captures WHERE chat=NEW.chat AND rowid NOT IN (SELECT rowid FROM alarm_rule_captures WHERE chat=NEW.chat ORDER BY rowid DESC LIMIT 4);
      END`);
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS removed_plans(id TEXT PRIMARY KEY REFERENCES plans(id));
      CREATE TABLE IF NOT EXISTS removed_chats(id TEXT PRIMARY KEY REFERENCES chats(id));
      CREATE VIEW IF NOT EXISTS visible_plans AS SELECT p.rowid AS sequence,p.* FROM plans p
        WHERE NOT EXISTS (SELECT 1 FROM removed_plans d WHERE d.id=p.id);
      CREATE VIEW IF NOT EXISTS visible_chats AS SELECT c.rowid AS sequence,c.* FROM chats c
        JOIN visible_plans p ON p.id=c.plan WHERE NOT EXISTS (SELECT 1 FROM removed_chats d WHERE d.id=c.id);
      CREATE TABLE IF NOT EXISTS automatic_chat_titles(chat TEXT PRIMARY KEY REFERENCES chats(id), run TEXT REFERENCES runs(id));
      CREATE TRIGGER IF NOT EXISTS first_chat_question AFTER INSERT ON runs WHEN NEW.intent='ask' BEGIN
        UPDATE automatic_chat_titles SET run=NEW.id WHERE chat=NEW.chat AND run IS NULL;
      END;
    `);
// end
    if (
      !this.db
        .prepare('PRAGMA table_info(runs)')
        .all()
        .some((column) => column.name === 'plan_base')
    ) {
      this.db.exec('ALTER TABLE runs ADD COLUMN plan_base INTEGER');
    }
    // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
    if (
      !this.db
        .prepare('PRAGMA table_info(runs)')
        .all()
        .some((column) => column.name === 'guidance')
    ) {
      this.db.exec('ALTER TABLE runs ADD COLUMN guidance TEXT');
    }
    // end
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
    if (
      !this.db
        .prepare('PRAGMA table_info(runs)')
        .all()
        .some((column) => column.name === 'answer_source')
    ) {
      this.db.exec('ALTER TABLE runs ADD COLUMN answer_source TEXT');
    }
    // end
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    if (!this.db.prepare('PRAGMA table_info(runs)').all().some(column=>column.name === 'model_selection'))
      this.db.exec('ALTER TABLE runs ADD COLUMN model_selection TEXT');
    // end
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    if (!this.db.prepare('PRAGMA table_info(runs)').all().some(column=>column.name === 'engineering_read'))
      this.db.exec('ALTER TABLE runs ADD COLUMN engineering_read TEXT');
    // end
    if (
      !this.db
        .prepare('PRAGMA table_info(chats)')
        .all()
        .some((column) => column.name === 'native_home')
    ) {
      this.db.exec('ALTER TABLE chats ADD COLUMN native_home TEXT');
    }
    // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ref_objects(
        plan TEXT NOT NULL REFERENCES plans(id), locator TEXT NOT NULL, observed TEXT NOT NULL,
        evidence TEXT NOT NULL, digest TEXT, PRIMARY KEY(plan,locator)
      );
      CREATE TABLE IF NOT EXISTS ref_edges(
        plan TEXT NOT NULL, locator TEXT NOT NULL, endpoint TEXT NOT NULL, direction TEXT NOT NULL,
        PRIMARY KEY(plan,locator,endpoint,direction),
        FOREIGN KEY(plan,locator) REFERENCES ref_objects(plan,locator) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS ref_reverse ON ref_edges(plan,endpoint);
    `);
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
    installHandoff(this.db);
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
    this.db.exec('CREATE TABLE IF NOT EXISTS plan_goals(plan TEXT PRIMARY KEY REFERENCES plans(id),version INTEGER NOT NULL,body TEXT NOT NULL)');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS plan_tasks(
        plan TEXT NOT NULL REFERENCES plans(id), id TEXT NOT NULL, version INTEGER NOT NULL,
        body TEXT NOT NULL, PRIMARY KEY(plan,id));
      CREATE TABLE IF NOT EXISTS chat_task_focus(
        chat TEXT PRIMARY KEY REFERENCES chats(id), plan TEXT NOT NULL, task TEXT NOT NULL,
        FOREIGN KEY(plan,task) REFERENCES plan_tasks(plan,id));
      CREATE TABLE IF NOT EXISTS plan_descriptions(
        plan TEXT PRIMARY KEY REFERENCES plans(id), version INTEGER NOT NULL, body TEXT NOT NULL);
    `);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    this.db.exec(`CREATE TABLE IF NOT EXISTS plan_task_focus(
      plan TEXT PRIMARY KEY REFERENCES plans(id), task TEXT NOT NULL,
      FOREIGN KEY(plan,task) REFERENCES plan_tasks(plan,id))`);
    // Existing chat focus and historical task rows stay readable.
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    initializeBackground(this.db);
// end
    this.transaction(()=>this.db.exec(`
      CREATE TEMP TABLE legacy_task_import AS SELECT g.* FROM plan_goals g
        WHERE NOT EXISTS (SELECT 1 FROM plan_tasks t WHERE t.plan=g.plan AND t.id=g.plan);
      INSERT INTO plan_tasks(plan,id,version,body) SELECT plan,plan,version,body FROM legacy_task_import;
      INSERT OR IGNORE INTO chat_task_focus(chat,plan,task)
        SELECT origin,plan,plan FROM (
          SELECT g.plan, (SELECT r.chat FROM runs r JOIN chats c ON c.id=r.chat
            WHERE c.plan=g.plan AND r.status='done' AND instr(r.question,json_extract(g.body,'$.title'))>0
            AND json_extract(r.answer_source,'$.tools[0]')='plan_solution' ORDER BY r.rowid DESC LIMIT 1) AS origin
          FROM legacy_task_import g) WHERE origin IS NOT NULL;
      DROP TABLE legacy_task_import;
    `));
// end

// end
// end
    installMemory(this.db);
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
    // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
    this.db.exec(`CREATE TABLE IF NOT EXISTS review_states(
      run TEXT PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
      state TEXT NOT NULL CHECK(state IN ('deferred','resolved'))
    )`);
    // end
    installDeletion(this.db);
// end
    if (!this.db.prepare('PRAGMA table_info(runs)').all().some(row => row.name === 'memory_applied'))
      this.db.exec('ALTER TABLE runs ADD COLUMN memory_applied INTEGER NOT NULL DEFAULT 0');

// end
    this.transaction(() => {
      for (const row of this.db.prepare("SELECT id FROM runs WHERE status='active'").all()) {
        // end
        this.db
          .prepare("UPDATE runs SET status='interrupted',answer=? WHERE id=?")
          .run('助手服务已重启，可重新提问。', row.id);
        this.event(String(row.id), { type: 'end', status: 'interrupted' });
      }
    });
  }
  transaction<T>(operation: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = operation();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  workspace(owner: string) {
    return this.db
      .prepare('SELECT id,title,revision FROM visible_plans WHERE owner=? ORDER BY sequence DESC')
      .all(owner)
      .map((plan) => ({
        ...plan,
        chats: this.db.prepare('SELECT id,title FROM visible_chats WHERE plan=? ORDER BY sequence DESC').all(plan.id),
      }));
  }
  plan(owner: string, id: string) {
    const row = this.db.prepare('SELECT * FROM visible_plans WHERE id=? AND owner=?').get(id, owner);
    if (!row) throw missing();
    return row;
  }
  chat(owner: string, id: string) {
    const row = this.db
      .prepare('SELECT c.*,p.revision FROM visible_chats c JOIN plans p ON c.plan=p.id WHERE c.id=? AND p.owner=?')
      .get(id, owner);
    if (!row) throw missing();
    return row;
  }
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  createPlan(owner: string, title: string, personalConversation = false) {
    return this.transaction(() => {
      if (personalConversation) {
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
        const existing = this.db.prepare('SELECT c.plan AS id,c.id AS chatId FROM personal_conversations i JOIN visible_chats c ON c.id=i.chat JOIN plans p ON p.id=c.plan WHERE i.owner=? AND p.owner=?').get(owner,owner);
        if (existing) return {id:String(existing.id), chatId:String(existing.chatId)};
        // If the initial chat was deleted, reuse its personal plan while that plan still exists.
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
        const previous = this.db.prepare('SELECT p.id FROM personal_plans i JOIN visible_plans p ON p.id=i.plan WHERE i.owner=? AND p.owner=?').get(owner,owner);
        if (previous) {
          const chatId = this.createChat(owner, String(previous.id));
          this.db.prepare('INSERT INTO personal_conversations(owner,chat) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET chat=excluded.chat').run(owner,chatId);
// end
          return {id:String(previous.id), chatId};
        }
      }
      const id = randomUUID();
      this.db.prepare('INSERT INTO plans(id,owner,title) VALUES(?,?,?)').run(id, owner, title);
      const chatId = this.createChat(owner, id);
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
      if (personalConversation) {
        this.db.prepare('INSERT INTO personal_plans(owner,plan) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET plan=excluded.plan').run(owner,id);
        this.db.prepare('INSERT INTO personal_conversations(owner,chat) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET chat=excluded.chat').run(owner,chatId);
      }
// end
// end
      return {id,chatId};
    });
  }
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  createChat(owner: string, plan: string, title?: string) {
    this.plan(owner, plan);
    const id = randomUUID();
    this.db.prepare('INSERT INTO chats(id,plan,title) VALUES(?,?,?)').run(id, plan, title ?? '新对话');
    if (title === undefined) this.db.prepare('INSERT INTO automatic_chat_titles(chat) VALUES(?)').run(id);
    return id;
  }
  titleSources(owner: string) {
    return this.db.prepare(`SELECT a.chat,r.question,r.context,r.dependencies FROM automatic_chat_titles a
      JOIN visible_chats c ON c.id=a.chat JOIN plans p ON p.id=c.plan JOIN runs r ON r.id=a.run WHERE p.owner=?`).all(owner);
  }
  manageItem(owner: string, kind: 'plans' | 'chats', id: string, title?: string) {
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
    return this.transaction(() => {
      if (kind === 'plans') this.plan(owner, id);
      else this.chat(owner, id);
      if (title !== undefined) {
        if (kind === 'plans') this.db.prepare('UPDATE plans SET title=? WHERE id=?').run(title, id);
        else {
          this.db.prepare('DELETE FROM automatic_chat_titles WHERE chat=?').run(id);
          this.db.prepare('UPDATE chats SET title=? WHERE id=?').run(title, id);
        }
        return [] as string[];
      }
      const scope = kind === 'plans' ? 'c.plan=?' : 'c.id=?';
      const active = this.db.prepare(`SELECT 1 FROM runs r JOIN chats c ON c.id=r.chat
        WHERE ${scope} AND r.status='active' LIMIT 1`).get(id);
      if (active) throw new HttpError(409, '有对话正在回复，请等待回复结束或停止回复后再删除。');
      return deleteItemRows(this.db, kind, id);
    });
// end
  }
// end
  histories(chat: string) {
    return this.db.prepare('SELECT * FROM runs WHERE chat=? ORDER BY rowid').all(chat);
  }
  // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
  indexEvidence(plan: string, context: Context, evidence: Evidence) {
    // modified by jinlong.feng at 2026-11-23 KF方案级业务总览
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
    if (evidence.solutionScript) return;
// end
    if (evidence.scope === "solution") return;
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    if (evidence.scope === 'calculation-dictionary') return;
    // end
    // end
    // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
    // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
    // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
    // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
// modified by jinlong.feng at 2026-11-22 KF报警规则回读
    if (evidence.alarmRule) return;
// end
    if (evidence.controlBinding) return;
    // end
    if (evidence.collectionSetup) return;
    // end
    if (evidence.variableInventory || evidence.pointLookup) return;
    // end
    // end
    if (!['page', 'request', 'period'].includes(context.kind)) return;
    const locator = JSON.stringify({
      kind: context.kind,
      projectId: context.projectId,
      object: context.object,
      ...(context.control ? { control: context.control } : {}),
      // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
      ...(context.buttonName && {buttonName:context.buttonName}),
      // end
    });
    const updated = this.db
      .prepare(
        `INSERT INTO ref_objects(plan,locator,observed,evidence,digest) VALUES(?,?,?,?,?)
      ON CONFLICT(plan,locator) DO UPDATE SET observed=excluded.observed,evidence=excluded.evidence,digest=excluded.digest
      WHERE ref_objects.observed <= excluded.observed`,
      )
      .run(plan, locator, evidence.at, evidence.id, evidence.digest ?? null);
    if (!updated.changes) return;
    this.db.prepare('DELETE FROM ref_edges WHERE plan=? AND locator=?').run(plan, locator);
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO ref_edges(plan,locator,endpoint,direction) VALUES(?,?,?,?)',
    );
    for (const b of evidence.bindings ?? [])
      insert.run(plan, locator, JSON.stringify([b.source, b.name]), b.direction);
  }
  referenceScope(owner: string, chat: string, bindings: NonNullable<Evidence['bindings']>) {
    const plan = this.chat(owner, chat).plan;
    const endpoints = JSON.stringify(bindings.map((b) => JSON.stringify([b.source, b.name])));
    const indexed = this.db
      .prepare(
        `SELECT o.locator FROM ref_objects o WHERE o.plan=? ORDER BY
      EXISTS(SELECT 1 FROM ref_edges e WHERE e.plan=o.plan AND e.locator=o.locator AND e.endpoint IN (SELECT value FROM json_each(?))) DESC,
      o.observed DESC`,
      )
      .all(plan, endpoints);
    // M1 history contains locators but predates the index. It is also reread under the current KF login.
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
    const history = this.db
      .prepare(
        `SELECT DISTINCT r.context FROM runs r JOIN visible_chats c ON c.id=r.chat
      WHERE c.plan=? AND r.status='done' ORDER BY r.rowid DESC`,
      )
      .all(plan);
// end
    return [...indexed.map((row) => String(row.locator)), ...history.map((row) => String(row.context))].map(
      (value) => JSON.parse(value),
    );
  }
  items(plan: string) {
    // end
    return this.db
      .prepare(
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
        'SELECT * FROM assistant_plan_items WHERE plan=? ORDER BY sequence',
// end
// end
      )
      .all(plan);
  }
  run(owner: string, id: string) {
    const row = this.db
      .prepare(
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
        'SELECT r.*,c.plan FROM runs r JOIN visible_chats c ON c.id=r.chat JOIN plans p ON p.id=c.plan WHERE r.id=? AND p.owner=?',
// end
      )
      .get(id, owner);
    if (!row) throw missing();
    return row;
  }
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  start(owner: string, chat: string, id: string, question: string, context: Context, intent: string, selection?:{id:string;version?:string;effort?:string}) {
    const modelSelection = selection ? JSON.stringify(selection) : null;
  // end
    const record = this.chat(owner, chat);
    const prior = this.db.prepare('SELECT * FROM runs WHERE id=?').get(id);
    if (prior) {
      if (
        prior.chat !== chat ||
        prior.question !== question ||
        prior.context !== JSON.stringify(context) ||
        // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        prior.intent !== intent || prior.model_selection !== modelSelection
        // end
      )
        throw new HttpError(409, '该请求编号已被使用');
      return false;
    }
    if (this.db.prepare("SELECT 1 FROM runs WHERE chat=? AND status='active'").get(chat))
      throw new HttpError(409, '此对话正在回复');
    this.db
      .prepare(
        // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        "INSERT INTO runs(id,chat,question,context,intent,status,created,plan_base,model_selection) VALUES(?,?,?,?,?,'active',?,?,?)",
        // end
      )
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      .run(id, chat, question, JSON.stringify(context), intent, new Date().toISOString(), record.revision, modelSelection);
      // end
    return true;
  }
  event(id: string, event: Record<string, unknown>) {
    this.db.prepare('INSERT INTO events(run,data) VALUES(?,?)').run(id, JSON.stringify(event));
  }
  updates(id: string, after: number) {
    return this.db
      .prepare('SELECT seq,data FROM events WHERE run=? AND seq>? ORDER BY seq LIMIT 100')
      .all(id, after);
  }
  // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
  remember(run: string, changes: MemoryChange[]) {
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    try {
      this.transaction(() => {
        const update = this.db.prepare("UPDATE runs SET memory_applied=1 WHERE id=? AND status='active' AND memory_applied=0").run(run);
        if (update.changes) commitMemory(this.db, run, changes);
      });
      return true;
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'ERR_SQLITE_ERROR') throw error;
      return false;
    }
// end
  }
// end
  // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
  saveEngineeringRead(id:string, work:import('./engineering-view.ts').Workset, dependencies:unknown[]) {
    const saved = this.db.prepare("UPDATE runs SET engineering_read=?,dependencies=? WHERE id=? AND status='active'")
      .run(JSON.stringify(work),JSON.stringify(dependencies),id);
    if (!saved.changes) throw new HttpError(409,'当前查询已结束。');
  }
  // end
  finish(
    id: string,
    status: string,
    answer: string,
    evidence: Evidence | null,
    proposal?: string,
    guidance?: Guidance,
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
    source?: AnswerSource,
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    commitPlanChange?: () => void,
    prepareFinalAnswer?: () => string,
// end
// end

    // end
  ) {
    this.transaction(() => {
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      if (prepareFinalAnswer) {
        if (!this.db.prepare("SELECT 1 FROM runs WHERE id=? AND status='active'").get(id)) return;
        answer=prepareFinalAnswer();
      }
// end
      const updated = this.db
        .prepare(
          "UPDATE runs SET status=?,answer=?,evidence=?,guidance=?,answer_source=? WHERE id=? AND status='active'",
        )
        .run(
          status,
          answer,
          evidence ? JSON.stringify(evidence) : null,
          guidance ? JSON.stringify(guidance) : null,
          // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
          JSON.stringify(source ?? { kind: status === 'done' ? 'local' : 'system' }),
          // end
          id,
        );
      // end
      // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
      if (!updated.changes) return;
      // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
      if ((status === 'done' || status === 'partial') && source?.workset)
// end

        this.db.prepare('UPDATE runs SET engineering_read=NULL WHERE id=?').run(id);
      // end
      if (status === 'done') commitPlanChange?.();
// end

      if (status === 'done' && evidence) {
        const row = this.db
          .prepare('SELECT c.plan,r.context FROM runs r JOIN chats c ON c.id=r.chat WHERE r.id=?')
          .get(id);
        if (row) this.indexEvidence(String(row.plan), JSON.parse(String(row.context)), evidence);
      }
      // end
      if (proposal && status === 'done')
        this.db
          .prepare(
            "INSERT INTO proposals(id,plan,run,body,base,status) SELECT ?,p.id,?,?,COALESCE(r.plan_base,p.revision),'pending' FROM plans p JOIN chats c ON c.plan=p.id JOIN runs r ON r.chat=c.id WHERE r.id=?",
          )
          .run(randomUUID(), id, proposal, id);
      // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
      this.event(id, { type: 'end', status, completedAt: Date.now() });
      // end
    });
  }
  proposal(owner: string, id: string) {
    const row = this.db
      .prepare(
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
        'SELECT i.* FROM assistant_plan_items i JOIN visible_plans p ON p.id=i.plan WHERE i.id=? AND p.owner=?',
// end
// end
      )
      .get(id, owner);
    if (!row) throw missing();
    return row;
  }
  decide(owner: string, id: string, decision: 'confirmed' | 'rejected') {
    return this.transaction(() => {
      const draft = this.proposal(owner, id),
        plan = this.plan(owner, String(draft.plan));
      if (draft.status === decision) return { status: decision, revision: draft.version };
      if (draft.status !== 'pending') throw new HttpError(409, '该差异已有决定');
      if (decision === 'confirmed' && draft.base !== plan.revision)
        throw new HttpError(409, '方案已更新，请重新生成提议');
      const revision = Number(plan.revision) + (decision === 'confirmed' ? 1 : 0);
      this.db.prepare('UPDATE plans SET revision=? WHERE id=?').run(revision, plan.id);
      this.db.prepare('UPDATE proposals SET status=?,version=? WHERE id=?').run(decision, revision, id);
      return { status: decision, revision };
    });
  }
}
// end
