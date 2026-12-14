// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { captureRoute, captureResult } from '../src/calc-result.ts';
import type { Center } from '../src/center.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rememberMonitor } from '../src/handoff-receipts.ts';
import { handoff } from '../src/plan-handoff.ts';
import { project } from '../src/handoff-catalog.ts';
import { priorScope, connectEnvironment, selectTarget } from '../src/solution-script.ts';
import { deliveredBodies } from '../src/handoff-scripts.ts';

import { station } from './fixtures/handoff-station.ts';
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
test('智能客户端可接手续查同一方案，确认后跨入口保留，撤权后隐藏', async t => {
  const stationFixture = station(true);
  t.after(() => stationFixture.store.db.close());
  const allowed = stationFixture.reader.allowed;
  const call = stationFixture.reader.call;
  stationFixture.reader.allowed = async (token, context) => context.kind === 'smart-client'
    ? context.projectId === 'dashboard' && !stationFixture.denied.has(context.projectId) : allowed(token, context);
  stationFixture.reader.call = async (token, route, ...args) => {
    if (route === '/ai-client/projects') return [{projectId:'dashboard', name:'工作台', hasProjectPermission:true}];
    if (route === '/ai-client/projects/dashboard') return {projectId:'dashboard', bindings:{dataSources:[
      {projectId:'rt',appId:'water-app',source:'WaterRTApp',point:{ref:'pressure-source'}}], variables:[
      {projectId:'rt',appId:'water-app',sourceId:'pressure-source',tag:'P_OUT',alias:'出口读数',ref:'pressure'}]}};
    return call(token, route, ...args);
  };
  const discover = await stationFixture.run('smart-client','discover',{},'dashboard');
  assert.equal(discover.choices!.find(choice => choice.kind === 'smart-client')!.selected,'dashboard');
  assert.equal(discover.choices!.find(choice => choice.kind === 'datasource')!.selected,'rt');
  const confirmed = await stationFixture.run('smart-client','confirm',{
    version:0, members:{...stationFixture.ids,'smart-client':['dashboard']},
  },'dashboard');
  assert.equal(confirmed.members!.find(member => member.kind==='smart-client')?.projectId,'dashboard');
  assert.equal((await stationFixture.run('alarm','status')).members!.find(member => member.kind==='smart-client')?.name,'工作台');
  stationFixture.denied.add('dashboard');
  const restricted = await stationFixture.run('alarm','status');
  assert.ok(restricted.locked!.includes('smart-client'));
  assert.doesNotMatch(JSON.stringify(restricted),/dashboard|工作台|出口读数/);
});
// end
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
test('报警保存两条独立引用时，两组数据源及其数采工程都可预填', async (t) => {
  const f = station(true);
  t.after(() => f.store.db.close());
  f.catalog.dataSource.push(['rt2', 'OtherRT']);
  const read = f.reader.call.bind(f.reader);
  f.reader.call = async (token, path, ...args) => {
    const result = await read(token, path, ...args);
    if (path === '/alarm/dataSource')
      return { ...result, Second: { name: 'Aux', dm_guid: 'rt2', dm_name: 'OtherRT' } };
    if (path === '/dataSource/getAllDataSource')
      return [...result, { guid: 'rt2', name: 'OtherRT', type: 'KingIOServer',
        config: { engineeringId: 'secondIO', dataType: [1] } }];
    return result;
  };
  const result = await f.run('alarm', 'discover');
  const selected = (kind: string) => result.choices!.find((row) => row.kind === kind)!.selectedIds.sort();
  assert.deepEqual(selected('datasource'), ['rt', 'rt2']);
  assert.deepEqual(selected('collection'), ['io', 'secondIO']);
});

