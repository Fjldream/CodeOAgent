// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import assert from 'node:assert/strict';
import { Store } from '../../src/store.ts';
import { handoff } from '../../src/plan-handoff.ts';
import { project, type Reader, type Role } from '../../src/handoff-catalog.ts';
import { HttpError } from '../../src/shared.ts';
export function station(partial: boolean, path = ':memory:') {
  const owner = 'regular',
    token = 'ordinary';
  let store = new Store(path);
  const plan = store.createPlan(owner, '供水站');
  const ids = { collection: 'io', datasource: 'rt', calculation: 'calc', alarm: 'alarm' };
  const catalog: Record<string, string[][]> = {
    collect: [
      ['io', 'WaterIO'],
      ['secondIO', 'OtherIO'],
    ],
    dataSource: [['rt', 'WaterRT']],
    calculation: [
      ['calc', 'WaterCalc'],
      ['calc2', 'WaterCalcBackup'],
      ['other', 'OtherTenantCalc'],
    ],
    alarm: [['alarm', 'WaterAlarm']],
  };
  const fixture = {
    upstream: partial ? 'io' : '',
    alarm: partial,
    calc: false,
    calcAlias: 'RtCalc',
    script: '',
    alarmTag: 'P_OUT',
    alarmRead: true,
  };
  const denied = new Set<string>(),
    requests: string[] = [];
  const reader: Reader = {
    async allowed(_, c) {
      return (
        !denied.has(c.projectId) &&
        Object.entries(catalog).some(
          ([directory, entries]) =>
            directory ===
              (
                {
                  collection: 'collect',
                  datasource: 'dataSource',
                  alarm: 'alarm',
                  calculation: 'calculation',
                  request: 'calculation',
                  period: 'calculation',
                } as any
              )[c.kind] && entries.some(([id]) => id === c.projectId),
        )
      );
    },
    async require(t, c) {
      if (!(await reader.allowed(t, c))) throw new HttpError(403, '不可读');
    },
    async call(_, route, q = {}, body) {
      requests.push(route);
      assert.equal(body, undefined, '工程配置只能读取');
      if (route === '/projectGroup') return [{ guid: 'group-' + q.projectType }];
      if (route.endsWith('/project'))
        return catalog[route.split('/')[1]].map(([guid, name]) => ({ guid, name }));
      if (route.endsWith('/getAllDataSource'))
        return [
          {
            guid: 'rt',
            name: 'WaterRT',
            type: 'KingIOServer',
            config: { engineeringId: fixture.upstream, dataType: [1] },
          },
        ];
      if (route === '/alarm/dataSource') {
        if (!fixture.alarmRead) throw new HttpError(502, '读取中断');
        return fixture.alarm ? { In: { name: 'RtAlarm', dm_guid: 'rt', dm_name: 'WaterRT' } } : {};
      }
      if (route === '/alarm/group') return [{ groupId: 'dictionary' }];
      if (route === '/alarm/tags')
        return fixture.alarm
          ? [{ DataSourceName: 'RtAlarm', Name: fixture.alarmTag, ID: 'rule', groupId: 'dictionary' }]
          : [];
      if (route === '/calculation/projectJsonData') {
        if (q.type === 'dataAccess')
          return (q.projectId === 'calc' && fixture.calc) || q.projectId === 'other'
            ? [{ name: fixture.calcAlias, connectName: 'WaterRT', type: 'KingIOServer' }]
            : [];
        if (q.type === 'APIs') return fixture.script ? [{ GUID: 'req', name: 'Result' }] : [];
        if (q.type === 'globalVars' && q.projectId === 'calc' && fixture.calc)
          return [
            {
              name: 'PRESSURE',
              id: 'v',
              type: 'IO_Number',
              dataSourceName: fixture.calcAlias,
              dataSourceType: 'KingIOServer',
              TagName: 'P_OUT',
            },
          ];
        return [];
      }
      if (route === '/calculation/scriptData') return { context: fixture.script };
      if (route === '/collect/variables')
        return q.projectId === 'io'
          ? [
              { deviceName: 'SimPLC', tagName: 'P_OUT', regAddress: '1', accessType: 0 },
              { deviceName: 'SimPLC', tagName: 'P_AVG', regAddress: '2', accessType: 2 },
            ]
          : [];
      throw Error('unexpected ' + route);
    },
    async runtimeAccess(_, c) {
      return denied.has('instance')
        ? []
        : [{ appId: c.projectId + '-app', nodeId: 'node-1', name: c.projectId + '-instance' }];
    },
    async evidence() {
      return null;
    },
  };
  const permit = async (row: any) => {
    const deps = [JSON.parse(row.context), ...JSON.parse(row.dependencies ?? '[]')];
    for (const d of deps)
      if (!(await reader.allowed(token, d)) || (d.runtimeApp && denied.has('instance'))) return false;
    return true;
  };
  const run = (kind: Role, action: string, fields: Record<string, any> = {}, id = ids[kind]) =>
    handoff(reader, store, owner, token, plan.id, { context: project(kind, id), action, ...fields }, permit);
  const confirm = () => run('alarm', 'confirm', { version: 0, members: ids });
  return {
    fixture,
    catalog,
    denied,
    plan,
    owner,
    reader,
    requests,
    ids,
    permit,
    run,
    confirm,
    get store() {
      return store;
    },
    reopen() {
      store.db.close();
      store = new Store(path);
    },
  };
}
// end
