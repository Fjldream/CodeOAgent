// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {invokeSource, operationTarget} from '../src/public-operation.mjs';

test('手写报警页经正式宿主桥演练、取消、提交，并回读同一来源的文本', {skip:!process.env.KF_AI_CHROME}, async t=>{
  const temp = mkdtempSync(join(tmpdir(),'kf-alarm-field-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const compiler = join(temp,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const {buildPreviewDocument} = createRequire(import.meta.url)(compiler);
  const files = {
    'src/main.js':readFileSync(new URL('../blank/src/main.js',import.meta.url),'utf8'),
    'src/App.vue':readFileSync(new URL('./fixtures/manual-device/AlarmText.vue',import.meta.url),'utf8'),
  };
  const appId = 'alarm-test', revision = 'manual';
  const bindings = {dataSources:[{appId:'alarm-source',source:'维修报警',liveAlarm:{ref:'local'}}]};
  const made = buildPreviewDocument(files,revision,bindings,{mode:'kf',appId,releaseId:revision});
  assert.deepEqual(made.issues,[]);
  const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  let text='高限', writes=0;
  await page.route('http://127.0.0.1/bridge.js', route=>route.fulfill({
    contentType:'text/javascript',body:readFileSync(new URL('../center/history-bridge.js',import.meta.url),'utf8')
  }));
  await page.route('http://127.0.0.1/manual', route=>route.fulfill({contentType:'text/html',body:
    '<iframe sandbox="allow-scripts"></iframe><script type="module">import {receiveHistory} from "/bridge.js";const frame=document.querySelector("iframe");window.addEventListener("message",receiveHistory(()=>({frame,appId:"alarm-test",revision:"manual",invoke:window.testSource})));window.bridgeReady=true;</script>'}));
  await page.exposeFunction('testSource',async query=>{
    const {row} = operationTarget(bindings,query);
    const target = {...row,driver:'events',dataSourceName:'验收报警源',mayControl:true};
    const value = await invokeSource('test',target,'http://fixture',query,async(url,options)=>{
      if (new URL(url).pathname==='/api/v2/setalarmconfigoftag') {
        text=JSON.parse(options.body)[0].value[0];
        writes++;
      }
      return Response.json({errorCode:0,data:{error_code:200,datas:{HiString:text}}});
    },bindings);
    return {appId,revision,value};
  });
  await page.goto('http://127.0.0.1/manual');
  await page.waitForFunction(()=>window.bridgeReady);
  await page.locator('iframe').evaluate((frame,html)=>frame.srcdoc=html,made.html);
  const frame=page.frameLocator('iframe');
  await frame.getByRole('button',{name:'读取当前文本'}).click();
  await expect(frame.getByRole('textbox',{name:'报警文本'})).toHaveValue('高限');
  await frame.getByRole('textbox',{name:'报警文本'}).fill('超过高限');
  await frame.getByRole('button',{name:'演练修改'}).click();
  await expect(frame.getByRole('status')).toHaveText('已演练');
  assert.equal(writes,0);
  page.once('dialog',dialog=>dialog.dismiss());
  await frame.getByRole('button',{name:'保存报警文本'}).click();
  await expect(frame.getByRole('status')).toContainText('已取消');
  assert.equal(writes,0);
  let prompt;
  page.once('dialog',async dialog=>{prompt=dialog.message();await dialog.accept()});
  await frame.getByRole('button',{name:'保存报警文本'}).click();
  await expect(frame.getByRole('status')).toHaveText('已回读 超过高限');
  assert.match(prompt,/维修报警/);
  assert.match(prompt,/检修温度/);
  assert.match(prompt,/高限 → 新值 超过高限/);
  assert.equal(writes,1);
});
// end
