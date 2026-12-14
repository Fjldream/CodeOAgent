// modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {serveEdit} from '../src/edit-stream.mjs';
import {editCheckpoints} from '../src/edit-checkpoints.mjs';
import {withStudioDialogue} from '../src/studio-dialogue.mjs';
import {configuredChat} from '../src/chat.mjs';

const frontend = process.env.KF_WORKBENCH_URL;
const chrome = process.env.KF_AI_CHROME;
test('工作台下方回答、确认、刷新恢复和停止通过真实 OpenCode 连到模拟模型',
  {skip:!frontend || !chrome,timeout:90000}, async t => {
    const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    const websiteBrief='我想做一个官网，我们是专门给客户做能源管理管理系统解决方案的公司，风格高端企业站';
    // end
    const writes = [];
    const root = await mkdtemp(join(tmpdir(),'kf-question-ui-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const checkpoints = editCheckpoints(root,['fixture','user','project']);
    const modelServer = createServer(async (req,res)=>{
      let raw='';
      for await (const part of req) raw+=part;
      const input=JSON.parse(raw);
      const user=input.messages.findLast(m=>m.role==='user');
      const rawText=typeof user.content === 'string' ? user.content : user.content.map(x=>x.text||'').join('');
      const text=JSON.parse(rawText.slice(rawText.indexOf('{'))).userMessage;
      let tool, args;
      const plan='为值班员显示负荷和昨日对比，并保留底部导航。';
      if (input.messages.at(-1).role!=='tool') {
        // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
        if (text===websiteBrief) {
          tool='edit_draft';args={summary:'我会按高端企业站重做首页。',goal:'重做官网首页'};
        } else if(text==='做一个能源首页') {
        // end
          // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
          tool='ask_user';args={kind:'choice',question:'首页主要给谁使用？',choices:['值班员','管理者','设备管理员','负责人','工程师','调度员']};
          // end
        } else if(text.includes('值班员') || text.includes('补充条件')) {
          tool='edit_draft';args={summary:plan,goal:plan};
        } else if(text==='调整首页标题') {
          tool='edit_draft';args={summary:'我会调整首页标题。',goal:text};
        } else if(text==='检查操作范围') {
          tool='ask_user';args={kind:'permission',operation:'edit_draft',question:'只调整当前首页标题'};
        }
      }
      const match=tool && input.tools.find(t=>t.function.name.endsWith('_'+tool));
      res.writeHead(200,{'Content-Type':'text/event-stream'});
      const emit=(delta,reason=null)=>res.write('data: '+JSON.stringify({id:'kf-mock',model:input.model,object:'chat.completion.chunk',created:1,choices:[{index:0,delta,finish_reason:reason}]})+'\n\n');
      emit(match ? {role:'assistant',tool_calls:[{index:0,id:'call_'+Date.now(),type:'function',function:{name:match.function.name,arguments:JSON.stringify(args)}}]} : {role:'assistant',content:'已核对当前页面。'});
      emit({},match?'tool_calls':'stop');res.end('data: [DONE]\n\n');
    });
    await new Promise(done=>modelServer.listen(0,'127.0.0.1',done));
    t.after(()=>{modelServer.closeAllConnections();modelServer.close();});
    const generate=configuredChat({PATH:process.env.PATH,KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'kf-question-fixture',
      KF_MODEL_BASE_URL:'http://127.0.0.1:'+modelServer.address().port+'/v1',
      KF_OPENCODE_BINARY:process.env.KF_OPENCODE_BINARY || fileURLToPath(new URL('../../agent/node_modules/.bin/opencode',import.meta.url))});
    const file = 'src/App.vue';
    const project = {projectId:'supplement-test',groupId:'default',template:2,revision:'rev1',name:'记账首页模拟任务',
      capabilities:{chat:true,workspaceEdit:true,conversationHistory:true},bindings:{variables:[],dataSources:[]},
      files:{[file]:'<template><main><h1>账本首页</h1><nav>首页 · 明细</nav></main></template>',
        'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');"}};
    const records = new Map();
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
        const reply=await withStudioDialogue(generate,input,project,project.files,checkpoints,delta,signal,async goal=>{
          writes.push(goal);
          return {file,source:project.files[file].replace('账本首页','本月收支'),message:'已更新首页标题。'};
        });
        return {...reply,model:'fixture',requestId:'fixture',projectId:project.projectId,revision:project.revision};
      });
    });
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(() => {server.closeAllConnections();server.close();});
    const endpoint = 'http://127.0.0.1:'+server.address().port+'/edit';
    const browser = await chromium.launch({executablePath:chrome});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport:{width:1860,height:1150}});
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
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    page.setDefaultNavigationTimeout(30000);
    await page.goto(frontend+'/#/main/client-ai-workbench?group=default&project='+project.projectId,{waitUntil:'domcontentloaded'});
    // end
    await page.getByText('AI 开发',{exact:true}).first().click();
    const input = page.getByRole('textbox',{name:'页面修改要求'});
    const panel=page.getByRole('region',{name:'待回答的问题'});
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    const ask=async text=>{
      await input.fill(text);
      await page.getByRole('button',{name:'发送',exact:true}).click();
    };
    // end
    await ask('有底部导航吗？');
    await expect(page.getByText('已核对当前页面。',{exact:true}).first()).toBeVisible();
    assert.equal(writes.length,0);
    await ask('做一个能源首页');
    await expect(panel).toBeVisible();
    await expect(page.locator('.history .clarification-options')).toHaveCount(0);
    await expect(input).toHaveCount(0);
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
    const filter = panel.getByRole('searchbox', {name:'筛选候选项'});
    await filter.fill('调度');
    await expect(panel.getByRole('radio')).toHaveCount(1);
    await expect(panel.getByText('6. 调度员', {exact:true})).toBeVisible();
    await filter.fill('值班');
    await panel.getByText('1. 值班员',{exact:true}).click();
    await expect(panel.getByRole('button',{name:'提交回答'})).toBeEnabled();
    await filter.fill('管理');
    await expect(panel.getByRole('button',{name:'提交回答'})).toBeDisabled();
    await panel.getByRole('button',{name:/显示已选/}).click();
    await expect(panel.getByRole('radio')).toHaveCount(6);
    // end
    await expect(panel.getByLabel(/1. 值班员/)).toBeChecked();
    await panel.getByRole('textbox').fill('也要显示昨日对比');
    await panel.getByRole('button',{name:'提交回答'}).click();
    await expect(panel.getByText(/为值班员显示负荷/)).toBeVisible();
    assert.equal(writes.length,0);
    await expect.poll(()=>[...records.values()].at(-1)?.answer.status).toBe('waiting');
    await page.reload();
    await expect(panel.getByRole('button',{name:'开始实施'})).toBeVisible();
    await panel.getByRole('button',{name:'继续补充'}).click();
    await expect(panel.getByRole('textbox')).toBeFocused();
    await panel.getByRole('textbox').fill('补充条件：保留底部导航');
    await panel.getByRole('button',{name:'提交回答'}).click();
    await expect(panel.getByRole('button',{name:'开始实施'})).toBeVisible();
    assert.equal(writes.length,0);
    await panel.getByRole('button',{name:'开始实施'}).click();
    await expect.poll(()=>writes.length).toBe(1);
    await expect(page.frameLocator('.viewport iframe:not(.staged)').getByRole('heading',{name:'本月收支'})).toBeVisible();
    await ask('检查操作范围');
    await panel.getByRole('button',{name:'拒绝'}).click();
    await expect(page.getByText('已拒绝，本次操作已取消。',{exact:true})).toBeVisible();
    await ask('做一个能源首页');
    await panel.getByRole('button',{name:'停止'}).click();
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    await expect(page.getByText('已停止本次任务。',{exact:true})).toHaveCount(1);
    // end
    assert.equal(writes.length,1);
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    await ask(websiteBrief);
    // end
    await expect.poll(()=>writes.length).toBe(2);
    // modified by jinlong.feng at 2026-12-11 模型自主选择提问或改稿
    assert.equal(writes.at(-1),'重做官网首页');
    await expect(panel).toHaveCount(0);
    // end
    assert.deepEqual(errors,[]);
  });
// end
