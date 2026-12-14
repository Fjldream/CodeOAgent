// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
import test from 'node:test';
import assert from 'node:assert/strict';
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
import {createHash} from 'node:crypto';
// end
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {serveEdit} from '../src/edit-stream.mjs';
import {runSteerableRound} from '../../../devFront/src/ai-client/steerable-round.js';
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
import {requestStreamedEdit} from '../../../devFront/src/ai-client/streamed-edit.js';

test('停止回执断线时同一持久任务可接收补充，普通请求保留撤回确认', async t => {
  const mock = t.mock.method(globalThis,'fetch', async (_url,init) => {
    if (JSON.parse(init.body).stopEdit) throw TypeError('模拟停止回执丢失');
    return new Promise((_,reject) => init.signal.addEventListener('abort',() => reject(init.signal.reason),{once:true}));
  });
  for (const durable of [true,false]) {
    const controller = new AbortController();
    const workspace = durable ? {taskId:'a'.repeat(32),retainCompleted:true} : undefined;
    const run = requestStreamedEdit('/simulated','test',{workspace},controller.signal);
    controller.abort(new DOMException('补充','EditSuperseded'));
    await assert.rejects(run,{name:durable ? 'EditSuperseded' : 'CancellationUnconfirmed'});
  }
  assert.equal(mock.mock.callCount(),4);
});
// end

const frontend = process.env.KF_WORKBENCH_URL;
const chrome = process.env.KF_AI_CHROME;
const require = createRequire(new URL('../../../agent-app/package.json', import.meta.url));
const {chromium, expect} = require('@playwright/test');

test('撤回期间的多次补充按顺序合并，停止优先于重新发起', async () => {
  for (const stopDuringCancel of [false,true]) {
    const outer = new AbortController(), receipts = [], goals = [];
    let send, drained;
    const paused = new Promise(resolve => { drained = resolve; });
    const work = runSteerableRound({goal:'改首页',signal:outer.signal,
      setSender:sender => {send = sender;}, onReceipt:text => receipts.push(text), onRestart() {},
      async execute({goal,signal,generation}) {
        goals.push(goal);
        if (!generation) { await paused; signal.throwIfAborted(); }
      }
    });
    send('保留导航');send('标题用蓝色');
    if (stopDuringCancel) outer.abort();
    drained();
    if (stopDuringCancel) await assert.rejects(work,{name:'AbortError'});
    else await work;
    assert.deepEqual(receipts,['保留导航','标题用蓝色']);
    if (stopDuringCancel) assert.equal(goals.length,1);
    else { assert.equal(goals.length,2);assert.match(goals[1],/改首页[\s\S]*保留导航\n标题用蓝色/); }
    assert.equal(send,null);
  }
});

