// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import type { Store } from './store.ts';
import { HttpError, type Context } from './shared.ts';
import type { Center } from './center.ts';
import { randomUUID } from 'node:crypto';
import { stamp } from './connection-receipts.ts';
import type { progress } from './handoff-progress.ts';
import { alarmLines } from './alarm-samples.ts';

// Attach the browser monitor's existing receipt to the personal plan after its normal second route check.
const monitoring = new Map<
  string,
  { owner: string; chat: string; plan: string; route: string; start: number }
>();
export function rememberMonitor(
  store: Store,
  owner: string,
  chat: string,
  ctx: Context,
  target: Awaited<ReturnType<Center['monitorPoint']>>,
  ticket?: string,
  sample?: any,
) {
  const plan = String(store.chat(owner, chat).plan);
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  const record = store.db.prepare('SELECT members,extras FROM plan_handoffs WHERE plan=?').get(plan);
  const membership: Context[] = record
    ? [...JSON.parse(String(record.members)), ...JSON.parse(String(record.extras))]
    : [];
  if (!membership.some((m) => m.kind === 'collection' && m.projectId === ctx.projectId))
    return {};
  // end
  const now = Date.now();
  for (const [key, attempt] of monitoring) if (now - attempt.start > 60000) monitoring.delete(key);
  const route = stamp(target);
  if (!ticket) {
    if (monitoring.size >= 256) return {};
    const monitorTicket = randomUUID();
    monitoring.set(monitorTicket, { owner, chat, plan, route, start: now });
    return { monitorTicket };
  }
  const attempt = monitoring.get(ticket);
  if (
    !attempt ||
    attempt.owner !== owner ||
    attempt.chat !== chat ||
    attempt.plan !== plan ||
    attempt.route !== route
  )
    throw new HttpError(409, '点监视的工程、节点或实例已变化，请重新读取。');
  monitoring.delete(ticket);
  const at = Date.parse(sample?.at);
  if (
    !Number.isFinite(at) ||
    at < attempt.start ||
    at > now + 2000 ||
    !['string', 'number', 'boolean'].includes(typeof sample.value) ||
    String(sample.value).length > 512 ||
    !['number', 'string'].includes(typeof sample.quality) ||
    String(sample.quality).length > 32 ||
    typeof sample.time !== 'string' ||
    !sample.time ||
    sample.time.length > 80
  )
    throw new HttpError(409, '浏览器监视样本不完整。');
  const detail = [
    target.appName,
    target.tag,
    '值 ' + String(sample.value),
    '质量 ' + sample.quality,
    '源时间 ' + sample.time,
  ].join(' · ');
  const receipt = {
    key: 'monitor',
    title: '数采 App 点监视',
    state: '浏览器已观察',
    detail,
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
    sample: {value:sample.value,quality:sample.quality,sourceTime:sample.time},
// end
    point: target.tag,
    project: target.projectId,
  };
  store.db
    .prepare(
      'INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,?,?,?,?,?,?)',
    )
    .run(
      plan,
      'monitor',
      ticket,
      sample.at,
      JSON.stringify(ctx),
      JSON.stringify([{ ...ctx, runtimeApp: target.appId, runtimeNode: target.nodeId }]),
      JSON.stringify(receipt),
    );
  return {};
}
export async function existingReceipts(
  store: Store,
  plan: string,
  current: ReturnType<typeof progress>,
  permitted: (row: any) => Promise<boolean>,
) {
  const lines: string[] = [];
  if (current.io && current.point) {
    const monitors = store.db
      .prepare(
        "SELECT * FROM handoff_observations WHERE plan=? AND step='monitor' AND json_extract(receipt,'$.project')=? AND json_extract(receipt,'$.point')=? ORDER BY id DESC LIMIT 12",
      )
      .all(plan, current.io.projectId, current.point);
    for (const row of monitors)
      if (await permitted(row)) {
        lines.push('已有数采 App 点监视 · ' + row.at + ' · ' + JSON.parse(String(row.receipt)).detail);
        break;
      }
  }
  const rows = (table: 'alarm_captures' | 'connection_receipts' | 'calc_captures') =>
    store.db
      .prepare(
        'SELECT r.* FROM ' +
          table +
          ' r JOIN chats c ON c.id=r.chat WHERE c.plan=? ORDER BY r.rowid DESC LIMIT 64',
      )
      .all(plan);
  for (const row of rows('alarm_captures')) {
    const batch = JSON.parse(String(row.batch));
    const deps: Context[] = JSON.parse(String(row.dependencies));
    if (
      !current.io ||
      batch.tag !== current.point ||
      !deps.some((d) => d.kind === 'collection' && d.projectId === current.io!.projectId) ||
      !(await permitted(row))
    )
      continue;
    lines.push('已有数采与报警联查 · ' + String(row.id), ...alarmLines(String(row.id), batch).slice(-1));
    break;
  }
  if (current.calc) {
    for (const row of rows('connection_receipts')) {
      if (row.project !== current.calc.projectId || !(await permitted(row))) continue;
      const deps: Context[] = JSON.parse(String(row.dependencies)),
        proof = JSON.parse(String(row.result));
      if (
        !current.source ||
        !deps.some((d) => d.kind === 'datasource' && d.projectId === current.source!.projectId)
      )
        continue;
      lines.push(
        (proof.appId ? '既有 App 读源回执 · ' + proof.appName : '既有开发态连接测试') +
          ' · ' +
          row.alias +
          ' · ' +
          new Date(proof.at).toISOString() +
          ' · ' +
          proof.detail,
      );
      if (lines.length >= 8) break;
    }
    for (const row of rows('calc_captures')) {
      if (row.project !== current.calc.projectId || !(await permitted(row))) continue;
      const proof = JSON.parse(String(row.result));
      lines.push(
        '既有计算取证 · ' + proof.appName + ' · ' + proof.at + ' · ' + row.id,
        ...proof.lines.slice(0, 3),
      );
      break;
    }
  }
  return lines;
}
// end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import type {ruleSnapshot} from './alarm-rule.ts';

