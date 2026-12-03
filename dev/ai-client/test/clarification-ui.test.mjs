// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const url=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;

test('选择按钮仅属于待回答的最后一轮，进入生成或新话题即收起', {skip:!url||!executablePath},async t=>{
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/clarification-host',r=>r.fulfill({contentType:'text/html',body:'<main id="root"></main>'}));
  await page.goto(new URL('/clarification-host',url).href);
  const result=await page.evaluate(async()=>{
    const {default:History}=await import('/src/components/StudioChatHistory.vue');
    const vueSource=await fetch('/src/components/StudioChatHistory.vue').then(r=>r.text());
    const vueImport=vueSource.match(/from\s*["']([^"']*\/vue\.js[^"']*)["']/);
    if (!vueImport)throw Error('无法定位组件使用的 Vue 模块');
    const {createApp,h,ref,nextTick}=await import(vueImport[1]);
    const question={role:'assistant',roundId:'1',status:'completed',text:'选哪一路？',clarification:{
      options:[{label:'出口温度',detail:'A / Tag1',value:'出口温度'},{label:'入口温度',detail:'B / Tag1',value:'入口温度'}]}};
    const turns=ref([question]);let picked;
    const app=createApp({setup:()=>()=>h(History,{turns:turns.value,onChoose:o=>{picked=o.value}})});
    app.mount('#root');
    const buttons=()=>[...document.querySelectorAll('[aria-label="选择回答"] button')];
    const labels=buttons().map(b=>b.textContent);buttons()[1].click();
    turns.value.push({...question,roundId:'2',status:'active'});await nextTick();const active=buttons().length;
    turns.value=[question,{role:'topic',roundId:'3'}];await nextTick();const fresh=buttons().length;
    app.unmount();return {labels,picked,active,fresh};
  });
  assert.deepEqual(result,{labels:['出口温度A / Tag1','入口温度B / Tag1'],picked:'入口温度',active:0,fresh:0});
});
// end
