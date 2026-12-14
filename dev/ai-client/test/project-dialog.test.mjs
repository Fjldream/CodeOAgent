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

// modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
test('工程表按 KF 顺序展示，跨页排序，按行编辑并保留权限限制', {
  skip: !frontend || !chrome, timeout: 60000,
}, async t => {
  const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath: chrome, headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1800, height: 950}});
  await page.addInitScript(() => sessionStorage.setItem('userStore', JSON.stringify({
    loginInfo: {access_token: 'fixture', userId: '1'}, userInfo: {userType: '03', tenantId: 'fixture'},
  })));
  const rows = Array.from({length: 12}, (_, index) => ({
    projectId: 'project-' + index, name: '工程 ' + index, description: '工程说明',
    lifecycle: 'native', groupId: 'default', ownerId: '1', modifiedBy: '2', hasProjectPermission: true,
    createTime: 1730000000000 + index * 10000, modifiedTime: 1730000000000 - index * 10000,
    canEditInfo: index !== 1, canDelete: index === 0, status: index === 0 ? 'published' : 'unPublished',
  }));
  await page.route(new URL('/api/**', frontend).href, route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/ai-client/projects') return route.fulfill({json: rows});
    const data = path.endsWith('/user/userList') ? [{userId: 1, userName: '创建账号'}, {userId: 2, userName: '修改账号'}]
      : path.includes('oemConfig') ? {subItemList: []} : [];
    return route.fulfill({json: {errorCode: 0, data}});
  });
  await page.goto(new URL('/#/main/client-ai-workbench?group=default', frontend).href);
  const table = page.locator('.project-list-table');
  await expect(table.locator('th').filter({hasText: /\S/})).toHaveText(
    ['工程名称', '状态', '描述', 'ID', '修改人&修改时间', '创建人&创建时间', '访问权限', '操作'],
    {timeout: 25000},
  );
  const body = table.locator('.el-table__body tr');
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  await expect(body.first()).toContainText('project-11');
  await expect(table.getByRole('columnheader', { name: /创建时间/ })).toHaveClass(/descending/);
  await table.getByRole('columnheader', { name: /修改时间/ }).locator('.sort-caret.descending').click();
  await expect(body.first()).toContainText('project-0');
  await expect(body.first()).toContainText('已发布');
// end
  await expect(body.first()).toContainText('创建账号');
  await expect(body.first()).toContainText('修改账号');
  await expect(body.first().getByLabel('可访问', {exact: true})).toBeVisible();
  await expect(body.nth(1).locator('.el-link').filter({hasText: '编辑'})).toHaveClass(/is-disabled/);
  await expect(body.nth(1).locator('.el-link').filter({hasText: '删除'})).toHaveClass(/is-disabled/);
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  await table.getByRole('columnheader', { name: /修改时间/ }).locator('.sort-caret.ascending').click();
// end
  await expect(body.first()).toContainText('project-11');
  await body.first().getByText('编辑', {exact: true}).click();
  await expect(page.getByRole('dialog').locator('input')).toHaveValue('工程 11');
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
test('工程列表在确认后更新或撤销指定的发布版本', {skip: !frontend || !chrome, timeout: 60000}, async t => {
  const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath: chrome, headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => sessionStorage.setItem('userStore', JSON.stringify({
    loginInfo: {access_token:'fixture', userId:'1'}, userInfo:{userType:'03', tenantId:'fixture'},
  })));
  const row = {projectId:'demo', name:'测试工程', groupId:'default', revision:'r2', lifecycle:'native',
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    status:'unUpdated', publishedReleaseId:'v1', hasProjectPermission:true};
    // end
  const mutations = [];
  await page.route(new URL('/api/**', frontend).href, route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/ai-client/projects') return route.fulfill({json:[row]});
    if (path.startsWith('/api/ai-client/projects/demo/')) {
      const action = path.split('/').pop();
      mutations.push({action, ...route.request().postDataJSON()});
      const previous = row.publishedReleaseId;
      row.status = action === 'update' ? 'updated' : 'unPublished';
      row.publishedReleaseId = action === 'update' ? 'v2' : null;
      return route.fulfill({json:{...row, deployments: [], releaseId:row.publishedReleaseId, withdrawnReleaseId:previous}});
    }
    return route.fulfill({json:{errorCode:0, data:path.includes('oemConfig') ? {subItemList:[]} : []}});
  });
  await page.goto(new URL('/#/main/client-ai-workbench?group=default', frontend).href);
  const tableRow = page.getByRole('row').filter({hasText:row.name});
  const update = page.locator('.smart-project-list').getByRole('button', {name:'更新', exact:true});
  const withdraw = page.getByRole('button', {name:'撤销发布', exact:true});
  const dialog = page.getByRole('dialog');
  await expect(tableRow).toBeVisible({timeout:25000});
  await expect(update).toBeDisabled();
  await tableRow.locator('.el-checkbox').click();
  await update.click();
  await dialog.getByRole('button', {name:'取消'}).click();
  await expect(dialog).toBeHidden();
  assert.equal(mutations.length, 0);
  await update.click();
  await dialog.getByRole('button', {name:'更新'}).click();
  await expect(tableRow).toContainText('已发布 · 已更新');
  await tableRow.locator('.el-checkbox').click();
  await expect(update).toBeDisabled();
  await withdraw.click();
  await dialog.getByRole('button', {name:'撤销发布'}).click();
  await expect(tableRow).toContainText('未发布');
  assert.deepEqual(mutations, [
    {action:'update', revision:'r2', expectedReleaseId:'v1', redeploy:true},
    {action:'unpublish', revision:'r2', expectedReleaseId:'v2'},
  ]);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
