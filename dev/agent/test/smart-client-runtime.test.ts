// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { readSmartClient } from '../runtime-observer/read-smart-client.js';
import { HttpError, type Context } from '../src/shared.ts';
import { inspectSmartClientRuntime, smartClientRuntimeTargets } from '../src/smart-client-runtime.ts';

const context: Context = { kind: 'smart-client', projectId: 'view', object: '', dirty: false, smartClient: { revision: 'draft-3' } };
const target = { projectId: 'view', appId: 'app-1', nodeId: 'node-1', origin: 'http://192.0.2.5:9100' };
const identity = JSON.stringify(['tenant-1', '23']);
const app = {
  tenantId: 'tenant-1', projectId: 'view', projectType: 7, appId: target.appId, appName: '泵站', canOperate: true,
  port: 9100, appDeployStatus: 1, appStatus: 'running', projectVersion: 'release-0',
};
const status = { projectId: 'view', revision: 'draft-3', release: { revision: 'draft-2', releaseId: 'release-2' } };
const installed = { projectId: 'view', appId: target.appId, releaseId: 'release-1' };

function ops(apps = [app]) {
  return {
    appResource: apps,
    nodeProApp: [{ nodeId: target.nodeId, appPros: apps.map(({ appId }) => ({ appId })) }],
    nodeResource: [{ nodeId: target.nodeId, address: '192.0.2.5', nodeName: '夜班节点', nodeStatus: 'running' }],
  };
}

function readerFor(options: { inventories?: ReturnType<typeof ops>[]; revokeProject?: boolean; versionStatus?: unknown } = {}) {
  const calls: string[] = [];
  let inventoriesRead = 0, accesses = 0;
  const reader = {
    identity: async () => identity,
    require: async () => {
      if (++accesses > 1 && options.revokeProject) throw new HttpError(403, '没有此工程的读取权限');
    },
    async call(token: string, path: string) {
      assert.equal(token, 'developer-session');
      calls.push(path);
      if (path === '/ai-client/projects/view/version-status') return options.versionStatus ?? status;
      if (path === '/opscenter/api/v1/opsResourceData') return options.inventories?.[inventoriesRead++] ?? ops();
      throw Error('本测试仅校验现有 Center 只读接口');
    },
  };
  return { reader, calls };
}

function sample() {
  return { ...target, ...installed, at: Date.now(), accountId: '23', snapshot: {
    ...installed, mode: 'kf',
    variables: [{ alias: '压力', value: 0, quality: 192, sourceTime: '2026-12-12T09:00:00Z', unit: 'kPa' },
      { alias: '运行', value: false, quality: 0, sourceTime: '2026-12-12T09:00:01Z' }],
    events: [{ point: '压力', onset: '2026-12-12T09:00:00Z', recovery: '2026-12-12T09:00:03Z', source: '报警一号' }],
  } };
}

test('草稿、发布、运维登记与运行标签证据可以是四个不同版本，零值和坏质量均保留', async () => {
  const { reader, calls } = readerFor();
  const result = await inspectSmartClientRuntime(reader, 'developer-session', context, { app: '泵站', node: '夜班节点' }, sample());
  assert.deepEqual(calls, ['/ai-client/projects/view/version-status', '/opscenter/api/v1/opsResourceData', '/opscenter/api/v1/opsResourceData']);
  assert.equal(result.savedRevision, 'draft-3');
  assert.equal(result.published?.releaseId, 'release-2');
  assert.equal(result.apps[0].registeredReleaseId, 'release-0');
  assert.equal(result.observed?.releaseId, 'release-1');
  assert.deepEqual(result.dependencies, [{ appId: 'app-1', nodeId: 'node-1' }]);
  assert.match(result.lines.join('\n'), /压力，值 0 kPa，质量 192，源时间 2026-12-12T09:00:00Z/);
  assert.match(result.lines.join('\n'), /运行，值 false，质量 0/);
  assert.match(result.lines.join('\n'), /发生 2026-12-12T09:00:00Z，恢复 2026-12-12T09:00:03Z/);
  assert.match(result.lines.join('\n'), /运维登记版本与宿主实际加载版本不同/);
  assert.doesNotMatch(JSON.stringify(result), /192\.0\.2\.5|developer-session/);
});

