// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {project as baseProject} from './visual-task-fixture.mjs';
const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const icon = fileURLToPath(new URL('../../../devFront/preview-oem/leftIcon.png',import.meta.url));

export const project = {
  ...baseProject,projectId:'memory-check',name:'记忆验收模拟工程',
  capabilities:{...baseProject.capabilities,projectMemory:true},
  bindings:{schema:2,variables:[{alias:'厂区功率',tag:'P01',unit:'kW',source:'模拟电表',
    sourceId:'power',appId:'meter',projectId:'plant'}],dataSources:[]},
};
const models = ['a','b'].map(id=>({
  id:'memory-'+id,name:'模拟模型 '+id.toUpperCase(),connection:'隔离验收',efforts:[],version:'fixture-v1',
}));

export async function exerciseMemoryWorkbench({url,executablePath,request,asset,expectedEntry,screenshot}) {
  assert.equal(typeof request,'function','必须提供隔离的模拟任务入口');
  const browser = await chromium.launch({executablePath,args:['--no-proxy-server']});
  const calls = [], records = new Map(), errors = [];
  let selection = null, page;
  try {
    const context = await browser.newContext({viewport:{width:1586,height:992}});
    await context.addInitScript(()=>{
      if (window===window.top) sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{access_token:'isolated-browser',userId:'test-sample'},userInfo:{tenantId:'test-tenant',userType:'03'}
      }));
    });
    await context.routeWebSocket(/\/(ws|socket\.io)(\/|\?|$)/,socket=>socket.close());
    await context.route('**/*',async route=>{
      const req = route.request(), uri = new URL(req.url()), path = uri.pathname, method = req.method();
      if (uri.origin!==new URL(url).origin) return route.abort();
      if (!path.startsWith('/api/') && !(asset && path.includes('/api/'))) {
        if (!['GET','HEAD'].includes(method)) return route.abort();
        return asset ? asset(route,uri) : route.continue();
      }
      try {
        if (path.endsWith('/oemImg/leftIcon.png') && existsSync(icon)) return await route.fulfill({path:icon});
        let data = {errorCode:0,data:path.endsWith('oemConfig') ? {companyName:'KingFusion',subItemList:[]} : []};
        if (path.endsWith('/projects')) data = [project];
        if (path.endsWith('/projects/'+project.projectId)) data = project;
        if (path.endsWith('/conversation')) {
          if (method==='PUT') {
            const item = req.postDataJSON();
            records.set(item.id,item);
            data = {id:item.id};
          } else data = {records:[...records.values()],before:null};
        }
        if (path.endsWith('/model-catalog')) data = {models,defaultId:models[0].id};
        if (path.endsWith('/model-catalog/preference')) {
          if (method==='POST') selection = req.postDataJSON().selection;
          data = {selection};
        }
        if (path.endsWith('/version-status')) data = {projectId:project.projectId,nodes:[],revision:project.revision};
        if (path.endsWith('/assistant/workspace')) data = {owner:'test-sample',plans:[]};
        if (path.endsWith('/memory')) {
          assert.ok(path.endsWith('/projects/'+project.projectId+'/memory'));
          assert.ok(['GET','PUT'].includes(method));
          data = await request('/memory',method,method==='PUT' ? req.postDataJSON() : undefined);
        }
        if (/\/(chat|edit)$/.test(path)) {
          const endpoint = path.endsWith('/chat') ? '/chat' : '/edit';
          if (expectedEntry) assert.equal(endpoint,expectedEntry==='native' ? '/chat' : '/edit');
          assert.equal(method,'POST');
          const input = req.postDataJSON();
          assert.equal(input.revision,project.revision);
          data = await request(endpoint,method,input);
          assert.ok(data.dialogueReply && !data.file && data.message,'模拟任务应只返回对话文本');
          calls.push(input);
        }
        return await route.fulfill({json:data});
      } catch (error) {
        errors.push(error.message);
        await route.fulfill({status:400,json:{error:'隔离模拟任务失败'}});
      }
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url+'#/main/client-ai-workbench?group=default&project='+project.projectId,
      {waitUntil:'domcontentloaded',timeout:60000});
    const button = (name,scope=page)=>scope.getByRole('button',{name,exact:typeof name==='string'});
    const panel = page.getByRole('dialog',{name:'工程记忆'});
    const editor = page.getByRole('textbox',{name:'页面修改要求'});
    const field = panel.getByRole('textbox',{name:'记忆内容'});
    const model = button('选择对话模型');
    const newTopic = button('开始新话题');
    async function chat(text) {
      const count = calls.length;
      await editor.fill(text);
      await button('发送').click();
      await expect.poll(()=>calls.length,{timeout:30000}).toBe(count+1);
      await expect(newTopic).toBeEnabled({timeout:20000});
      await expect.poll(()=>[...records.values()].find(record=>record.question===text)?.answer.status).toBe('completed');
      return calls.at(-1);
    }
    async function closePanel() {
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
    }
    async function save(text) {
      await field.fill(text);
      await button('保存记忆',panel).click();
      await expect(panel.getByText(text,{exact:true})).toBeVisible();
    }
    await expect(editor).toBeVisible({timeout:30000});
    const firstQuestion = '先只讨论，当前有哪些页面？';
    const initial = await chat(firstQuestion);
    assert.equal(initial.modelSelection.id,models[0].id);
    await button('记到工程记忆').first().click();
    await expect(field).toHaveValue(firstQuestion);
    const requirement = '首页保留蓝色页签', todo = '核对三号电表的单位', updated = '首页改用绿色页签';
    await save(requirement);
    await button(/^待办/,panel).click();
    await button('新增待办',panel).click();
    await save(todo);
    await closePanel();
    await newTopic.click();
    await expect(newTopic).toBeDisabled();
    await model.click();
    await button(models[1].name).click();
    await expect(model).toHaveText(models[1].name);
    await expect.poll(()=>selection?.id).toBe(models[1].id);
    await page.reload({waitUntil:'domcontentloaded',timeout:60000});
    await expect(model).toHaveText(models[1].name,{timeout:30000});
    // Leave exact text in this topic too, so the final request checks history as well as structured memory.
    const continued = await chat('只核对，不修改。此前是否确认过「'+requirement+'」和待办「'+todo+'」？');
    assert.notEqual(continued.conversation.topic,initial.conversation.topic);
    assert.equal(continued.modelSelection.id,models[1].id);
    const memory = continued.projectMemory;
    assert.ok(memory.version && memory.version!=='0');
    assert.deepEqual(memory.requirements,[requirement]);
    assert.deepEqual(memory.todos,[todo]);
    assert.ok(memory.pages.length && memory.pages.every(item=>typeof item==='string'));
    assert.ok(memory.bindings.some(item=>item.includes('厂区功率')));
    await button('工程记忆').click();
    await button('编辑',panel).click();
    await save(updated);
    await button(/^待办/,panel).click();
    await button('删除',panel).click();
    await button('删除',page.locator('.el-message-box')).click();
    await expect(panel.getByText(todo)).toHaveCount(0);
    await button(/^确认需求/,panel).click();
    await expect(panel.getByText(updated,{exact:true})).toBeVisible();
    if (screenshot) await page.screenshot({path:screenshot});
    await closePanel();
    const final = await chat('请再次核对已确认的需求。');
    assert.notEqual(final.projectMemory.version,memory.version);
    assert.deepEqual(final.projectMemory.requirements,[updated]);
    assert.deepEqual(final.projectMemory.todos,[]);
    for (const deleted of [requirement,todo]) assert.ok(!JSON.stringify(final).includes(deleted),'已移除的记忆仍进入对话请求');
    await editor.fill('请让我选择首页的展示周期');
    await button('发送').click();
    await page.getByRole('radio',{name:/按月汇总/}).check();
    await button('提交回答').click();
    await expect.poll(()=>[...records.values()].at(-1)?.answer.status).toBe('completed');
    await expect.poll(async()=>(await request('/memory','GET')).items.some(row=>row.text.includes('按月汇总'))).toBe(true);
    await newTopic.click();
    const chosen = await chat('新话题里我的展示周期是什么？');
    assert.ok(chosen.projectMemory.requirements.some(text=>text.includes('首页默认周期') && text.includes('按月汇总')));
    assert.ok(!JSON.stringify(chosen.projectMemory).includes('按周汇总'));
    const note = '首页展示负荷趋势';
    async function confirm(action) {
      await button(action,panel).click();
      await button(action,page.locator('.el-message-box')).click();
      await expect(page.locator('.el-message-box')).toBeHidden();
    }
    await button('工程记忆').click();
    await button(/^页面结构/,panel).click();
    await button('编辑备注',panel).click();
    await save(note);
    await button(/^数据绑定/,panel).click();
    await confirm('隐藏');
    await expect(panel.getByText('已隐藏，不带入对话')).toBeVisible();
    await closePanel();
    await page.reload({waitUntil:'domcontentloaded',timeout:60000});
    await expect(editor).toBeVisible({timeout:30000});
    const modified = await chat('核对当前工程的备忘信息。');
    assert.deepEqual(modified.projectMemory.pages,[note]);
    assert.deepEqual(modified.projectMemory.bindings,[]);
    await button('工程记忆').click();
    for (const category of [/^页面结构/,/^数据绑定/]) {
      await button(category,panel).click();
      await confirm('恢复自动摘要');
      await expect(button('恢复自动摘要',panel)).toHaveCount(0);
    }
    await closePanel();
    const restored = await chat('核对恢复后的摘要。');
    assert.deepEqual(restored.projectMemory.pages,initial.projectMemory.pages);
    assert.deepEqual(restored.projectMemory.bindings,initial.projectMemory.bindings);
    assert.deepEqual(errors,[]);
    console.log('PASS 工程记忆预填、跨话题、切换模型、刷新、编辑与删除',expectedEntry,calls.length);
    return calls;
  } catch (error) {
    console.error(errors,await page?.locator('body').innerText().then(value=>value.slice(-950)).catch(()=>{}));
    throw error;
  } finally { await browser.close(); }
}
// end
