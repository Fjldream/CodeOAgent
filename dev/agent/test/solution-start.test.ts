// modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
import assert from 'node:assert/strict';
import test from 'node:test';
import { startSolution, solutionRoute, readStartQuery } from '../src/solution-start.ts';
import { HttpError, type Context } from '../src/shared.ts';

const general: Context = { kind: 'general', projectId: '', object: '', dirty: false };
const route = (input: string, goals: string[]) => solutionRoute(readStartQuery({ input, goals }));
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
test('新建整套方案默认智能客户端，旧工程和显式原生目标沿用原生菜单', async () => {
  const reader = {require:async () => {}, allowed:async () => false, call:async () => assert.fail('不查目录')};
  const query = readStartQuery({input:'point', goals:['screen','alarmWindow']});
  for (const scope of [true, 'continuation', false] as const) {
    const result = await startSolution(reader,'regular',general,query,undefined,scope);
    assert.equal(result.projection.frontend,'smart-client');
    assert.match(JSON.stringify(result.projection),/智能客户端.*真实 KF/);
    assert.doesNotMatch(JSON.stringify(result.projection),/PC端首页|原生实时报警窗/);
  }
  const native = await startSolution(reader,'regular',{...general,kind:'page',projectId:'native',object:'main'},query);
  assert.equal(native.projection.frontend,'client');
  assert.match(native.lines.join('\n'),/PC端首页/);
  const selected = await startSolution(reader,'regular',general,readStartQuery({...query,frontend:'client'}));
  assert.equal(selected.projection.frontend,'client');
  assert.match(selected.lines.join('\n'),/原生实时报警窗/);
});

