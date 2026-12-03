// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
import { ClientError } from '../src/project-store.mjs';
import { fetchHistoryReply, stationTime } from './history.mjs';

const eventLabels = ['发生', '确认', '恢复', '删除'];
const alarmTypes = ['LOLO','LO','HI','HIHI','MAJDEV','MINDEV','ROC','DISCOPEN','DISCCLOSE','DISCCHANGE','CONDITION'];
const recordTypes = ['ALM','ALMACK','ALMRESUME','ALMRESET'];
const invalid = () => new ClientError(502,'KF 历史报警源返回了无法识别的记录。');

export function supportsAlarmArchive(definition) {
  const driver = /工业数据源/.test(definition.type) ? definition.config?.newWorkDateType : definition.type;
  return /^KingSCADA4\.0$/i.test(driver) && definition.config?.dataType?.some(type => ['3','报警'].includes(String(type)));
}

function instant(raw) {
  if (typeof raw !== 'string') throw invalid();
  const iso = raw.replace(' ','T');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)?$/.test(iso)) throw invalid();
  const millis = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : iso + '+08:00');
  if (!Number.isFinite(millis)) throw invalid();
  return new Date(millis).toISOString();
}

export function alarmHistoryRecords(reply, range) {
  if (reply?.errorCode !== 0) throw new ClientError(502,'KF 历史报警查询失败，请核对归档服务状态。');
  let rows = reply.data;
  if (typeof rows === 'string') {
    try { rows = JSON.parse(rows); } catch { throw invalid(); }
  }
  if (!Array.isArray(rows)) throw invalid();
  rows = rows.flat();
  if (rows.length > 20000) throw new ClientError(413,'历史报警记录过多，请缩短查询时间范围。');
  const events = [];
  for (const row of rows) {
    const code = row?.EventType;
    if (!(Number.isInteger(code) || typeof code === 'string' && /^\d+$/.test(code))) throw invalid();
    const eventCode = Number(code);
    // The KS endpoint may also return operator login/logout records outside the requested event types.
    if (eventCode < 0 || eventCode >= eventLabels.length) continue;
    const point = row.TagName ?? row.N;
    if (typeof point !== 'string' || !point.trim()) throw invalid();
    const eventTime = instant(row.EventDateTime || row.EventTime);
    if (eventTime < range.start || eventTime > range.end) continue;
    const onset = instant(row.AlarmDateTime || row.AlarmTime);
    events.push({point,eventCode,eventType:eventLabels[eventCode],alarmType:row.AlarmType ?? null,
      onset,eventTime,recovery:eventCode === 2 ? eventTime : null});
  }
  return events.sort((left,right) => left.eventTime.localeCompare(right.eventTime));
}

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export async function fetchAlarmHistory(request, actor, source, range, signal) {
// end
  const body = {startTime:stationTime(range.start),endTime:stationTime(range.end),alarmType:alarmTypes,recordType:recordTypes};
  // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  const reply = await fetchHistoryReply(request, actor, source, '/api/v2/historyalarmdata', body, signal);
  // end
  return {source:source.name,...range,events:alarmHistoryRecords(reply,range)};
}
// end
