// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';

const frontend = process.env.KF_WORKBENCH_URL;
const chrome = process.env.KF_AI_CHROME;
test('智能工程的新建与编辑弹窗只确认一次，选词和多行描述不提交，失败可重试', {
  skip: !frontend || !chrome, timeout:60000,
}, async t => {
  const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath:chrome,headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => sessionStorage.setItem('userStore',JSON.stringify({
    loginInfo:{access_token:'fixture',userId:'1'},userInfo:{userType:'03',tenantId:'fixture'},
  })));
  const row = {projectId:'dialog-test',name:'回车测试',groupId:'default',description:'',revision:'r1',lifecycle:'native',canEditInfo:true};
  const base = '/api/ai-client/projects';
  let writes = [];
  let release;
  await page.route(new URL('/api/**',frontend).href,async route => {
    const url = new URL(route.request().url());
    if (url.pathname === base && route.request().method()==='GET') return route.fulfill({json:[row]});
    if ([base,base+'/'+row.projectId+'/information'].includes(url.pathname)) {
      writes.push({method:route.request().method(),name:route.request().postDataJSON().name});
      await new Promise(resolve => {release=resolve});
      return route.fulfill({status:409,json:{error:'请求失败，请重试'}});
    }
    return route.fulfill({json:{errorCode:0,data:url.pathname.includes('oemConfig') ? {subItemList:[]} : []}});
  });
  await page.goto(new URL('/#/main/client-ai-workbench?group=default',frontend).href);
  try { await expect(page.getByRole('row').filter({hasText:row.name})).toBeVisible({timeout:20000}); }
  catch (error) { t.diagnostic(page.url()+' '+(await page.locator('body').innerText()).slice(0,320)); throw error; }
  let documents = 0;
  page.on('request',req => {if (req.isNavigationRequest() && req.frame()===page.mainFrame()) documents++;});
  for (const create of [true,false]) {
    if (!create) await page.getByRole('row').filter({hasText:row.name}).locator('.el-checkbox').click();
    await page.getByRole('button',{name:create?'新建工程':'编辑工程',exact:true}).click();
    const dialog = page.getByRole('dialog');
    const name = dialog.locator('input');
    await name.fill('新名称');
    await name.dispatchEvent('keydown',{key:'Enter',isComposing:true});
    await name.dispatchEvent('keydown',{key:'Enter',keyCode:229});
    await name.dispatchEvent('keydown',{key:'Enter',repeat:true});
    await dialog.locator('textarea').press('Enter');
    await expect(dialog.locator('textarea')).toHaveValue('\n');
    await dialog.locator('textarea').fill('工程说明');
    assert.deepEqual(writes,[]);
    await name.press('Enter');
    // The reply is held below. A browser click on an already disabled button must stay a no-op.
    await dialog.getByRole('button',{name:/确\s*定/}).evaluate(button => button.click());
    try { await expect.poll(() => writes.length).toBe(1); }
    catch (error) { t.diagnostic(await dialog.innerText()); throw error; }
    assert.deepEqual(writes,[{method:create?'POST':'PUT',name:'新名称'}]);
    await expect(name).toBeDisabled();
    release();
    await expect(name).toBeEnabled();
    await dialog.getByRole('button',{name:/确\s*定/}).click();
    await expect.poll(() => writes.length).toBe(2);
    release();
    await expect(name).toBeEnabled();
    assert.equal(documents,0);
    await dialog.getByRole('button',{name:/取\s*消/}).click();
    writes=[];
  }
});
// end
