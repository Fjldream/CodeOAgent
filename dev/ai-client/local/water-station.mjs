// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { body, http, json } from '../src/http.mjs';
import { ClientError } from '../src/project-store.mjs';

export function createWaterStation(authorize) {
  const bindings = {
    pressure: { alias: 'outletPressure', source: 'WaterRTLocal', tag: 'P_OUT', label: '出口压力', unit: 'kPa' },
    alarm: { alias: 'pressureAlarm', tag: 'P_OUT', tagId: 'water-outlet-test', serverId: 'water-alarm-test' },
  };
  let sample = { N: 'P_OUT', V: 540, Q: 192, T: new Date().toISOString() };
  let active = null;
  const events = [];
  const fixture = {
    bindings,
    setPressure(value) {
      if (!Number.isInteger(value) || value < 0 || value > 1000) throw new ClientError(400, '模拟压力应为 0–1000 kPa 的整数。');
      const time = new Date(Math.max(Date.now(), Date.parse(sample.T) + 1)).toISOString();
      sample = { ...sample, V: value, T: time };
      if (!active && value >= 600) {
        active = { N: 'P_OUT', TagID: bindings.alarm.tagId, AlarmServerID: bindings.alarm.serverId,
          ConditionID: 'outlet-high', SubAlarmType: 'Restricted_High', AlarmDateTime: time,
          AlarmEventTime: time, AlarmEventType: 'AlarmEvent' };
        events.push(active);
      } else if (active && value < 600) {
        events.push({ ...active, AlarmEventTime: time, AlarmEventType: 'RecoverEvent' });
        active = null;
      }
      if (events.length > 200) events.splice(0, events.length - 200);
      return { value, sourceTime: time };
    },
  };
  const server = http(async (req, res, url) => {
    authorize(req);
    if (req.method !== 'POST') throw new ClientError(405, '本机供水站只接受查询。');
    const input = await body(req);
    if (url.pathname === '/api/v2/realtimedata' && req.headers.datasourcename === bindings.pressure.source &&
        Array.isArray(input.tag) && input.tag.length === 1 && input.tag[0] === bindings.pressure.tag) {
      return json(res, { errorCode: 0, data: JSON.stringify([sample]) });
    }
    if (url.pathname === '/v2/alarm/requesthandler' && input.operation === 'query_alarm' &&
        input.param?.tag_name === bindings.alarm.tag && input.param.startTime && input.param.endTime) {
      return json(res, { error_code: 200, datas: events });
    }
    throw new ClientError(404, '供水站查询与已绑定对象不匹配。');
  });
  return { fixture, server };
}
// end
