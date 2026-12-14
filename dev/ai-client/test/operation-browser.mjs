// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {connect, staticAsset, url, digest, live} from './independent/transport.mjs';
import {exercise} from './independent/flow.mjs';
import {start} from './independent/service.mjs';
import {modelFor, operationTask} from './operation-model.mjs';

const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
const [output = process.env.KF_EVAL_OUT, bank = process.env.KF_OPERATION_CASES, ui = process.env.KF_EVAL_UI] = process.argv.slice(2);
assert.ok(output && ui && (live ? bank : process.env.KF_EVAL_SRC));
const source = bank ? pathToFileURL(resolve(bank)) : new URL('./operation-cases.mjs', import.meta.url);
const suite = await import(source);
const tasks = (suite.cases || suite.tasks).map(operationTask);
assert.ok(tasks.length && tasks.length === new Set(tasks.map(item => item.id)).size);
const entries = ['native', 'assistant'];
const expected = {};
for (const entry of entries) {
  expected[entry] = digest(await readFile(ui + '-' + entry + '/index.html'));
  assert.equal(digest((await staticAsset(entry, url(entry))).body), expected[entry]);
}
await mkdir(output);
const fixtureHash = digest(await readFile(new URL('./operation-model.mjs', import.meta.url)));
const bankHash = digest(await readFile(source));
const save = (filename, data) => writeFile(join(output, filename), JSON.stringify(data, null, 2), {flag: 'wx'});
await save('baseline.json', {expected, live, fixtureHash, bankHash, tasks, started: new Date()});

function localWorker() {
  let service, generate;
  return {
    async call(command, ...args) {
      if (command === 'open') {
        const [entry, item, project] = args;
        generate = modelFor(item);
        service = await start({native: resolve(process.env.KF_EVAL_SRC), assistant: resolve('dev/ai-client/src'),
          runtime: resolve('dev/ai-client/runtime'), entry, project, generate});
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

// Operate the visible preview and the installed release independently of product probes.
async function review(frame, item) {
  const main = frame.locator('main');
  const names = main.locator('.record .name');
  const navigation = frame.locator('nav');
  const trips = [];
  const current = label => expect(navigation.locator('[aria-current="page"]')).toHaveText(label);
  async function inspect(row) {
    if (item.navigationOnly) await button(navigation, '详情').click();
    else await button(main.locator('.record').filter({hasText: row.name}), '查看详情').click();
    if (item.multipage) await current('详情');
    await expect(main.locator('h2')).toHaveText(row.name);
    await expect(main.locator('p')).toHaveText(row.amount + ' ' + item.unit);
    const opened = await main.locator('h2').innerText();
    await button(main, '返回列表').click();
    if (item.multipage) await current('首页');
    await expect(main.locator('h1')).toHaveText(item.title);
    await expect(names.first()).toBeVisible();
    trips.push({opened, returned: await names.allInnerTexts()});
  }
  await expect(names).toHaveText(item.items);
  if (item.navigationOnly) await inspect(item.records[0]);
  else {
    await inspect(item.records[1]);
    const query = main.getByLabel('关键词');
    const pager = main.locator('.pager > span');
    const matches = item.records.filter(row => row.name.includes(item.keyword));
    const pages = Math.ceil(matches.length / 2);
    await query.fill(item.keyword);
    await expect(pager).toHaveText('第 1 / ' + pages + ' 页');
    await button(main, '下一页').click();
    const restored = async () => {
      await expect(query).toHaveValue(item.keyword);
      await expect(pager).toHaveText('第 2 / ' + pages + ' 页');
      await expect(names).toHaveText(matches.slice(2, 4).map(row => row.name));
    };
    await restored();
    await inspect(matches[2]);
    await restored();
    await inspect(matches[3]);
    await restored();
    await button(main, '上一页').click();
    await query.fill('');
    await expect(pager).toHaveText('第 1 / ' + Math.ceil(item.records.length / 2) + ' 页');
  }
  await expect(names).toHaveText(item.items);
  const status = main.getByRole('status');
  await expect(status).toHaveCount(0);
  await button(main, item.action).click();
  await expect(status).toHaveText(item.expect);
  return {pass: true, trips, action: item.action, result: await status.innerText()};
}

const browser = await chromium.launch({executablePath: process.env.KF_AI_CHROME,
  args: ['--no-proxy-server', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']});

async function run(entry, item, worker) {
  let studio, receipt = '', preview;
  const observedBrowser = {async newContext(options) {
    const context = await browser.newContext(options);
    context.once('page', page => {studio = page;});
    return context;
  }};
  // At PUT the tested preview is still mounted. Verify it before allowing the
  // isolated service to persist anything, then let exercise reopen and publish.
  const observedWorker = {async call(command, ...args) {
    if (command === 'request' && args[0] === '/' && args[1] === 'PUT') {
      receipt = (await studio.locator('body').innerText()).split('\n')
        .filter(line => /已在模拟预览实测|以下操作待手动核对/u.test(line)).join(' ');
      const frame = studio.locator('.studio .viewport iframe:not(.staged)').last().contentFrame();
      try {preview = await review(frame, item);}
      catch (error) {
        preview = {pass: false, error: error.message.slice(0, 520)};
        throw error;
      }
    }
    return worker.call(command, ...args);
  }};
  const result = await exercise({browser: observedBrowser, entry, item, worker: observedWorker, output, review});
  result.receipt = receipt;
  result.previewOperations = preview;
  const repairs = result.calls.filter(call => call.repaired);
  const injections = result.calls.filter(call => call.injected);
  const expectedRepairs = item.fault === 'none' ? 0 : 1;
  // The default project also owns a separate login view. Assert the actual checks, not just a banner.
  const expectedChecks = ['进入', '返回', item.action, item.expect, ...(item.navigationOnly ? [] : ['筛选', '分页', '再次进入'])];
  result.pass = expectedChecks.every(label => receipt.includes(label)) && receipt.includes('已在模拟预览实测') && !receipt.includes('以下操作待手动核对') &&
    preview?.pass === true && result.special?.pass === true && !result.exceptions.length && !result.problems.length &&
    result.edits.length === 1 + expectedRepairs && result.edits.every(edit => edit.type === 'result') &&
    repairs.length === expectedRepairs && injections.length === expectedRepairs &&
    repairs.every(call => call.repaired === item.fault && call.file === injections[0].file && call.diagnostic.length > 0) &&
    result.pages === (item.multipage ? 3 : 2) && result.steps.at(-1)?.[0] === 'end' && result.status?.status === 'running';
  await save(entry + '-' + item.id + '.json', result);
  console.log(entry, item.id, result.pass, result.ms, repairs.length, receipt.slice(0, 110),
    result.problems[0]?.reason?.slice(0, 140) || '');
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
