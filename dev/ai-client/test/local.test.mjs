// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readAlarms, readPressure } from '../src/native-data.mjs';

test('旧协议读值保留零、坏质量和时间，报警按点、源、条件及发生时间配对', () => {
  const pressure = { tag: 'P_OUT', label: '出口压力', unit: 'kPa' };
  const row = { N: 'P_OUT', V: 0, Q: 0, T: '2026-12-01 15:00:00.123' };
  assert.deepEqual(readPressure({ errorCode: 0, data: JSON.stringify([row]) }, pressure, '+08:00'),
    { label: '出口压力', unit: 'kPa', value: 0, quality: 0, sourceTime: '2026-12-01T07:00:00.123Z' });
  assert.throws(() => readPressure({ errorCode: 0, data: 'null' }, pressure, '+08:00'), /唯一/);

  const binding = { tag: 'P_OUT', tagId: 'tag', serverId: 'alarm' };
  const alarm = { N: 'P_OUT', TagID: 'tag', AlarmServerID: 'alarm', ConditionID: 'high', SubAlarmType: 'Restricted_High',
    AlarmDateTime: '2026-12-01 15:00:00', AlarmEventTime: '2026-12-01 15:00:00', AlarmEventType: 'AlarmEvent' };
  const other = { ...alarm, AlarmServerID: 'other', AlarmEventType: 'RecoverEvent', AlarmEventTime: '2026-12-01 15:01:00' };
  const ack = { ...alarm, AlarmEventType: 'AckEvent' };
  const recover = { ...alarm, AlarmEventType: 'RecoverEvent', AlarmEventTime: '2026-12-01 15:02:00' };
  const [active] = readAlarms([alarm, other, ack], binding, '+08:00');
  assert.equal(active.recovery, null);
  const [recovered] = readAlarms([recover, alarm, other, ack], binding, '+08:00');
  assert.equal(recovered.id, active.id);
  assert.equal(recovered.recovery, '2026-12-01T07:02:00.000Z');
});

