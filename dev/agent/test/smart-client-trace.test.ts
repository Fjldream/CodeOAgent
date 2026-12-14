// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import assert from 'node:assert/strict';
import test from 'node:test';
import { readContext, HttpError } from '../src/shared.ts';
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { inspectSmartAlarmRule, traceSmartClient } from '../src/smart-client-trace.ts';
// end

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
const revision = '1'.repeat(32);
test('智能客户端只沿实际选区报警来源回读保存阈值，词条歧义、无报警绑定和撤权阻断',async()=>{
  const {center,select,denied}=fixture();
  const entry = select('<el-table :data="events" />');
  const result=await inspectSmartAlarmRule(center,'session',entry,{tag:'ALM1'});
  assert.match(result.lines.join('\n'),/报警工程[\s\S]*ALM1[\s\S]*92/);
  assert.ok(result.dependencies.some(dep=>dep.projectId==='alarm'));
  await assert.rejects(inspectSmartAlarmRule(center,'session',entry,{}),{status:409});
  await assert.rejects(inspectSmartAlarmRule(center,'session',select('<p>{{ reading?.value }}</p>'),{tag:'ALM1'}),{status:409});
  denied.add('alarm');
  await assert.rejects(inspectSmartAlarmRule(center,'session',entry,{tag:'ALM1'}),{status:409});
});
// end
const file = 'src/views/Monitor.vue';
const page = `<template>
  <section><p>{{ reading?.value }}</p><p>{{ kf.usePoint('Bypass')?.value }}</p></section>
  <el-table :data="events" />
</template>
<script setup>
import { usePoint as useReading } from '@kf/client'
import * as kf from '@kf/client'
const alias = 'Outlet'
const pressure = useReading(alias)
const reading = computed(() => pressure.value)
const events = kf.useAlarms('eventApp')
const dynamic = useReading(props.alias)
function shadowed(useReading) { return useReading('Wrong') }
</script>`;

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
test('仅在当前账号有权且唯一定位到数采实例时提示上游未运行',async()=>{
  const {center,resources,denied,select}=fixture();
  const scope=select('<p>{{ reading?.value }}</p>');
  const app=resources.appResource.find(item=>item.appId==='collectionApp')!;
  Object.assign(app,{appStatus:'0'});
  assert.match((await traceSmartClient(center,'session',scope)).upstreamWarnings.join(''),/collectionApp.*未运行/);
  denied.add('io');
  assert.deepEqual((await traceSmartClient(center,'session',scope)).upstreamWarnings,[]);
});

function fixture() {
// end
  const draft = {
    kind: 'kf-ai-client', projectId: 'client', revision, files: { [file]: page, 'src/Other.vue':
      `<script setup>import {usePoint} from '@kf/client'; usePoint('Other');</script><template><div/></template>` },
    bindings: {
      variables: [
        { alias: 'Outlet', tag: 'Gauge', sourceId: 'pointRef', projectId: 'source', appId: 'pointApp', source: '数采源' },
        { alias: 'Bypass', tag: 'BypassGauge', sourceId: 'pointRef', projectId: 'source', appId: 'pointApp', source: '数采源' },
      ],
      dataSources: [
        { appId: 'pointApp', projectId: 'source', source: '数采源', point: { ref: 'pointRef' } },
        { appId: 'eventApp', projectId: 'events', source: '实时报警源', liveAlarm: { ref: 'eventRef' } },
      ],
    },
  };
  const resources = {
    appResource: [
      { appId: 'pointApp', projectId: 'source', projectType: 3, appName: '数采源', canOperate: true },
      { appId: 'collectionApp', projectId: 'io', projectType: 2, appName: '采集实例', port: 9080, canOperate: true },
      { appId: 'eventApp', projectId: 'events', projectType: 3, appName: '实时报警源', canOperate: true },
      { appId: 'alarmApp', projectId: 'alarm', projectType: 4, appName: '报警实例', canOperate: true },
    ],
    nodeProApp: [{ nodeId: 'NodeA', appPros: ['pointApp', 'collectionApp', 'eventApp', 'alarmApp'].map(appId => ({ appId })) }],
    nodeResource: [{ nodeId: 'NodeA', nodeName: 'A 节点', address: '127.0.0.1' }],
  };
  const routes: string[] = [];
  const denied = new Set<string>();
  const definitions = [
    { guid: 'source', name: '工业源', type: 'KingIOServerLinux', config: { engineeringId: 'io',
      getVariableListMethod: 'restful', restful_ip: 'localhost', restful_port: 9080 } },
    { guid: 'events', name: '事件源定义', type: 'AlarmEngineering', config: { alarmProject: '报警工程' } },
  ];
  const center = {
    async allowed(_token: string, context: { projectId: string }) { return !denied.has(context.projectId); },
    async require(token: string, context: { projectId: string }) {
      if (!await this.allowed(token, context)) throw new HttpError(403, '权限不足');
    },
    async call(_token: string, route: string, query?: Record<string, string>) {
      routes.push(route);
      if (route === '/ai-client/projects/client') {
        assert.deepEqual(query, { view: 'source' });
        return structuredClone(draft);
      }
      if (route === '/opscenter/api/v1/opsResourceData') return structuredClone(resources);
      if (route === '/dataSource/getAllDataSource') return definitions;
      if (route === '/collect/variables') return [{ tagName: 'Gauge', deviceName: '压力 PLC', regAddress: 0 },
        { tagName: 'BypassGauge', deviceName: '旁路 PLC', regAddress: 1 }];
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      if (route === '/alarm/allProjects') return [{ guid: 'alarm', name: '报警工程' }];
      if (route === '/alarm/group') return [{groupId:'one'}];
      if (route === '/alarm/tags') return [{ID:'1',Name:'ALM1',groupId:'one',AlarmEnable:true,
        Type:2,AlarmItem:{ID:'1',AlarmEnable:true,LimitEnable:true,HiEnable:true,HiLimit:92,
          HiHiEnable:false,LoEnable:false,LoLoEnable:false,LimitAlarmDeadEnable:false,LimitAlarmDelayEnable:false}},
        {ID:'2',Name:'ALM2',groupId:'one'}];
      // end
      if (route === '/projectGroup') return [{ guid: 'calcGroup' }];
      if (route === '/calculation/project') return [{ guid: 'calc', name: '计算工程' }];
      if (route === '/calculation/projectJsonData') {
        if (query?.type === 'dataAccess') return [{ name: 'In', connectName: '工业源', serverName: '数采源', type: 'KingIOServerLinux' }];
        if (query?.type === 'globalVars') return [{ name: 'Mapped', type: 'IO_Number', TagName: 'Gauge',
          dataSourceName: 'In', dataSourceType: 'KingIOServerLinux' }];
        if (query?.type === 'periods') return [{ GUID: 'period', name: '周期计算' }];
        if (query?.type === 'dataChanges') return [{ GUID: 'change', name: '词典变化' }];
        return [];
      }
      if (route === '/calculation/scriptSearch') {
        if (query?.searchPattern === 'Gauge') return [{ GUID:'period', type:'periods', line:5, originalData:{name:'周期计算'} }];
        if (query?.searchPattern === 'Mapped') return [{ GUID:'change', type:'dataChanges', line:3, originalData:{name:'词典变化'} }];
        return [];
      }
      throw Error('测试未实现路由 ' + route);
    },
  };
  const select = (text?: string, dirty = false) => readContext({ kind: 'smart-client', projectId: 'client', dirty,
    smartClient: { revision, file, ...(text && { start: page.indexOf(text), end: page.indexOf(text) + text.length }) } });
  return { center, draft, resources, routes, denied, select };
}