// Read the native event journal only after rechecking the same selected App, tag, rule and binding observations.
export async function currentAlarmCycle(store:Store,owner:string,rule:ReturnType<typeof ruleSnapshot>,
  app:{projectId:string;appId:string;nodeId:string;name:string},observations:string[],permitted:(row:any)=>Promise<boolean>) {
  if (!observations.length || observations.some(at=>!Number.isFinite(Date.parse(at)))) return;
  if (!store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='app_alarm_events'").get()) return;
  const since=observations.sort().at(-1)!;
  const levels:Record<string,string>={Hi:'Restricted_High',HiHi:'Restricted_HighHigh',Lo:'Restricted_Low',LoLo:'Restricted_LowLow'};
  const enabled=new Set(rule.levels.filter(l=>rule.limitEnabled && l.enabled).map(l=>levels[l.key]));
  const rows=store.db.prepare(`SELECT * FROM app_alarm_events WHERE owner=? AND recovery IS NOT NULL
    AND onset>=? AND json_extract(scope,'$[0].projectId')=? AND json_extract(scope,'$[0].appId')=?
    AND json_extract(scope,'$[0].nodeId')=? AND json_extract(scope,'$[1].id')=? AND json_extract(scope,'$[1].name')=?
    ORDER BY onset DESC`).all(owner,since,rule.projectId,app.appId,app.nodeId,rule.id,rule.name);
  for (const row of rows) {
    if (!enabled.has(String(row.level)) && !(rule.discrete?.enabled && String(row.level).startsWith('Discrete_'))) continue;
    const [target,,source]=JSON.parse(String(row.scope));
    if (target.name!==app.name) continue;
    const ctx={kind:'alarm',projectId:rule.projectId,object:'',dirty:false};
    const dependencies=[{...ctx,runtimeApp:app.appId,runtimeNode:app.nodeId}];
    if (source) dependencies.push({...ctx,kind:'datasource',projectId:source.projectId,runtimeApp:source.appId,runtimeNode:source.nodeId});
    if (await permitted({context:JSON.stringify(ctx),dependencies:JSON.stringify(dependencies)}))
      return [app.name,app.nodeId,rule.name,row.condition,'发生 '+row.onset,'恢复 '+row.recovery].join(' · ');
  }
}
// end
