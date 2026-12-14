// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loginAppearancePath} from '../src/login-appearance.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {loginPagePath,loginPageSource} from '../src/login-page.mjs';
// end
import {changeSourceTree} from '../../../devFront/src/ai-client/source-tree.js';
import {mentionsRuntimeLoginPage} from '../../../devFront/src/ai-client/login-edit-target.js';

test('外观跟随工程图片更名，业务页面可以继续单独编辑', () => {
  const logo = 'src/assets/logo.png';
  const files = {[logo]:'data:image/png;base64,AAAA',[loginAppearancePath]:JSON.stringify({logo,title:'登录'})};
  const renamed = changeSourceTree(files,[],'rename',logo,'brand.png').files;
  assert.equal(JSON.parse(renamed[loginAppearancePath]).logo,'src/assets/brand.png');
  assert.throws(() => changeSourceTree(files,[],'delete',logo),/正在运行登录页中使用/);
  assert(!Object.hasOwn(changeSourceTree(files,[],'delete',loginAppearancePath).files,loginAppearancePath));
  assert(mentionsRuntimeLoginPage('请更换运行登录页的标志'));
  assert(!mentionsRuntimeLoginPage('把首页的 Logo 换成蓝色'));
  assert(!mentionsRuntimeLoginPage('开发中心登录页怎么进？'));
});

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;
// modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
test('工作台保留模拟预览、草稿联调和运行登录页，登录外观可对话修改并保存', {skip:!frontend || !executablePath,timeout:60000}, async t => {
// end
  const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [],authTraffic = [],edits = [];
  page.on('pageerror',error => errors.push(error.message));
  const owner = 'login-appearance-test';
  const logo = 'src/assets/brand.png';
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBeQAAAAASUVORK5CYII=';
  const project = {projectId:owner,template:2,revision:'rev1',groupId:'default',name:'园区',
    // modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
    capabilities:{chat:true,workspaceEdit:true,snapshot:true,sessionSnapshot:true},bindings:{schema:2,variables:[]},files:{[logo]:image,
      // end
      'src/App.vue':'<template><main>园区总览</main></template>',
      'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');"}};
  await page.addInitScript(() => {
    if (window===window.top) sessionStorage.setItem('userStore',JSON.stringify({loginInfo:{userId:'tester',access_token:'fixture'},userInfo:{tenantId:'qa',userType:'03'}}));
  });
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (/\/(?:login|getpublickeystring|installed|tokenRefresh)$/.test(path) &&
        !(req.frame()===page.mainFrame() && path==='/api/user/tokenRefresh')) authTraffic.push(req.url());
  });
  await page.route(new URL('/api/**',frontend).href, async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    let data = {errorCode:0,data:path.endsWith('oemConfig')?{subItemList:[]}:[]};
    if (path.endsWith('/projects')) data = [project];
    // modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
    if (path.endsWith('/'+owner+'/draft-snapshot')) {
      const snapshot = {mode:'kf',appId:owner,releaseId:project.revision,variables:{energy:{value:38}}};
      return route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify(snapshot)+'\n'});
    }
    // end
    if (path.endsWith('/'+owner)) {
      if (req.method()==='PUT') Object.assign(project,{files:req.postDataJSON().files,revision:'saved'});
      data=project;
    }
    if (path.endsWith('/model-catalog')) data={models:[],defaultId:''};
    if (path.endsWith('/model-catalog/preference')) data={selection:null};
    if (path.endsWith('/conversation')) data={records:[],before:null};
    if (path.endsWith('/chat') || path.endsWith('/edit')) {
      const input=req.postDataJSON();
      edits.push(input);
      // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
      data={file:loginPagePath,model:'mock',requestId:'mock',projectId:owner,revision:project.revision,
        source:loginPageSource({[logo]:image,[loginAppearancePath]:JSON.stringify({brandName:'北辰园区',title:'员工登录',layout:'form-left',logo})}),
      // end
        message:'已更新登录布局和品牌。'};
    }
    await route.fulfill({json:data});
  });
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const projectOpened = page.waitForResponse(response =>
    new URL(response.url()).pathname.endsWith('/projects/'+owner) && response.ok());
  await page.goto(frontend+'/#/main/client-ai-workbench?group=default&project='+owner,{waitUntil:'domcontentloaded'});
  await projectOpened;
  // end
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const modesBar=page.getByRole('radiogroup',{name:'开发模式'});
  await modesBar.getByText('AI 开发',{exact:true}).click();
  // end
  const input = page.getByRole('textbox',{name:'页面修改要求'});
  await input.fill('把运行登录页改成北辰园区，表单放在左侧，用 brand.png 做 Logo。');
  await input.press('Enter');
  const preview=page.frameLocator('iframe[title="运行登录页模拟预览"]');
  await expect(preview.getByRole('heading',{name:'员工登录'})).toBeVisible();
  assert.equal(edits.length,1);
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  assert.equal(edits[0].file,loginPagePath);
  assert.match(edits[0].source,/<KfLoginForm/);
  assert.equal(edits[0].workspace,undefined);
  await expect(preview.locator('.login.form-left')).toBeVisible();
  // end
  await expect(preview.locator('.wordmark img')).toHaveAttribute('src',image);
  const controls = page.getByLabel('模拟状态');
  for(const [state,expected] of [['working','正在登录'],['invalid','KF 运行登录未通过'],['denied','当前账号没有此工程的运行权限'],['ready','']]) {
    await controls.selectOption(state);
    if(state==='working') await expect(preview.locator('.submit')).toBeDisabled();
    else await expect(preview.locator('#login-message')).toContainText(expected);
  }
  await expect(preview.locator('script')).toHaveCount(0);
  await expect(preview.locator('#password')).toHaveJSProperty('readOnly',true);
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();
  await expect.poll(()=>project.revision).toBe('saved');
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  assert.match(project.files[loginPagePath],/@\/assets\/brand.png/);
  assert.equal(project.files[loginAppearancePath],undefined);
  // end
  assert.deepEqual(authTraffic,[]);
  assert.deepEqual(errors,[]);
  // modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  await modesBar.getByText('代码编辑',{exact:true}).click();
  const modes = page.getByRole('radiogroup',{name:'运行预览模式'});
  if (!(await modes.isVisible())) await page.getByRole('button',{name:'查看预览',exact:true}).click();
  // end
  await expect(modes.getByRole('radio',{name:'真实 KF',exact:true})).toHaveCount(0);
  await expect(modes.getByRole('radio')).toHaveCount(3);
  await modes.getByText('模拟数据',{exact:true}).click();
  await expect(page.frameLocator('iframe[title="Vue 工程模拟预览"]:not(.staged)').getByText('园区总览')).toBeVisible();
  const nextSnapshot = page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/'+owner+'/draft-snapshot'));
  await modes.getByText('草稿联调',{exact:true}).click();
  assert.equal((await nextSnapshot).postDataJSON().revision,project.revision);
  await expect(page.frameLocator('iframe[title="Vue 工程草稿联调预览"]').getByText('园区总览')).toHaveText('园区总览');
  await modes.getByText('运行登录页',{exact:true}).click();
  await expect(preview.getByRole('heading',{name:'员工登录'})).toBeVisible();
  assert.deepEqual(authTraffic,[]);
  assert.deepEqual(errors,[]);
  // end
});
// end