test('选区经模板绑定核对本卡片的点、来源节点、数采地址零和计算脚本候选，不打开脚本编辑锁', async () => {
  const { center, select, routes } = fixture();
  const result = await traceSmartClient(center, 'session', select('<p>{{ reading?.value }}</p>'));
  assert.equal(result.revision, revision);
  assert.deepEqual(result.references.map(row => row.alias), ['Outlet'], result.lines.join('\n'));
  assert.equal(result.bindings.length, 1);
  const [binding] = result.bindings;
  assert.deepEqual(binding.source, { projectId: 'source', appId: 'pointApp', appName: '数采源', nodeId: 'NodeA', nodeName: 'A 节点' });
  assert.deepEqual(binding.collection, { projectId: 'io', device: '压力 PLC', address: '0', appId: 'collectionApp', nodeId: 'NodeA' });
  assert.deepEqual(binding.calculations.map(row => [row.scriptId, row.direction, row.line]), [
    ['change', 'candidate', 3], ['period', 'candidate', 5],
  ]);
  assert.ok(!routes.includes('/calculation/scriptData'));
  assert.match(result.lines.join('\n'), /地址 `0`/);
  assert.doesNotMatch(result.lines.join('\n'), /Bypass|Other|实时报警源|Wrong|props\.alias/);
  assert.equal(routes.filter(route => route === '/ai-client/projects/client').length, 2);
  assert.equal(routes.filter(route => route === '/opscenter/api/v1/opsResourceData').length, 2);
});

test('核对行内 SDK 与报警来源，整文件遇到动态变量名保留缺口', async () => {
  const { center, select } = fixture();
  const inline = await traceSmartClient(center, 'session', select("<p>{{ kf.usePoint('Bypass')?.value }}</p>"));
  assert.deepEqual(inline.references.map(row => row.alias), ['Bypass'], inline.lines.join('\n'));
  const alarm = await traceSmartClient(center, 'session', select('<el-table :data="events" />'));
  assert.deepEqual(alarm.bindings[0]?.alarm, { projectId: 'alarm', project: '报警工程', appId: 'alarmApp', nodeId: 'NodeA' });
  const whole = await traceSmartClient(center, 'session', select());
  assert.ok(whole.gaps.some(gap => gap.includes('工程变量名由运行时决定')));
  assert.ok(whole.references.every(reference => reference.alias !== 'Wrong'));
});

test('脏选区、版本变化和不再可见的来源不会冒充已验证的链路', async () => {
  const { center, denied, draft, resources, routes, select } = fixture();
  const selection = '<p>{{ reading?.value }}</p>';
  const dirty = await traceSmartClient(center, 'session', select(selection, true));
  assert.equal(dirty.references.length, 0);
  assert.match(dirty.lines.join('\n'), /工作台存在未保存的修改/);
  assert.ok(!routes.includes('/opscenter/api/v1/opsResourceData'));
  denied.add('source');
  const hidden = await traceSmartClient(center, 'session', select(selection));
  assert.equal(hidden.bindings.length, 0);
  assert.doesNotMatch(hidden.lines.join('\n'), /Gauge|压力 PLC|数采源/);
  denied.delete('source');
  const otherNode = { nodeId: 'NodeB', appPros: [{ appId: 'pointApp' }] };
  resources.nodeProApp.push(otherNode);
  const ambiguous = await traceSmartClient(center, 'session', select(selection));
  assert.equal(ambiguous.bindings.length, 0);
  resources.nodeProApp.pop();
  const original = center.call.bind(center);
  let reads = 0;
  center.call = async (token, route, query) => {
    if (route === '/ai-client/projects/client' && ++reads === 2) draft.revision = '2'.repeat(32);
    return original(token, route, query);
  };
  await assert.rejects(traceSmartClient(center, 'session', select(selection)), (error: HttpError) => error.status === 409);
});
// end
