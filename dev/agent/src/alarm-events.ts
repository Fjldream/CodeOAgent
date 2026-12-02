// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
import { isIP } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Center } from './center.ts';
import { projectContext } from './alarm-rule.ts';
import { permittedInstances, appObservations } from './runtime.ts';
import { HttpError, type Context } from './shared.ts';
import { sourceMillis } from './alarm-samples.ts';

type Reader = Pick<Center, 'call' | 'require' | 'allowed'>;
type Row = Record<string, any>;
type Instance = { appId: string; nodeId: string; name: string; origin: string; projectId: string };
type Scope = { name: string; tagId: string; app: string };
export type NativeEvent = {
  condition: string;
  level: string;
  onset: string;
  recovery?: string;
  layer: '活动列表' | '实例历史' | '事件订阅';
};
type Layer = NativeEvent['layer'];

export function eventInstance(resources: Row, entry: Context, type: number, chosen?: string) {
  const available = permittedInstances(resources, entry, type);
  const matches = chosen ? available.filter((a) => a.appId === chosen || a.name === chosen) : available;
  if (matches.length !== 1)
    throw new HttpError(
      409,
      available.length
        ? '请指定要查询的 App：' + available.map((a) => a.name).join('、') + '。'
        : '当前账号未找到这个工程有权查看的部署实例，请在运维中心核对 App 归属。',
    );
  const [selected] = matches;
  const nodes = resources.nodeResource.filter((n: Row) => n.nodeId === selected.nodeId);
  const apps = resources.appResource.filter((a: Row) => a.appId === selected.appId);
  const host = nodes.length === 1 ? nodes[0].address : null;
  const port = apps.length === 1 ? Number(apps[0].port) : NaN;
  if (
    typeof host !== 'string' ||
    (!isIP(host) && !/^[a-z\d]+(?:[.-][a-z\d]+)*$/i.test(host)) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new HttpError(409, '运维中心未能唯一定位实例地址。');
  const hostNodes = new Set(
    resources.nodeResource
      .filter((n: Row) => String(n.address).toLowerCase() === host.toLowerCase())
      .map((n: Row) => n.nodeId),
  );
  const nearby = new Set(
    resources.nodeProApp
      .filter((n: Row) => hostNodes.has(n.nodeId))
      .flatMap((n: Row) => n.appPros.map((a: Row) => a.appId)),
  );
  if (resources.appResource.filter((a: Row) => nearby.has(a.appId) && Number(a.port) === port).length !== 1)
    throw new HttpError(409, '目标地址被多个 App 共用，请核对实际部署。');
  return {
    ...selected,
    projectId: entry.projectId,
    origin: 'http://' + (isIP(host) === 6 ? '[' + host + ']' : host) + ':' + port,
  };
}

export function nativeEvent(
  raw: unknown,
  scope: Scope,
  layer: Layer,
  offset: string,
  now = Date.now(),
): NativeEvent | undefined {
  let row: Row;
  if (typeof raw === 'string') {
    const c = raw.split(',');
    if (c.length !== 36 || c[15] !== c[17]) return;
    row = {
      N: c[1],
      ConditionID: c[12],
      TagID: c[13],
      AlarmServerID: c[26],
      AlarmEventType: c[15],
      SubAlarmType: c[4],
      AlarmDateTime: c[16],
      AlarmEventTime: c[19],
    };
  } else if (raw && typeof raw === 'object') row = raw as Row;
  else return;
  const codes: Record<string, string> = {
    '0': 'Restricted_LowLow',
    '1': 'Restricted_Low',
    '2': 'Restricted_High',
    '3': 'Restricted_HighHigh',
    '4': 'Deviation_Big',
    '5': 'Deviation_Small',
    '6': 'Rock',
    '7': 'Discrete_True',
    '8': 'Discrete_False',
    '9': 'Discrete_Transition',
    '12': 'Customize',
  };
  const level = row.SubAlarmType ?? codes[String(row.AlarmType)];
  if (
    row.N !== scope.name ||
    row.TagID !== scope.tagId ||
    row.AlarmServerID !== scope.app ||
    typeof row.ConditionID !== 'string' ||
    !row.ConditionID ||
    typeof level !== 'string' ||
    !level
  )
    return;
  const type = row.AlarmEventType;
  if (type !== 'AlarmEvent' && (type !== 'RecoverEvent' || layer === '活动列表')) return;
  if (typeof row.AlarmEventTime !== 'string' || typeof row.AlarmDateTime !== 'string') return;
  const time = sourceMillis(row.AlarmEventTime, offset);
  const onset = sourceMillis(layer === '活动列表' ? row.AlarmEventTime : row.AlarmDateTime, offset);
  if (!Number.isFinite(onset) || !Number.isFinite(time) || onset <= 0 || time < onset || time > now + 2000)
    return;
  return {
    condition: row.ConditionID,
    level,
    onset: new Date(onset).toISOString(),
    ...(type === 'RecoverEvent' && { recovery: new Date(time).toISOString() }),
    layer,
  };
}

export function cycles(rows: NativeEvent[]) {
  const distinct = new Map<string, NativeEvent>();
  for (const row of rows) {
    const key = JSON.stringify([row.condition, row.level, row.onset]);
    const prior = distinct.get(key);
    if (!prior || (!prior.recovery && row.recovery)) distinct.set(key, row);
  }
  return [...distinct.values()].sort((a, b) => b.onset.localeCompare(a.onset));
}

// Both operations use the native alarm client's read-only request envelope.
// The address comes solely from the current account's permitted ops deployment.
async function appRead(
  target: Instance,
  token: string,
  operation: 'query_alarm' | 'query_init_alarm',
  param: Row,
  signal: AbortSignal,
) {
  const response = await fetch(target.origin + '/v2/alarm/requesthandler', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ user_handle: 'string', operation, param }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (response.status === 401 || response.status === 403)
    throw new HttpError(response.status, '目标 App 拒绝了当前账号的查询。');
  if (!response.ok && response.status !== 400) throw Error('alarm service');
  const reader = response.body?.getReader();
  if (!reader) throw Error('empty response');
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > 2_000_000) {
      await reader.cancel();
      throw Error('alarm response limit');
    }
    parts.push(part.value);
  }
  const body = JSON.parse(Buffer.concat(parts).toString());
  if (response.ok && body.error_code === 200 && Array.isArray(body.datas)) return body.datas as unknown[];
  if (
    operation === 'query_alarm' &&
    body.error_code === -1 &&
    /不支持.*历史/.test(String(body.message ?? body.msg))
  )
    return null;
  throw Error('unavailable operation');
}

