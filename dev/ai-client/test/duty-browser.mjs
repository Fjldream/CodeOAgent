// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {connect, staticAsset, url, digest, live} from './independent/transport.mjs';
import {exercise} from './independent/flow.mjs';
import {start} from './independent/service.mjs';
import {modelFor, dutyTask} from './duty-model.mjs';

const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
const [output = process.env.KF_EVAL_OUT, bank = process.env.KF_DUTY_CASES, ui = process.env.KF_EVAL_UI] = process.argv.slice(2);
assert.ok(output && ui && (live ? bank : process.env.KF_EVAL_SRC));
const source = bank ? pathToFileURL(resolve(bank)) : new URL('./duty-cases.mjs', import.meta.url);
const suite = await import(source);
const selected = process.env.KF_DUTY_IDS?.split(',');
const tasks = (suite.cases || suite.tasks).map(dutyTask).filter(item => !selected || selected.includes(item.id));
assert.ok(tasks.length && tasks.length === new Set(tasks.map(item => item.id)).size);
if (selected) assert.equal(tasks.length, selected.length);
const entries = (process.env.KF_DUTY_ENTRIES || 'native,assistant').split(',');
assert.ok(entries.every(entry => ['native', 'assistant'].includes(entry)) && new Set(entries).size === entries.length);
const expected = {};
for (const entry of entries) {
  expected[entry] = digest(await readFile(ui + '-' + entry + '/index.html'));
  assert.equal(digest((await staticAsset(entry, url(entry))).body), expected[entry]);
}
await mkdir(output);
const fixtures = {};
for (const file of ['duty-model.mjs', 'duty-browser.mjs', 'independent/service.mjs', 'independent/flow.mjs']) {
  fixtures[file] = digest(await readFile(new URL(file, import.meta.url)));
}
const save = (filename, data) => writeFile(join(output, filename), JSON.stringify(data, null, 2), {flag: 'wx'});
await save('baseline.json', {expected, live, fixtures, bankHash: digest(await readFile(source)), tasks, started: new Date()});

function localWorker() {
  let service, generate;
  const native = resolve(process.env.KF_EVAL_SRC);
  return {
    async call(command, ...args) {
      if (command === 'open') {
        const [entry, item, project] = args;
        generate = modelFor(item);
        service = await start({native, assistant: resolve('dev/ai-client/src'),
          runtime: resolve('dev/ai-client/runtime'), entry, project, generate});
        if (item.kind === 'alarm') {
          const roles = await generate.fixture.roles((root, file) => import(pathToFileURL(join(root, file))),
            native, generate.fixture.bindings);
          return {viewer: roles.inspector.allowed, operator: roles.operator.allowed, other: roles.other.allowed};
        }
      } else if (command === 'close') {
        await service?.close();
        service = undefined;
        return generate?.calls || [];
      } else {
        assert.equal(command, 'request');
        return service.request(...args);
      }
    },
    async end() {await service?.close();},
  };
}

const button = (scope, name) => scope.getByRole('button', {name, exact: true});
async function checkPage(frame, item) {
  const main = frame.locator('main');
  await expect(main.locator('h1')).toHaveText(item.title);
  await expect(main).toContainText('当前只读');
  if (item.kind === 'point') {
    await expect(main).toContainText(item.alias);
    await expect(main).toContainText(item.unit);
  }
  await expect(main.locator('button:enabled,input:enabled')).toHaveCount(0);
  return {title: item.title, readOnly: true};
}

