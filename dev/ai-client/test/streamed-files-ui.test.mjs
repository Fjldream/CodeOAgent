// modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
import test from 'node:test';
import {createRequire} from 'node:module';

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;

test('多文件代码跟随生成阶段，手动展开和收起在切换及完成后保留', {
  skip: !frontend || !executablePath,
}, async t => {
  const require = createRequire(new URL('../../../agent-app/package.json', import.meta.url));
  const {chromium, expect} = require('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/streamed-files-test', route => route.fulfill({
    contentType:'text/html', body:'<main id="app"></main>',
  }));
  await page.goto(new URL('/streamed-files-test', frontend).href);
  await page.evaluate(async () => {
    const {default:History} = await import('/src/components/StudioChatHistory.vue');
    const module = await fetch('/src/components/StudioChatHistory.vue').then(response => response.text());
    const vueImport = module.match(/from\s*["']([^"']*\/vue\.js[^"']*)["']/);
    if (!vueImport) throw Error('无法定位对话组件使用的 Vue 模块');
    const {createApp, h, reactive} = await import(vueImport[1]);
    Object.defineProperty(navigator, 'clipboard', {
      configurable:true, value:{writeText:async text => { window.copiedCode = text; }},
    });
    const turn = reactive({roundId:'test', role:'assistant', status:'active', steps:[]});
    window.updateTurn = update => Object.assign(turn, update);
    createApp({render:() => h(History, {turns:[turn]})}).mount('#app');
  });
  const update = fields => page.evaluate(next => window.updateTurn(next), fields);
  const card = file => page.locator('[data-chat-file$="/' + file + '"]');
  const lines = file => card(file).locator('.source-line');
  const block = (file, contents) => ({file, code:contents.join('\n')});
  const names = ['src/App.vue', 'src/Gauge.vue', 'src/Trend.vue'];
  const [app, gauge, trend] = names;
  const source = names.map(file => Array.from({length:10}, (_, i) => file + ' line ' + (i + 1)));
  const [entryLines, gaugeLines, trendLines] = source;

  const preview = (file, blocks, label = '生成文件改动') => update({
    steps:[{step:1, state:'running', label, startedAt:Date.now()}],
    preview:{message:'正在改稿', currentFile:file, blocks},
  });

  // Keep the unfinished trailing line out of the tail while preserving the original copy.
  const firstBlock = block(app, [...entryLines, '']);
  await preview(app, [], '等待模型回复');
  await expect(card(app).getByRole('button', {name:'App.vue ↗'})).toBeVisible();
  await expect(lines(app)).toHaveCount(0);
  await preview(app, [firstBlock]);
  await expect(lines(app)).toHaveText(entryLines.slice(-6));
  await expect(card(app).locator('.line-number')).toHaveText(['5', '6', '7', '8', '9', '10']);
  await card(app).getByRole('button', {name:'复制', exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.copiedCode)).toBe(firstBlock.code);

  // The next stage arrives before its first source delta. The previous file can already fold.
  await preview(gauge, [firstBlock], '等待模型回复');
  await expect(card(gauge).getByRole('button', {name:'Gauge.vue ↗'})).toBeVisible();
  await expect(lines(gauge)).toHaveCount(0);
  await expect(lines(app)).toHaveCount(0);
  await expect(card(app).getByRole('button', {name:'查看代码'})).toBeVisible();

  const gaugeBlock = block(gauge, gaugeLines);
  await preview(gauge, [firstBlock, gaugeBlock]);
  await expect(lines(gauge)).toHaveText(gaugeLines.slice(-6));
  const longerGauge = [...gaugeLines, '新一行', '正在输入'];
  const updatedGauge = block(gauge, longerGauge);
  await preview(gauge, [firstBlock, updatedGauge]);
  await expect(lines(gauge)).toHaveText(longerGauge.slice(-6));
  await card(gauge).getByRole('button', {name:'查看全部代码'}).click();
  await expect(lines(gauge)).toHaveText(longerGauge);

  const trendBlock = block(trend, trendLines);
  const allFiles = [firstBlock, updatedGauge, trendBlock];
  await preview(trend, allFiles);
  await expect(lines(gauge)).toHaveText(longerGauge);
  await expect(lines(trend)).toHaveText(trendLines.slice(-6));
  await card(app).getByRole('button', {name:'查看代码'}).click();
  await card(app).getByRole('button', {name:'收起代码'}).click();
  await preview(app, allFiles);
  await expect(lines(app)).toHaveCount(0);
  await expect(lines(trend)).toHaveCount(0);

  const savedGauge = block(gauge, [...longerGauge, '最终源码']);
  await update({
    status:'completed', completedAt:Date.now(), text:'完成',
    changedFiles:names, blocks:[firstBlock, savedGauge, trendBlock], preview:null,
  });
  await expect(lines(gauge)).toHaveText(savedGauge.code.split('\n'));
  await expect(lines(app)).toHaveCount(0);
  await expect(lines(trend)).toHaveCount(0);

  // A legacy single-file stream can start without step metadata.
  const single = 'src/Legacy.vue';
  const singleBlock = block(single, entryLines);
  await update({roundId:'legacy', status:'active', text:'', steps:[], blocks:null, changedFiles:[],
    preview:{message:'', blocks:[singleBlock]}});
  await expect(lines(single)).toHaveText(entryLines.slice(-6));
  await card(single).getByRole('button', {name:'展开', exact:true}).click();
  const reader = page.getByRole('dialog', {name:'展开代码'});
  await expect(reader.locator('.source-line')).toHaveText(entryLines);
  await update({preview:{message:'', blocks:[singleBlock, gaugeBlock]}});
  await expect(reader.locator('.source-line')).toHaveText(entryLines);
  await page.keyboard.press('Escape');
  await expect(lines(single)).toHaveText(entryLines);
  await expect(lines(gauge)).toHaveText(gaugeLines.slice(-6));
});
// end
