// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
import { readableReview, saveReviewState } from './review-state.ts';
// end
import type { Store } from './store.ts';
import { HttpError, identifier, type Context, type Evidence } from './shared.ts';
import {
  entryProject,
  inspectCatalog,
  labels,
  locator,
  optionalRead,
  project,
  readRoster,
  recommend,
  roles,
  type Member,
  type Reader,
  type Role,
} from './handoff-catalog.ts';
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
import { observationScope, progress, type Focus, type Step } from './handoff-progress.ts';
// end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import { currentAlarmCycle, existingReceipts } from './handoff-receipts.ts';
// end
import { focusedPlanTask, goalView, type Goal } from './plan-goal.ts';
// end
import { scriptProgress } from './handoff-scripts.ts';
import { stamp } from './connection-receipts.ts';

export function installHandoff(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS plan_handoffs(
    plan TEXT PRIMARY KEY REFERENCES plans(id),version INTEGER NOT NULL,members TEXT NOT NULL,extras TEXT NOT NULL,focus TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS handoff_observations(
    id INTEGER PRIMARY KEY,plan TEXT NOT NULL REFERENCES plans(id),step TEXT NOT NULL,signature TEXT NOT NULL,
    at TEXT NOT NULL,context TEXT NOT NULL,dependencies TEXT NOT NULL,receipt TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS handoff_observation_step ON handoff_observations(plan,step,id);`);
}
function readState(store: Store, owner: string, plan: string) {
  store.plan(owner, plan);
  const row = store.db.prepare('SELECT * FROM plan_handoffs WHERE plan=?').get(plan);
  return {
    version: Number(row?.version ?? 0),
    members: JSON.parse(String(row?.members ?? '[]')) as Member[],
    extras: JSON.parse(String(row?.extras ?? '[]')) as Member[],
    focus: JSON.parse(String(row?.focus ?? '{}')) as Focus,
  };
}
class HandoffChanged extends HttpError {
  constructor() {
    super(409, '方案或核对结果已更新，请重新读取后再确认。');
  }
}
const conflict = () => new HandoffChanged();
type Permit = (row: any) => Promise<boolean>;
type Input = {
  context: Context;
  action: string;
  version?: number;
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  members?: Partial<Record<Role, string | string[]>>;
  inspectProject?: { kind: Role; projectId: string };
  // end
  roster?: string;
  point?: string;
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  output?: string;
  outputDefinition?: string;
// end
  appId?: string;
  // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
  reviewRunId?: string;
  // end
  chatId?: string;
  ack?: string;
  signature?: string;
};
export async function handoff(
  reader: Reader,
  store: Store,
  owner: string,
  token: string,
  plan: string,
  input: Input,
  permitted: Permit,
  // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  requestedTask?: Goal,
  // end
) {
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const inspect = () => inspectHandoff(reader, store, owner, token, plan, input, permitted, requestedTask);
// end
  try {
    return await inspect();
  } catch (e) {
    if (input.action === 'status' && e instanceof HandoffChanged) return inspect();
    throw e;
  }
}
async function inspectHandoff(
  reader: Reader,
  store: Store,
  owner: string,
  token: string,
  plan: string,
  input: Input,
  permitted: Permit,
  // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  requestedTask?: Goal,
  // end
) {
  const { action, context: entry } = input;
  const state = readState(store, owner, plan);
  const seed = entryProject(entry);
  if (!seed) throw new HttpError(400, '请先选择要接手的工程');
  await reader.require(token, entry);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const task=requestedTask ?? (await focusedPlanTask(store,reader,owner,token,plan,input.chatId))?.goal;
  const alarmOnly=!!task?.query.goals.length && task.query.goals.every(g=>g==='alarm' || g==='alarmWindow');
  const calcOnly=task?.query.goals.length===1 && task.query.goals[0]==='calculate';
  const all = [...state.members, ...state.extras];
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const requiresSmart = task?.query.frontend === 'smart-client' &&
    task.query.goals.some(goal => ['screen','alarmWindow','report','scene'].includes(goal));
  const includesSmart = seed.kind === 'smart-client' || all.some(m => m.kind === 'smart-client') ||
    Boolean(requiresSmart) || Object.hasOwn(input.members ?? {}, 'smart-client');
  const needed = (kind: Role) => kind === 'smart-client' ? includesSmart :
    !(alarmOnly && kind === 'calculation' || calcOnly && kind === 'alarm');
  // end
// end
  const inside = all.some((m) => locator(m) === locator(seed));
  if (action === 'status' && (!state.version || !inside))
    return { version: state.version, membership: state.version ? 'outside' : 'new' };
  if (action === 'bridge' && store.chat(owner, identifier(input.chatId)).plan !== plan)
    throw new HttpError(403, '对话不属于当前个人方案');
  // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
  if (input.reviewRunId !== undefined &&
      (action !== 'focus' || input.inspectProject || (!input.point && !input.appId)))
    throw new HttpError(400, '请选择要确认的核对目标。');
  const reviewTurn = input.reviewRunId === undefined ? undefined :
    await readableReview(store, owner, input.chatId, input.reviewRunId, permitted, entry, plan);
  // end
  const writes = ['confirm', 'include', 'focus', 'ack', 'bridge'].includes(action);
  if (writes && input.version !== state.version) throw conflict();
  if (['focus', 'ack', 'bridge'].includes(action) && !inside)
    throw new HttpError(409, '请先确认当前工程的方案归属');
  const discover = ['discover', 'confirm', 'include'].includes(action);
  const roster = readRoster(input.roster);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const previousMembers = [...state.members];
  const previousOutput = state.focus.output;
// end
  const before = Number(
    store.db.prepare('SELECT max(id) AS id FROM handoff_observations WHERE plan=?').get(plan)?.id ?? 0,
  );
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const c = await inspectCatalog(reader, token, entry, all, discover, roster, !!task, includesSmart);
  // end
// end
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  const review = recommend(c, roster, all);
  // end
  if (action === 'discover' && state.version && !roster.length) {
    for (const row of review.choices) {
      const old = state.members.find((m) => m.kind === row.kind);
      row.selected = old && c.nodes.has(locator(old)) ? old.projectId : '';
      if (!inside && seed.kind === row.kind) row.selected = seed.projectId;
      if (old) row.ambiguous = false;
    }
  }
  if (action === 'discover')
    return {
      // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
      ...review,
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      choices: review.choices.filter(row => needed(row.kind) || row.kind === seed.kind ||
        row.kind === 'smart-client' && row.options.some(option => option.listed)).map((row) => {
      // end
// end
        const saved = row.options.filter((m) => all.some((old) => locator(old) === locator(m)));
        const selectedIds = new Set(saved.map((m) => m.projectId));
        for (const m of row.options) {
          if (m.listed || locator(m) === locator(seed) || (!state.version && m.savedReference))
            selectedIds.add(m.projectId);
        }
        if (!state.version && !selectedIds.size && row.selected) selectedIds.add(row.selected);
        return { ...row, selectedIds: [...selectedIds] };
      }),
      version: state.version,
      membership: inside ? 'inside' : state.version ? 'outside' : 'new',
      locked: [...new Set(all.filter((m) => !c.nodes.has(locator(m))).map((m) => m.kind))],
      // end
    };
  if (action === 'confirm') {
    // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
    const selected: Member[] = [];
    const additional: Member[] = [];
    for (const kind of roles) {
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      if (!needed(kind) && kind!==seed.kind && !Object.hasOwn(input.members??{},kind)) {
        selected.push(...state.members.filter(m=>m.kind===kind));
        additional.push(...state.extras.filter(m=>m.kind===kind));
        continue;
      }
      const inputIds = input.members?.[kind];
// end
      if (typeof inputIds !== 'string' && !Array.isArray(inputIds))
        throw new HttpError(400, '请提交四类工程清单，未选择的类型可留空');
      const ids = Array.isArray(inputIds) ? inputIds : inputIds ? [inputIds] : [];
      const chosen = new Map<string, Member>();
      for (const id of ids) {
        const member = c.nodes.get(locator({ kind, projectId: identifier(id) }));
        if (!member) throw new HttpError(403, '候选已不可读或目录已变化');
        chosen.set(member.projectId, member);
      }
      const old = state.members.find((m) => m.kind === kind);
      const firstChecked = chosen.values().next().value;
      for (const member of all.filter((m) => m.kind === kind)) {
        if (!c.nodes.has(locator(member)) || (!Array.isArray(inputIds) && state.extras.includes(member)))
          chosen.set(member.projectId, member);
      }
      const active = Array.isArray(inputIds) && old && chosen.has(old.projectId)
        ? chosen.get(old.projectId) : firstChecked ?? chosen.values().next().value;
      if (active) {
        selected.push(active);
        chosen.delete(active.projectId);
        additional.push(...chosen.values());
      }
    }
    if (![...selected, ...additional].some((m) => locator(m) === locator(seed)))
      throw new HttpError(409, '工程清单需要包含当前打开的工程');
    state.members = selected;
    state.extras = additional;
    // end
  } else if (action === 'include' && !inside) {
    const m = c.nodes.get(locator(seed))!;
    if (!state.members.some((p) => p.kind === m.kind)) state.members.push(m);
    else state.extras.push(m);
  } else if (!['status', 'focus', 'ack', 'bridge'].includes(action)) throw new HttpError(400, '未知接手操作');
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  if (action === 'focus' && input.inspectProject) {
    const target = state.extras.find((m) => locator(m) === locator(input.inspectProject!));
    if (!target || !c.nodes.has(locator(target))) throw conflict();
    const previous = state.members.find((m) => m.kind === target.kind);
    state.members = [...state.members.filter((m) => m.kind !== target.kind), target];
    state.extras = state.extras.filter((m) => locator(m) !== locator(target));
    if (previous) state.extras.push(previous);
  }
  const changedRole = (kind: Role) =>
    previousMembers.find((m) => m.kind === kind)?.projectId !== state.members.find((m) => m.kind === kind)?.projectId;
  if (changedRole('collection')) {
    delete state.focus.point;
    delete state.focus.output;
  }
  if (state.focus.app && changedRole(state.focus.app.kind)) delete state.focus.app;
  // end
  const visible = state.members.filter((m) => c.nodes.has(locator(m)));
  const extras = state.extras.filter((m) => c.nodes.has(locator(m)));
  const snapshots = await Promise.all(
    visible.map(async (m) => {
      const available = await optionalRead(() => reader.runtimeAccess(token, project(m.kind, m.projectId)));
      return (available ?? []).map((a) => ({ ...a, kind: m.kind, projectId: m.projectId }));
    }),
  );
  const apps = snapshots.flat();
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  if (action === 'focus' && !input.inspectProject) {
  // end
    const p = progress(c, state.members, state.focus);
    for (const [field, access] of [
      ['point', 'read'],
      ['output', 'write'],
    ] as const) {
      if (typeof input[field] !== 'string' || input[field]!.length > 160)
        throw new HttpError(400, '点名无效');
      if (input[field] && p.points.filter((row) => row.name === input[field]).length !== 1) throw conflict();
      if (input[field] && !p.points.find((row) => row.name === input[field])?.[access]) throw conflict();
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      if (field==='output' && input.output && input.outputDefinition!==undefined &&
          p.points.find(row=>row.name===input.output)?.definition!==input.outputDefinition) throw conflict();
      state.focus[field] = input[field] || undefined;
// end
    }
    const app = apps.find((a) => a.appId === input.appId);
    if (input.appId && !app) throw new HttpError(403, '当前实例不可用');
    state.focus.app = app && {
      kind: app.kind,
      projectId: app.projectId,
      appId: app.appId,
      nodeId: app.nodeId,
    };
  }
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const taskFocus={...state.focus,point:task?.point || state.focus.point};
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const result = progress(c, state.members, taskFocus, alarmOnly);
// end
// end
  if (action === 'confirm' && !state.focus.point) {
    const selected =
      seed.kind === 'alarm' && entry.object
        ? result.alarmLinks.flatMap((l) => l.mapped).find((p) => p.id === entry.object)?.tag
        : undefined;
    state.focus.point = selected || result.point || undefined;
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    if (selected) Object.assign(result, progress(c, state.members, {...state.focus,point:task?.point || selected},alarmOnly));
// end
  }
  const app = apps.find(
    (a) =>
      a.appId === state.focus.app?.appId &&
      a.projectId === state.focus.app?.projectId &&
      a.nodeId === state.focus.app?.nodeId,
  );
  const historyRows = store.db
    .prepare('SELECT * FROM handoff_observations WHERE plan=? ORDER BY id DESC')
    .all(plan);
  const history = [];
  const latest = new Map<string, (typeof historyRows)[number]>();
  for (const row of historyRows) {
    // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
    const step = result.steps.find((s) => s.key === row.step);
    if (step && !latest.has(step.key)) {
      const saved = JSON.parse(String(row.receipt));
      const scope = saved.scopeId ?? observationScope(step.roles, [
        JSON.parse(String(row.context)), ...JSON.parse(String(row.dependencies)),
      ]);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      const legacyPoint=scope!==step.scopeId && scope===observationScope(step.roles,state.members) &&
        (row.signature===step.signature || (result.point && (
          step.key==='point' && String(saved.detail).includes(' / '+result.point+' / 地址 ') ||
          step.key==='alarmPoint' && String(saved.detail).includes(' / '+result.point+'（词条 '))));
      if (scope === step.scopeId || legacyPoint) latest.set(step.key, row);
// end
    }
    // end
    if (history.length < 48 && (await permitted(row)))
      history.push({ id: row.id, at: row.at, ...JSON.parse(String(row.receipt)) });
  }
  const observations: { step: Step; review: boolean; epoch: number }[] = [];
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const bridgeSteps=new Set(['upstream','calculation','point','writeback']);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const applicable=result.steps.filter(s=>!(alarmOnly && ['calculation','writeback'].includes(s.key) ||
    calcOnly && ['alarm','alarmPoint'].includes(s.key)));
  const steps = applicable.map((step) => {
// end
// end
    const prior = latest.get(step.key);
    const changed = prior && prior.signature !== step.signature;
    const seen = prior && JSON.parse(String(prior.receipt));
    let reviewNeeded = !!(changed ? seen.state === '已回读' || seen.review : seen?.review);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    if (step.key==='writeback' && !prior && (action!=='focus' || previousOutput===state.focus.output)) reviewNeeded=true;
    if (action === 'ack' && input.ack === step.key) {
// end
      if (input.signature !== step.signature || step.state !== '已回读') throw conflict();
      reviewNeeded = false;
    }
    const epoch = Number(seen?.epoch ?? 0) + (!prior || changed ? 1 : 0);
    if (!prior || changed || reviewNeeded !== seen.review)
      observations.push({ step, review: reviewNeeded, epoch });
    return { ...step, epoch, status: reviewNeeded ? '待复核' : step.state, review: reviewNeeded };
  });
  const runtimeReceipts = await existingReceipts(store, plan, result, permitted);
  const output = state.focus.output && result.points.find((p) => p.name === state.focus.output && p.write);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const usable =
    !alarmOnly && result.exact &&
// end
    result.calcLinks.length > 0 &&
    (!state.focus.output || !!output) &&
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    !steps.some((s) => bridgeSteps.has(s.key) && s.status !== '已回读');
// end
  const uses = usable
    ? [
        { sourceId: result.source!.projectId, point: result.point, direction: 'read' },
        ...(output ? [{ sourceId: result.source!.projectId, point: output.name, direction: 'write' }] : []),
      ]
    : [];
  const flow = { projects: visible.map((m) => project(m.kind, m.projectId)), uses };
  const bridgeKey = stamp([
    result.calc?.projectId,
    uses,
    steps
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      .filter((s) => bridgeSteps.has(s.key))
// end
      .map((s) => [s.signature, s.epoch]),
  ]);
  const calcStatus = await scriptProgress(reader, store, plan, token, result.calc, app, permitted, bridgeKey);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const next = steps.find((s) => s.status !== '已回读');
// end
  const target =
    state.focus.output && !output && result.io
      ? '到 ' + result.io.name + ' 核对写回点 ' + state.focus.output + ' 的当前名称和写权限，再保存核对目标。'
      : next
        ? next.review && next.state === '已回读'
          ? '核对变更后的 ' + next.detail + '，确认本跳回读。'
          : next.next
        : !output
          ? '到计算工程 ' + result.calc?.name + ' 核对写回点或数据词典变量，打开计算助手确认读写口径。'
          : '到计算工程 ' + result.calc?.name + ' 继续核对读写口径，按目标 App 取得业务回执。';
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const taskMembers=visible.filter(m=>needed(m.kind));
  const taskView=task && await goalView(reader,token,{...task,point:task.point || result.point || undefined},entry,
    {members:taskMembers,catalog:c});
  if (taskView && next) taskView.next=next.review && next.state==='已回读'
    ? '核对变更后的 '+next.detail+'，确认本跳回读。' : next.next;
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const alarmApps=apps.filter(a=>a.kind==='alarm' && a.projectId===result.alarm?.projectId);
  const alarmApp=state.focus.app?.kind==='alarm' ? app : alarmApps.length===1 ? alarmApps[0] : undefined;
  const cycle=alarmOnly && !next && alarmApp && !observations.length && result.rule
    ? await currentAlarmCycle(store,owner,result.rule,alarmApp,steps.map(step=>String(latest.get(step.key)?.at ?? '')),permitted) : undefined;
  if (cycle) {
    runtimeReceipts.push(cycle);
    if (taskView?.guide.savedRule?.accepted) taskView.next='目标报警 App 已取得同一报警的发生和恢复。'+cycle;
  }
  const missingRole=roles.filter(needed).find(kind=>!visible.some(m=>m.kind===kind));
  const layers={membership:!missingRole ? '工程归属已确认' : state.members.some(m=>m.kind===missingRole) ? '工程归属待复核' : '工程归属待确认',
      binding:steps.filter(s=>s.key!=='alarmRule').every(s=>s.status==='已回读') ? '原生绑定已保存并回读' : '原生绑定待配置或复核',
      runtime:cycle ? '目标 App 已验证' : calcOnly ? calcStatus.runtime : '目标 App 待验证'};
  if (taskView) taskView.layers=layers;
  const canBridge = !alarmOnly && usable && seed.kind === 'calculation' && seed.projectId === result.calc?.projectId;
// end
// end
  if (action === 'bridge' && !canBridge)
    // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
    throw new HttpError(409, '请在当前核对的计算工程打开助手，核实实时源、数采工程和唯一可读输入点后继续。');
    // end
  for (const m of [...visible, ...extras]) await reader.require(token, project(m.kind, m.projectId));
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  await reader.require(token, entry);
  for (const dep of taskView?.dependencies ?? []) await reader.require(token,dep);
  if (
// end
    app &&
    !(await permitted({
      context: JSON.stringify(project(app.kind, app.projectId)),
      dependencies: JSON.stringify([
        { ...project(app.kind, app.projectId), runtimeApp: app.appId, runtimeNode: app.nodeId },
      ]),
    }))
  )
    throw conflict();
  store.transaction(() => {
    if (
      readState(store, owner, plan).version !== state.version ||
      before !==
        Number(
          store.db.prepare('SELECT max(id) AS id FROM handoff_observations WHERE plan=?').get(plan)?.id ?? 0,
        )
    )
      throw conflict();
    // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
    if (reviewTurn) {
      if ((input.point && (!result.io || result.point !== input.point)) ||
          (input.appId && app?.appId !== input.appId)) throw conflict();
      saveReviewState(store, reviewTurn, 'resolved');
    }
    // end
    const pinPoint = action === 'status' && !state.focus.point && result.exact;
    if (pinPoint) state.focus.point = result.point;
    if (pinPoint || ['confirm', 'include', 'focus'].includes(action)) {
      state.version++;
      store.db
        .prepare(
          'INSERT INTO plan_handoffs VALUES(?,?,?,?,?) ON CONFLICT(plan) DO UPDATE SET version=excluded.version,members=excluded.members,extras=excluded.extras,focus=excluded.focus',
        )
        .run(
          plan,
          state.version,
          JSON.stringify(state.members),
          JSON.stringify(state.extras),
          JSON.stringify(state.focus),
        );
    }
    if (action === 'confirm' || action === 'include') {
      const after = [...state.members, ...state.extras];
      const changes = [
        ...after.filter((m) => !all.some((old) => locator(old) === locator(m))),
        ...all.filter((old) => !after.some((m) => locator(old) === locator(m))),
      ];
      if (changes.length || stamp(previousMembers.map(locator)) !== stamp(state.members.map(locator))) {
        store.db.prepare('UPDATE plans SET revision=revision+1 WHERE id=? AND owner=?').run(plan, owner);
        for (const m of changes) {
          const added = after.some((p) => locator(p) === locator(m));
          const receipt = {
            key: 'member-' + m.kind,
            title: labels[m.kind] + '工程归属',
            state: added ? '已确认' : '已移出',
            detail: m.name + '（' + m.projectId + '）',
          };
          store.db
            .prepare(
              'INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,?,?,?,?,?,?)',
            )
            .run(
              plan,
              receipt.key,
              stamp(receipt),
              new Date().toISOString(),
              JSON.stringify(project(m.kind, m.projectId)),
              '[]',
              JSON.stringify(receipt),
            );
        }
      }
    }
    const observedAt = new Date().toISOString();
    for (const { step, review, epoch } of observations) {
      const [ctx, ...deps] = step.dependencies;
      const saved = store.db
        .prepare(
          'INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,?,?,?,?,?,?)',
        )
        .run(
          plan,
          step.key,
          step.signature,
          observedAt,
          JSON.stringify(ctx ?? entry),
          JSON.stringify(deps),
          JSON.stringify({
            key: step.key,
            title: step.title,
            state: step.state,
            detail: step.detail,
            review,
            epoch,
            // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
            scopeId: step.scopeId,
            // end
          }),
        );
      history.unshift({
        id: Number(saved.lastInsertRowid),
        at: observedAt,
        key: step.key,
        title: step.title,
        state: step.state,
        detail: step.detail,
      });
    }
  });
  const runId = action === 'bridge' ? randomUUID() : undefined;
  if (runId) {
    const chat = identifier(input.chatId);
    if (store.chat(owner, chat).plan !== plan) throw new HttpError(403, '对话与当前个人方案不一致');
    const answer =
      flow.uses
        .map(
          (u) => (u.direction === 'read' ? '输入' : '写回') + ' · ' + result.source!.name + ' / ' + u.point,
        )
        .join('\n') + '\n在本段对话说明计算需求。数据词典、六类 JS 和目标 App 回执沿用计算助手。';
    const evidence: Evidence = {
      scope: 'solution',
      handoffKey: bridgeKey,
      id: runId,
      at: new Date().toISOString(),
      layer: 'saved',
      title: '方案计算交接',
      facts: [{ label: '已回读的引用', value: answer }],
      references: [],
      gaps: [],
    };
    store.start(owner, chat, runId, '将方案已核对的读写目标交给计算助手', entry, 'lookup');
    store.db
      .prepare('UPDATE runs SET dependencies=? WHERE id=?')
      .run(JSON.stringify(flow.projects.filter((m) => m.kind !== 'alarm')), runId);
    store.finish(runId, 'done', answer, evidence);
  }
  return {
    version: state.version,
    membership: 'inside',
    members: visible,
    extras,
    // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
    locked: [...new Set([...state.members, ...state.extras].filter((m) => !c.nodes.has(locator(m))).map((m) => m.kind))],
    // end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    steps,
    history,
    taskView,
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    taskRoles:roles.filter(needed),
    layers,
// end
    next: taskView?.next ?? target,
// end
    point: result.io ? result.point : '',
    output: result.io ? state.focus.output : undefined,
    points: result.points,
    apps,
    app,
    appPending: !!state.focus.app && !app,
    calcStatus,
    runtimeReceipts,
    subscription: '待实测',
    flow,
    bridgeKey,
    runId,
    canBridge,
  };
}
// end
