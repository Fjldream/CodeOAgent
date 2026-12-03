// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {copyFile, mkdir, mkdtemp, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('本机 Vue 发布构建可通过同一 echarts 入口打包', async t => {
  const root = await mkdtemp(join(tmpdir(), 'kf-vite-chart-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  await mkdir(join(root, 'src'));
  await copyFile(new URL('../template/index.html', import.meta.url), join(root, 'index.html'));
  await writeFile(join(root, 'src/main.js'), `import * as echarts from 'echarts'
    const chart = echarts.init(document.getElementById('app'))
    chart.setOption({series:[{type:'pie',data:[{value:0},{value:3}]}]})`);
  const {buildClient} = await import('../src/build.mjs');
  await buildClient(root, join(root, 'dist'));
  assert((await readdir(join(root, 'dist/assets'))).some(path => path.endsWith('.js')));
});

test('ECharts 折线和柱图默认随宿主宽度调整，可释放、重新挂载', {skip:!process.env.KF_AI_CHROME}, async t => {
  const directory = await mkdtemp(join(tmpdir(),'kf-chart-sdk-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const compiler = join(directory,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)), compiler]);
  const {buildPreviewDocument} = createRequire(import.meta.url)(compiler);
  const files = {'src/main.js':`import * as echarts from 'echarts'
    import {isGoodQuality} from '@kf/client'
    const host = document.createElement('div')
    document.getElementById('app').append(host)
    host.style.cssText = 'width:100%;height:180px'
    const draw = () => {
      const chart = echarts.init(host, null, {renderer:'svg'})
      chart.setOption({xAxis:{type:'category',data:['一','二']},yAxis:{},series:[
        {type:'line',data:[1,2]},{type:'bar',data:[2,1]}]})
      return chart
    }
    window.check = {host, draw, isGoodQuality, chart:draw(), dispose:() => echarts.dispose(host)}
  `};
  const {html,issues} = buildPreviewDocument(files,1);
  assert.deepEqual(issues,[]);
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1100,height:650}});
  await page.setContent(html);
  await page.waitForFunction(() => window.check?.chart.getWidth() > 600);
  const qualities = await page.evaluate(() =>
    [192, 'Good', 0, '0', null, 'Bad', 64, -1].map(window.check.isGoodQuality));
  assert.deepEqual(qualities, [true, true, false, false, false, false, false, false]);
  for (const width of [361,770]) {
    await page.evaluate(w => {window.check.host.style.width = w+'px';},width);
    await page.waitForFunction(w => window.check.chart.getWidth() === w,width);
  }
  assert(await page.evaluate(() => {window.check.dispose();return window.check.chart.isDisposed();}));
  await page.evaluate(() => {window.check.chart = window.check.draw();window.check.host.style.width='405px';});
  await page.waitForFunction(() => window.check.chart.getWidth() === 405);
});
// end