test('类型 7 候选从智能客户端正式目录回读，工程共享权限与候选 ID 分开核对', async () => {
  const seen: string[] = [];
  const reader = {
    require: async () => {},
    allowed: async (_token: string, context: Context) => {
      seen.push(context.kind + ':' + context.projectId);
      return context.projectId === 'visible';
    },
    call: async (_token: string, path: string) => {
      assert.equal(path,'/ai-client/projects');
      return [
        {projectId:'visible', name:'工作台', groupId:'projects', hasProjectPermission:true},
        {projectId:'revoked', name:'旧授权', hasProjectPermission:true},
        {projectId:'summaryOnly', name:'仅组可见', hasProjectPermission:false},
      ];
    },
  };
  const result = await startSolution(reader,'regular',general,readStartQuery({input:'static',goals:['screen'],directory:'smart-client'}));
  assert.deepEqual(seen,['smart-client:visible','smart-client:revoked']);
  assert.match(result.lines.join('\n'),/工作台 · visible/);
  assert.doesNotMatch(result.lines.join('\n'),/旧授权|仅组可见/);
  assert.equal(result.projection.visibleCandidates,1);
});
// end
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
test('分支规划按已选来源和目标取材，当前报警编辑器不构成业务目标', async () => {
  const reader = {require:async () => {}, allowed:async () => false, call:async () => assert.fail('无需目录')};
  const entry = {...general,kind:'alarm' as const};
  const report = await startSolution(reader,'user',entry,{input:'database',goals:['report']},undefined,'continuation');
  assert.equal(report.projection.entryRole,undefined);
  assert.deepEqual(report.projection.goals,['report']);
  assert.match(report.lines.join('\n'),/关系数据源/);
  assert.doesNotMatch(report.lines.join('\n'),/数采|报警工程/);
  const alarm = await startSolution(reader,'user',entry,{input:'realtime',goals:['alarm']},undefined,'continuation');
  assert.match(alarm.lines.join('\n'),/已有实时源/);
  assert.doesNotMatch(alarm.lines.join('\n'),/报表库|新建设备/);
});
test('整套方案与分支续问均向模型提供所选报警的发生及恢复边界', async () => {
  const reader = {require:async () => {}, allowed:async () => false, call:async () => assert.fail('无需目录')};
  for (const scope of [true, 'continuation'] as const) {
    const result = await startSolution(reader,'user',general,{input:'realtime',goals:['alarm']},undefined,scope);
    assert.equal(result.projection.entryRole,undefined);
    const material = result.projection.guidance.join('\n');
    assert.match(material,/单级高报警.*达到或超过限值.*低于“限值减去有效死区”/);
    assert.match(material,/单级低报警.*小于或等于限值.*高于“限值加上有效死区”/);
  }
});
// end
// modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
test('整套方案在来源未定时给分支和验收；已知的历史库只给其接入路径', async () => {
  const reader = {require:async () => {}, allowed:async () => false, call:async () => assert.fail('未要求查询目录')};
  for (const input of ['unknown','history'] as const) {
    const result = await startSolution(reader, 'user', general, {input, goals:[]}, undefined, true);
    const answer = result.lines.join('\n');
    assert.deepEqual(result.projection.missing, []);
    assert.match(answer,/已有历史库/);
    assert.match(answer,/发布与验收/);
    assert.match(answer,/预期值/);
    assert.equal(answer.includes('新接设备'), input === 'unknown');
    assert.equal(answer.includes('已有采集点'), input === 'unknown');
    assert.ok(result.projection.guidance.length >= 4);
  }
  const targeted = await startSolution(reader, 'user', general, {input:'unknown',goals:[]});
  assert.deepEqual(targeted.projection.guidance, []);
  assert.equal(targeted.projection.missing.length,2);
  const database = await startSolution(reader,'user',general,{input:'database',goals:['monitor','report']},undefined,true);
  assert.doesNotMatch(JSON.stringify(database.projection),/数采监视|源时间/);
  assert.match(JSON.stringify(database.projection.stageReferences),/关系数据源/);
});
// end
test('交付目标与已有输入决定路线，新设备、已有源、静态、报表或仅展示已有报警分别处理', () => {
  assert.deepEqual(route('device', ['screen', 'alarmWindow', 'calculate']).route, [
    'acquire',
    'monitor',
    'realtime',
    'calculate',
    'alarm',
    'eventSource',
    'client',
    'mapping',
    'screen',
    'window',
    'release',
  ]);
  assert.deepEqual(route('realtime', ['screen']).route, [
    'reuseRealtime',
    'client',
    'mapping',
    'screen',
    'release',
  ]);
  assert.deepEqual(route('database', ['report']).route, ['database', 'client', 'report', 'release']);
  assert.deepEqual(route('history', ['report']).route, ['history', 'client', 'report', 'release']);
  assert.deepEqual(route('static', ['screen']).route, ['client', 'staticScreen', 'release']);
  assert.deepEqual(route('events', ['alarmWindow']).route, ['reuseEvents', 'client', 'window', 'release']);
  assert.deepEqual(route('events', ['screen', 'alarmWindow']).route, [
    'reuseEvents',
    'client',
    'window',
    'release',
  ]);
  assert.deepEqual(route('point', ['monitor']).route, ['point', 'monitor']);
  assert.deepEqual(route('realtime', ['alarm', 'screen']).route, [
    'reuseRealtime',
    'alarm',
    'client',
    'mapping',
    'screen',
    'release',
  ]);
  assert.deepEqual(route('static', ['report']).route, ['client', 'staticReport', 'release']);
  assert.deepEqual(route('point', ['scene']).route, [
    'point',
    'realtime',
    'client',
    'mapping',
    'scene',
    'release',
  ]);
});
test('缺项与互相冲突的条件返回澄清，严格限制公开工具参数', () => {
  assert.equal(route('unknown', []).missing.length, 2);
  assert.equal(route('unknown', ['screen']).missing.length, 1);
  assert.equal(route('static', ['calculate']).route.length, 0);
  for (const args of [
    { input: 'other' },
    { goals: ['screen', 'screen'] },
    { goals: 'calculate' },
    { directory: ['client'] },
    { token: 'secret' },
  ])
    assert.throws(() => readStartQuery(args));
});
test('只对显式要求的分类查目录，按普通账号过滤、同名保留标识、直接共享和空目录不产生不存在结论', async () => {
  const seen: string[] = [];
  const reader = {
    async call(_token: string, path: string) {
      seen.push(path);
      if (path === '/projectGroup') return [{ guid: 'group' }];
      assert.equal(path, '/client/projectList');
      return [
        { guid: 'hidden', name: '不可见名称' },
        { guid: 'a', name: '同名' },
        { guid: 'b', name: '同名' },
        { guid: 'a', name: '重复' },
      ];
    },
    async require() {},
    async allowed(_token: string, ctx: Context) {
      return ctx.projectId !== 'hidden';
    },
  };
  const q = readStartQuery({ input: 'static', goals: ['screen'] });
  await startSolution(reader, 'user', general, q);
  assert.deepEqual(seen, []);
  const deps: string[] = [];
  const r = await startSolution(reader, 'user', general, { ...q, directory: 'client' }, (c) =>
    deps.push(c.projectId),
  );
  assert.deepEqual(seen, ['/projectGroup', '/client/projectList']);
  assert.match(r.lines.join('\n'), /同名 · a/);
  assert.match(r.lines.join('\n'), /同名 · b/);
  assert.deepEqual(deps, ['a', 'b']);
  assert.doesNotMatch(JSON.stringify(r), /不可见名称|重复/);
  assert.doesNotMatch(JSON.stringify(r.projection), /同名|group/);
  const unavailable = await startSolution(
    {
      ...reader,
      call: async () => {
        throw new HttpError(502, '目录暂不可用');
      },
    },
    'user',
    general,
    { ...q, directory: 'client' },
  );
  assert.equal(unavailable.projection.directoryStatus, 'unverified');
  assert.equal(unavailable.projection.visibleCandidates, undefined);
  assert.match(unavailable.lines.join('\n'), /PC端首页/);
  const empty = await startSolution({ ...reader, allowed: async () => false }, 'user', general, {
    ...q,
    directory: 'client',
  });
  assert.match(empty.lines.join('\n'), /本次目录范围未检出/);
  await assert.rejects(
    startSolution(
      {
        ...reader,
        require: async (t, ctx) => {
          if (ctx.projectId === 'a') throw new HttpError(403, '权限变化');
        },
      },
      'user',
      general,
      { ...q, directory: 'client' },
    ),
    /权限变化/,
  );
});
test('大默认组不能耗尽后续有权分组的预算，列表标志须经本人权限复核', async () => {
  for (const hint of [false, undefined]) {
    const seen: string[] = [];
    const reader = {
      async require() {},
      async allowed(_token: string, c: Context) {
        seen.push(c.projectId);
        return c.projectId === 'visible';
      },
      async call(_token: string, path: string, args?: Record<string, string>) {
        if (path === '/projectGroup') return [{ guid: 'default' }, { guid: 'shared' }];
        if (args?.projectGroupId === 'default')
          return Array.from({ length: 56 }, (_, i) => ({
            guid: 'old' + i,
            name: '不可见',
            hasProjectPermission: hint,
          }));
        return [
          { guid: 'stale', name: '被撤回', hasProjectPermission: true },
          { guid: 'visible', name: '可复用' },
        ];
      },
    };
    const result = await startSolution(
      reader,
      'user',
      general,
      readStartQuery({ input: 'static', goals: ['screen'], directory: 'client' }),
    );
    assert.ok(seen.length <= 32);
    assert.equal(result.projection.visibleCandidates, 1);
    assert.match(result.lines.join('\n'), /可复用 · visible/);
    assert.doesNotMatch(result.lines.join('\n'), /被撤回|不可见/);
  }
});
// end