test('共享工程复用用户表格，搜索、翻页、取消和确认保留正确的成员', {
  skip: !frontend || !chrome, timeout: 60000,
}, async t => {
  const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath: chrome, headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => sessionStorage.setItem('userStore', JSON.stringify({
    loginInfo: {access_token:'fixture', userId:'1'}, userInfo:{userType:'03', tenantId:'fixture'},
  })));
  const users = Array.from({length: 13}, (_, i) => ({
    userId: i + 2, userName: '工程师' + (i + 2), roles:'[7]', description:'设计组',
  }));
  const row = {projectId:'share', name:'共享验收', groupId:'default', canManage:true, hasProjectPermission:true};
  const writes = [];
  await page.route(new URL('/api/**', frontend).href, route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/ai-client/projects') return route.fulfill({json:[row, {projectId:'locked', name:'未共享工程', groupId:'default', hasProjectPermission:false}]});
    if (path.endsWith('/share/sharing')) {
      if (route.request().method() === 'PUT') writes.push(route.request().postDataJSON());
      return route.fulfill({json:{users, shareUserIds:[2,14,99]}});
    }
    const data = path.endsWith('/user/roleList') ? [{roleId:7, roleName:'设计员'}] : path.includes('oemConfig') ? {subItemList:[]} : [];
    return route.fulfill({json:{errorCode:0,data}});
  });
  await page.goto(new URL('/#/main/client-ai-workbench?group=default', frontend).href);
  const deniedRow = page.getByRole('row').filter({hasText:'未共享工程'});
  await expect(deniedRow.getByLabel('无访问权限')).toBeVisible({timeout:25000});
  await deniedRow.getByText('未共享工程').click();
  await expect(page.getByText('没有工程操作权限')).toBeVisible();
  assert.ok(!page.url().includes('project='));
  await page.getByRole('row').filter({hasText:row.name}).locator('.el-checkbox').click({timeout:25000});
  const share = page.getByRole('button', {name:'编辑共享'});
  const dialog = page.getByRole('dialog');
  await share.click();
  await expect(dialog.getByText('设计员').first()).toBeVisible();
  await expect(dialog.getByRole('columnheader')).toHaveText(['','用户名称','角色','描述']);
  const member = name => dialog.getByRole('row').filter({has:page.getByText(name,{exact:true})});
  await expect(member('工程师2').locator('input')).toBeChecked();
  await member('工程师3').locator('.el-checkbox').click();
  await dialog.getByRole('button',{name:/取\s*消/}).click();
  await expect(dialog).toBeHidden();
  assert.equal(writes.length,0);
  await share.click();
  await expect(member('工程师3').locator('input')).not.toBeChecked();
  await member('工程师3').locator('.el-checkbox').click();
  await dialog.getByRole('button',{name:'下一页'}).click();
  await expect(member('工程师14').locator('input')).toBeChecked();
  await expect(member('用户 99').locator('input')).toBeChecked();
  await dialog.getByPlaceholder('请输入关键词搜索').fill('工程师14');
  await expect(dialog.locator('.el-table__body tr')).toHaveCount(1);
  await member('工程师14').locator('.el-checkbox').click();
  await dialog.getByRole('button',{name:/确\s*定/}).click();
  await expect(dialog).toBeHidden();
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].expected,[2,14,99]);
  assert.deepEqual(writes[0].userIds.sort((a,b) => a-b),[2,3,99]);
});
// end
