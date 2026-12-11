// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import {createHash, randomUUID} from 'node:crypto';
import {ClientError} from './project-store.mjs';
import {timestamp} from './native-data.mjs';

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
const eventsByCode = ['发生','确认','恢复','删除'];
const nativeCodes = new Map([['AlarmEvent',0],['AckEvent',1],['RecoverEvent',2],['DeleteEvent',3]]);

function orderedTransitions(rows, source, serverName) {
  const transitions = new Map();
  for (const row of rows) {
    if (!row) continue;
    const native = source.driver === 'events';
    if (native && (row.AlarmServerID !== serverName || !row.TagID || !row.ConditionID)) continue;
    const code = native ? nativeCodes.get(row.AlarmEventType) :
      /^[0-3]$/.test(String(row.EventType)) ? Number(row.EventType) : undefined;
    const point = row.N || row.TagName;
    const onset = timestamp(row.AlarmDateTime || row.AlarmTime,'+08:00');
    const eventTime = timestamp(native ? row.AlarmEventTime : row.EventDateTime || row.EventTime,'+08:00');
    if (row.AlarmType == null && row.SubAlarmType == null || code === undefined || !onset || !eventTime || eventTime < onset || typeof point !== 'string' || !point) continue;
    const alarmId = JSON.stringify(native ? [serverName,row.TagID,row.ConditionID,row.SubAlarmType ?? row.AlarmType,onset] :
      [source.ref,point,row.AlarmType,onset]);
    const id = JSON.stringify([alarmId,code,eventTime]);
    const condition = native && row.AlarmType != null ? {tagId:row.TagID,conditionId:row.ConditionID,alarmType:row.AlarmType} : null;
    transitions.set(id,{id,alarmId,point,onset,...(condition && {condition}),eventCode:code,eventType:eventsByCode[code],eventTime,recovery:code === 2 ? eventTime : null});
  }
  return [...transitions.values()].sort((a,b)=>b.eventTime.localeCompare(a.eventTime) || b.eventCode-a.eventCode);
}

export function alarmTransitions(rows, source, serverName) {
  return orderedTransitions(rows,source,serverName).slice(0,128);
}

export function summarizeAlarms(rows,source,serverName) {
  const ordered = orderedTransitions(rows,source,serverName);
  const events = new Map();
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  const acknowledged = new Set(ordered.filter(item=>item.eventCode===1).map(item=>item.alarmId));
  const newest = new Map();
  // end
  for (const item of ordered) {
    if (!item.condition) continue;
    const key=JSON.stringify(item.condition);
    if (!newest.has(key) || item.onset>newest.get(key)) newest.set(key,item.onset);
  }
  for (const transition of ordered) {
    const {alarmId:id,point,onset,eventCode,recovery} = transition;
    if (events.has(id) || eventCode === 1) continue;
    const condition = transition.condition;
    const current = condition && newest.get(JSON.stringify(condition)) === onset;
    // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
    events.set(id,eventCode === 3 ? null : {id,point,onset,recovery,...(acknowledged.has(id) && {acknowledged:true}),...(current && {condition})});
    // end
  }
  return {
    events:[...events.values()].filter(Boolean).sort((a,b)=>b.onset.localeCompare(a.onset)).slice(0,30),
    alarmTransitions:ordered.slice(0,128),
  };
}
// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
export function currentAlarmForAck(snapshot,sourceId,eventId) {
  if (snapshot?.alarmError) throw new ClientError(409,snapshot.alarmError);
  const event = snapshot?.events?.find(item=>JSON.stringify([sourceId,item.id])===eventId);
  if (!event || event.acknowledged || event.recovery) throw new ClientError(409,'报警已确认、已恢复或已变化，请刷新后选择当前报警。');
  return event;
}

export function alarmAccess(project,userId,row) {
  const policy = project?.setpointAccess;
  const duty = !!userId && project?.runtimeUsers?.includes(String(userId)) && policy?.operators?.includes(String(userId));
  const grant = policy?.alarmSource;
  return {allowed:Boolean(duty && grant && row.liveAlarm && grant.ref===row.liveAlarm.ref &&
    grant.appId===row.appId && grant.projectId===row.projectId && grant.driver===row.liveAlarm.driver),
    role:duty ? '值班员' : '巡检员',scope:row.liveAlarm?.driver==='ks' ? 'point' : 'condition'};
}

export function selectedCondition(snapshot,sourceId,eventId) {
// end
  if (snapshot?.alarmError) throw new ClientError(409,snapshot.alarmError);
  const event=snapshot?.events?.find(item=>JSON.stringify([sourceId,item.id])===eventId);
  if (!event?.condition) throw new ClientError(409,'该条报警已变化，请重新选择当前条件。');
  return event.condition;
}
// end

export function alarmSourceReader(WebSocket) {
  const streams = new Map();
  return function read(token,source,appName,dataSourceName,url,serverName) {
    const key = createHash('sha256').update(JSON.stringify([token,source.ref,url])).digest('hex');
    let state = streams.get(key);
    if (!state) {
      if (streams.size >= 128) throw new ClientError(503,'实时报警订阅已满。');
      const socket = new WebSocket(url,{handshakeTimeout:4000,maxPayload:1048576});
      const requestId = randomUUID();
      state = {socket,error:'正在连接 KF 实时报警源。',ready:false,rows:[]};
      streams.set(key,state);
      socket.on('open',()=>socket.send(JSON.stringify({requestId,requestType:2,subscribeFlag:1,token,datasourcename:dataSourceName})));
      socket.on('message',buffer=>{
        try {
          const packet = JSON.parse(buffer);
          const initial = packet.requestId === requestId;
          if (initial && packet.errorCode !== 0) {
            state.error = 'KF 实时报警源拒绝了订阅，请核对来源运行状态和账号权限。';
            state.ready = false;
            return;
          }
          const data = initial ? packet.data : packet;
          if (data?.dataType !== 1 || data.appName !== appName || data.dataSourceName !== dataSourceName || (!initial && !state.ready)) return;
          const body = initial ? data.firstData : data.data;
          const rows = Array.isArray(body) ? body : body?.records;
          if (!Array.isArray(rows)) throw Error('alarm records');
          state.rows = (initial ? rows : state.rows.concat(rows)).slice(-2048);
          state.ready = true;
          state.error = '';
        } catch { state.error = '实时报警源返回的记录格式无效。'; }
      });
      socket.on('error',()=>{ state.error = '实时报警源连接失败。'; });
      socket.on('close',()=>{ clearTimeout(state.timer); streams.delete(key); });
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(()=>state.socket.terminate(),45000);
    state.timer.unref();
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    if (state.error) return {events:[],alarmError:state.error};
    return summarizeAlarms(state.rows,source,serverName);
// end
  };
}
// end
