// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import test from 'node:test';
import { once } from 'node:events';
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
import { createWaterStationSample } from './fixtures/water-station/project.mjs';
// end

const require = createRequire(new URL('../../../agent-app/package.json', import.meta.url));
const distribution = process.env.KF_AI_CENTER_BUILD;
// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
const frontend = process.env.KF_WORKBENCH_URL;
// end
const chrome = process.env.KF_AI_CHROME;
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2' };

// modified by jinlong.feng at 2026-12-02 工作台开发模式模板编译修复
test('工作台模板在保留注释的 Vue 开发模式下能够编译', () => {
  const frontend = createRequire(new URL('../../../devFront/package.json', import.meta.url));
  const {parse, compileTemplate} = frontend('@vue/compiler-sfc');
  const filename = 'ClientProjectStudio.vue';
  const source = readFileSync(new URL('../../../devFront/src/ai-client/' + filename, import.meta.url), 'utf8');
  const {descriptor, errors} = parse(source, {filename});
  assert.deepEqual(errors, []);
  const compiled = compileTemplate({filename, source:descriptor.template.content, id:'studio',
    isProd:false, compilerOptions:{comments:true}});
  assert.deepEqual(compiled.errors, []);
});
// end

test('KF 工程组入口可打开已保存工程，预览定位源码，坏稿保留成功画面，保存后可以重开', {
  skip: (!distribution && !frontend) || !chrome ? '需要 KF 前端和 KF_AI_CHROME' : false,
  timeout: 150000,
}, async (t) => {
  const root = resolve(distribution || '.');
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname.startsWith('/api/')) {
      const status = pathname === '/api/ai-client/projects' ? 404 : 200;
      response.writeHead(status, { 'content-type':'application/json' });
      return response.end(JSON.stringify({ errorCode:0, data: pathname.includes('oemConfig') ? { subItemList:[] } : [] }));
    }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep) || !existsSync(file)) { response.writeHead(404); return response.end(); }
    response.setHeader('content-type', types[extname(file)] || 'application/octet-stream');
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const { chromium, expect } = require('@playwright/test');
  const browser = await chromium.launch({ executablePath:chrome, headless:true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport:{ width:1536, height:920 } });
  await page.addInitScript(() => {
    if (window.top === window) sessionStorage.setItem('userStore', JSON.stringify({
      loginInfo:{ access_token:'studio-test-session', userId:'studio-test' },
      userInfo:{ userType:'03', tenantId:'studio-test' },
    }));
  });
  // modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
  const fixtureUrl = 'http://127.0.0.1:' + server.address().port;
  if (frontend) await page.route(new URL('/api/**', frontend).href, async route => {
    const {pathname, search} = new URL(route.request().url());
    await route.fulfill({response: await route.fetch({url: fixtureUrl + pathname + search})});
  });
  // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
  const station = createWaterStationSample('default');
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
  station.hasProjectPermission = true;
  // end
  let rejectSave = false;
  await page.route('**/api/ai-client/projects**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/projects')) return route.fulfill({json:[station]});
    if (route.request().method() === 'PUT') {
      if (rejectSave) {
        rejectSave = false;
        return route.fulfill({status:409,json:{error:'模拟草稿保存失败'}});
      }
      Object.assign(station,route.request().postDataJSON(),{revision:String(Number(station.revision)+1)});
    }
    return route.fulfill({json:station});
  });
  await page.goto((frontend || fixtureUrl) + '/#/main/client-ai-workbench?example=water');
  await expect(page.getByRole('row').filter({hasText:station.name})).toBeVisible();
  await expect(page.getByRole('button',{name:'打开供水站示例'})).toHaveCount(0);
  // modified by jinlong.feng at 2026-12-03 智能客户端工程组导航
  const projectGroups = page.locator('.main-custom-tree [data-key="ai-client"]');
  const selectedGroup = projectGroups.locator('[data-key="ai-client:group:default"].is-current');
  await expect(selectedGroup).toBeVisible();
  // end
  await page.getByRole('row').filter({hasText:station.name}).dblclick();
  // end
  const preview = page.frameLocator('iframe[title="Vue 工程模拟预览"]:not(.staged)');
  const card = preview.locator('.pressure-card');
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  const divider = page.getByRole('separator',{name:'调整对话和预览宽度'});
  const chatWidth = () => page.locator('.chat').evaluate(element => element.offsetWidth);
  const initialWidth = await chatWidth();
  // modified by jinlong.feng at 2026-12-03 智能客户端工程组导航
  await expect(selectedGroup).toBeVisible();
  await expect(projectGroups.getByText(station.name, {exact:true})).toHaveCount(0);
  // end
  const grip = await divider.boundingBox();
  await page.mouse.move(grip.x + grip.width/2, grip.y + 80);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width/2 + 110, grip.y + 80,{steps:8});
  await page.mouse.up();
  await expect.poll(chatWidth).toBe(initialWidth + 110);
  await page.reload();
  await expect.poll(chatWidth).toBe(initialWidth + 110);
  await page.setViewportSize({width:800,height:920});
  await expect(divider).toBeHidden();
  await page.setViewportSize({width:1536,height:920});
  await expect.poll(chatWidth).toBe(initialWidth + 110);
  await divider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(chatWidth).toBe(initialWidth + 94);
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  await page.getByRole('button',{name:'选取组件',exact:true}).click();
  await card.click();
  // end
  const context = page.getByRole('group',{name:'当前选中的预览组件'});
  await expect(context).toContainText('出口压力');
  await expect(context.getByRole('button',{name:'PressureCard.vue'})).toHaveAttribute('title','src/components/PressureCard.vue');
  const prompt = page.getByRole('textbox',{name:'页面修改要求'});
  await prompt.fill('保留输入草稿');
  await context.getByRole('button',{name:'取消选区'}).click();
  await expect(context).toHaveCount(0);
  await expect(prompt).toHaveValue('保留输入草稿');
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  await page.getByRole('button',{name:'选取组件',exact:true}).click();
  await preview.locator('[data-kf-label="报警事件"]').click();
  // end
  await expect(context).toContainText('报警事件');
  await expect(context.getByRole('button',{name:'AlarmTable.vue'})).toBeVisible();
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  await page.getByRole('button',{name:'选取组件',exact:true}).click();
  await card.click();
  // end
  // end
  assert.match(await card.innerText(), /580\s*kPa/);
  // modified by jinlong.feng at 2026-12-02 智能客户端工作台布局
  const previewPanel = page.getByRole('dialog', { name:'运行预览' });
  const previewTrigger = page.getByRole('button', { name:'查看预览' });
  const originalFrame = await preview.locator('body').evaluateHandle(body => body);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  await context.getByRole('button',{name:'PressureCard.vue'}).click();
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
  const ide = page.frameLocator('iframe[title="CodinGame 工程代码工作台"]');
  page.setDefaultTimeout(12000);
  const tree = ide.locator('.explorer-viewlet');
  const group = ide.locator('.editor-group-container.active');
  const editor = group.locator('.editor-instance .monaco-editor');
  const editorInput = editor.locator('textarea.inputarea');
  const codeLines = editor.locator('.view-lines');
  const tab = name => group.locator('.tab').filter({hasText:name});
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  const save = page.getByRole('button',{name:'保存草稿',exact:true});
  const format = page.getByRole('button',{name:'格式化',exact:true});
  async function treeMenu(name, action) {
    await tree.getByText(name,{exact:true}).click({button:'right'});
    await ide.getByRole('menuitem',{name:new RegExp('^'+action)}).click({delay:150});
  }
  async function nameNode(name, action, value) {
    await treeMenu(name,action);
    const input = ide.getByRole('textbox',{name:/输入文件名|输入.*名称/});
    await input.fill(value);
    await input.press('Enter');
    await expect(tree.getByText(value,{exact:true})).toBeVisible();
  }
  async function removeNode(name, confirm) {
    const result = page.waitForEvent('dialog').then(async dialog => {
      assert.match(dialog.message(),/删除/);
      if (confirm) await dialog.accept(); else await dialog.dismiss();
    });
    await treeMenu(name,'永久删除');
    await result;
    const row = tree.getByText(name,{exact:true});
    if (confirm) await expect(row).toHaveCount(0); else await expect(row).toBeVisible();
  }
  async function replaceSource(value) {
    await editorInput.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press(modifier+'+A');
    await page.keyboard.insertText(value);
  }
  const suggestion = label => ide.locator('.suggest-widget.visible .monaco-list-row')
    .filter({has:ide.getByText(label,{exact:true})}).first();
  async function expectCompletion(label) {
    await page.keyboard.press('Control+Space');
    await expect(suggestion(label)).toBeVisible({timeout:12000});
    await page.keyboard.press('Escape');
  }
  async function expectCode(text) {
    await expect.poll(async () => (await codeLines.innerText()).replaceAll('\u00a0',' ')).toContain(text);
  }
  await expect(tab('PressureCard.vue')).toBeVisible();
  await expect(page.locator('.preview')).toBeHidden();
  await previewTrigger.click();
  await previewPanel.waitFor();
  assert.ok(await originalFrame.evaluate(body => body === document.body && body.isConnected));
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  // Exercise a resized, moved popup rather than its default rectangle.
  await previewPanel.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  const centered = await previewPanel.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(centered.width > viewport.width * .8 && centered.height > viewport.height * .8);
  assert.ok(Math.abs(centered.x * 2 + centered.width - viewport.width) < 2);
  assert.ok(Math.abs(centered.y * 2 + centered.height - viewport.height) < 2);
  // end
  const popupGrip = previewPanel.locator('.preview-grip');
  const gripBounds = await popupGrip.boundingBox();
  await page.mouse.move(gripBounds.x+6,gripBounds.y+8);
  await page.mouse.down(); await page.mouse.move(gripBounds.x-85,gripBounds.y+28); await page.mouse.up();
  await previewPanel.evaluate(el => { el.style.width='490px'; el.style.height='390px'; });
  const popupRect = await previewPanel.boundingBox();
  await page.getByRole('button',{name:'最大化预览'}).click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual({x:0,y:0,...page.viewportSize()});
  await page.getByRole('button',{name:'还原预览'}).click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual(popupRect);
  // end
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  const restore = page.getByRole('button',{name:'恢复预览'});
  await previewPanel.getByRole('button',{name:'最小化预览'}).click();
  await restore.click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual(popupRect);
  await previewPanel.getByRole('button',{name:'最大化预览'}).click();
  await previewPanel.getByRole('button',{name:'最小化预览'}).click();
  await restore.click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual({x:0,y:0,...page.viewportSize()});
  await previewPanel.getByRole('button',{name:'还原预览'}).click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual(popupRect);
  await previewPanel.getByRole('button',{name:'关闭预览'}).click();
  // end
  await nameNode('components','新建文件[.]','format.js');
  await expect(tab('format.js')).toBeVisible();
  const savedFile = 'export const unit = "kPa";';
  await replaceSource(savedFile);
  await expect(tab('format.js')).toHaveClass(/dirty/);
  await page.getByText('AI 开发',{exact:true}).click();
  await page.getByText('代码编辑',{exact:true}).click();
  await editorInput.focus();
  await page.keyboard.press(modifier+'+z');
  await expect(codeLines).not.toContainText('kPa');
  await page.keyboard.press(modifier+'+Shift+z');
  await page.keyboard.press(modifier+'+s');
  await expect(save).toHaveCount(0);
  assert.equal(station.files['src/components/format.js'],savedFile);
  const originalCard = station.files['src/components/PressureCard.vue'];
  await replaceSource('Math');
  await page.keyboard.type('.ro',{delay:90});
  await suggestion('round').dblclick({timeout:12000});
  await expectCode('Math.round');
  await replaceSource('Math.max');
  await page.keyboard.type('(');
  await ide.locator('.parameter-hints-widget.visible').getByText(/values/).first().waitFor();
  await replaceSource('export const meter = {pressureUnit:"kPa"};');
  await tree.getByText('AlarmTable.vue',{exact:true}).dblclick();
  const originalAlarm = station.files['src/components/AlarmTable.vue'];
  await replaceSource("<script setup>defineProps({readingValue:Number}); defineEmits(['alarm-raised']);</script><template><div/></template>");
  await tab('PressureCard.vue').click();
  const script = "<script setup>import AlarmPanel from './AlarmTable.vue'; import {meter} from './format.js'; import {ref} from 'vue'; const pressure = ref(meter);</script>";
  await replaceSource("<script setup>import {meter} from './format.js'; meter.pre");
  await expectCompletion('pressureUnit');
  await replaceSource("<script setup>import AlarmPanel from './Al");
  await expectCompletion('./AlarmTable.vue');
  for (const [template,suggestion] of [['{{ pres','pressure'],['{{ pressure.pre','pressureUnit'],['<AlarmP','AlarmPanel'],
    ['<AlarmPanel :read',':reading-value'],['<AlarmPanel @alarm','@alarm-raised']]) {
    await replaceSource(script+'<template><section title="A &amp; B">'+template);
    await expectCompletion(suggestion);
  }
  await replaceSource(originalCard);
  await tab('AlarmTable.vue').click();
  await replaceSource(originalAlarm);
  await tab('format.js').click();
  await replaceSource(savedFile);
  await tab('PressureCard.vue').click();

  await tab('format.js').click();
  const compactJs = 'const meter={value:3};';
  await replaceSource(compactJs);
  rejectSave = true;
  await save.click();
  await expect(page.locator('.notice')).toContainText('模拟草稿保存失败');
  await expect(save).toBeVisible();
  await format.click();
  await expectCode('value: 3');
  await editorInput.focus();
  await page.keyboard.press(modifier+'+z');
  await expectCode(compactJs);
  await replaceSource('const =');
  await format.click();
  await expect(page.locator('.code-workbench [role=alert]')).toBeVisible();
  await expectCode('const =');
  await replaceSource(savedFile);
  await tab('PressureCard.vue').click();
  await replaceSource('<script setup>const limit={n:2};</script><template><p>{{limit.n}}</p></template><style scoped>.p{color:red}</style>');
  await format.click();
  await expectCode('color: red');
  await replaceSource(originalCard);
  await page.getByRole('button',{name:'工程搜索'}).click();
  await page.getByRole('searchbox',{name:'搜索源码'}).fill('outletPressure');
  await page.locator('.matches button').filter({hasText:'src/components/PressureCard.vue'}).first().click();
  await expect(group.locator('.tab.active')).toContainText('PressureCard.vue');
  await nameNode('components','新建文件夹','empty');
  await nameNode('empty','新建文件[.]','layout.css');
  await expect(group.locator('.tab.active')).toContainText('layout.css');
  await replaceSource('.panel{color:red}');
  await format.click();
  await expectCode('color: red');
  await save.click();
  await expect(save).toHaveCount(0);
  await removeNode('layout.css',false);
  await removeNode('layout.css',true);
  await nameNode('components','重命名','panels');
  await expect(tab('PressureCard.vue')).toBeVisible();
  if (!await tree.getByText('PressureCard.vue',{exact:true}).isVisible()) await tree.getByText('panels',{exact:true}).click();
  await nameNode('PressureCard.vue','重命名','PressureGauge.vue');
  await expect(tab('PressureGauge.vue')).toBeVisible();
  await removeNode('format.js',true);
  await expect(tab('format.js')).toHaveCount(0);
  await save.click();
  await expect(save).toHaveCount(0);
  const structural = station;
  assert.ok(structural.folders.includes('src/panels/empty'));
  assert.ok(structural.files['src/pages/StationOverview.vue'].includes('panels/PressureGauge.vue'));
  assert.ok(!Object.hasOwn(structural.files,'src/components/PressureCard.vue'));
  await tree.getByText('PressureGauge.vue',{exact:true}).dblclick();
  await replaceSource('<template><div>');
  await page.getByRole('button',{name:'构建预览'}).click();
  const problem = ide.locator('.markers-panel .monaco-list-row').filter({hasText:/missing|缺少|结束标签/i}).first();
  await expect(problem).toBeVisible();
  const panel = ide.locator('.part.panel');
  const bounds = await panel.boundingBox();
  const sash = ide.locator('.monaco-sash.horizontal:not(.disabled)').filter({visible:true});
  const handles = await Promise.all((await sash.all()).map(handle => handle.boundingBox()));
  const x = bounds.x + bounds.width / 2;
  const handle = handles.find(box => box && x > box.x && x < box.x + box.width && Math.abs(box.y - bounds.y) < 8);
  assert.ok(handle,'问题面板上沿应提供可拖动的分隔线');
  await page.mouse.move(x,handle.y + handle.height/2);
  await page.mouse.down();
  await page.mouse.move(x,bounds.y-75,{steps:8});
  await page.mouse.up();
  await expect.poll(async () => (await panel.boundingBox()).height).toBeGreaterThan(bounds.height+40);
  await tree.getByText('main.js',{exact:true}).dblclick();
  await problem.dblclick();
  await expect(group.locator('.tab.active')).toContainText('PressureGauge.vue');
  assert.match(await card.innerText(), /580\s*kPa/);
  await save.click();
  await expect(save).toHaveCount(0);
  station.files['src/assets/indicator.svg'] = 'data:image/svg+xml;base64,' +
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="6"/></svg>').toString('base64');
  await page.reload();
  await page.getByText('代码编辑',{exact:true}).click();
  await expect(problem).toBeVisible();
  if (!await tree.getByText('indicator.svg',{exact:true}).isVisible()) await tree.getByText('assets',{exact:true}).click();
  await tree.getByText('indicator.svg',{exact:true}).dblclick();
  const image = group.getByRole('img',{name:'indicator.svg'});
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(12);
  await removeNode('assets',false);
  await removeNode('assets',true);
  await expect(tab('indicator.svg')).toHaveCount(0);
  await save.click();
  await expect(save).toHaveCount(0);
  assert.ok(!Object.hasOwn(station.files,'src/assets/indicator.svg'));
  await previewTrigger.click();
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  await page.getByText('草稿联调', { exact:true }).click();
  // end
  await expect(page.locator('.live-snapshot')).toBeVisible();
  const fixture = {
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    hasProjectPermission:true,
    // end
    projectId:'studio-app', groupId:'default', revision:'a'.repeat(32), name:'联调工程',
    deployment:{ releaseId:'b'.repeat(32) }, capabilities:{ snapshot:true, chat:true },
    bindings:{ pressure:{source:'StationRT',tag:'P_OUT',label:'出口压力',unit:'kPa'} },
    files:Object.fromEntries(['src/App.vue','src/main.js','src/client-data.js'].map(file => [
      file, readFileSync(new URL('../template/' + file, import.meta.url),'utf8'),
    ])),
  };
  let editRequest;
  let pressure = 575;
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
  // modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
  let emptyResponse = false;
  // end
  let sessionReads = 0;
  let releaseFirstRead;
  const firstRead = new Promise(resolve => { releaseFirstRead = resolve; });
  // end
  await page.route('**/api/ai-client/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let result = path.endsWith('/projects') ? [fixture] : fixture;
    if (path.endsWith('/chat')) {
      editRequest = route.request().postDataJSON();
      result = { file:editRequest.file, source:editRequest.source.replace('压力报警','当班压力报警'), message:'已调整报警标题。' };
    }
    if (path.endsWith('/snapshot')) {
      // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
      if (fixture.capabilities.sessionSnapshot) {
        assert.deepEqual(route.request().postDataJSON(), {});
        if (++sessionReads === 1) {
          await firstRead;
          return route.fulfill({status:503,json:{error:'快照暂不可用'}});
        }
      } else assert.equal(route.request().postDataJSON().runtimeToken,'studio-runtime-test');
      // end
      result = { name:fixture.name, appId:fixture.projectId, releaseId:fixture.deployment.releaseId, mode:'kf',
        point:{label:'出口压力',value:pressure,unit:'kPa',quality:192,sourceTime:'2026-12-01T08:00:00Z'}, events:[] };
      // modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
      if (emptyResponse) result.point = null;
      // end
      pressure = 576;
    }
    await route.fulfill({json:result});
  });
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  await previewPanel.getByRole('button',{name:'关闭预览'}).click();
  // end
  await page.getByRole('button', {name:'智能客户端', exact:true}).click();
  await page.getByRole('row').filter({hasText:fixture.name}).dblclick();
  const runtimeTemplate = page.frameLocator('iframe[title="Vue 工程模拟预览"]:not(.staged)');
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  await page.getByRole('button',{name:'选取组件',exact:true}).click();
  await runtimeTemplate.locator('[data-kf-edit-id="alarm-list"]').click();
  // end
  await page.getByRole('textbox',{name:'页面修改要求'}).fill('将这里的标题改为当班压力报警');
  await page.getByRole('button',{name:'发送'}).click();
  await runtimeTemplate.getByRole('heading',{name:'当班压力报警'}).waitFor();
  assert.equal(editRequest.file,'src/App.vue');
  assert.equal(editRequest.selection,'alarm-list');
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  await page.getByText('草稿联调',{exact:true}).click();
  // end
  await page.getByPlaceholder('运行账号令牌').fill('studio-runtime-test');
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
  await page.getByRole('button',{name:'连接',exact:true}).click();
  // end
  // modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
  const livePage = page.frameLocator('iframe[title="Vue 工程草稿联调预览"]');
  // end
  await livePage.getByRole('heading',{name:'当班压力报警'}).waitFor();
  await livePage.getByText('576 kPa',{exact:true}).waitFor();
  // modified by jinlong.feng at 2026-12-02 智能客户端工作台布局
  const connectedFrame = await livePage.locator('body').evaluateHandle(body => body);
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  const docked = page.getByRole('region',{name:'运行预览'});
  const dockedRect = await docked.boundingBox();
  // A small interactive fixture inside the running frame also exercises scroll clamping.
  await livePage.locator('body').evaluate(body => {
    const section = document.createElement('section');
    section.innerHTML = '<input aria-label="验收草稿"><button role="tab" aria-selected="false">状态页</button>';
    section.querySelector('button').onclick = e => e.currentTarget.setAttribute('aria-selected','true');
    section.style.height = '1400px';
    body.append(section);
  });
  await livePage.getByLabel('验收草稿').fill('切换前的值');
  await livePage.getByRole('tab',{name:'状态页'}).click();
  const scrollTop = await livePage.locator('body').evaluate(() => {window.scrollTo(0,100000); return window.scrollY;});
  assert.ok(scrollTop > 0);
  await docked.getByRole('button',{name:'最大化预览'}).click();
  await expect.poll(() => previewPanel.boundingBox()).toEqual({x:0,y:0,...page.viewportSize()});
  await livePage.locator('body').evaluate(() => window.focus());
  await page.keyboard.press('Escape');
  await expect.poll(() => docked.boundingBox()).toEqual(dockedRect);
  await expect.poll(() => livePage.locator('body').evaluate(() => window.scrollY)).toBe(scrollTop);
  await expect(livePage.getByLabel('验收草稿')).toHaveValue('切换前的值');
  await expect(livePage.getByRole('tab',{name:'状态页'})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('button',{name:'断开连接'})).toBeVisible();
  // end
  await page.getByText('代码编辑', {exact:true}).click();
  assert.equal(await page.locator('.preview').isVisible(), false);
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  await previewTrigger.click();
  await livePage.getByText('576 kPa', {exact:true}).waitFor();
  const windowScroll = await livePage.locator('body').evaluate(() => {window.scrollTo(0,350); return window.scrollY;});
  await previewPanel.getByRole('button',{name:'最小化预览'}).click();
  await restore.click();
  assert.ok(await connectedFrame.evaluate(body => body === document.body && body.isConnected));
  await expect(livePage.getByLabel('验收草稿')).toHaveValue('切换前的值');
  await expect(livePage.getByRole('tab',{name:'状态页'})).toHaveAttribute('aria-selected','true');
  await expect.poll(() => livePage.locator('body').evaluate(() => window.scrollY)).toBe(windowScroll);
  await previewPanel.getByRole('button',{name:'最小化预览'}).click();
  await page.getByText('AI 开发', {exact:true}).click();
  // end
  await page.getByRole('region', {name:'运行预览'}).waitFor();
  assert.ok(await connectedFrame.evaluate(body => body === document.body && body.isConnected));
  // end
  await page.getByRole('button',{name:'断开连接'}).click();
  // modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
  assert.equal(await page.locator('iframe[title="Vue 工程草稿联调预览"]').count(),0);
  // end
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
  fixture.capabilities.sessionSnapshot = true;
  await page.reload();
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  await page.getByText('草稿联调',{exact:true}).click();
  // end
  const progress = page.getByRole('progressbar',{name:'正在连接 KF'});
  try {
    await expect(progress).toBeVisible();
    await expect.poll(() => sessionReads).toBe(1);
    await expect(page.getByPlaceholder('运行账号令牌')).toHaveCount(0);
    // modified by jinlong.feng at 2026-12-02 预览居中加载遮罩
    const canvas = page.locator('.live-canvas');
    const indicator = progress.locator('.loading-indicator');
    await expect(indicator).toHaveText('正在连接 KF');
    const bounds = await canvas.boundingBox();
    const content = await indicator.boundingBox();
    assert.ok(bounds.height > 100);
    assert.deepEqual(await progress.boundingBox(), bounds);
    assert.ok(Math.abs(content.x + content.width / 2 - bounds.x - bounds.width / 2) < 1);
    assert.ok(Math.abs(content.y + content.height / 2 - bounds.y - bounds.height / 2) < 1);
    await page.getByRole('button', {name:'断开连接'}).click({trial:true});
    const spinner = progress.locator('.spinner');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.notEqual(await spinner.evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await spinner.evaluate(el => getComputedStyle(el).animationName), 'none');
    // end
  } finally { releaseFirstRead(); }
  // modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
  const liveCanvas = page.locator('.live-canvas');
  async function checkCenteredRetry(message) {
    const hint = liveCanvas.getByText(message, {exact:true});
    const button = liveCanvas.getByRole('button', {name:'重试',exact:true});
    await expect(hint).toBeVisible();
    await expect(button).toBeVisible();
    const bounds = await liveCanvas.boundingBox(), text = await hint.boundingBox(), retry = await button.boundingBox();
    const centerX = bounds.x + bounds.width / 2;
    assert.ok(Math.abs(text.x + text.width / 2 - centerX) <= 1);
    assert.ok(Math.abs(retry.x + retry.width / 2 - centerX) <= 1);
    assert.ok(retry.y >= text.y + text.height);
    assert.ok(Math.abs((text.y + retry.y + retry.height) / 2 - bounds.y - bounds.height / 2) <= 1);
    return button;
  }
  const failedRetry = await checkCenteredRetry('快照暂不可用');
  emptyResponse = true;
  await failedRetry.click();
  const emptyRetry = await checkCenteredRetry('当前暂无真实 KF 数据。');
  emptyResponse = false;
  pressure = 0;
  await emptyRetry.click();
  await livePage.getByText('0 kPa',{exact:true}).waitFor();
  await expect(liveCanvas.getByRole('button',{name:'重试'})).toHaveCount(0);
  // end
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.getByText('模拟数据',{exact:true}).click();
  await expect(page.locator('.live-snapshot')).toHaveCount(0);
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  await page.getByText('草稿联调',{exact:true}).click();
  // end
  await livePage.getByText('576 kPa',{exact:true}).waitFor();
  // end
});
// end