test('供水站独立开发服务与运行节点可保存、重开、构建、更新、回退并核对模拟压力和报警',
  { timeout: 50_000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'kf-ai-client-'));
  const devToken = 'local-development-fixture';
  const runToken = 'local-runtime-fixture';
  const entry = fileURLToPath(new URL('../local/start.mjs', import.meta.url));
  let service;
  let urls;
  async function stop() {
    if (!service || service.exitCode !== null || service.signalCode) return;
    const done = once(service, 'exit');
    service.kill();
    await done;
  }
  t.after(async () => {
    await stop();
    await rm(root, { recursive: true, force: true });
  });
  async function start() {
    service = fork(entry, [], { execArgv: [], env: { ...process.env, KF_AI_LOCAL_ROOT: root,
      KF_AI_DEV_TOKEN: devToken, KF_AI_RUN_TOKEN: runToken, KF_AI_DEV_PORT: '0', KF_AI_NODE_PORT: '0' } });
    [urls] = await Promise.race([once(service, 'message'), once(service, 'exit').then(([code]) => {
      throw Error('本机试验服务启动失败，exit=' + code);
    })]);
  }
  async function dev(path, method = 'GET', payload, expected = 200) {
    const response = await fetch(`${urls.development}/api/ai-client/${path}`, { method,
      headers: { Authorization: `Bearer ${devToken}`, 'Content-Type': 'application/json' },
      body: payload && JSON.stringify(payload) });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result;
  }
  async function runtime(id, release, endpoint = 'snapshot', token = runToken, expected = 200) {
    const response = await fetch(`${urls.runtime}/apps/${id}/v/${release}/api/${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result;
  }
  async function bundle(appUrl) {
    const page = await fetch(appUrl);
    assert.equal(page.status, 200);
    const html = await page.text();
    const src = /src="([^"]+\.js)"/.exec(html)?.[1];
    assert.ok(src, '发布的 Vue 框架应有浏览器模块');
    const script = await fetch(new URL(src, page.url));
    assert.equal(script.status, 200);
    return script.text();
  }

  await start();
  assert.match(await (await fetch(urls.development)).text(), /KF AI 客户端开发台/);
  assert.equal((await fetch(`${urls.development}/api/ai-client/projects`)).status, 401);
  const created = await dev('projects', 'POST', { name: '供水站' }, 201);
  const path = `projects/${created.projectId}`;
  const before = await dev(path);
  // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
  assert.equal(before.groupId, 'default');
  assert.equal(before.capabilities.editBindings, true);
  await dev(path + '/snapshot', 'POST', { runtimeToken:runToken }, 409);
  await dev(path, 'PUT', { revision:before.revision, bindings:{pressure:{tag:'invalid'}} }, 400);
  assert.equal((await dev(path)).revision, before.revision);
  await dev(path + '/chat', 'POST', {}, 503);
  // end
  const changed = before.files['src/App.vue'].replace('<h2>压力报警</h2>', '<h2>供水站压力报警</h2>');
  const saved = await dev(path, 'PUT', { revision: created.revision, name: '供水站一期', files: { 'src/App.vue': changed } });
  await dev(path, 'PUT', { revision: created.revision, name: '旧草稿' }, 409);
  assert.equal((await dev('projects'))[0].projectId, created.projectId);

  await stop();
  await start();
  const reopened = await dev(path);
  assert.equal(reopened.revision, saved.revision);
  assert.equal(reopened.files['src/App.vue'], changed);
  assert.deepEqual(reopened.bindings, before.bindings);

  const first = await dev(path + '/publish', 'POST', { revision: saved.revision }, 201);
  const firstApp = await dev(path + '/deploy', 'POST', { releaseId: first.releaseId, expected: null });
  assert.match(await bundle(firstApp.url), /供水站压力报警/);
  assert.equal((await runtime(firstApp.appId, first.releaseId, 'status')).revision, saved.revision);
  await runtime(firstApp.appId, first.releaseId, 'snapshot', devToken, 401);
  // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
  await dev(path + '/snapshot', 'POST', { runtimeToken:devToken }, 401);
  await dev(path + '/snapshot', 'POST', { runtimeToken:runToken }, 409);
  // end
  const healthy = await runtime(firstApp.appId, first.releaseId);
  assert.equal(healthy.name, '供水站一期');
  assert.equal(healthy.mode, 'fixture');
  assert.equal(healthy.point.value, 540);
  assert.equal(healthy.point.quality, 192);

  let runtimePage;
  if (process.env.KF_AI_CHROME) {
    const require = createRequire(new URL('../../../agent-app/package.json', import.meta.url));
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch({ executablePath: process.env.KF_AI_CHROME, headless: true });
    t.after(() => browser.close());
    const workbench = await browser.newPage();
    await workbench.goto(urls.development);
    await workbench.getByLabel('开发令牌').fill(devToken);
    await workbench.getByRole('button', { name: '打开', exact: true }).click();
    await workbench.getByRole('button', { name: '供水站一期', exact: true }).click();
    await workbench.getByText(first.releaseId, { exact: true }).first().waitFor();
    assert.equal(await workbench.getByRole('link', { name: '打开运行 App' }).getAttribute('href'), firstApp.url);
    runtimePage = await browser.newPage();
    await runtimePage.goto(firstApp.url);
    await runtimePage.getByLabel('运行账号令牌').fill(runToken);
    await runtimePage.getByRole('button', { name: '连接', exact: true }).click();
    await runtimePage.getByText('540 kPa', { exact: true }).waitFor();
  }

  await dev('fixture', 'POST', { value: 620 });
  const active = await runtime(firstApp.appId, first.releaseId);
  assert.equal(active.point.value, 620);
  assert.ok(active.point.sourceTime > healthy.point.sourceTime);
  assert.equal(active.events.length, 1);
  assert.equal(active.events[0].recovery, null);
  await runtimePage?.getByText('报警发生', { exact: true }).waitFor();
  await dev('fixture', 'POST', { value: 580 });
  const recovered = await runtime(firstApp.appId, first.releaseId);
  assert.equal(recovered.point.value, 580);
  assert.equal(recovered.events.length, 1);
  assert.equal(recovered.events[0].id, active.events[0].id);
  assert.ok(recovered.events[0].recovery > recovered.events[0].onset);
  if (runtimePage) {
    await runtimePage.getByText('已恢复', { exact: true }).waitFor();
    await runtimePage.getByText('580 kPa', { exact: true }).waitFor();
    console.info('Chrome 已核对开发台、运行页压力与同一报警恢复。');
  }
  console.info('本机模拟回执', JSON.stringify({ samples: [healthy.point, active.point, recovered.point], event: recovered.events[0] }));

  const nextSource = changed.replace('供水站压力报警', '供水站压力事件');
  const next = await dev(path, 'PUT', { revision: saved.revision, name: '供水站二期', files: { 'src/App.vue': nextSource } });
  const second = await dev(path + '/publish', 'POST', { revision: next.revision }, 201);
  assert.equal((await dev(path)).releases.at(0).releaseId, second.releaseId);
  await dev(path + '/deploy', 'POST', { releaseId: second.releaseId, expected: null }, 409);
  const secondApp = await dev(path + '/deploy', 'POST', { releaseId: second.releaseId, expected: first.releaseId });
  assert.match(await bundle(secondApp.url), /供水站压力事件/);
  await runtime(firstApp.appId, first.releaseId, 'status', runToken, 409);

  const bad = await dev(path, 'PUT', { revision: next.revision, files: { 'src/App.vue': '<template><div>' } });
  await dev(path + '/publish', 'POST', { revision: bad.revision }, 422);
  assert.equal((await runtime(firstApp.appId, second.releaseId)).name, '供水站二期');

  const installedPage = join(root, 'node', 'tenants', 'local-test', 'apps', firstApp.appId,
    'releases', first.releaseId, 'site', 'index.html');
  const original = await readFile(installedPage);
  await writeFile(installedPage, '损坏');
  await dev(path + '/rollback', 'POST', { expected: second.releaseId }, 409);
  assert.equal((await runtime(firstApp.appId, second.releaseId, 'status')).releaseId, second.releaseId);
  await writeFile(installedPage, original);

  const reverted = await dev(path + '/rollback', 'POST', { expected: second.releaseId });
  assert.equal(reverted.releaseId, first.releaseId);
  assert.match(await bundle(reverted.url), /供水站压力报警/);
  assert.equal((await runtime(firstApp.appId, first.releaseId)).name, '供水站一期');
  console.info('本机版本回执', JSON.stringify({ project: created.projectId, app: firstApp.appId,
    deployed: [first.releaseId, second.releaseId], rolledBack: reverted.releaseId }));

  const staged = join(root, 'center', 'tenants', 'local-test', 'projects', created.projectId, 'ai-client', 'releases', first.releaseId);
  const manifest = JSON.parse(await readFile(join(staged, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.files, first.files);
  assert.deepEqual(JSON.parse(await readFile(join(staged, 'bindings.json'), 'utf8')), before.bindings);
  await writeFile(join(staged, 'site', 'index.html'), '损坏');
  await dev(path + '/deploy', 'POST', { releaseId: first.releaseId, expected: first.releaseId }, 409);
  assert.equal((await runtime(firstApp.appId, first.releaseId)).name, '供水站一期');
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  await dev(path, 'DELETE', {confirm: true, groupId: created.groupId, revision: bad.revision});
  assert.equal((await dev('projects')).some(row => row.projectId === created.projectId), false);
  await dev(path, 'GET', undefined, 404);
  assert.equal((await runtime(firstApp.appId, first.releaseId)).name, '供水站一期');
  // end
});
// end