// Exercise the verified, installed site in an isolated parent. The browser runs the actual
// app and @kf/client. The parent supplies only synthetic operation receipts and snapshots.
function installHost(frame, {item, deployment, role}) {
  window.duty?.controller.abort();
  const controller = new AbortController();
  const point = item.kind === 'point';
  const source = item.source;
  const permission = point ? 'setpointPermission' : 'alarmPermission';
  const command = point ? 'writePoint' : 'ackAlarmCondition';
  const meta = {appId: deployment.projectId, releaseId: deployment.releaseId, mode: 'kf'};
  const event = (point, index) => ({
    id: JSON.stringify([source, 'batch-' + index]), sourceId: source, source, point, acknowledged: false,
    onset: '2026-12-14 09:03:0' + index,
  });
  const first = event('主线温升', 1), second = event('备用温升', 2);
  const sample = value => ({value, quality: 192, sourceTime: '2026-12-14 09:05:03'});
  const state = window.duty = {
    controller, calls: [], violations: [], outcome: 'reject', buildId: meta.releaseId,
    snapshot: {...meta, alarmSources: [{sourceId: source, source}], events: point ? [] : [first, second],
      variables: point ? {[item.alias]: sample(8.5)} : {}},
    push(change = {}) {
      Object.assign(state.snapshot, change);
      frame.contentWindow.postMessage({channel: 'kf-live-snapshot', buildId: state.buildId, snapshot: state.snapshot}, '*');
    },
  };
  window.addEventListener('message', ({source: sender, ports, data}) => {
    if (sender !== frame.contentWindow) return;
    if (data?.channel === 'kf-vue-preview') {
      state.buildId = data.buildId;
      return;
    }
    if (data?.channel !== 'kf-public-operation' || !ports[0]) return;
    const {operation, args} = data;
    state.calls.push({operation, args, source: data.source});
    const respond = message => {
      ports[0].postMessage(message);
      ports[0].close();
    };
    if (data.source !== source || data.revision !== meta.releaseId || data.appId !== meta.appId ||
        (point && (args?.aliases?.length !== 1 || args.aliases[0] !== item.alias))) {
      state.violations.push('来源、版本或点位不符');
      return respond({error: '操作目标错误'});
    }
    if (operation === permission) {
      state.push();
      return respond({result: deployment.roles[role]});
    }
    if (role !== 'operator' || operation !== command || !args?.apply ||
        (point ? !Number.isFinite(args.value) : args.eventId !== second.id)) {
      state.violations.push('岗位、事件或提交参数不符');
      return respond({error: '该操作无权提交'});
    }
    if (state.outcome === 'reject') return respond({error: '来源拒绝提交'});
    const result = {simulated: false, operation, source, receipt: point ? [0] : {ErrorCode: 0}};
    if (point) {
      result.readback = state.outcome === 'unavailable' ? {value: null, error: '无法回读'} :
        state.outcome === 'badQuality' ? {...sample(args.value), quality: 0} :
          sample(state.outcome === 'mismatch' ? 0 : args.value);
    } else {
      result.eventId = second.id;
    }
    return respond({result});
  }, {signal: controller.signal});
  frame.srcdoc = frame.srcdoc;
}

async function review(frame, item, deployment) {
  const main = frame.locator('main');
  const parent = frame.owner();
  const output = {};
  const report = () => parent.evaluate(() => {
    const {calls, violations} = window.duty;
    return {calls, violations};
  });
  for (const role of ['inspector', 'other', 'operator']) {
    await parent.evaluate(installHost, {item, deployment, role});
    await expect.poll(async () => (await report()).calls.length).toBe(1);
    await expect(main).toContainText(item.kind === 'point' ? '8.5' : '备用温升');
    if (role !== 'operator') {
      await checkPage(frame, item);
      output[role] = await report();
      assert.deepEqual(output[role].violations, []);
    }
  }
  const outcomes = [];
  const outcome = value => parent.evaluate((_, current) => {window.duty.outcome = current;}, value);
  if (item.kind === 'point') {
    const status = main.getByRole('status');
    for (const [index, [mode, expected]] of [
      ['reject', /提交失败/], ['ok', /提交成功.*实际回读 11\.5/],
      ['mismatch', /提交成功.*实际回读 0 .*不一致/], ['unavailable', /提交成功.*回读失败/],
      ['badQuality', /提交成功.*回读质量异常/],
    ].entries()) {
      await outcome(mode);
      await main.getByLabel('设定值').fill(String(10.5 + index));
      await button(main, '提交设定值').click();
      await expect(status).toHaveText(expected);
      outcomes.push({mode, text: await status.innerText()});
    }
    assert.deepEqual((await report()).calls.slice(1).map(call => call.args.value), [10.5, 11.5, 12.5, 13.5, 14.5]);
  } else {
    const row = name => main.locator('article').filter({hasText: name});
    const target = row('备用温升');
    const confirm = button(target, '确认报警');
    const status = target.getByRole('status');
    await confirm.click();
    await expect(status).toContainText('提交失败');
    await expect(target).toContainText('待确认');
    outcomes.push({mode: 'reject', text: await target.innerText()});
    await outcome('ok');
    await confirm.click();
    await expect(status).toContainText('提交成功');
    await expect(target).toContainText('待确认');
    await expect(target).not.toContainText('已确认');
    outcomes.push({mode: 'pending', text: await target.innerText()});
    await parent.evaluate(() => {
      const {snapshot, push} = window.duty;
      push({events: snapshot.events.map((event, i) => ({...event, acknowledged: i === 0}))});
    });
    await expect(row('主线温升')).toContainText('已确认');
    await expect(target).toContainText('待确认');
    await expect(target).not.toContainText('已确认');
    outcomes.push({mode: 'otherEvent', text: await target.innerText()});
    await parent.evaluate(() => {
      const {snapshot, push} = window.duty;
      push({alarmSourceErrors: [{...snapshot.alarmSources[0], error: '报警回读异常'}]});
    });
    await expect(main).toContainText('报警回读异常');
    await expect(target).not.toContainText('已确认');
    outcomes.push({mode: 'unavailable', text: await main.innerText()});
    await parent.evaluate(() => {
      const {snapshot, push} = window.duty;
      push({alarmSourceErrors: [], events: snapshot.events.map(event => ({...event, acknowledged: true}))});
    });
    await expect(target).toContainText('已确认');
    await expect(confirm).toHaveCount(0);
    outcomes.push({mode: 'acknowledged', text: await target.innerText()});
    assert.equal((await report()).calls.length, 3);
  }
  const operator = await report();
  assert.deepEqual(operator.violations, []);
  return {pass: true, ...output, operator, outcomes};
}