test('工作台原轮补充在停止旧生成后传入新计划，保留导航，停止按钮独立生效',
  {skip:!frontend || !chrome, timeout:60000}, async t => {
    const file = 'src/App.vue';
    const project = {projectId:'supplement-test',groupId:'default',template:2,revision:'rev1',name:'记账首页模拟任务',
      capabilities:{chat:true,workspaceEdit:true,conversationHistory:true},bindings:{variables:[],dataSources:[]},
      files:{[file]:'<template><main><h1>账本首页</h1><nav>首页 · 明细</nav></main></template>',
        'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');"}};
    const plan = '底部导航保留，只更新首页标题。';
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    const broken = '<template><main data-case="本地续改"><header></main></template>';
    const partiallyFixed = '<script setup>const count = ; /* 本地续改 */</script><template><main>计数</main></template>';
    // end
    const calls = [], records = new Map();
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
    let receive, announce, writeFile, complete;
    // end
    const server = createServer(async (req,res) => {
      res.setHeader('Access-Control-Allow-Origin',new URL(frontend).origin);
      res.setHeader('Access-Control-Allow-Headers','Content-Type,Accept');
      res.setHeader('Access-Control-Expose-Headers','X-KF-Edit-Task');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const input = JSON.parse(raw);
      const json = (response,data,status=200) => { response.writeHead(status,{'Content-Type':'application/json'});response.end(JSON.stringify(data)); };
      await serveEdit(req,res,input,['fixture',project.projectId],json,async (delta,signal) => {
        const call = {input,aborted:false};
        calls.push(call);
        return await new Promise((resolve,reject) => {
          signal.addEventListener('abort',() => {call.aborted = true; reject(signal.reason);},{once:true});
          // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
          if (input.workspace?.repairFile && input.source.includes('本地续改')) {
            if (input.source === broken) resolve({message:'已修正标签',model:'fixture',requestId:'local-repair',
              revision:project.revision,projectId:project.projectId,file,source:partiallyFixed,
              repairBaseHash:createHash('sha256').update(input.source).digest('hex')});
            return;
          }
          if (input.conversation?.text === '检查本地修正和追问') {
            const reply = {model:'fixture',requestId:'fixture-question',revision:project.revision,projectId:project.projectId};
            if (!input.workspace.supplements?.length)
              resolve({...reply,message:'更新页面',file,source:broken});
            else if (input.workspace.supplements.length === 1)
              resolve({...reply,message:'显示哪个标题？',clarification:{incremental:true,mode:'choice',kind:'choice',key:'显示哪个标题？',
                options:[{label:'收支汇总',value:'summary'}]}});
            else resolve({...reply,message:'按选择更新标题',file,source:project.files[file].replace('账本首页','收支汇总')});
            return;
          }
          if (input.workspace?.repairFile) {
            resolve({message:'模拟重复诊断',model:'fixture',requestId:'fixture-repair',projectId:project.projectId,
              revision:project.revision,file,source:input.source});
            return;
          }
          // end
          // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
          if (input.conversation.text === '验证异常页面') {
            resolve({message:'检查候选页面',model:'fixture',requestId:'fixture-invalid',projectId:project.projectId,
              revision:project.revision,file,source:'<template><main><header>缺少结束标签</main></template>'});
            return;
          }
          // end
          // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
          if (input.workspace.supplements?.includes('底部导航保留')) {
          // end
            // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
            receive = () => delta('',{activity:'processing',operation:'read',file,readKind:'source'});
            writeFile = () => delta('',{file,operation:'patch',progress:'更新首页标题'});
            // end
            announce = () => delta('',{activity:'edit-announcement',message:plan});
            complete = () => resolve({message:'已更新首页标题。',model:'fixture',requestId:'fixture-2',
              projectId:project.projectId,revision:project.revision,file,source:project.files[file].replace('账本首页','本月收支')});
          } else delta('',{activity:'processing',operation:'plan'});
        });
      });
    });
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(() => {server.closeAllConnections();server.close();});
    const endpoint = 'http://127.0.0.1:'+server.address().port+'/edit';
    const browser = await chromium.launch({executablePath:chrome});
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.addInitScript(({endpoint}) => {
      if (window !== window.top) return;
      sessionStorage.setItem('userStore',JSON.stringify({loginInfo:{userId:'fixture',access_token:'fixture'},userInfo:{tenantId:'test',userType:'03'}}));
      const original = window.fetch.bind(window);
      window.fetch = (url,init) => /\/api\/(?:assistant\/smart-client\/[^/]+\/edit|ai-client\/projects\/[^/]+\/chat)$/.test(String(url))
        ? original(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:init.headers.Accept || 'application/json'},body:init.body,signal:init.signal})
        : original(url,init);
    },{endpoint});
    // All KF API traffic terminates here or in the loopback mock worker.
    await page.route(new URL('/api/**',frontend).href,async route => {
      const p = new URL(route.request().url()).pathname;
      let data = {errorCode:0,data:p.endsWith('oemConfig') ? {subItemList:[]} : []};
      if (p.endsWith('/projects')) data = [project];
      if (p.endsWith('/'+project.projectId)) data = project;
      if (p.endsWith('/model-catalog')) data = {models:[],defaultId:''};
      if (p.endsWith('/model-catalog/preference')) data = {selection:null};
      if (p.endsWith('/conversation')) {
        if (route.request().method()==='PUT') {
          const row = route.request().postDataJSON();records.set(row.id,row);data = {id:row.id};
        } else data = {records:[...records.values()],before:null};
      }
      await route.fulfill({json:data});
    });
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    await page.goto(frontend+'/#/main/client-ai-workbench?group=default&project='+project.projectId,
      {waitUntil:'domcontentloaded',timeout:40000});
    // end
    await page.getByText('AI 开发',{exact:true}).first().click();
    const input = page.getByRole('textbox',{name:'页面修改要求'});
    const stop = page.getByRole('button',{name:'停止',exact:true});
    await input.fill('更新记账首页');await input.press('Enter');
    await expect.poll(() => calls.length).toBe(1);
    await input.fill('底部导航保留');await input.press('Enter');
    await expect(page.getByText(/^工作台已收到 \d/).first()).toBeVisible();
    await expect(page.getByText(/AI 已接收/)).toHaveCount(0);
    await expect.poll(() => calls.length).toBe(2);
    assert.equal(calls[0].aborted,true);
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    assert.equal(calls[1].input.message,calls[0].input.message);
    assert.deepEqual(calls[1].input.workspace.supplements,['底部导航保留']);
    assert.deepEqual(calls[1].input.conversation,calls[0].input.conversation);
    assert.deepEqual(calls[1].input.history,calls[0].input.history);
    assert.equal(calls[1].input.workspace.taskId,calls[0].input.workspace.taskId);
    // end
    await expect(stop).toBeVisible();
    receive();
    await expect(page.locator('.round-supplements small')).toContainText('AI 已接收');
    await expect(page.locator('.round-supplements small')).not.toContainText('AI 已更新计划');
    announce();
    await expect(page.locator('.round-supplements small')).toContainText('AI 已更新计划');
    await expect(page.getByText(plan,{exact:true})).toBeVisible();
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
    const process = page.getByRole('button',{name:/执行步骤/}).last();
    await expect(process).toHaveAttribute('aria-expanded','false');
    await process.click();
    const chain = page.getByLabel('执行步骤明细').last();
    await chain.getByRole('button',{name:/读取工程/}).click();
    await expect(chain.getByText(/读取源码\s+src\/App.vue/)).toBeVisible();
    writeFile();
    const writing = chain.getByRole('button',{name:/生成文件改动/});
    await expect(writing).toContainText('App.vue');
    await writing.click();
    await expect(chain.getByText(/进行中\s+更新首页标题/)).toBeVisible();
    // end
    complete();
    await expect.poll(() => [...records.values()][0]?.answer.status).toBe('completed');
    assert.equal(records.size,1);
    const result = [...records.values()][0].answer;
    assert.deepEqual(result.changedFiles,[file]);
    assert.equal(result.supplements[0].text,'底部导航保留');
    const preview = page.frameLocator('.viewport iframe:not(.staged)');
    await expect(preview.getByRole('heading',{name:'本月收支'})).toBeVisible();
    await expect(preview.locator('nav')).toHaveText('首页 · 明细');
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
    await chain.getByRole('button',{name:/校验运行预览.*已通过/}).click();
    await expect(chain.getByText(/预览校验通过\s+候选页面已在运行预览中启动/)).toBeVisible();
    await process.click();
    // modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
    await expect(chain).toHaveCount(0);
    // The completed workbench keeps the original plan in its expandable details.
    await process.click();
    await expect(page.getByLabel('改稿前说明')).toHaveText(plan);
    await process.click();
    // end
    // end
    await input.fill('再调整首页');await input.press('Enter');
    await expect.poll(() => calls.length).toBe(3);
    assert(calls[2].input.history.some(item => item.role === 'user' && item.text.includes('底部导航保留')));
    await input.fill('保留金额');await page.getByRole('button',{name:'发送补充'}).click();
    await expect.poll(() => calls.length).toBe(4);
    await stop.click();
    await expect.poll(() => [...records.values()].at(-1)?.answer.status).toBe('interrupted');
    assert.equal(calls[3].aborted,true);
    assert.equal([...records.values()].at(-1).answer.supplements[0].respondedAt,undefined);
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
    await input.fill('验证异常页面');await input.press('Enter');
    await expect.poll(() => [...records.values()].at(-1)?.answer.status).toBe('failed');
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    assert.equal(calls.filter(call=>call.input.workspace?.repairFile).length,3);
    // end
    const failed = page.locator('article.turn').last();
    await failed.getByRole('button',{name:/执行步骤/}).click();
    await failed.getByRole('button',{name:/校验运行预览.*未通过/}).click();
    await expect(failed.getByLabel('执行步骤明细')).toContainText('src/App.vue');
    await expect(preview.getByRole('heading',{name:'本月收支'})).toBeVisible();
    // end
    assert.deepEqual(errors,[]);
    await expect(preview.locator('nav')).toHaveText('首页 · 明细');
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    await input.fill('检查本地修正和追问');await input.press('Enter');
    await expect.poll(() => calls.some(call=>call.input.workspace?.repairFile && call.input.source === partiallyFixed)).toBe(true);
    await input.fill('改一下标题');await input.press('Enter');
    const panel = page.getByLabel('待回答的问题');
    await expect(panel.getByRole('heading',{name:'显示哪个标题？'})).toBeVisible();
    await panel.getByRole('radio',{name:/收支汇总/}).check();
    await panel.getByRole('button',{name:'提交回答'}).click();
    await expect(preview.getByRole('heading',{name:'收支汇总'})).toBeVisible();
    const amended = calls.filter(call=>call.input.conversation?.text === '检查本地修正和追问').map(call=>call.input);
    assert.equal(amended.length,3);
    assert.deepEqual(amended[1].workspace.reviewedFiles,{[file]:{
      source:partiallyFixed,beforeHash:createHash('sha256').update(broken).digest('hex')}});
    assert.deepEqual(amended[2].workspace.supplements,['改一下标题','助手询问：显示哪个标题？\n客户答复：收支汇总']);
    assert.equal(amended[2].workspace.taskId,amended[0].workspace.taskId);
    assert.deepEqual(amended[2].conversation,amended[0].conversation);
    assert.deepEqual(amended[2].history,amended[0].history);
    // end
  });
// end
