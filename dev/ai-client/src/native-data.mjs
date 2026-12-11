// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { ClientError } from './project-store.mjs';

// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
export function timestamp(value, offset) {
// end
  if (typeof value !== 'string') return null;
  const source = value.replace(' ', 'T');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)?$/.test(source)) return null;
  const milliseconds = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(source) ? source : source + offset);
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}

export function readPressure(reply, binding, offset) {
  if (reply?.errorCode !== 0) throw Error('压力源未返回可用结果。');
  const data = typeof reply.data === 'string' ? JSON.parse(reply.data) : reply.data;
  const matches = Array.isArray(data) ? data.filter((entry) => entry.N === binding.tag) : [];
  if (matches.length !== 1) throw Error('压力点未返回唯一数据。');
  const [row] = matches;
  const sourceTime = timestamp(row.T, offset);
  if (!sourceTime || !Number.isFinite(row.Q)) throw Error('压力点缺少质量或有效源时间。');
  const value = typeof row.V === 'string' && row.V.trim() ? Number(row.V) : row.V;
  return { label: binding.label, unit: binding.unit, value: Number.isFinite(value) ? value : null,
    quality: row.Q, sourceTime };
}

// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
export function readVariableSamples(reply,points,offset) {
  // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
  if (reply?.errorCode !== 0) {
    const detail = String(reply?.message || '');
    const reason = /授权|鉴权|权限|token/i.test(detail) ? '数据源拒绝了当前账号的授权' :
      /连接状态异常|未连接|连接失败/.test(detail) ? '数据源与实时库未连接' :
      /工程文件中未找到/.test(detail) ? '数据源实例找不到已登记的连接名' : '数据源查询失败';
    const code = Number.isSafeInteger(reply?.errorCode) ? '（KF ' + reply.errorCode + '）' : '';
    throw new ClientError(502,reason + code + '。');
  }
  // end
  const rows = typeof reply.data === 'string' ? JSON.parse(reply.data) : reply.data;
  // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
  if (!Array.isArray(rows)) throw new ClientError(502,'KF 实时接口未返回点值列表。');
  // end
  const byTag = new Map();
  for (const row of rows) byTag.set(row.N,byTag.has(row.N) ? null : row);
  return Object.fromEntries(points.map(point => {
    const row = byTag.get(point.tag);
    const sourceTime = timestamp(row?.T,offset);
    // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
    const validQuality = Number.isFinite(row?.Q) || typeof row?.Q === 'string' && /^(good|bad|uncertain)$/i.test(row.Q);
    if (!row || row.ErrCode != null && Number(row.ErrCode) !== 0 || !sourceTime || !validQuality) return [point.alias,{value:null,error:'缺少唯一的有效样本。'}];
    // end
    const type = String(point.type).toLowerCase();
    let value = row.V ?? null;
    if (/^(2|3|4|6|number|float|double|int|short|long|数字|整数|浮点数)$/.test(type) && typeof value === 'string' && value.trim()) {
      const number = Number(value);
      value = Number.isFinite(number) ? number : null;
    } else if (type === '1' || type === 'bool') {
      if ([0,'0',false,'false'].includes(value)) value = false;
      else if ([1,'1',true,'true'].includes(value)) value = true;
    }
    return [point.alias,{value,unit:point.unit,quality:row.Q,sourceTime}];
  }));
}

// end

function alarmPacket(value) {
  if (value?.error_code === 200 && Array.isArray(value.datas)) return value.datas;
  throw Error('报警 App 未返回可用事件。');
}

// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
export function readAlarms(rows, binding, offset, allTags = false) {
// end
  const events = new Map();
  for (const row of rows) {
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    if (!row || (allTags ? !row.N || !row.TagID : row.N !== binding.tag || row.TagID !== binding.tagId) || row.AlarmServerID !== binding.serverId ||
// end
        typeof row.ConditionID !== 'string' || !row.ConditionID ||
        !['AlarmEvent', 'RecoverEvent'].includes(row.AlarmEventType)) continue;
    const onset = timestamp(row.AlarmDateTime, offset);
    const eventTime = timestamp(row.AlarmEventTime, offset);
    if (!onset || !eventTime || eventTime < onset) continue;
    const level = row.SubAlarmType ?? row.AlarmType;
    if (level === undefined) continue;
    const id = JSON.stringify([row.AlarmServerID, row.TagID, row.ConditionID, level, onset]);
    const event = { id, point: row.N, onset, recovery: row.AlarmEventType === 'RecoverEvent' ? eventTime : null };
    const previous = events.get(id);
    if (!previous || (event.recovery && (!previous.recovery || event.recovery > previous.recovery))) events.set(id, event);
  }
  return [...events.values()].sort((a, b) => b.onset.localeCompare(a.onset)).slice(0, 30);
}

function endpoint(origin, path) {
  const url = new URL(origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('KF 数据接口需要由节点配置有效的服务来源。');
  }
  return new URL(path, url);
}

async function request(url, token, payload, headers = {}) {
  const response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload) });
  if ([401, 403].includes(response.status)) throw new ClientError(403, '当前运行账号无权读取目标服务。');
  if (!response.ok) throw Error('目标 KF 服务暂不可用。');
  return response.json();
}

export function createNativeReader({ pointOrigin, alarmOrigin, sourceOffset = '+08:00' }) {
  if (!/^[+-]\d\d:\d\d$/.test(sourceOffset) || !Number.isFinite(Date.parse('2026-01-01T00:00:00' + sourceOffset))) {
    throw Error('节点时区偏移无效。');
  }
  const pointUrl = endpoint(pointOrigin, '/api/v2/realtimedata');
  const alarmUrl = endpoint(alarmOrigin, '/v2/alarm/requesthandler');
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  return async (bindings, token, track) => {
// end
    const { pressure, alarm } = bindings;
    const now = Date.now();
    const [point, events] = await Promise.allSettled([
      // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
      track ? track(globalThis.WebSocket,token,{url:pointUrl.origin.replace(/^http/,'ws')+'/',
        dataSourceName:pressure.source,offset:sourceOffset},[pressure],true) :
      // end
      request(pointUrl, token, { tag: [pressure.tag] }, { datasourcename: encodeURIComponent(pressure.source) })
        .then((result) => readPressure(result, pressure, sourceOffset)),
      request(alarmUrl, token, { user_handle: 'string', operation: 'query_alarm',
        param: { tag_name: alarm.tag, startTime: new Date(now - 3_600_000).toISOString(), endTime: new Date(now).toISOString() } })
        .then((result) => readAlarms(alarmPacket(result), alarm, sourceOffset)),
    ]);
    if (point.status === 'rejected' && events.status === 'rejected' &&
        [point.reason, events.reason].every((error) => error instanceof ClientError && error.status === 403)) {
      throw new ClientError(403, '当前运行账号无权读取压力和报警。');
    }
    return {
      point: point.status === 'fulfilled' ? point.value : null,
      events: events.status === 'fulfilled' ? events.value : [],
      ...(point.status === 'rejected' && { pointError: point.reason instanceof ClientError ? point.reason.message : '压力源暂不可读。' }),
      ...(events.status === 'rejected' && { alarmError: events.reason instanceof ClientError ? events.reason.message : '报警历史暂不可读。' }),
    };
  };
}
// end
