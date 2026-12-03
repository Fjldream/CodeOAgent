// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';

const frontend=process.env.KF_WORKBENCH_URL;
const executablePath=process.env.KF_AI_CHROME;
test('已安装的新构建实际就绪后只补送最新已核对快照，旧窗口、加载期间和停止后均不能接收新快照', {
  skip:!frontend || !executablePath, timeout:90000,
},async t=>{
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/late-ready-check',r=>r.fulfill({contentType:'text/html',body:'<main id="app"></main>'}));
  await page.route('**/src/stores/loginUserStore.js*',r=>r.fulfill({contentType:'application/javascript',body:'export const useLoginUserStore=()=>({accessToken:"test-only"})'}));
  const results=[];
  function sample(value,eventCount) {
    return {mode:'kf',appId:'preview-test',releaseId:'saved',point:{value},variables:{sensor:{value}},
      events:Array.from({length:eventCount},(_,i)=>({sourceId:'test',id:String(i)}))};
  }
  await page.route('**/api/**',route=>{
    assert.ok(route.request().url().endsWith('/projects/preview-test/draft-snapshot'));
    assert.ok(results.length,'应停止的轮询已执行');
    return route.fulfill({json:results.shift()});
  });
  results.push(sample(11,0));
  await page.goto(new URL('/late-ready-check',frontend).href);
  await page.evaluate(async()=>{
    const source='/src/ai-client/LiveSnapshot.vue';
    const compiled=await(await fetch(source)).text();
    const {createApp,h,shallowRef}=await import(compiled.match(/from\s*["']([^"']*\/vue\.js[^"']*)["']/)[1]);
    const Live=(await import(source)).default;
    let job,scheduled=0;
    const normal=window.setTimeout.bind(window),clear=window.clearTimeout.bind(window);
    window.setTimeout=(fn,delay,...args)=> delay===2500 ? (job=()=>fn(...args),--scheduled) : normal(fn,delay,...args);
    window.clearTimeout=id=>{if(id<0)job=null;else clear(id)};
    window.poll=()=>{const run=job;job=null;if(!run)throw Error('未安排轮询');run()};
    window.scheduled=()=>!!job;
    const makeDraft=id=>{
      const main='import {createApp} from "vue";import App from "./App.vue";createApp(App).mount("#app");';
      const wait='await new Promise(resolve => { window.addEventListener("message",function onResume(e){if(e.source===parent && e.data==="release-test-ready"){window.removeEventListener("message",onResume);resolve();}}); });';
      const files={'src/main.js':main+(id===2?wait:''),
        'src/App.vue':'<script setup>import {useAlarms,usePoint} from "@kf/client";const reading=usePoint("sensor");const {events}=useAlarms()<\/script><template><article>构建'+id+' 读数{{reading?.value}} 报警{{events.length}}</article></template>'};
      return {id,files,bindings:{schema:2,variables:[{alias:'sensor'}],dataSources:[{liveAlarm:true}]}};
    };
    const draft=shallowRef(makeDraft(1));
    window.nextBuild=()=>{draft.value=makeDraft(2)};
    const app=createApp({render:()=>h(Live,{projectId:'preview-test',supported:true,sessionSnapshot:true,draftRevision:'saved',draft:draft.value})});
    for(const name of ['el-button','el-table','el-table-column','el-input'])app.component(name,{render:()=>h('div')});
    app.mount('#app');
  });
  const host=page.locator('iframe');
  const output=host.contentFrame().locator('article');
  await expect(output).toHaveText('构建1 读数11 报警0',{timeout:25000});
  await expect(page.getByText('已连接',{exact:true})).toBeVisible();
  await host.evaluate(el=>{window.oldFrame=el;window.oldWindow=el.contentWindow});
  results.push(sample(12,1));
  await page.evaluate(()=>window.poll());
  await expect(output).toHaveText('构建1 读数12 报警1');
  assert.equal(await host.evaluate(el=>el===window.oldFrame),true);
  await page.evaluate(()=>window.nextBuild());
  await expect(output).toHaveText('构建2 读数12 报警1',{timeout:15000});
  assert.equal(await host.evaluate(el=>el!==window.oldFrame && el.contentWindow!==window.oldWindow),true);
  // If an old document reports ready late, do not allow it to receive or unblock the current snapshot.
  await page.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{source:window.oldWindow,
    data:{channel:'kf-vue-preview',event:'ready',buildId:2}})));
  for(const newer of [sample(13,2),sample(14,3)]) {
    results.push(newer);
    await page.evaluate(()=>window.poll());
    await expect.poll(()=>page.evaluate(()=>window.scheduled())).toBe(true);
  }
  await expect(output).toHaveText('构建2 读数12 报警1');
  await host.evaluate(el=>el.contentWindow.postMessage('release-test-ready','*'));
  await expect(output).toHaveText('构建2 读数14 报警3');
  await expect(page.getByText('已连接',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'断开连接'}).click();
  await expect(host).toHaveCount(0);
  assert.equal(await page.evaluate(()=>window.scheduled()),false);
  assert.deepEqual(results,[]);
});
// end
