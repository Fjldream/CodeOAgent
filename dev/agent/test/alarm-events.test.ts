// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { once } from 'node:events';
import {
  cycles,
  eventAnswer,
  eventInstance,
  eventJournal,
  nativeEvent,
  readAppEvents,
} from '../src/alarm-events.ts';
import { projectContext } from '../src/alarm-rule.ts';
const scope = { app: 'StationAlarm', name: 'Pressure', tagId: 'pressure-id' };
const start = '2026-01-12 09:07:11',
  end = '2026-01-12 09:09:34';
const packet = {
  N: scope.name,
  TagID: scope.tagId,
  ConditionID: 'high-limit',
  AlarmType: 2,
  AlarmServerID: scope.app,
  AlarmEventType: 'RecoverEvent',
  AlarmDateTime: start,
  AlarmEventTime: end,
};
const offset = '+08:00';
function fields() {
  const row = Array<string>(36).fill('');
  for (const [i, v] of Object.entries({
    1: scope.name,
    4: 'Restricted_High',
    12: 'high-limit',
    13: scope.tagId,
    15: 'AlarmEvent',
    16: start,
    17: 'AlarmEvent',
    19: start,
    26: scope.app,
  }))
    row[Number(i)] = v;
  return row;
}
test('实际恢复报文自带本次发生时间，初始活动列表和确认报文不能充作恢复', () => {
  const event = nativeEvent(packet, scope, '事件订阅', offset)!;
  assert.equal(event.onset, '2026-01-12T01:07:11.000Z');
  assert.equal(event.recovery, '2026-01-12T01:09:34.000Z');
  const active = nativeEvent(fields().join(','), scope, '活动列表', offset)!;
  assert.equal(active.recovery, undefined);
  assert.deepEqual(cycles([event, active]), [event]);
  assert.equal(nativeEvent(packet, scope, '活动列表', offset), undefined);
  for (const change of [
    { AlarmServerID: 'other' },
    { TagID: 'renamed' },
    { AlarmEventType: 'AckEvent' },
    { AlarmEventTime: 'bad' },
    { AlarmDateTime: '2026-01-13 09:09:34' },
  ])
    assert.equal(nativeEvent({ ...packet, ...change }, scope, '事件订阅', offset), undefined);
});

function deployment(port: number) {
  return {
    appResource: [
      {
        appId: 'a',
        appName: scope.app,
        projectId: 'p',
        projectName: 'Station',
        projectType: 4,
        canOperate: true,
        port,
      },
    ],
    nodeProApp: [{ nodeId: 'n', appPros: [{ appId: 'a' }] }],
    nodeResource: [{ nodeId: 'n', address: '127.0.0.1' }],
  };
}
const entry = projectContext('alarm', 'p');

test('共享端口、撤回实例权限和模糊实例均不能产生查询目标', () => {
  const data = deployment(8000);
  assert.equal(eventInstance(data, entry, 4).origin, 'http://127.0.0.1:8000');
  data.appResource[0].canOperate = false;
  assert.throws(() => eventInstance(data, entry, 4));
  data.appResource[0].canOperate = true;
  data.appResource.push({ ...data.appResource[0], appId: 'other', appName: 'otherApp' });
  data.nodeProApp[0].appPros.push({ appId: 'other' });
  assert.throws(() => eventInstance(data, entry, 4));
  assert.throws(() => eventInstance(data, entry, 4, 'a'));
});

test('普通账号经原生请求入口读取历史与活动列表；历史接口拒绝时仍返回现场查询范围', async (t) => {
  const calls: string[] = [];
  let history = true,
    move = false,
    reads = 0;
  const http = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, 'Bearer regular-test');
    const parts = [];
    for await (const part of req) parts.push(part);
    const { operation } = JSON.parse(Buffer.concat(parts).toString());
    calls.push(operation);
    const c = fields(),
      time = new Date(Date.now() - 3600000).toISOString(),
      recovery = new Date(Date.now() - 1800000).toISOString();
    c[15] = c[17] = 'RecoverEvent';
    c[16] = time;
    c[19] = recovery;
    if (operation === 'query_alarm' && !history) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error_code: -1, message: '不支持的查询历史，请直接查询数据库' }));
      return;
    }
    res.end(JSON.stringify({ error_code: 200, datas: operation === 'query_alarm' ? [c.join(',')] : [] }));
  });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(() => http.close());
  const data = deployment((http.address() as any).port);
  const reader = {
    async require() {},
    async allowed() {
      return true;
    },
    async call(_t: string, path: string) {
      if (path.endsWith('/allTags')) return [{ Name: scope.name, ID: scope.tagId }];
      if (path.endsWith('/opsResourceData')) {
        reads++;
        return move && reads % 2 === 0 ? deployment(data.appResource[0].port + 1) : data;
      }
      if (path.endsWith('/displayAppListStatus'))
        return [{ appId: 'a', nodeId: 'n', appStatus: 'running', appDeployStatus: 1 }];
      if (path.endsWith('/systemConfig')) return { saveAlarmData: false };
      if (path.endsWith('/allProjects')) return [{ guid: 'p', name: 'Station' }];
      if (path.endsWith('/getAllDataSource')) return [];
      throw Error(path);
    },
  };
  const read = () =>
    readAppEvents(reader, 'regular-test', entry, scope.name, undefined, AbortSignal.timeout(10000), offset);
  const first = await read();
  assert.ok(first.rows[0].recovery);
  assert.ok(first.history);
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  eventJournal(db, 'u', first);
  history = false;
  const empty = await read();
  assert.ok(empty.unsupported && empty.active);
  assert.match(eventAnswer(empty, offset), /没有活动报警/);
  assert.match(eventAnswer(empty, offset, eventJournal(db, 'u', empty)), /此前从同一实例/);
  assert.deepEqual(eventJournal(db, 'another', empty), []);
  assert.deepEqual(eventJournal(db, 'u', { ...empty, target: { ...empty.target, appId: 'another' } }), []);
  move = true;
  await assert.rejects(read, /部署发生变化/);
  assert.deepEqual(new Set(calls), new Set(['query_alarm', 'query_init_alarm']));
});
// end
