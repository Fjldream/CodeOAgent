// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { tokenGate, listen } from '../src/http.mjs';
import { createStore } from '../src/project-store.mjs';
import { createDevelopment } from '../src/services.mjs';
import { createWaterStation } from '../local/water-station.mjs';

const frontend = process.env.KF_WORKBENCH_URL || process.env.KF_WORKBENCH_TRIAL_URL;
const chrome = process.env.KF_AI_CHROME;
test('默认工作台使用 KF 草稿、编辑器分组、改稿回包和预览诊断', {
  skip: !frontend || !chrome, timeout: 120000,
}, async t => {
  const require = createRequire(new URL('../../../agent-app/package.json', import.meta.url));
  const {chromium, expect} = require('@playwright/test');
  const root = await mkdtemp(join(tmpdir(), 'kf-workbench-check-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const token = 'workbench-local-test';
  const store = createStore(root);
  const {fixture} = createWaterStation(tokenGate(token));
  const tenant = 'test';
  const project = store.create(tenant, 'workbench-test', '工作台验收', fixture.bindings);
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  let input, finishEdit;
  // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
  let emitPreview;
  // end
  const canReply = new Promise(resolve => { finishEdit = resolve; });
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  const sendDraft = Promise.withResolvers(), finishPlan = Promise.withResolvers();
  t.after(() => { sendDraft.resolve(); finishPlan.resolve(); });
  // end
  t.after(finishEdit);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
  const codeExample = '<section>{{ pressure }}</section>';
  const assistantReply = [
    '## 改稿完成', '- 已更新选中的文件。', '',
    '| 文件 | 状态 |', '| --- | --- |', '| App.vue | 已更新 |', '',
    '~~~vue', codeExample, '~~~',
  ].join('\n');
  // end
  const service = createDevelopment({
    store, tenant, authorize: tokenGate(token), node: {read: () => null}, fixture,
    generateEdit: async payload => {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      // modified by jinlong.feng at 2026-12-12 对话界面细节统一
      if (payload.stage === 'dialogue') {
        return payload.dialogue.edit(payload.dialogue.input.message, payload.dialogue.signal);
      }
      // end
      if (payload.stage === 'brief') {
        await sendDraft.promise;
        payload.onPlanPreview('我会修改当前页面的标题。');
        await finishPlan.promise;
        return {intent:'edit',message:'我会把当前页面的标题改成「助手续改」。'};
      }
      // end
      // end
      input = payload;
      // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      emitPreview = () => payload.onDelta('{"message":"正在编辑页面","source":"<template>流式片段');
      // end
      await canReply;
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
      return {file: payload.file, source: payload.source.replace('手动修改', '助手续改'), message: assistantReply};
      // end
    },
  });
  const backend = await listen(service, 0);
  t.after(() => { service.closeAllConnections(); service.close(); });

  const browser = await chromium.launch({executablePath: chrome, headless: true, args: ['--no-proxy-server']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1536, height: 920}});
  page.setDefaultTimeout(13000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  const signIn = target => target.addInitScript(token => {
    if (window.top === window) sessionStorage.setItem('userStore', JSON.stringify({
      loginInfo: {access_token: token, userId: 'trial'}, userInfo: {userType: '03', tenantId: 'test'},
    }));
  }, token);
  await signIn(page);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: {writeText: async text => { window.copiedCode = text; }},
  }));
  // end
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  let browserOnly = process.env.KF_TEST_BROWSER_HISTORY === '1';
  const connect = target => target.route(new URL('/api/**', frontend).href, async route => {
    const path = new URL(route.request().url()).pathname;
    if (/^\/api\/oem\/oemImg\/(logo|leftIcon|login)\.png$/.test(path)) {
      return route.fulfill({path: fileURLToPath(new URL('../../../devFront/preview-oem/' + path.split('/').at(-1), import.meta.url))});
    }
    if (path.startsWith('/api/ai-client/')) {
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      if (path.endsWith('/chat')) return route.continue({url:backend + path});
      // end
      // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
      const target = new URL(route.request().url());
      const response = await route.fetch({url:backend + path + target.search});
      if (browserOnly && path.endsWith('/' + project.projectId) && route.request().method() === 'GET') {
        const detail = await response.json();
        delete detail.capabilities.conversationHistory;
        return route.fulfill({json:detail});
      }
      // end
      if (!response.ok() && response.status() !== 409) t.diagnostic(path + ' ' + await response.text());
      return route.fulfill({response});
    }
    return route.fulfill({json: {errorCode: 0, data: path.endsWith('oemConfig') ? {subItemList: []} : []}});
  });
  await connect(page);
  // end
  const url = frontend + '/#/main/client-ai-workbench?group=default&project=' + project.projectId;
  await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 45000});
  await page.getByText('代码编辑', {exact: true}).click().catch(async cause => { t.diagnostic((await page.locator('body').innerText()).slice(-1300)); throw cause; });
  const iframe = page.frameLocator('iframe[title="CodinGame 工程代码工作台"]');
  const editor = iframe.locator('.editor-instance .monaco-editor').first();
  const split = page.getByRole('button', {name: '向右分栏'});
  try {
    await expect(split).toBeEnabled({timeout: 25000});
  } catch (cause) {
    t.diagnostic(await page.locator('.code-workbench').innerText());
    t.diagnostic((await iframe.locator('body').innerText()).slice(0, 600));
    throw cause;
  }
  await expect(iframe.locator('.explorer-viewlet')).toBeVisible();
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  const panel = iframe.locator('.markers-panel');
  await expect(panel).toBeHidden();
  await page.getByRole('button',{name:'问题',exact:true}).click();
  await expect(panel).toBeVisible();
  // end
  await expect(editor).toBeVisible();
  await split.click();
  await expect(iframe.locator('.editor-group-container')).toHaveCount(2);
  const activeEditor = iframe.locator('.editor-group-container.active .editor-instance .monaco-editor');
  const explorer = iframe.locator('.explorer-viewlet');
  await explorer.getByText('main.js', {exact: true}).dblclick();
  await expect(iframe.locator('.editor-group-container.active .tab.active')).toContainText('main.js');
  await iframe.locator('.editor-group-container').first().locator('.tab').filter({hasText: 'App.vue'}).click();
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  async function replace(source) {
    await activeEditor.locator('.view-lines').click({position: {x: 18, y: 12}});
    await page.keyboard.press(modifier + '+a');
    await page.keyboard.insertText(source);
  }
  const source = '<template>\n  <main>手动修改</main>\n</template>';
  await replace(source);
  const save = page.getByRole('button', {name: '保存草稿'});
  await expect(save).toBeVisible();
  await page.getByText('AI 开发', {exact: true}).click();
  // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
  const prompt = page.getByRole('textbox', {name: '页面修改要求'});
  const send = page.getByRole('button', {name: '发送', exact: true});
  await prompt.fill('第一行');
  await prompt.press('Shift+Enter');
  await expect(prompt).toHaveValue('第一行\n');
  await prompt.dispatchEvent('keydown', {key: 'Enter', isComposing: true});
  await expect(prompt).toHaveValue('第一行\n');
  await prompt.fill('把手动修改改成助手续改');
  await prompt.press('Enter');
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
  let streamingNodes;
  const reader = page.getByRole('dialog', {name:'展开代码'});
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  try {
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    const currentTurn = page.getByRole('log').locator('article').last();
    // modified by jinlong.feng at 2026-12-12 对话界面细节统一
    await expect(currentTurn.locator(':scope > .query-activity:first-child')).toBeVisible();
    // end
    await expect(currentTurn.locator('.edit-plan')).toHaveCount(0);
    sendDraft.resolve();
    await expect(currentTurn.getByLabel('本轮修改计划')).toHaveText('我会修改当前页面的标题。');
    assert.equal(input, undefined);
    finishPlan.resolve();
    // end
    await expect.poll(() => Boolean(input)).toBe(true);
    // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
    await prompt.fill('下一轮草稿');
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    await expect(send).toHaveCount(0);
    await expect(page.getByRole('button',{name:'停止',exact:true})).toBeEnabled();
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    await expect(page.getByLabel('本轮修改计划')).toHaveText('我会把当前页面的标题改成「助手续改」。');
    // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
    const progress = currentTurn.getByRole('button', {name:/执行步骤/});
    await expect(progress).toContainText(/正在生成组件|正在修改当前页面/);
    // end
    // end
    await expect(progress).toContainText(/已用 [1-9]/);
    await progress.click();
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    input.onDelta('', {activity:'processing'});
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    await expect(progress).toBeVisible();
    // end
    await expect(page.getByRole('log').getByText('正在编辑页面')).toHaveCount(0);
    // end
    // modified by jinlong.feng at 2026-12-12 对话界面细节统一
    const taskProgress = currentTurn.getByRole('button', {name:/任务进度/});
    await taskProgress.click();
    await expect(currentTurn.getByText(/准备工程上下文/, {exact:false}).last()).toBeVisible();
    // end
    // end
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
    // modified by jinlong.feng at 2026-12-02 预览原位最大化
    await page.getByRole('button',{name:'最大化预览'}).click();
    await expect(page.getByRole('button',{name:'还原预览'})).toBeVisible();
    emitPreview();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:'最大化预览'})).toBeVisible();
    // end
    const partial = page.getByRole('log').locator('article').last();
    await expect(partial.getByText('正在编辑页面')).toBeVisible();
  // modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
    await expect(partial.locator('.edit-receipt')).toHaveCount(0);
  // end
    await expect(partial.locator('.source-line')).toHaveText('<template>流式片段');
    // end
    // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
    // modified by jinlong.feng at 2026-12-12 对话界面细节统一
    await expect(page.getByRole('button', {name:'开始新话题'})).toBeDisabled();
    // end
    await expect(page.getByRole('button', {name:'停止', exact:true})).toBeEnabled();
    await expect(prompt).toHaveValue('下一轮草稿');
    // end
    const divider = page.getByRole('separator',{name:'调整对话和预览宽度'});
    const before = Number(await divider.getAttribute('aria-valuenow'));
    await divider.press('ArrowRight');
    await expect(divider).toHaveAttribute('aria-valuenow',String(before + 16));
    await page.getByText('代码编辑',{exact:true}).click();
    // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
    await expect(activeEditor.locator('.view-lines')).toContainText('手动修改');
    // end
    await page.getByText('AI 开发',{exact:true}).click();
    await expect(divider).toHaveAttribute('aria-valuenow',String(before + 16));
    // modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    // modified by jinlong.feng at 2026-12-12 对话界面细节统一
    const fileCard = partial.locator(':scope > .query-activity ~ .reply-body ~ .change-details .result-file');
    await expect(fileCard.locator('.code-toolbar')).toHaveCount(1);
    // end
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
    await fileCard.getByRole('button', {name:'查看全部代码'}).click();
    // end
    await expect(fileCard.locator('.source-line')).toHaveText('<template>流式片段');
    streamingNodes = await partial.evaluateHandle(turn => ({
      body:turn.querySelector('.reply-body .answer'),
      file:turn.querySelector('.result-file'),
      code:turn.querySelector('.result-file .code-scroll'),
    }));
    await fileCard.getByRole('button', {name:'展开', exact:true}).click();
    await expect(reader.locator('.source-line')).toHaveText('<template>流式片段');
    // end
  } finally { finishEdit(); }
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
  await expect(reader.locator('.code-lines')).toContainText('助手续改');
  await page.keyboard.press('Escape');
  await expect(reader).toBeHidden();
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
  const history = page.getByRole('log', {name: '开发对话记录'});
  // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  const completed = history.locator('article').last().getByRole('button', {name:/执行步骤/});
  await expect(completed).toContainText('用时');
  // end
  await expect(completed).toHaveAttribute('aria-expanded', 'false');
  await completed.click();
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  await history.getByRole('button', {name:/校验运行预览/}).click();
  await expect(history.getByText(/构建预览文档/).last()).toBeVisible();
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  await expect(completed).toContainText('已改 1 个文件');
  await expect(history.getByLabel('本轮已改文件').getByRole('button', {name:input.file})).toBeVisible();
  // end
  await completed.click();
  // end
  await expect(history.getByRole('heading', {name: '改稿完成'})).toBeVisible();
  // modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
  const receipt = history.locator('.edit-receipt');
  // modified by jinlong.feng at 2026-12-11 精简工作台页面入口
  await expect(receipt.getByText('本轮改稿完成')).toHaveCount(0);
  await expect(receipt.getByRole('button', {name:/^查看.*↗/})).toHaveCount(0);
  await expect(page.getByRole('combobox',{name:'预览页面'})).toHaveCount(0);
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  await expect(history.getByRole('button',{name:'保存当前工程草稿'})).toBeEnabled();
  await expect(receipt.getByRole('button',{name:'查看效果'})).toBeVisible();
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  const completedFile = history.locator('.turn > .query-activity ~ .reply-body.edit-receipt ~ .change-details[open] .result-file');
  await expect(completedFile.locator('.code-toolbar')).toHaveCount(1);
    // end
  // end
  await expect(completedFile.getByRole('button', {name:'收起代码'})).toHaveAttribute('aria-expanded', 'true');
  await expect(completedFile.locator('.code-lines')).toContainText('助手续改');
  assert.equal(await streamingNodes.evaluate(({body, file, code}) =>
    body?.isConnected && body.textContent.includes('改稿完成') &&
    file?.isConnected && code?.isConnected && code.textContent.includes('助手续改')), true);
  await streamingNodes.dispose();
  // end
  // end
  await expect(history.getByRole('listitem')).toHaveText('已更新选中的文件。');
  await expect(history.getByRole('cell', {name: 'App.vue'})).toBeVisible();
  // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
  const formattedReply = history.locator('article').last().locator('.answer');
  await expect(formattedReply.locator('.source-line')).toHaveText(codeExample);
  await formattedReply.getByRole('button', {name: '复制'}).click();
  await expect(formattedReply.getByRole('button', {name: '已复制'})).toBeVisible();
  assert.equal(await page.evaluate(() => window.copiedCode), codeExample);
  const expand = formattedReply.getByRole('button', {name: '展开'});
  // end
  await expand.click();
  await expect(reader.locator('.source-line')).toHaveText(codeExample);
  await page.keyboard.press('Escape');
  await expect(reader).toBeHidden();
  await expect(expand).toBeFocused();
  await expand.click();
  await reader.getByRole('button', {name: '收起'}).click();
  await expect(reader).toBeHidden();
  await expect(prompt).toHaveValue('下一轮草稿');
  await expect(send).toBeEnabled();
  // end
  assert.equal(input.file, 'src/App.vue');
  assert.equal(input.source, source);
  // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
  const editFailure = 'OpenCode 未能完成智能客户端改稿，请重试。';
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  let newTopicHistory;
  await page.route('**/api/ai-client/projects/*/chat', route => {
    newTopicHistory = route.request().postDataJSON().history;
    return route.fulfill({status:502, json:{error:editFailure}});
  }, {times:1});
  // end
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  await page.getByRole('button', {name:'开始新话题'}).click();
  await expect(history.getByRole('separator')).toHaveText('新话题');
  await expect(prompt).toHaveValue('下一轮草稿');
  await prompt.fill('再核对一次');
    // end
  await prompt.press('Enter');
  const failure = history.locator('article').last();
  const toast = page.locator('.el-message--error').filter({hasText:editFailure});
  await expect(toast).toHaveCount(1);
  await expect(toast).toBeVisible();
  // modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
  await expect(failure.locator('.edit-receipt')).toHaveCount(0);
  // end
  await expect(page.getByText(editFailure, {exact:true})).toHaveCount(1);
  await expect(toast).toHaveCount(0, {timeout:6000});
  await expect(page.getByText(editFailure, {exact:true})).toHaveCount(0);
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  const failedSummary = failure.getByRole('button', {name:/未完成.*等待模型回复/});
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  await expect(failure.locator(':scope > .query-activity:first-child')).toBeVisible();
    // end
  // end
  await expect(failedSummary).toHaveAttribute('aria-expanded', 'false');
  await failedSummary.click();
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  const failedTimeline = failure.getByLabel('执行步骤明细');
  await expect(failedTimeline).toBeVisible();
  const headerBounds = await failedSummary.boundingBox();
  assert.ok((await failedTimeline.boundingBox()).y >= headerBounds.y + headerBounds.height - 1);
    // end
  // end
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  await failedTimeline.getByRole('button', {name:/任务进度/}).click();
  await expect(failedTimeline.getByText(new RegExp(editFailure)).last()).toBeVisible();
  // end
  // end
  await expect(failure.getByText('构建预览文档')).toHaveCount(0);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件
  await history.getByRole('button', {name: 'App.vue ↗'}).click();
  // end
  await expect(split).toBeEnabled({timeout: 20000});
  await expect(iframe.locator('.editor-group-container')).toHaveCount(2);
  await expect(activeEditor.locator('.view-lines')).toContainText('助手续改');
  await activeEditor.locator('.view-lines').click({position: {x: 10, y: 10}});
  await page.keyboard.press(modifier + '+s');
  await expect(save).toHaveCount(0);
  const persisted = store.read(tenant, project.projectId);
  assert.notEqual(persisted.revision, project.revision);
  assert.equal(persisted.files[input.file], input.source.replace('手动修改', '助手续改'));
  await replace('<template>\n  <section>\n</template>');
  await page.getByRole('button', {name: '构建预览'}).click();
  const problem = iframe.locator('.markers-panel .monaco-list-row').filter({hasText: /missing|缺少|结束标签/i}).first();
  await expect(problem).toBeVisible();
  await explorer.getByText('main.js', {exact: true}).dblclick();
  await expect(iframe.locator('.editor-group-container.active .tab.active')).toContainText('main.js');
  await problem.dblclick();
  await expect(iframe.locator('.editor-group-container.active .tab.active')).toContainText('App.vue');
  await expect(activeEditor.locator('.current-line')).toBeVisible();
  await expect(activeEditor.locator('.margin-view-overlays .current-line').locator('..')).toContainText('2');
  if (process.env.KF_WORKBENCH_SCREENSHOT) await page.screenshot({path: process.env.KF_WORKBENCH_SCREENSHOT});
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  await replace(source);
  await page.getByRole('button',{name:'构建预览'}).click();
  await expect(page.getByRole('dialog',{name:'运行预览'})).toBeVisible();
  await expect(panel).toBeHidden();
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  const dialog = page.getByRole('dialog',{name:'运行预览'});
  const previewFrame = page.frameLocator('.viewport iframe:not(.staged)');
  await expect(previewFrame.locator('main')).toHaveText('手动修改');
  await dialog.getByRole('button',{name:'最小化预览'}).click();
  await replace(source.replace('手动修改','下一版'));
  const restore = page.getByRole('button',{name:'恢复预览'});
  await expect(restore).toContainText('待构建');
  await restore.click();
  await expect(previewFrame.locator('main')).toHaveText('手动修改');
  await dialog.getByRole('button',{name:'最小化预览'}).click();
  await page.getByRole('button',{name:'构建预览'}).click();
  await expect(previewFrame.locator('main')).toHaveText('下一版');
  await expect(dialog.getByText('待构建')).toHaveCount(0);
  await dialog.getByRole('button',{name:'关闭预览'}).click();
  await expect(restore).toHaveCount(0);
  // end
  await replace('<template>\n  <section>\n</template>');
  await page.getByRole('button',{name:'构建预览'}).click();
  await expect(problem).toBeVisible();
  // end
  store.save(tenant, project.projectId, persisted.revision, {name: '并行草稿'});
  await save.click();
  await expect(page.locator('.notice')).toContainText('草稿已更新');
  await expect(save).toBeVisible();
  assert.equal(store.read(tenant, project.projectId).files[input.file], persisted.files[input.file]);
  await expect(activeEditor.locator('.view-lines')).toContainText('<section>');
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(activeEditor.locator('.view-lines')).toContainText('助手续改', {timeout: 20000});
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  assert.deepEqual(newTopicHistory, []);
  await page.getByText('AI 开发', {exact:true}).click();
  await expect(history.getByRole('separator')).toHaveText('新话题');
  // modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
  await expect(receipt).toHaveCount(1);
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  await expect(history.getByRole('button',{name:'保存当前工程草稿'})).toHaveCount(0);
  // end
  // end
  await expect(history.getByRole('heading', {name:'改稿完成'})).toBeAttached();
  await expect(history.locator('article').last()).toContainText('未完成');
  await expect.poll(() => history.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop)).toBeLessThan(3);
  // end
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  if (browserOnly) {
    browserOnly = false;
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(history.getByRole('heading', {name:'改稿完成'})).toBeAttached();
  }
  const secondDevice = await browser.newPage();
  await signIn(secondDevice);
  await connect(secondDevice);
  await secondDevice.goto(url);
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  await secondDevice.getByLabel('开发模式').getByText('AI 开发', {exact:true}).click();
  // end
  const remoteHistory = secondDevice.getByRole('log', {name:'开发对话记录'});
  await expect(remoteHistory.getByRole('heading', {name:'改稿完成'})).toBeAttached();
  await expect(remoteHistory.getByRole('separator')).toHaveText('新话题');
  await expect(remoteHistory.locator('article').last()).toContainText('未完成');
  // end
  assert.deepEqual(errors, []);
});
// end
