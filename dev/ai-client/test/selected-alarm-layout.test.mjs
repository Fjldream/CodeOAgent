// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
const frontend=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;
test('在选中报警区加载多源实时、归档、来源错误，切换视图核对窄屏及局部滚动', {skip:!frontend||!executablePath,timeout:90000},async t=>{
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/alarm-layout-review',route=>route.fulfill({contentType:'text/html',body:'<main/>'}));
  await page.goto(new URL('/alarm-layout-review',frontend).href);
  const results=await page.evaluate(async()=>{
    const {reviewDelivery}=await import('/src/ai-client/delivery-review.js');
    const file='src/App.vue';
    const sources=['一号监控源','二号监控源'].map((source,i)=>({source,appId:'s'+i,liveAlarm:true,alarmArchive:true}));
    const bindings={schema:2,variables:[],dataSources:sources};
    const task={file,data:'alarmHistory',reads:['liveAlarm','alarmHistory']};
    const selected={file,elementId:'vue.0.0'};
    const rows=`<div class="detail"><table><tbody><tr v-for="e in archive" :key="e.id"><td>{{e.point}}</td><td>{{e.onset}}</td><td>{{e.eventType}}</td><td>{{e.eventTime}}</td><td>{{e.recovery}}</td></tr></tbody></table></div>`;
    const source=`<script setup>
import {ref} from 'vue'
import {useAlarms,queryAlarmHistory} from '@kf/client'
const {events,sourceErrors}=useAlarms(),archive=ref([]),tab=ref('live')
async function query(){archive.value=(await queryAlarmHistory(new Date(Date.now()-3600000),new Date())).events}
</script><template><main><article><nav><button @click="tab='live'">实时报警</button><button @click="tab='archive';query()">历史报警</button></nav>
<div v-if="tab==='live'"><p v-for="e in events">{{e.source}} {{e.point}} {{e.onset}} {{e.recovery}}</p><p class="fault" v-for="e in sourceErrors">{{e.error}}</p></div>
<div v-else><button @click="query">刷新</button>${rows}</div></article><aside></aside></main></template>
<style scoped>main{display:grid;grid-template-columns:minmax(0,1fr)}article{min-width:0;overflow-wrap:anywhere}.detail{max-width:100%;overflow-x:auto}td{white-space:nowrap}</style>`;
    const run=component=>reviewDelivery({[file]:component,'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app')"},[file],bindings,[task],new AbortController().signal,{},selected);
    return {
      good:await run(source),
      wideTable:await run(source.replace('overflow-x:auto','overflow-x:visible')),
      errorOnly:await run(source.replace('</style>','.fault{white-space:nowrap}</style>')),
      decoy:await run(source.replace(rows,'<p>暂无数据</p>').replace('<aside></aside>','<aside>'+rows+'</aside>')),
    };
  });
  assert.deepEqual(results.good.findings,[]);
  assert(results.good.notes.some(note=>note.includes('已加载报警数据')));
  for(const broken of [results.wideTable,results.errorOnly])assert(broken.findings.some(f=>f.message.includes('窄屏') && f.file==='src/App.vue'),JSON.stringify(broken));
  assert(results.decoy.findings.some(f=>f.message.includes('点选区域未显示实际载入的历史报警样本')),JSON.stringify(results.decoy));
});
// end