test('每类多选、重开、切换核对工程、隐藏撤权成员和兼容旧清单', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kf-multi-projects-'));
  const f = station(true, join(dir, 'plan.sqlite'));
  t.after(() => { f.store.db.close(); rmSync(dir, { recursive: true, force: true }); });
  f.catalog.dataSource.push(['rt2', 'OtherRT']);
  f.catalog.alarm.push(['alarm2', 'OtherAlarm']);
  f.fixture.calc = true;
  const members = { collection: ['io', 'secondIO'], datasource: ['rt', 'rt2'],
    calculation: ['calc', 'calc2'], alarm: ['alarm', 'alarm2'] };
  const fromRoster = await f.run('alarm', 'discover', {roster:'WaterCalc,WaterCalcBackup'});
  assert.deepEqual(fromRoster.choices!.find((r) => r.kind === 'calculation')!.selectedIds.sort(), ['calc','calc2']);
  const saved = await f.run('alarm', 'confirm', { version: 0, members });
  assert.equal(saved.members!.length, 4);
  assert.deepEqual(saved.extras!.map((m) => m.projectId), ['secondIO', 'rt2', 'calc2', 'alarm2']);
  const secondaryTarget = {projectId:'secondIO',appId:'secondIO-app',appName:'secondary-io',
    tag:'P_OUT',nodeId:'node-1',port:'61001',ip:'127.0.0.1',osType:'Linux'};
  const ctx = project('collection','secondIO');
  const {monitorTicket} = rememberMonitor(f.store,f.owner,f.plan.chatId,ctx,secondaryTarget);
  assert.ok(monitorTicket);
  rememberMonitor(f.store,f.owner,f.plan.chatId,ctx,secondaryTarget,monitorTicket,
    {at:new Date().toISOString(),time:'10:00:00',quality:192,value:10});
  assert.doesNotMatch(JSON.stringify((await f.run('alarm','status')).runtimeReceipts), /secondary-io/);
  f.reopen();
  const preview = await f.run('calculation', 'discover', {}, 'calc2');
  for (const row of preview.choices!) assert.deepEqual(row.selectedIds.sort(), [...members[row.kind]].sort());
  const use = (id: string, version: number) => f.run('alarm', 'focus', {
    version, inspectProject: {kind: 'calculation', projectId: id},
  });
  const second = await use('calc2', saved.version);
  assert.equal(second.steps!.find((s) => s.key === 'calculation')!.status, '待配置');
  assert.ok(second.next!.includes('WaterCalcBackup'));
  assert.equal((await f.run('datasource', 'status')).members!.find((m) => m.kind === 'calculation')!.projectId, 'calc2');
  const first = await use('calc', second.version);
  assert.equal(first.steps!.find((s) => s.key === 'calculation')!.status, '已回读');
  await assert.rejects(use('other', first.version));
  await assert.rejects(f.run('alarm','confirm',{version:first.version, members:{...members, alarm:['alarm2']}}));
  assert.equal((await f.run('alarm','status')).version, first.version);
  f.denied.add('calc2');
  const restricted = await f.run('alarm', 'discover');
  assert.deepEqual(restricted.locked, ['calculation']);
  assert.doesNotMatch(JSON.stringify(restricted), /WaterCalcBackup|"calc2"/);
  await assert.rejects(f.run('alarm','confirm',{version:first.version,members}), /候选已不可读/);
  const partial = await f.run('alarm','confirm',{version:first.version, members:{
    ...members, collection:['io'], calculation:['calc'], datasource:[],
  }});
  assert.equal(partial.extras!.length, 1);
  f.denied.clear();
  const legacy = await f.run('alarm','confirm',{version:partial.version,members:f.ids});
  assert.deepEqual(legacy.extras!.map((m) => m.projectId).sort(), ['alarm2','calc2']);
  const removed = await f.run('alarm','confirm',{version:legacy.version,members:{
    ...members, calculation:['calc'], collection:['io'], datasource:['rt'], alarm:['alarm'],
  }});
  assert.equal(removed.extras!.length, 0);
  assert.equal((await f.run('calculation','status',{},'calc2')).membership, 'outside');
});
// end
test('供水站半成品：报警标识、源定义、数采变量合成实际输入路径，共用消费端保持候选', async () => {
  const f = station(true),
    preview = await f.run('alarm', 'discover');
  assert.equal(preview.choices!.find((r) => r.kind === 'datasource')!.selected, 'rt');
  assert.match(preview.choices!.find((r) => r.kind === 'datasource')!.options[0].reasons.join(), /RtAlarm/);
  assert.equal(preview.choices!.find((r) => r.kind === 'collection')!.selected, 'io');
  const b = await f.confirm();
  assert.deepEqual(
    b.members!.map((m) => m.projectId),
    Object.values(f.ids),
  );
  assert.match(b.steps!.find((s) => s.key === 'alarmPoint')!.detail, /RtAlarm \/ P_OUT/);
  assert.match(b.steps!.find((s) => s.key === 'point')!.detail, /SimPLC \/ P_OUT \/ 地址 1/);
  assert.match(b.next!, /WaterCalc/);
  assert.equal(b.subscription, '待实测');
  const outside = await f.run('calculation', 'status', {}, 'other');
  assert.deepEqual(outside, { version: 1, membership: 'outside' });
  const included = await f.run('calculation', 'include', { version: 1 }, 'other');
  assert.equal(included.members!.find((m) => m.kind === 'calculation')!.projectId, 'calc');
  assert.equal(included.extras![0].projectId, 'other');
});
test('四类已建未绑，只追问计算；整组确认、原生保存后逐跳推进，重开 SQLite 和切换入口保持点与实例', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kf-takeover-'));
  const f = station(false, join(dir, 'personal.sqlite'));
  t.after(() => {
    f.store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const proposal = await f.run('alarm', 'discover');
  assert.deepEqual(
    proposal.choices!.filter((r) => r.ambiguous).map((r) => r.kind),
    ['calculation'],
  );
  assert.deepEqual(
    proposal.choices!.map((r) => r.selected),
    ['io', 'rt', '', 'alarm'],
  );
  const checked = await f.run('alarm', 'discover', {
    roster: 'WaterRT，WaterIO，WaterCalc，WaterAlarm，Unknown',
  });
  assert.deepEqual(checked.unmatched, ['Unknown']);
  assert.equal(checked.choices!.find((r) => r.kind === 'calculation')!.selected, 'calc');
  const b = await f.confirm();
  for (const key of ['upstream', 'alarm', 'calculation'])
    assert.equal(b.steps!.find((s) => s.key === key)!.status, '待配置');
  assert.match(b.next!, /WaterRT.*WaterIO/);
  await assert.rejects(f.run('alarm', 'confirm', { version: 0, members: f.ids }), /已更新/);
  f.fixture.upstream = 'io';
  const saved = await f.run('datasource', 'status');
  assert.match(saved.steps![0].detail, /WaterRT（rt） → WaterIO（io）/);
  assert.equal(saved.steps![0].status, '已回读');
  assert.match(saved.next!, /WaterCalc/);
  const focus = await f.run('datasource', 'focus', {
    version: saved.version,
    point: 'P_OUT',
    output: 'P_AVG',
    appId: 'calc-app',
  });
  f.reopen();
  const restored = await f.run('collection', 'status');
  assert.equal(restored.point, 'P_OUT');
  assert.equal(restored.output, 'P_AVG');
  assert.equal(restored.app?.nodeId, 'node-1');
  assert.equal(restored.app?.appId, 'calc-app');
  assert.equal(restored.next, focus.next);
  f.fixture.alarm = true;
  f.fixture.calc = true;
  const ready = await f.run('calculation', 'status');
  const bridge = await f.run('calculation', 'bridge', { version: ready.version, chatId: f.plan.chatId });
  assert.deepEqual(bridge.flow!.uses, [
    { sourceId: 'rt', point: 'P_OUT', direction: 'read' },
    { sourceId: 'rt', point: 'P_AVG', direction: 'write' },
  ]);
  const scope = priorScope(f.store, f.owner, f.plan.chatId)!;
  assert.equal(scope.anchor.id, bridge.runId);
  assert.equal(selectTarget(bridge.flow!, project('calculation', 'calc')), 'calc');
  const env: any = {
    sourceIds: new Map([['@src', 'rt']]),
    fieldTypes: new Map(),
    summary: { bindings: [{ kind: 'point', ref: '@in', sourceRef: '@src', read: true }] },
    bindings: new Map([['@in', { name: 'P_OUT' }]]),
  };
  assert.deepEqual(connectEnvironment(bridge.flow!, env).bindings[0].observedUse, ['read']);
  const delivery = f.store.run(f.owner, bridge.runId!);
  const run = 'js-generation';
  f.store.start(f.owner, f.plan.chatId, run, '生成 JS', project('calculation', 'calc'), 'ask');
  f.store.finish(run, 'done', '已生成', {
    ...JSON.parse(String(delivery.evidence)),
    scope: undefined,
    solutionScript: {
      anchor: bridge.runId,
      target: 'calc',
      phase: 'delivered',
      businessSuites: [
        { host: 'request', samples: [{ kind: 'normal', input: {}, response: { x: 42 }, writes: [] }] },
      ],
      deliveredBodies: deliveredBodies([{ host: 'request', code: 'OutParam.x=42;' }]),
    },
  });
  const js = await f.run('alarm', 'status');
  assert.deepEqual(
    [js.calcStatus!.delivery, js.calcStatus!.saved, js.calcStatus!.runtime],
    ['JS 已交付', '待完成', '待实测'],
  );
  f.fixture.script = 'OutParam.x=42;\r\n';
  const native = await f.run('alarm', 'status');
  assert.equal(native.calcStatus!.saved, 'KF 已保存');
  assert.equal(native.calcStatus!.runtime, '待实测');
  const app = {
    projectType: 0,
    projectId: 'calc',
    appId: 'calc-app',
    appName: 'calc-instance',
    port: 20500,
    canOperate: true,
  };
  const ctx = { kind: 'request' as const, projectId: 'calc', object: 'req', dirty: false };
  const call = f.reader.call;
  f.reader.call = async (t, path, q, body) => {
    if (path.endsWith('opsResourceData'))
      return {
        appResource: [app],
        nodeResource: [{ nodeId: 'node-1', address: '127.0.0.1' }],
        nodeProApp: [{ nodeId: 'node-1', appPros: [app] }],
      };
    if (path.endsWith('displayAppListStatus'))
      return [{ appId: app.appId, nodeId: 'node-1', appDeployStatus: 1, appStatus: 'running' }];
    return call(t, path, q, body);
  };
  f.reader.evidence = async () => ({
    ...JSON.parse(String(delivery.evidence)),
    title: '请求式脚本 / Result',
    digest: createHash('sha256').update(f.fixture.script).digest('hex'),
  });
  const route = await captureRoute(f.reader as Center, 'ordinary', ctx, app.appId);
  const capture = (id: string, value: number) => {
    const now = Date.now();
    const receipt = captureResult(
      route,
      {
        url: route.urls[0],
        method: 'POST',
        type: 'normal',
        status: 200,
        at: new Date(now).toISOString(),
        input: {},
        output: { x: value },
      },
      now,
      now,
      '',
    );
    f.store.db
      .prepare('INSERT INTO calc_captures VALUES(?,?,?,?,?,?,?,?)')
      .run(
        id,
        f.plan.chatId,
        'request',
        'calc',
        'req',
        JSON.stringify(ctx),
        JSON.stringify(route.dependencies),
        JSON.stringify(receipt),
      );
  };
  capture('matched-reply', 42);
  assert.equal((await f.run('collection', 'status')).calcStatus!.runtime, '目标 App 已验证');
  capture('different-reply', 41);
  const changed = await f.run('datasource', 'status');
  assert.equal(changed.calcStatus!.runtime, '待实测');
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  assert.ok(changed.runtimeReceipts!.some((line) => line.includes('different-reply')));
  capture('current-before-output-move',42);
  assert.equal((await f.run('calculation','status')).calcStatus!.runtime,'目标 App 已验证');
  const currentRead=f.reader.call;
  f.reader.call=async (...args)=>{
    const data=await currentRead(...args);
    if(args[1]==='/collect/variables') for(const p of data) if(p.tagName==='P_AVG') p.regAddress='3';
    return data;
  };
  const moved=await f.run('datasource','status');
  assert.match(moved.calcStatus!.runtime,/待复核/);
  assert.match(moved.calcStatus!.delivery,/待复核/);
  assert.ok(moved.calcStatus!.receipts.some(line=>line.includes('current-before-output-move')));
  const write=moved.steps!.find(s=>s.key==='writeback')!;
  const acknowledged=await f.run('calculation','ack',{version:moved.version,ack:write.key,signature:write.signature});
  assert.ok(acknowledged.canBridge);
  assert.match(acknowledged.calcStatus!.runtime,/待复核/);
// end
  assert.equal(changed.subscription, '待实测');
});
test('换绑保留原证据，只复核相关跳；撤权隐藏名称、点位和实例，确认时复查访问', async () => {
  const f = station(true);
  f.fixture.calc = true;
  await f.run('alarm', 'discover');
  f.denied.add('calc');
  await assert.rejects(f.confirm(), /候选已不可读/);
  assert.equal((await f.run('alarm', 'status')).version, 0);
  f.denied.clear();
  await f.confirm();
  f.fixture.upstream = 'secondIO';
  const rebind = await f.run('alarm', 'status');
  assert.equal(rebind.steps![0].status, '待复核');
  assert.match(rebind.steps![0].detail, /secondIO/);
  assert.equal(rebind.steps!.find((s) => s.key === 'alarm')!.status, '已回读');
  assert.equal(rebind.steps!.find((s) => s.key === 'calculation')!.status, '已回读');
  assert.ok(rebind.history!.some((r) => r.detail.includes('WaterIO（io）')));
  f.fixture.upstream = 'io';
  const restored = await f.run('collection', 'status');
  assert.equal(restored.steps![0].status, '待复核');
  await assert.rejects(f.run('collection', 'ack', { ack: 'upstream', version: 1, signature: 'wrong' }));
  const ack = await f.run('collection', 'ack', {
    ack: 'upstream',
    version: 1,
    signature: restored.steps![0].signature,
  });
  assert.equal(ack.steps![0].status, '已回读');
  f.denied.add('io');
  const restricted = await f.run('alarm', 'status');
  assert.deepEqual(restricted.locked, ['collection']);
  assert.doesNotMatch(JSON.stringify(restricted), /WaterIO|SimPLC/);
  await assert.rejects(f.run('collection', 'status'));
  await assert.rejects(
    handoff(
      f.reader,
      f.store,
      'other',
      'ordinary',
      f.plan.id,
      { action: 'status', context: project('alarm', 'alarm') },
      f.permit,
    ),
  );
});
test('目录缺证、部分归属与实例撤权分别处理；切到另一个人的方案不能交接', async () => {
  const f = station(false);
  const b = await f.run('alarm', 'confirm', { version: 0, members: { ...f.ids, calculation: '' } });
  assert.equal(b.members!.length, 3);
  assert.equal(b.steps!.find((s) => s.key === 'calculation')!.state, '待确认');
  const v = await f.run('collection', 'focus', { version: 1, point: 'P_OUT', output: '', appId: 'io-app' });
  f.denied.add('instance');
  f.fixture.alarmRead = false;
  const r = await f.run('datasource', 'status');
  assert.equal(r.appPending, true);
  assert.equal(r.app, undefined);
  assert.equal(r.steps!.find((s) => s.key === 'alarm')!.state, '待复核');
  const other = f.store.createPlan(f.owner, '第二方案');
  await assert.rejects(f.run('alarm', 'bridge', { version: v.version, chatId: other.chatId }), /对话不属于/);
});

test('双入口并行回读与权限变化后保留未受影响的当前步骤', async () => {
  const f = station(false);
  await f.confirm();
  f.fixture.upstream = 'io';
  const [rt, io] = await Promise.all([f.run('datasource', 'status'), f.run('collection', 'status')]);
  assert.equal(rt.steps![0].status, '已回读');
  assert.deepEqual(rt.steps, io.steps);
  assert.equal(f.store.plan(f.owner, f.plan.id).revision, 1);
  f.fixture.alarmRead = false;
  const gap = await f.run('collection', 'status');
  assert.equal(gap.steps![0].status, '已回读');
  assert.equal(gap.steps!.find((s) => s.key === 'alarm')!.status, '待复核');
});

test('已有数采监视与读源回执跨入口归档，实时订阅独立待验，撤销实例权限后隐藏', async () => {
  const f = station(true);
  f.fixture.calc = true;
  await f.confirm();
  const ctx = project('collection', 'io');
  const target = {
    projectId: 'io',
    appId: 'io-app',
    appName: 'io-instance',
    tag: 'P_OUT',
    nodeId: 'node-1',
    port: '61000',
    ip: '127.0.0.1',
    osType: 'Linux',
  };
  const { monitorTicket } = rememberMonitor(f.store, f.owner, f.plan.chatId, ctx, target);
  const sample = { at: new Date().toISOString(), time: '2026-11-24 10:00:01', quality: 192, value: 500 };
  assert.throws(() =>
    rememberMonitor(
      f.store,
      f.owner,
      f.plan.chatId,
      ctx,
      { ...target, port: '61001' },
      monitorTicket,
      sample,
    ),
  );
  rememberMonitor(f.store, f.owner, f.plan.chatId, ctx, target, monitorTicket, sample);
  assert.throws(() => rememberMonitor(f.store, f.owner, f.plan.chatId, ctx, target, monitorTicket, sample));
  f.store.db
    .prepare('INSERT INTO connection_receipts VALUES(?,?,?,?,?,?)')
    .run(
      f.plan.chatId,
      'calc',
      'RtCalc',
      JSON.stringify(project('calculation', 'calc')),
      JSON.stringify([
        project('datasource', 'rt'),
        { ...project('calculation', 'calc'), runtimeApp: 'calc-app', runtimeNode: 'node-1' },
      ]),
      JSON.stringify({
        at: Date.now(),
        appId: 'calc-app',
        appName: 'calc-instance',
        detail: '读源 P_OUT = 500',
      }),
    );
  const b = await f.run('alarm', 'status');
  assert.match(b.runtimeReceipts!.join(), /值 500/);
  assert.match(b.runtimeReceipts!.join(), /读源 P_OUT = 500/);
  assert.equal(b.subscription, '待实测');
  f.denied.add('instance');
  const hidden = await f.run('datasource', 'status');
  assert.doesNotMatch(JSON.stringify(hidden), /值 500|读源 P_OUT = 500/);
});
// end
