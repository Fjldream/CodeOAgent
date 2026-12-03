// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import { ClientError } from '../src/project-store.mjs';

const maxPoints = 20000;
const badReply = () => new ClientError(502, 'KF 历史源返回了无法核对的记录。');
const tooMany = () => new ClientError(413, '原始记录过多，请缩短查询时间范围。');
const dateTime = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/;

export function historyRange(start, end) {
  const parse = value => typeof value === 'string' && dateTime.test(value) ? Date.parse(value) : NaN;
  const first = parse(start), last = parse(end);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first >= last)
    throw new ClientError(400, '请选择有效的起止时间，并提供时区。');
  if (last - first > 31 * 86400000) throw new ClientError(400, '每次最多查询 31 天，请分段查询。');
  return { start:new Date(first).toISOString(), end:new Date(last).toISOString() };
}

export function historyDriver(definition) {
  const config = definition.config || {};
  const driver = /工业数据源/.test(definition.type) ? config.newWorkDateType : definition.type;
  if (/KingHistorian4/i.test(driver)) return 'kh4';
  if (/KingHistorian|KHFDBServer/i.test(driver)) return 'kh';
  if (/KingSCADA4|KingSCADA_Windows|KingView/i.test(driver) && config.dataType?.some(v => ['2','历史'].includes(String(v)))) return 'v2';
  return null;
}

// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
export function stationTime(iso) {
// end
  return new Date(Date.parse(iso) + 8 * 3600000).toISOString().replace('T',' ').slice(0,-1);
}

export function nativeHistoryRequest(driver, tag, range) {
  const start = stationTime(range.start), end = stationTime(range.end);
  if (driver.startsWith('kh')) return {path:'/api/v1/historydata/rawdata', body:{start,end,tag:[tag],dataVersion:0,filter:'',quality:driver === 'kh4' ? 0 : null}};
  return {path:'/api/v2/historydata', body:{startTime:start,endTime:end,tagNames:[tag],DataVersion:0,filter:'',dataQuality:0,mode:0}};
}

export function historyRecords(reply, tag, range, driver) {
  if (reply?.errorCode !== 0) throw new ClientError(502, 'KF 历史源查询失败，请核对数据源的运行状态。');
  let rows = reply.data;
  if (typeof rows === 'string') {
    try { rows = JSON.parse(rows); } catch { throw badReply(); }
  }
  if (driver.startsWith('kh') && reply.system && rows && !Array.isArray(rows)) {
    if (Object.keys(rows).some(key => key !== tag)) throw badReply();
    rows = (rows[tag] || []).map(row => ({TagName:tag,...row}));
  }
  if (!Array.isArray(rows)) throw badReply();
  rows = rows.flat();
  if (rows.length > maxPoints) throw tooMany();
  const points = [];
  for (const row of rows) {
    if (!row || (driver.startsWith('kh') ? row.TagName : row.N) !== tag) throw badReply();
    const data = driver.startsWith('kh') ? {T:row.TimeStamp,V:row.DataValue,Q:row.QualityStamp ?? row.Quality} : row.records;
    const rawTime = typeof data?.T === 'string' ? data.T.replace(' ','T') : '';
    const zoned = /(?:Z|[+-]\d\d:\d\d)$/.test(rawTime) ? rawTime : rawTime + '+08:00';
    if (!data || !dateTime.test(zoned) || !Number.isFinite(Date.parse(zoned)) || !Object.hasOwn(data,'V') ||
        !(typeof data.Q === 'string' && data.Q.trim() || Number.isFinite(data.Q))) throw badReply();
    const time = new Date(zoned).toISOString();
    if (time < range.start || time > range.end) continue;
    const raw = data.V;
    const value = typeof raw === 'boolean' ? Number(raw) : typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    points.push({time, value:Number.isFinite(value) ? value : null, quality:data.Q});
  }
  return points.sort((a,b) => a.time.localeCompare(b.time));
}

export async function fetchHistory(request, actor, source, point, range) {
  if (!source.historyDriver) throw new ClientError(409, '绑定的数据源未提供原始历史查询。');
  const {path,body} = nativeHistoryRequest(source.historyDriver, point.tag, range);
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  const reply = await fetchHistoryReply(request,actor,source,path,body);
  return historyRecords(reply,point.tag,range,source.historyDriver);
}

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export async function fetchHistoryReply(request, actor, source, path, body, deadline) {
// end
  // end
  try {
    const res = await request('http://127.0.0.1:' + source.port + path, {
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      method:'POST', redirect:'error',
      signal:deadline ? AbortSignal.any([deadline,AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
      // end
      headers:{Authorization:'Bearer ' + actor.token,'Content-Type':'application/json',datasourcename:encodeURIComponent(source.projectName)},
      body:JSON.stringify(body),
    });
    if ([401,403].includes(res.status)) throw new ClientError(403, '当前账号无权读取此 KF 历史源。');
    if (!res.ok) throw new ClientError(502, '目标 KF 历史服务暂不可用。');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of res.body) {
      bytes += chunk.length;
      if (bytes > 8 * 1024 * 1024) throw tooMany();
      chunks.push(chunk);
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    // end
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (deadline?.aborted) throw new ClientError(504,'历史查询已超时，请单独重试此来源。');
    // end
    if (error instanceof ClientError) throw error;
    throw new ClientError(502, '读取 KF 历史记录失败，请核对连接后重试。');
  }
}
// end