test('过期、跨账号、错误 App、错误端口和无运行登录均不能把运维登记冒充现场回执', async () => {
  for (const observation of [undefined, { ...sample(), at: Date.now() - 60_000 }, { ...sample(), accountId: '99' },
    { ...sample(), appId: 'app-2' }, { ...sample(), nodeId: 'node-2' }, { ...sample(), origin: 'http://192.0.2.5:9101' }]) {
    const { reader } = readerFor();
    const result = await inspectSmartClientRuntime(reader, 'developer-session', context, undefined, observation);
    assert.equal(result.observed, undefined);
    assert.match(result.lines.join('\n'), /运维登记.*release-0[\s\S]*未取得同一 KF 账号/);
    assert.doesNotMatch(result.lines.join('\n'), /release-1|值 0/);
  }
  const { reader } = readerFor();
  const observed = sample();
  observed.snapshot.releaseId = 'changed-release';
  const result = await inspectSmartClientRuntime(reader, 'developer-session', context, undefined, observed);
  assert.equal(result.observed?.releaseId, 'release-1');
  assert.equal(result.observed?.business, undefined);
  assert.match(result.lines.join('\n'), /未取得与本次宿主版本匹配的业务快照/);
});

test('撤回工程或 App 权限、端口复用和同名 App 歧义时拒绝相应观察', async () => {
  const withdrawn = readerFor({ inventories: [ops(), ops([{ ...app, canOperate: false }])] });
  const result = await inspectSmartClientRuntime(withdrawn.reader, 'developer-session', context, undefined, sample());
  assert.deepEqual(result.dependencies, []);
  assert.equal(result.observed, undefined);
  assert.doesNotMatch(result.lines.join('\n'), /release-0|release-1|app-1/);
  const banned = readerFor({ revokeProject: true });
  await assert.rejects(inspectSmartClientRuntime(banned.reader, 'developer-session', context, undefined, sample()), { status: 403 });
  const ambiguous = ops([app, { ...app, appId: 'app-2' }]);
  const { reader } = readerFor({ inventories: [ambiguous, ambiguous] });
  const named = await inspectSmartClientRuntime(reader, 'developer-session', context, { app: '泵站' }, sample());
  assert.match(named.lines.join('\n'), /指定 App「泵站」尚未核实/);
  assert.equal(named.observed, undefined);
  const targets = readerFor({ inventories: [ambiguous] });
  assert.deepEqual(await smartClientRuntimeTargets(targets.reader, 'developer-session', context), []);
});

test('同 IP 的逻辑节点可使用各自端口，跨逻辑节点真正撞端口时拒绝配对', async () => {
  const other = { ...app, appId: 'other-app', projectId: 'different-project', projectType: 1, canOperate: false };
  function topology(peer = other, address = '192.0.2.5') {
    const layout = ops();
    layout.appResource.push(peer);
    layout.nodeProApp.push({ nodeId: 'other-node', appPros: [{ appId: peer.appId }] });
    layout.nodeResource.push({ nodeId: 'other-node', address, nodeName: '同机逻辑节点', nodeStatus: 'running' });
    return layout;
  }
  for (const layout of [topology({ ...other, port: 9101 }), topology({ ...other, appStatus: 'stopped' }),
    topology({ ...other, appDeployStatus: 0 }), topology(other, '192.0.2.6')]) {
    const { reader } = readerFor({ inventories: [layout, layout] });
    const targets = await smartClientRuntimeTargets(reader, 'developer-session', context);
    assert.deepEqual(targets, [target, { ...target, origin: 'https://192.0.2.5:9100' }]);
  }
  const collision = topology();
  const { reader } = readerFor({ inventories: [collision, collision] });
  assert.deepEqual(await smartClientRuntimeTargets(reader, 'developer-session', context), []);
});

test('运行标签独立凭据只发送到同源真实接口，结果只投影版本和观测必要字段', async () => {
  const session = 'f'.repeat(64);
  const calls: string[] = [];
  const business = { ...sample().snapshot, variables: { 压力: { value: 0, quality: 192, sourceTime: '2026-12-12T09:00:00Z' } } };
  const payloads: Record<string, unknown> = { '/installed': { ...installed, html: 'private HTML' }, '/snapshot': business,
    '/operation': { ...installed, revision: installed.releaseId, value: { id: '23', name: 'private name' } } };
  const run = async (token: string) => await runInNewContext('(' + readSmartClient.toString() + ')(target)', {
    target, URL, AbortSignal,
    location: { origin: target.origin, pathname: '/' },
    sessionStorage: { getItem: () => token },
    fetch: async (url: URL, options: { headers: Record<string, string>; redirect: string }) => {
      assert.equal(url.origin, target.origin);
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer ' + session);
      assert.equal(options.headers['X-KF-App-Id'], target.appId);
      calls.push(url.pathname);
      return { ok: true, json: async () => payloads[url.pathname] };
    },
  });
  assert.equal(await run(''), null);
  assert.deepEqual(calls, []);
  const result = await run(session);
  assert.deepEqual(calls, ['/installed', '/operation', '/snapshot']);
  assert.equal(result.releaseId, 'release-1');
  assert.equal(result.snapshot.variables[0].value, 0);
  assert.doesNotMatch(JSON.stringify(result), /private|f{64}/);
});
// end