const browser = await chromium.launch({executablePath: process.env.KF_AI_CHROME,
  args: ['--no-proxy-server', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']});

async function run(entry, item, worker) {
  let studio, receipt = '', deployment;
  const observedBrowser = {async newContext(options) {
    const context = await browser.newContext(options);
    context.once('page', page => {studio = page;});
    return context;
  }};
  const observedWorker = {async call(command, ...args) {
    if (command === 'request' && args[0] === '/' && args[1] === 'PUT') {
      receipt = (await studio.locator('body').innerText()).split('\n')
        .filter(line => /已在隔离预览实测|以下岗位操作待手动核对/u.test(line)).join(' ');
    }
    const response = await worker.call(command, ...args);
    if (command === 'request' && args[0] === '/deploy') deployment = response.body;
    return response;
  }};
  const result = await exercise({browser: observedBrowser, entry, item, worker: observedWorker, output, checkPage,
    review: frame => review(frame, item, deployment)});
  result.receipt = receipt;
  const repairs = result.calls.filter(call => call.repaired);
  const injections = result.calls.filter(call => call.injected);
  const expectedRepairs = item.fault === 'none' ? 0 : 1;
  const markers = ['已在隔离预览实测', '提交', '回读', item.kind === 'point' ? item.alias : item.source];
  result.pass = markers.every(label => receipt.includes(label)) && !receipt.includes('以下岗位操作待手动核对') &&
    result.preview?.readOnly && result.runtime?.readOnly && result.special?.pass === true &&
    !result.exceptions.length && !result.problems.length && result.edits.length === 1 + expectedRepairs &&
    result.edits.every(edit => edit.type === 'result') && repairs.length === expectedRepairs &&
    injections.length === expectedRepairs && repairs.every(call => call.repaired === item.fault &&
      call.file === injections[0].file && call.diagnostic.length > 0) &&
    result.pages === 2 && result.steps.at(-1)?.[0] === 'end' && result.status?.status === 'running';
  await save(entry + '-' + item.id + '.json', result);
  console.log(entry, item.id, result.pass, result.ms, repairs.length, receipt.slice(0, 160),
    result.problems[0]?.reason?.slice(0, 150) || '');
  if (!result.pass) process.exitCode = 1;
}

async function lane(entry) {
  const worker = live ? await connect() : localWorker();
  try {
    for (const item of tasks) await run(entry, item, worker);
  } finally {await worker.end();}
}
try {
  const results = await Promise.allSettled(entries.map(lane));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
} finally {await browser.close();}
// end