async function liveEvents(
  source: Instance,
  sourceName: string,
  scope: Scope,
  token: string,
  offset: string,
  signal: AbortSignal,
) {
  const socket = new WebSocket(source.origin.replace(/^http:/, 'ws:') + '/');
  const requestId = randomUUID();
  return await new Promise<{ rows: NativeEvent[]; subscribed: boolean }>((resolve, reject) => {
    const rows: NativeEvent[] = [];
    let subscribed = false,
      finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      socket.close();
      if (signal.aborted) reject(signal.reason);
      else resolve({ rows, subscribed });
    };
    const timer = setTimeout(finish, 4500);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) {
      finish();
      return;
    }
    socket.onopen = () =>
      socket.send(
        JSON.stringify({ requestType: 2, subscribeFlag: 1, requestId, datasourcename: sourceName, token }),
      );
    socket.onerror = finish;
    socket.onclose = finish;
    socket.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > 2_000_000) return finish();
      try {
        const msg = JSON.parse(data);
        const initial = Object.hasOwn(msg, 'requestId');
        const packet = initial ? msg.data : msg;
        if (initial && (msg.requestId !== requestId || msg.errorCode !== 0)) return finish();
        if (
          !packet ||
          packet.appName !== source.name ||
          packet.dataSourceName !== sourceName ||
          packet.dataType !== 1
        )
          return;
        const batch = initial ? packet.firstData : packet.data;
        if (!Array.isArray(batch) || (!initial && !subscribed)) return;
        if (initial) subscribed = true;
        for (const item of batch) {
          const event = nativeEvent(item, scope, initial ? '活动列表' : '事件订阅', offset);
          if (event && rows.length < 150) rows.push(event);
        }
      } catch {
        finish();
      }
    };
  });
}

const opsRoute = '/opscenter/api/v1/opsResourceData';
const statusRoute = '/opscenter/api/v1/displayAppListStatus';
async function running(center: Reader, token: string, data: Row, ctx: Context, type: number, app: Instance) {
  const status = await center.call(token, statusRoute, {}, { appIds: [app.appId] });
  return appObservations(data, status, ctx, type).some(
    (s) =>
      s.appId === app.appId && s.nodeId === app.nodeId && s.process === '运行中' && s.deployed === '已部署',
  );
}
async function eventSources(center: Reader, token: string, data: Row, target: Instance) {
  const projects: Row[] = await center.call(token, '/alarm/allProjects');
  const project = projects.find((p) => p.guid === target.projectId);
  if (!project || projects.filter((p) => p.name === project.name).length !== 1) return [];
  const definitions: Row[] = await center.call(token, '/dataSource/getAllDataSource');
  const sources = [];
  for (const def of definitions.filter(
    (d) => d.type === 'AlarmEngineering' && d.config?.alarmProject === project.name,
  )) {
    const ctx = projectContext('datasource', def.guid);
    if (!(await center.allowed(token, ctx))) continue;
    const matches = permittedInstances(data, ctx, 3).filter((s) => s.nodeId === target.nodeId);
    if (matches.length !== 1) continue;
    const app = eventInstance(data, ctx, 3, matches[0].appId);
    if (await running(center, token, data, ctx, 3, app))
      sources.push({ ctx, app, name: String(def.name), projectName: project.name });
  }
  return sources;
}

