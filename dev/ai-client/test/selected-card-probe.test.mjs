// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const frontend = process.env.KF_WORKBENCH_URL;
const chrome = process.env.KF_AI_CHROME;

test('点选卡交付以该卡的真实读数和曲线核对变量和时间范围', {skip:!frontend || !chrome}, async t => {
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath:chrome});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/selected-card-review',route => route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto(new URL('/selected-card-review',frontend).href);
  const results = await page.evaluate(async () => {
    const {reviewDelivery} = await import('/src/ai-client/delivery-review.js');
    const file = 'src/App.vue';
    const task = {file,data:'history',reads:['realtime','history'],aliases:['值班'],windowMs:3600000,rawTrend:true};
    const selection = {file,elementId:'vue.0.0',regionElementId:'vue.0.0'};
    const bindings = {schema:2,variables:[{alias:'值班'},{alias:'备用'}],dataSources:[{appId:'srv',history:{}}]};
    const source = `<script setup>
      import {onMounted,ref} from 'vue'
      import * as echarts from 'echarts'
      import {usePoint,queryHistory,isGoodQuality} from '@kf/client'
      const reading=usePoint('值班'), chart=ref()
      onMounted(async()=>{
        const end=Date.now()
        const r=await queryHistory('值班',new Date(end-3600000),new Date(end))
        echarts.init(chart.value).setOption({xAxis:{type:'time'},yAxis:{},series:[{type:'line',data:r.points.map(p=>[p.time,isGoodQuality(p.quality)?p.value:null])}]})
      })
      </script><template><main><article><b>{{reading?.value ?? '无'}} / {{reading?.quality}}</b><div ref="chart" style="height:120px"></div></article><article>备用画面</article></main></template>`;
    const run = component => reviewDelivery({
      [file]: component,
      'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app')",
    },[file],bindings,[task],new AbortController().signal,{},selection);
    return {
      good:await run(source),
      wrongValue:await run(source.replace("reading?.value ?? '无'","reading?.value == null ? '无' : 42")),
      wrongSource:await run(source.replace("queryHistory('值班'","queryHistory('备用'")),
      wrongRange:await run(source.replace('end-3600000','end-1800000')),
      otherCard:await run(source.replace('<div ref="chart" style="height:120px"></div></article><article>备用画面','</article><article>备用画面<div ref="chart" style="height:120px"></div>')),
    };
  });
  assert.deepEqual(results.good.findings,[]);
  assert(results.wrongValue.findings.some(issue => issue.message.includes('实时数值')));
  for (const result of [results.wrongSource,results.wrongRange,results.otherCard]) {
    assert(result.findings.some(issue => issue.message.includes('折线')));
  }
});
// end
