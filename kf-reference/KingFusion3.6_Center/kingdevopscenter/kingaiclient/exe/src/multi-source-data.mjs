// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import { ClientError } from './project-store.mjs';

function selectSources(sources, capability, sourceId) {
  const available = sources.filter(source => source[capability]);
  if (sourceId === undefined) return available;
  if (typeof sourceId !== 'string' || !sourceId.length) throw new ClientError(400, '无效的工程数据源实例。');
  const source = available.find(row => row.appId === sourceId);
  if (!source) throw new ClientError(403, '此来源未登记到工程或不支持本项读取。');
  return [source];
}

export function pointHistorySource(sources, point, sourceId) {
  const candidates = selectSources(sources, 'history', sourceId);
  if (!candidates.length) throw new ClientError(409, '请在工程中添加支持历史数据的来源。');
  const origin = candidates.find(row => row.appId === point.appId && row.projectId === point.projectId);
  if (origin) return origin;
  if (candidates.length === 1) return candidates[0];
  throw new ClientError(409, '工程中有多个历史数据源，请指定本次查询使用的来源。');
}

const identity = row => ({sourceId:row.appId, source:row.source});
const unavailable = error => error instanceof ClientError ? error.message : 'KF 来源暂不可读。';

export async function readLiveSources(sources, readOne) {
  const selected = selectSources(sources, 'liveAlarm');
  const results = await Promise.allSettled(selected.map(async row => readOne(row)));
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  const transitions = [];
// end
  const events = [], alarmSourceErrors = [];
  for (const [index, result] of results.entries()) {
    const row = selected[index], meta = identity(row);
    const error = result.status === 'rejected' ? unavailable(result.reason) : result.value.alarmError;
    if (error) {
      alarmSourceErrors.push({...meta,error});
    } else {
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      for (const event of result.value.alarmTransitions || []) {
        transitions.push({...event,...meta,id:JSON.stringify([row.appId,event.id])});
      }
// end
      for (const event of result.value.events) {
        events.push({...event,...meta,id:JSON.stringify([row.appId,event.id])});
      }
    }
  }
  events.sort((left,right) => right.onset.localeCompare(left.onset));
  const snapshot = {events,alarmSources:selected.map(identity),alarmSourceErrors};
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  if (transitions.length) snapshot.alarmTransitions = transitions
    .sort((a,b)=>b.eventTime.localeCompare(a.eventTime) || b.eventCode-a.eventCode).slice(0,512);
// end
  if (!selected.length) snapshot.alarmError = '工程尚未添加支持实时报警的来源。';
  else if (alarmSourceErrors.length === selected.length)
    snapshot.alarmError = alarmSourceErrors.map(entry => entry.source + '：' + entry.error).join('；');
  return snapshot;
}

export async function readAlarmArchives(sources, sourceId, range, readOne, signal = AbortSignal.timeout(16000)) {
  const selected = selectSources(sources, 'alarmArchive', sourceId);
  if (!selected.length) throw new ClientError(409, '请在工程中添加支持历史报警的来源。');
  const events = [], sourceErrors = [], failures = [];
  // Each upstream response can contain a full date range. Keep request fan-out and total rows bounded.
  for (let start = 0; start < selected.length; start += 4) {
    const batch = selected.slice(start,start+4);
    const results = await Promise.allSettled(batch.map(async row => {
      if (signal.aborted) throw new ClientError(504, '总查询时间已到，请单独重试此来源。');
      return readOne(row,signal);
    }));
    for (const [index, result] of results.entries()) {
      const meta = identity(batch[index]);
      if (result.status === 'rejected') {
        failures.push(result.reason);
        sourceErrors.push({...meta,error:unavailable(result.reason)});
      } else {
        if (events.length + result.value.events.length > 20000)
          throw new ClientError(413, '历史报警记录过多，请缩短时间范围或选择单一来源。');
        for (const event of result.value.events) events.push({...event,...meta});
      }
    }
  }
  if (failures.length === selected.length) {
    const status = failures.every(error => error instanceof ClientError && error.status === failures[0]?.status)
      ? failures[0].status : 502;
    throw new ClientError(status, sourceErrors.map(entry => entry.source + '：' + entry.error).join('；'));
  }
  events.sort((left,right) => left.eventTime.localeCompare(right.eventTime));
  return {...range,source:selected.map(row => row.source).join('、'),sources:selected.map(identity),events,sourceErrors};
}
// end
