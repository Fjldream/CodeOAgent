// modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;
test('候选稿用隔离数据检查未知绑点、质量、历史断线、窄屏和停止', {skip:!frontend||!executablePath}, async t=>{
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  await page.route('**/review-host',r=>r.fulfill({contentType:'text/html',body:'<main>稿件尚未保存</main>'}));
  await page.goto(new URL('/review-host',frontend).href);
  const results = await page.evaluate(async () => {
    const {reviewDelivery} = await import('/src/ai-client/delivery-review.js');
    const app='src/App.vue';
    const bindings={schema:2,variables:[{alias:'测点'}],dataSources:[{appId:'s',history:{}}]};
    const files={'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app')"};
    async function run(source,tasks=[]) {
      return reviewDelivery({...files,[app]:source},[app],bindings,tasks,new AbortController().signal);
    }
    const monitor=`<script setup>
      import {onMounted,ref} from 'vue'
      import {usePoint,queryHistory,isGoodQuality} from '@kf/client'
      import * as echarts from 'echarts'
      const v=usePoint('测点'), chart=ref()
      onMounted(async()=>{const r=await queryHistory('测点',new Date(Date.now()-60000),new Date())
        echarts.init(chart.value).setOption({xAxis:{type:'time'},yAxis:{},series:[{type:'line',connectNulls:false,data:r.points.map(p=>[p.time,isGoodQuality(p.quality)?p.value:null])}]})})
      </script><template><main><p>{{ v?.value }} {{ v?.quality }}</p><div ref="chart" style="width:100%;height:200px"></div></main></template>`;
    const tasks=[{file:app,data:'realtime',rawTrend:true}];
    const good=await run(monitor,tasks);
    const bad=await run(monitor.replace('connectNulls:false','connectNulls:true').replace('{{ v?.quality }}',''),tasks);
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    const mapping="r.points.map(p=>[p.time,isGoodQuality(p.quality)?p.value:null])";
    const delayed=await run(monitor.replace("echarts.init","await new Promise(resolve=>setTimeout(resolve,1300)); echarts.init")
      .replace(mapping,"r.points.flatMap((p,i)=>[...(i===4?[[Date.parse(p.time)-1,null]]:[]),[p.time,isGoodQuality(p.quality)?p.value:null]])"),tasks);
    const shifted=await run(monitor.replace(mapping,"r.points.map(p=>[Date.parse(p.time)+1000,isGoodQuality(p.quality)?p.value:null])"),tasks);
    const missingZero=await run(monitor.replace(mapping,"r.points.map(p=>[p.time,isGoodQuality(p.quality)?p.value||null:null])"),tasks);
    const dataset=await run(monitor.replace("xAxis:{type:'time'}","dataset:{dimensions:['time','value'],source:"+mapping+"},xAxis:{type:'time'}")
      .replace("data:"+mapping,"encode:{x:'time',y:'value'}"),tasks);
    // end
    const alias=await run(monitor.replace("usePoint('测点')","usePoint('未知')"),tasks);
    const wide=await run('<template><button style="width:920px">阀组状态</button></template>');
    const controller=new AbortController();
    const pending=reviewDelivery({...files,[app]:monitor},[app],bindings,tasks,controller.signal);
    controller.abort();
    // modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    return {good,bad,alias,wide,delayed,shifted,missingZero,dataset,stopped:await pending.then(()=>false,e=>e.name==='AbortError'),frames:document.querySelectorAll('iframe').length};
    // end
  });
  assert.deepEqual(results.good.findings,[]);
  assert(results.good.notes.includes('已核对历史零值及断线'));
  assert(results.bad.findings.some(x=>x.message.includes('良好质量')));
  assert(results.bad.findings.some(x=>x.message.includes('折线')));
  assert(results.alias.findings.some(x=>x.message.includes('未知')));
  assert(results.wide.findings.some(x=>x.message.includes('溢出')));
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  assert.deepEqual(results.delayed.findings,[]);
  assert.deepEqual(results.dataset.findings,[]);
  for (const report of [results.shifted,results.missingZero]) {
    assert(report.findings.some(f=>f.message.includes('折线')));
    assert(!report.notes.includes('已核对历史零值及断线'));
  }
  // end
  assert(results.stopped);assert.equal(results.frames,0);
});
// end

// modified by jinlong.feng at 2026-12-11 智能客户端候选稿自动消重
test('候选稿仅略过没有引用且页面已调用本地实现的新增 composable', {skip:!frontend||!executablePath}, async t => {
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/review-host', route => route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto(new URL('/review-host',frontend).href);
  const actual = await page.evaluate(async () => {
    const {mountedVueFiles,redundantNewComposables} = await import('/src/ai-client/variable-usage.js');
    const helper = 'src/composables/useCounter.js';
    const app = 'src/App.vue';
    const additions = {[helper]:'export function useCounter() { return 42 }'};
    const files = {'src/main.js':"import App from './App.vue'",...additions,
      [app]:'<script setup>function useCounter(){return 1}; const value = useCounter()</script><template>{{value}}</template>'};
    function check(overrides = {}, goal = '') {
      const candidate = {...files,...overrides};
      return redundantNewComposables(candidate, additions, mountedVueFiles(candidate,'src/main.js'),goal);
    }
    return [
      check(), check({}, '请新增 useCounter.js'), check({[helper]:additions[helper]+'; export const units=2'}),
      check({'src/other.js':"export {useCounter} from './composables/useCounter'"}),
      check({'src/other.js':"export const load = name => import('./composables/' + name)"}),
      check({[app]:'<script setup>function useCounter(){}</script><template>待接入</template>'}),
      check({[app]:"<script setup>import {useCounter} from './composables/useCounter.js'; useCounter()</script><template>计数</template>"}),
    ];
  });
  assert.deepEqual(actual,[['src/composables/useCounter.js'],[],[],[],[],[],[]]);
});
// end