export async function readAppEvents(
  center: Reader,
  token: string,
  entry: Context,
  point: string | undefined,
  choice: string | undefined,
  signal: AbortSignal,
  offset: string,
) {
  await center.require(token, entry);
  const tags: Row[] = await center.call(token, '/alarm/allTags', { guid: entry.projectId });
  const tagSelectionDiffers = point && !tags.some((t) => t.ID === entry.object && t.Name === point);
  const matches = tags.filter((t) =>
    point
      ? t.Name === point && (!entry.object || tagSelectionDiffers || t.ID === entry.object)
      : !entry.object || t.ID === entry.object,
  );
  if (matches.length !== 1)
    throw new HttpError(
      409,
      point
        ? '词典中没有唯一的 ' + point + '，请核对完整点名或选择所属词条。'
        : '请指定要查发生和恢复时间的词典点。',
    );
  const tag = matches[0];
  const data = await center.call(token, opsRoute);
  const target = eventInstance(data, entry, 4, choice);
  const dep = (ctx: Context, a: Instance) => ({ ...ctx, runtimeApp: a.appId, runtimeNode: a.nodeId });
  const dependencies = [dep(entry, target)];
  const scope = { name: tag.Name, tagId: tag.ID, app: target.name };
  if (!(await running(center, token, data, entry, 4, target)))
    throw new HttpError(
      409,
      '目标报警 App ' + target.name + ' 没有已部署并运行的回执。请先在运维中心核对该实例状态。',
    );
  const config = await center.call(token, '/alarm/systemConfig', { guid: entry.projectId });
  const started = Date.now();
  const startTime = new Date(started - 7 * 86400000).toISOString(),
    endTime = new Date(started).toISOString();
  const read = async (op: 'query_alarm' | 'query_init_alarm', param: Row) => {
    try {
      return await appRead(target, token, op, param, signal);
    } catch (e) {
      signal.throwIfAborted();
      if (e instanceof HttpError) throw e;
      return undefined;
    }
  };
  const [history, active, sources] = await Promise.all([
    read('query_alarm', { tag_name: tag.Name, startTime, endTime }),
    read('query_init_alarm', {}),
    eventSources(center, token, data, target),
  ]);
  const rows: NativeEvent[] = [];
  let unparsed = false;
  for (const [list, layer] of [
    [history, '实例历史'],
    [active, '活动列表'],
  ] as const) {
    for (const item of list ?? []) {
      const row = nativeEvent(item, scope, layer, offset);
      if (
        row &&
        (layer !== '实例历史' ||
          ((row.recovery ?? row.onset) >= startTime && (row.recovery ?? row.onset) <= endTime))
      )
        rows.push(row);
      if (
        !row &&
        (typeof item === 'string' ? item.split(',')[1] === tag.Name : (item as Row)?.N === tag.Name)
      )
        unparsed = true;
    }
  }
  let subscribed = false;
  const source = sources.length === 1 ? sources[0] : undefined;
  if (source) {
    const result = await liveEvents(source.app, source.name, scope, token, offset, signal);
    subscribed = result.subscribed;
    rows.push(...result.rows);
    dependencies.push(dep(source.ctx, source.app));
  }
  signal.throwIfAborted();
  const fresh = await center.call(token, opsRoute);
  for (const [ctx, type, app] of [
    [entry, 4, target],
    ...(source ? [[source.ctx, 3, source.app] as const] : []),
  ] as const) {
    await center.require(token, ctx);
    const check = eventInstance(fresh, ctx, type, app.appId);
    if (
      check.nodeId !== app.nodeId ||
      check.origin !== app.origin ||
      check.name !== app.name ||
      !(await running(center, token, fresh, ctx, type, app))
    )
      throw new HttpError(409, '查询期间目标部署发生变化，请重新查询。');
  }
  if (source) {
    const definitions: Row[] = await center.call(token, '/dataSource/getAllDataSource');
    if (
      !definitions.some(
        (d) =>
          d.guid === source.ctx.projectId &&
          d.name === source.name &&
          d.type === 'AlarmEngineering' &&
          d.config?.alarmProject === source.projectName,
      )
    )
      throw new HttpError(409, '报警事件源引用已变化，请重新查询。');
  }
  return {
    target,
    tag: { name: tag.Name as string, id: tag.ID as string },
    dependencies,
    rows: cycles(rows),
    active: Array.isArray(active),
    history: Array.isArray(history),
    unsupported: history === null,
    unparsed,
    source: source?.app,
    storage: config.saveAlarmData,
    subscribed,
    startTime,
    endTime,
    checkedAt: new Date().toISOString(),
  };
}

