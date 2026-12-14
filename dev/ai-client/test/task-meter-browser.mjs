// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {project as baseProject} from './visual-task-fixture.mjs';
const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const icon = fileURLToPath(new URL('../../../devFront/preview-oem/leftIcon.png',import.meta.url));

export const project = {
  ...baseProject,projectId:'meter-check',name:'费用验收模拟工程',
  capabilities:{...baseProject.capabilities,projectMemory:false},
};
export const goal = '请把能耗标题改为园区能耗，用电趋势改为本月用电趋势。';
const models = [{id:'memory-a',name:'模拟模型 A',connection:'隔离验收',efforts:[],version:'fixture-v1'}];

export async function exerciseMeterWorkbench({url,executablePath,request,asset,expectedEntry,screenshot}) {
  assert.equal(typeof request,'function','必须提供隔离的模拟任务入口');
  const browser = await chromium.launch({executablePath,args:['--no-proxy-server']});
  const calls = [], records = new Map(), errors = [];
  let selection = null, page, approval;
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
        if (/\/(chat|edit)$/.test(path)) {
          const endpoint = path.endsWith('/chat') ? '/chat' : '/edit';
          if (expectedEntry) assert.equal(endpoint,expectedEntry==='native' ? '/chat' : '/edit');
          assert.equal(method,'POST');
          const input = req.postDataJSON();
          assert.equal(input.revision,project.revision);
          calls.push(input);
          assert.ok(calls.length<=4,'禁止自动重试');
          const events = await request(endpoint,method,input);
          assert.ok(Array.isArray(events));
          if (calls.length===1) {
            approval = events.find(e=>e.type==='error')?.usage?.pauseId;
            assert.match(approval,/^[a-f0-9]{32}$/);
          }
          if (calls.length<=3) {
            assert.equal(events[0]?.type,'task-link');
            assert.equal(events[0]?.taskId,input.workspace.taskId);
          }
          return await route.fulfill({contentType:'application/x-ndjson',
            body:events.map(event=>JSON.stringify(event)).join('\n')+'\n'});
        }
        return await route.fulfill({json:data});
      } catch (error) {
        errors.push(error.message);
        await route.fulfill({status:400,json:{error:'隔离模拟任务失败'}});
      }
    });
    page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url+'#/main/client-ai-workbench?group=default&project='+project.projectId,
      {waitUntil:'domcontentloaded',timeout:60000});
    const button = name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const editor = page.getByRole('textbox',{name:'页面修改要求'});
    const add = button('追加预算并继续');
    const meter = page.getByTestId('task-usage').last();
    await editor.fill(goal);
    await button('发送').click();
    await expect(add).toBeEnabled({timeout:15000});
    const first = calls[0], id = first.taskMeter.id;
    assert.equal(id,first.workspace.taskId);
    await expect(meter).toContainText('300 tokens');
    await expect(meter).toContainText('$0.03');
    await meter.locator('summary').click();
    await expect(meter.getByText(id)).toBeVisible();
    await expect(meter.locator('dd')).toHaveText(['180','30','15','60','15','3']);
    if (screenshot) await page.screenshot({path:screenshot});
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(add).toBeEnabled({timeout:15000});
    assert.equal(calls.length,1);
    await add.click();
    await expect(button(/继续任务/)).toBeDisabled({timeout:12000});
    assert.deepEqual(calls[1].taskMeter,{id,continueFrom:approval});
    await button('继续任务').click();
    await expect(meter).toContainText('400 tokens',{timeout:20000});
    await expect(meter).toContainText('$0.04');
    const frame = page.locator('.studio .viewport iframe:not(.staged)').last().contentFrame();
    await expect(frame.locator('main')).toContainText('园区能耗',{timeout:20000});
    await expect(frame.locator('main')).toContainText('本月用电趋势');
    assert.deepEqual(calls[2].taskMeter,{id});
    assert.ok(calls.every(call=>call.workspace.taskId===first.workspace.taskId && !call.workspace.checkpoint));
    await editor.fill('检查用量');
    await button('发送').click();
    await button('停止任务').click();
    await expect(page.getByText(/已停止任务，未继续/)).toBeVisible();
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(page.getByText(/已停止任务，未继续/)).toBeVisible({timeout:15000});
    await expect(button('停止任务')).toHaveCount(0);
    assert.equal(calls.length,4);
    assert.notEqual(calls[3].taskMeter.id,id);
    assert.deepEqual(errors,[]);
    console.log('PASS',expectedEntry,'budget, reload, 429, resume, 2 preview edits, busy, stop',calls.length);
  } catch (error) {
    console.error(errors,await page?.locator('body').innerText().then(value=>value.slice(-900)).catch(()=>{}));
    throw error;
  } finally { await browser.close(); }
}
// end
