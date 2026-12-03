// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;
test('真实预览首次失败手动重试，连接后四类暂时故障保留 iframe 并串行恢复，鉴权及版本错误和主动停止终止轮询', {
  skip: !frontend || !executablePath, timeout:90000,
},async t=>{
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/preview-reconnect-test',r=>r.fulfill({contentType:'text/html',body:'<main id="app"></main>'}));
  await page.route('**/src/stores/loginUserStore.js*',r=>r.fulfill({contentType:'application/javascript',body:'export function useLoginUserStore(){return {accessToken:"test-only"}}'}));
  const results=[];
  let calls=0;
  const snapshot=revision=>({mode:'kf',appId:'test',releaseId:revision,events:[],variables:{},point:{value:27}});
  await page.route('**/api/**',async route=>{
    if (!route.request().url().endsWith('/projects/test/draft-snapshot')) return route.abort();
    calls++;
    const next=results.shift();
    if (!next) return route.fulfill({status:500,json:{error:'意料外的重复轮询'}});
    if (next==='network') return route.abort('connectionreset');
    if (typeof next==='number') return route.fulfill({status:next,json:{error:'HTTP '+next}});
    return route.fulfill({json:next});
  });
  results.push(503);
  await page.goto(new URL('/preview-reconnect-test',frontend).href);
  await page.evaluate(async()=>{
    const vf='/src/ai-client/LiveSnapshot.vue';
    const compiled=await (await fetch(vf)).text();
    const {createApp,h}=await import(compiled.match(/from\s*["']([^"']*\/vue\.js[^"']*)["']/)[1]);
    const Live=(await import(vf)).default;
    const timeout=window.setTimeout.bind(window),clear=window.clearTimeout.bind(window);
    const polls=new Map();let sequence=-1;
    window.setTimeout=(fn,delay,...args)=> delay===2500 ? (polls.set(--sequence,()=>fn(...args)),sequence) : timeout(fn,delay,...args);
    window.clearTimeout=id=>{if(!polls.delete(id))clear(id)};
    window.pollCount=()=>polls.size;
    window.flushPoll=()=>{const job=polls.entries().next().value;if(!job)throw Error('缺少定时轮询');polls.delete(job[0]);job[1]();};
    const files={'src/main.js':'import {createApp} from "vue";import App from "./App.vue";createApp(App).mount("#app")','src/App.vue':'<template><article>读数区</article></template>'};
    const draft={id:'preview',files,bindings:{schema:2,variables:[],dataSources:[]}};
    const app=createApp({render:()=>h(Live,{projectId:'test',supported:true,sessionSnapshot:true,draftRevision:'V1',draft})});
    app.component('el-button',{inheritAttrs:false,setup(_,ctx){return ()=>h('button',{...ctx.attrs,type:ctx.attrs.nativeType},ctx.slots.default?.())}});
    app.component('el-input',{render(){return h('input')}});
    app.component('el-table',{render(){return h('div')}});
    app.component('el-table-column',{render(){return h('div')}});
    app.mount('#app');
    window.unmountPreview=()=>app.unmount();
  });
  const timers=()=>page.evaluate(()=>window.pollCount());
  const flush=()=>page.evaluate(()=>window.flushPoll());
  const retry=page.getByRole('button',{name:'重试',exact:true});
  await expect(retry).toBeVisible();
  assert.equal(await timers(),0);
  results.push(snapshot('V1'));
  await retry.click();
  const host=page.locator('iframe');
  await expect(host.contentFrame().getByText('读数区')).toBeVisible();
  await host.evaluate(el=>{el.dataset.testIdentity='same'});
  for (const issue of [502,503,504,'network']) {
    const before=calls;
    results.push(issue);
    await flush();
    await expect(page.getByText('上次数据已过期，正在重新读取 KF 数据。')).toBeVisible();
    await expect(host).toHaveAttribute('inert','');
    await expect(page.getByText('已连接',{exact:true})).toHaveCount(0);
    assert.equal(calls,before+1);
    assert.equal(await timers(),1);
  }
  results.push(snapshot('V1'));
  await flush();
  await expect(page.getByText('已连接',{exact:true})).toBeVisible();
  await expect(host).toHaveAttribute('data-test-identity','same');
  await expect(host).not.toHaveAttribute('inert','');
  for(const permanent of [401,403,409,snapshot('other')]){
    results.push(permanent);
    await flush();
    await expect(retry).toBeVisible();
    await expect(host).toHaveCount(0);
    assert.equal(await timers(),0);
    results.push(snapshot('V1'));
    await retry.click();
    await expect(host.contentFrame().getByText('读数区')).toBeVisible();
  }
  results.push(503);
  await flush();
  await expect(page.getByText('连接中断，正在重连')).toBeVisible();
  await page.getByRole('button',{name:'断开连接'}).click();
  assert.equal(await timers(),0);
  await expect(host).toHaveCount(0);
  results.push(snapshot('V1'),502);
  await page.getByRole('button',{name:'重新连接'}).click();
  await expect(host.contentFrame().getByText('读数区')).toBeVisible();
  await flush();
  await expect(page.getByText('连接中断，正在重连')).toBeVisible();
  await page.evaluate(()=>window.unmountPreview());
  assert.equal(await timers(),0);
  assert.deepEqual(results,[]);
});
// end