type Report = Awaited<ReturnType<typeof readAppEvents>>;

// Persist only verified native rows. The owner and the fully rechecked route scope
// keep historical reads independent of chat while respecting later access changes.
export function eventJournal(db: DatabaseSync, owner: string, result: Report) {
  db.exec(`CREATE TABLE IF NOT EXISTS app_alarm_events (
    owner TEXT NOT NULL, scope TEXT NOT NULL, condition TEXT NOT NULL, level TEXT NOT NULL,
    onset TEXT NOT NULL, recovery TEXT, layer TEXT NOT NULL, PRIMARY KEY(owner,scope,condition,level,onset)
  )`);
  const scope = JSON.stringify([result.target, result.tag, result.source ?? null]);
  const save = db.prepare(`INSERT INTO app_alarm_events VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(owner,scope,condition,level,onset) DO UPDATE SET recovery=excluded.recovery,layer=excluded.layer
    WHERE app_alarm_events.recovery IS NULL AND excluded.recovery IS NOT NULL`);
  for (const row of result.rows)
    save.run(owner, scope, row.condition, row.level, row.onset, row.recovery ?? null, row.layer);
  const since = new Date(Date.parse(result.checkedAt) - 30 * 86400000).toISOString();
  db.prepare('DELETE FROM app_alarm_events WHERE owner=? AND COALESCE(recovery,onset)<?').run(owner, since);
  return db
    .prepare(
      `SELECT condition,level,onset,recovery,layer FROM app_alarm_events
    WHERE owner=? AND scope=? ORDER BY onset DESC LIMIT 10`,
    )
    .all(owner, scope) as NativeEvent[];
}

const levels: Record<string, string> = {
  Restricted_High: '高报警',
  Restricted_HighHigh: '高高报警',
  Restricted_Low: '低报警',
  Restricted_LowLow: '低低报警',
};
export function eventAnswer(result: Report, offset: string, previous: NativeEvent[] = []) {
  const fmt = (s: string) =>
    new Date(s).toLocaleString('sv-SE', {
      timeZone: /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(offset) ? offset : 'UTC',
    });
  const zone = offset || '+00:00';
  const lines = ['**' + result.tag.name + ' · ' + result.target.name + '**'];
  const rows = cycles([...result.rows, ...previous]).slice(0, 10);
  for (const r of rows)
    lines.push(
      (levels[r.level] ?? '报警') +
        '发生于 ' +
        fmt(r.onset) +
        '，' +
        (r.recovery ? '恢复于 ' + fmt(r.recovery) : '恢复时间未取得') +
        '（' +
        (result.rows.some(
          (e) =>
            e.condition === r.condition &&
            e.level === r.level &&
            e.onset === r.onset &&
            (!r.recovery || e.recovery === r.recovery),
        )
          ? r.layer
          : '此前从同一实例读到的' + r.layer) +
        '，UTC' +
        zone +
        '）。',
    );
  if (!rows.length) {
    if (result.unparsed) lines.push('App 返回了同名记录，但点标识或事件字段未能核实，发生和恢复时间待核对。');
    else if (result.active) lines.push('查询时该点没有活动报警。尚未取得可确认发生和恢复时间的事件。');
    else lines.push('当前活动列表未能回读，发生和恢复时间待核对。');
  }
  if (result.history)
    lines.push(
      '历史查询范围为 ' + fmt(result.startTime) + ' 至 ' + fmt(result.endTime) + '（UTC' + zone + '）。',
    );
  else
    lines.push(
      [
        result.storage === false ? '工程设置中已关闭报警历史存储' : undefined,
        result.unsupported ? '此 App 的运行接口不提供历史记录' : '此次未能读取实例历史记录',
      ]
        .filter(Boolean)
        .join('，') + '。',
    );
  if (result.subscribed && !result.rows.length) lines.push('本次实时订阅窗口内没有收到该点的新事件。');
  return lines.join('\n\n');
}
// end
