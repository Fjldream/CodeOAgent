// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const frontend = process.env.KF_WORKBENCH_URL;
const chrome = process.env.KF_AI_CHROME;
for (const smart of [false, true]) {
  const name = smart ? '智能客户端' : '客户端管理';
  test(name + '列表权限、发布状态、混选删除、保留筛选刷新和工程表单', {
    skip: !frontend || !chrome, timeout: 90000,
  }, async t => {
    const { chromium, expect } = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
    const browser = await chromium.launch({ executablePath: chrome });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
    await page.addInitScript(() => {
      sessionStorage.setItem('userStore', JSON.stringify({
        loginInfo: { access_token: 'fixture', userId: 1 }, userInfo: { userId: 1, userType: '03', tenantId: 'fixture' },
      }));
      sessionStorage.setItem('leftRowSelect', JSON.stringify({
        leftRowSelect: { path: 'client', guid: 'default', name: '默认工程组', projectType: 1 },
      }));
    });
    const rows = ['Mine', 'Shared', 'Denied', 'Published', 'Changed', 'Other'].map((label, index) => {
      const own = ![1, 2].includes(index);
      const status = ['published', 'unUpdated'][index - 3] || 'unPublished';
      return {
        projectId: label, guid: label, name: 'KF_' + label, groupId: 'default', revision: 'test',
        lifecycle: 'native', createBy: own ? 1 : 2, shareUserIds: index === 1 ? [1] : [],
        canEditInfo: index !== 2, canManage: own, canDelete: own, hasProjectPermission: index !== 2,
        nameLocked: status !== 'unPublished', status, publishedReleaseId: status === 'unPublished' ? null : 'v1',
      };
    });
    rows[0].name = 'KF_Mine 历史工程';
    // modified by jinlong.feng at 2026-12-12 智能客户端按创建时间排序
    if (smart) {
      rows[0].createTime = Date.UTC(2026, 10, 12);
      rows[0].modifiedTime = Date.UTC(2026, 11, 12);
      rows[1].createTime = Date.UTC(2026, 11, 12);
      rows[1].modifiedTime = Date.UTC(2026, 11, 12) - 1000;
      rows[2].createTime = Date.UTC(2026, 11, 11);
    }
    // end
    let edits = 0;
    let reads = 0;
    let writes = 0;
    await page.route(new URL('/api/**', frontend).href, route => {
      const path = new URL(route.request().url()).pathname;
      const method = route.request().method();
      if (path === (smart ? '/api/ai-client/projects' : '/api/client/projectList') && method === 'GET') {
        reads++;
        return route.fulfill({ json: smart ? rows : { errorCode: 0, data: rows } });
      }
      if (method === 'PUT' && path === (smart ? '/api/ai-client/projects/Mine/information' : '/api/client/updateProject')) {
        const { name, description } = route.request().postDataJSON();
        assert.equal(name, rows[0].name);
        edits++;
        rows[0].description = description;
        return route.fulfill({ json: smart ? { projectId: 'Mine' } : { errorCode: 0 } });
      }
      if (method === 'POST' && path === (smart ? '/api/ai-client/projects' : '/api/client/createProject')) {
        assert.equal(route.request().postDataJSON().name, '工程_2');
        writes++;
        return route.fulfill({ json: smart ? { projectId: 'created', template: 2 } : { errorCode: 0 } });
      }
      return route.fulfill({ json: { errorCode: 0, data: path.includes('oemConfig') ? { subItemList: [] } : [] } });
    });
    const url = new URL(smart ? '/#/main/client-ai-workbench?group=default' : '/#/main/client', frontend).href;
    await page.goto(url);
    const row = label => page.locator('.project-list-table .el-table__body tr').filter({ hasText: 'KF_' + label });
    const toggle = label => row(label).locator('.el-checkbox').click();
    const toolbar = page.locator('.toolbar').filter({ has: page.getByRole('button', { name: '新建工程', exact: true }) });
    const button = label => toolbar.getByRole('button', { name: label, exact: true });
    await expect(row('Mine')).toBeVisible({ timeout: 30000 });
    // modified by jinlong.feng at 2026-12-12 智能客户端按创建时间排序
    if (smart) {
      const names = page.locator('.project-list-table .el-table__body .project-name-link');
      const created = page.getByRole('columnheader', { name: /创建时间/ });
      const modified = page.getByRole('columnheader', { name: /修改时间/ });
      const newestFirst = ['KF_Shared', 'KF_Denied', rows[0].name, 'KF_Published', 'KF_Changed', 'KF_Other'];
      await expect(names).toHaveText(newestFirst);
      await expect(created).toHaveClass(/descending/);
      await created.locator('.sort-caret.ascending').click();
      await expect(names).toHaveText([rows[0].name, 'KF_Denied', 'KF_Shared', 'KF_Published', 'KF_Changed', 'KF_Other']);
      await modified.locator('.sort-caret.descending').click();
      await expect(names.first()).toHaveText(rows[0].name);
      await modified.locator('.sort-caret.descending').click();
      await expect(names).toHaveText(newestFirst);
      await expect(created).toHaveClass(/descending/);
    }
    // end
    const common = ['新建工程', '编辑工程', '删除', '编辑共享', '发布', '更新', '撤销发布'];
    const labels = (await toolbar.getByRole('button').allTextContents()).map(label => label.trim());
    assert.deepEqual(labels.filter(label => common.includes(label)), common);
    const enabled = async labels => {
      for (const label of common.slice(1)) {
        if (labels.includes(label)) await expect(button(label)).toBeEnabled();
        else await expect(button(label)).toBeDisabled();
      }
    };
    await enabled([]);
    await toggle('Mine');
    await enabled(['编辑工程', '删除', '编辑共享', '发布']);
    await toggle('Other');
    await enabled(['删除']);
    await toggle('Shared');
    await enabled([]);
    await toggle('Shared');
    await toggle('Other');
    await toggle('Denied');
    await enabled([]);
    await toggle('Mine');
    await enabled([]);
    await toggle('Denied');
    for (const [label, allowed] of [
      ['Shared', ['编辑工程', '发布']],
      ['Published', ['编辑工程', '编辑共享', '撤销发布']],
      ['Changed', ['编辑工程', '编辑共享', '更新', '撤销发布']],
    ]) {
      await toggle(label);
      await enabled(allowed);
      // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
      if (smart) await expect(button('删除')).toBeDisabled();
      else await expect(row(label).locator('.el-link').filter({ hasText: '删除' })).toHaveClass(/is-disabled/);
      // end
      await toggle(label);
    }
    const search = toolbar.getByRole('textbox');
    await search.fill('kf_mine');
    await expect(row('Other')).toHaveCount(0);
    const before = reads;
    rows[0].description = '刷新后的描述';
    await toolbar.locator('button.refresh').click();
    await expect.poll(() => reads).toBeGreaterThan(before);
    await expect(row('Mine')).toContainText('刷新后的描述');
    await expect(search).toHaveValue('kf_mine');
    await button('新建工程').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleName('新建工程');
    await dialog.locator('input').fill('2 invalid');
    await dialog.locator('input').press('Enter');
    await expect(dialog.locator('.el-form-item__error')).toBeVisible();
    assert.equal(writes, 0);
    await dialog.locator('input').fill('工程_2');
    await dialog.locator('input').press('Enter');
    await expect(dialog).toBeHidden();
    assert.equal(writes, 1);
    await expect(row('Mine')).toBeVisible();
    await expect(search).toHaveValue('kf_mine');
    // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
    if (smart) { await toggle('Mine'); await button('编辑工程').click(); }
    else await row('Mine').getByText('编辑', { exact: true }).click();
    // end
    await expect(dialog).toHaveAccessibleName('编辑工程');
    await dialog.locator('textarea').fill('更新历史工程的描述');
    await dialog.getByRole('button', { name: /确\s*定/ }).click();
    await expect(dialog).toBeHidden();
    assert.equal(edits, 1);
    await expect(row('Mine')).toContainText('更新历史工程的描述');
    await expect(search).toHaveValue('kf_mine');
    assert.equal(page.url(), url);
    // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
    await search.fill('');
    const operations = [];
    const confirmations = [
      { label: '更新', action: 'update', targets: ['Changed'], effect: smart ? '自动重新部署' : '下发部署任务' },
      { label: '撤销发布', action: 'unpublish', targets: ['Published'], effect: smart ? '所有已发布版本' : '当前发布版本' },
      { label: '删除', action: 'delete', targets: ['Mine', 'Other'], effect: '当前工程组' },
    ];
    const nativePaths = { update: '/ops/update', unpublish: '/ops/publish', delete: '/client/deleteProject' };
    for (const { label, action, targets, effect } of confirmations) {
      for (const id of targets) await toggle(id);
      const pattern = smart
        ? new RegExp('/api/ai-client/projects/[^/]+(?:/' + action + ')?$')
        : '**/api' + nativePaths[action];
      await page.route(pattern, async route => {
        const payload = route.request().postDataJSON();
        if (smart) {
          const parts = new URL(route.request().url()).pathname.split('/');
          const id = parts[4];
          operations.push([action, id]);
          return route.fulfill({ json: { deployments: [], projectId: id, revision: 'test', releaseId: 'v2', withdrawnReleaseId: 'v1', deleted: true } });
        }
        operations.push([action, payload.guid]);
        return route.fulfill({ json: { errorCode: 0 } });
      });
      await button(label).click();
      await expect(dialog.getByRole('listitem')).toHaveText(targets.map(id => rows.find(item => item.guid === id).name));
      await expect(dialog).toContainText(effect);
      await dialog.getByRole('button', { name: '取消', exact: true }).click();
      await expect(dialog).toBeHidden();
      assert.deepEqual(operations, []);
      await button(label).click();
      await dialog.getByRole('button', { name: label, exact: true }).click();
      await expect.poll(() => operations.slice()).toEqual(smart
        ? targets.map(id => [action, id])
        : [[action, action === 'delete' ? targets : targets[0]]]);
      await page.unroute(pattern);
      operations.length = 0;
      // Reopen the list with a clean selection, independent of each list's refresh policy.
      if (action !== 'delete') {
        await page.reload();
        await expect(row('Mine')).toBeVisible();
      }
    }
    // end
  });
}
// end
