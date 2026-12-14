// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {createInstanceHost} from '../runtime/host.mjs';
import {listen} from '../src/http.mjs';
import {ClientError} from '../src/project-store.mjs';

// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
test('通用运行登录页支持桌面与手机、提交中禁用、键盘重试和会话恢复', {
// end
  skip: !process.env.KF_AI_CHROME,
  timeout: 40000,
}, async t => {
  const {chromium, expect} = createRequire(new URL('../../../agent-app/package.json', import.meta.url))('@playwright/test');
  const directory = await mkdtemp(join(tmpdir(), 'kf-runtime-login-'));
  const denied = '当前账号未获此工程的运行查看授权。';
  const sessionToken = 'test-session';
  let loggedIn = false;
  const attempts = [];
  const instance = {
    appId: 'test-app', projectId: 'test-project', releaseId: '1'.repeat(32),
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
    project: {name: '冷站巡检'},
    html: `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:12px;font:14px/1.5 system-ui,sans-serif;color:#192743}</style><div id="app"><h1>冷站巡检已发布 V1</h1><section aria-label="报警详情" style="padding:12px"><p></p></section></div>
      <script>window.addEventListener('message',e=>{if(e.source===parent && e.data.channel==='kf-live-snapshot')document.querySelector('section p').textContent=e.data.snapshot.alarmError;});</script>`,
// end
  };
  // The browser exercises the real shell and HTTP host. These fixtures replace native KF identity and encryption.
  await writeFile(join(directory, 'cryptico.js'), "window.cryptico={encrypt:()=>({status:'success',cipher:'test-cipher'})}");
  const identity = {
    browserCrypto: directory,
    publicKey: async () => ({publicKey: 'test-key'}),
    login: async (_req, payload) => {
      assert.equal(payload.password, 'test-cipher');
      attempts.push(payload.username);
      if (payload.username !== 'viewer') throw new ClientError(403, denied);
      loggedIn = true;
      return {token: sessionToken};
    },
    authorize: async req => {
      assert(loggedIn && req.headers.authorization === 'Bearer ' + sessionToken);
      return {token: sessionToken};
    },
    logout: async req => {
      assert.equal(req.headers.authorization, 'Bearer ' + sessionToken);
      loggedIn = false;
      return {ok: true};
    },
  };
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
  const alarmMessage = '工程尚未添加支持实时报警的来源。';
  const host = createInstanceHost(instance, identity, {snapshot: async () => ({variables:{}, alarmError:alarmMessage})});
// end
  const origin = await listen(host, 0);
  t.after(async () => {
    await new Promise(resolve => { host.close(resolve); host.closeAllConnections(); });
    await rm(directory, {recursive: true, force: true});
  });
  const browser = await chromium.launch({headless: true, executablePath: process.env.KF_AI_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  const form = page.locator('form');
  const account = form.locator('[name=username]');
  const password = form.locator('[name=password]');
  const submit = form.getByRole('button', {name: '登录', exact: true});
  await expect(form).toHaveCount(1);
  await expect(submit).toBeVisible();
  // modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  const loginView = page.locator('#login-view');
  await expect(loginView.getByRole('heading', {name: '登录', exact: true})).toBeVisible();
  await expect(loginView).toContainText('KingFusion');
  await expect(loginView).not.toContainText(/冷站巡检|test-project|test-app|智能客户端|记住我|忘记密码|注册|邮箱|手机号|Google|微信|SSO/);
  await expect(account).toHaveAccessibleName(/账号/);
  await expect(account).toHaveAttribute('autocomplete', 'username');
  await expect(password).toHaveAccessibleName(/密码/);
  await expect(password).toHaveAttribute('autocomplete', 'current-password');
  const desktopBrand = await loginView.locator('.brand').boundingBox();
  const desktopButton = await submit.boundingBox();
  assert(desktopBrand.width > 600 && desktopBrand.width < 695);
  assert(desktopButton.x >= desktopBrand.x + desktopBrand.width);
  assert(desktopButton.width >= 380 && desktopButton.width <= 400);
  // end
  await expect(password).toHaveAttribute('type', 'password');
  const reveal = form.getByRole('button', {name: '显示密码'});
  await reveal.click();
  await expect(password).toHaveAttribute('type', 'text');
  await form.getByRole('button', {name: '隐藏密码'}).click();
  await expect(password).toHaveAttribute('type', 'password');
  assert.equal(attempts.length, 0);
  const frame = page.locator('iframe');
  await expect(frame).toBeHidden();
  await expect(page.locator('#exit')).toBeHidden();
  await account.fill('developer');
  await page.keyboard.press('Tab');
  await expect(password).toBeFocused();
  await password.fill('input-for-fixture');
  // modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  const holdLogin = awaitRoute(origin + '/login');
  await holdLogin.ready;
  // end
  const deniedLogin = page.waitForResponse(response => response.url() === origin + '/login');
  await password.press('Enter');
  // modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  await holdLogin.request;
  try {
    const waiting = form.getByRole('button', {name: '正在登录…'});
    await expect(form).toHaveAttribute('aria-busy', 'true');
    for (const control of [account, password, reveal, waiting]) await expect(control).toBeDisabled();
    assert.equal((await waiting.boundingBox()).width, desktopButton.width);
  } finally {
    holdLogin.resume();
  }
  // end
  assert.equal((await deniedLogin).status(), 403);
  await expect(page.getByText(denied, {exact: true})).toBeVisible();
  await expect(form).toBeVisible();
  await expect(frame).toBeHidden();
  await expect(password).toHaveValue('');
  await expect(password).toBeFocused();
  // modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  await expect(account).toHaveValue('developer');
  await expect(submit).toBeEnabled();

  for (const viewport of [{width:390,height:844}, {width:375,height:667}]) {
    await page.setViewportSize(viewport);
    const brand = await loginView.locator('.brand').boundingBox();
    assert(brand && brand.width >= viewport.width - 1 && brand.height < 180);
    for (const control of [account, password, reveal, submit]) {
      await expect(control).toBeInViewport({ratio:1});
      const bounds = await control.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1);
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  // end
  await account.fill('viewer');
  await password.fill('input-for-fixture');
  const allowedLogin = page.waitForResponse(response => response.url() === origin + '/login');
  await submit.click();
  assert.equal((await allowedLogin).status(), 200);
  await expect(page.frameLocator('iframe').getByRole('heading', {name: '冷站巡检已发布 V1'})).toBeVisible();
  await expect(form).toBeHidden();
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
  await expect(page.getByText(alarmMessage, {exact:true})).toHaveCount(0);
  const content = page.frameLocator('iframe');
  await expect(content.getByRole('region',{name:'报警详情'})).toHaveText(alarmMessage);
  await expect(content.locator('body')).toHaveCSS('padding','0px');
  await expect(content.locator('section')).toHaveCSS('padding','12px');
  assert.deepEqual(await frame.boundingBox(), {x:0, y:0, width:375, height:667});
  await expect(page.locator('#exit')).toBeHidden();
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
  // modified by jinlong.feng at 2026-12-11 运行会话恢复首屏
  const shell = origin + '/runtime.js';
  const installed = origin + '/installed';
  const holdShell = awaitRoute(shell);
  const holdInstalled = awaitRoute(installed);
  function awaitRoute(url) {
    let resume, reached;
    const blocked = new Promise(resolve=>{resume=resolve;});
    const request = new Promise(resolve=>{reached=resolve;});
    const ready = page.route(url, async route=>{reached();await blocked;await route.continue();},{times:1});
    return {ready,request,resume};
  }
  await Promise.all([holdShell.ready,holdInstalled.ready]);
  const navigation = page.reload();
  await holdShell.request;
  await expect(page.locator('.session-loading')).toBeVisible();
  await expect(form).toBeHidden();
  holdShell.resume();
  await holdInstalled.request;
  await expect(page.locator('.session-loading')).toBeVisible();
  await expect(form).toBeHidden();
  holdInstalled.resume();
  await navigation;
  // end
  await expect(content.getByRole('heading',{name:'冷站巡检已发布 V1'})).toBeVisible();
  await expect(form).toBeHidden();
  assert.deepEqual(attempts,['developer','viewer']);
// end
  const toggle = page.getByLabel('运行菜单', {exact:true});
  await toggle.focus();
  await toggle.press('Enter');
  await expect(page.locator('#exit')).toBeVisible();
  await toggle.press('Escape');
  await expect(page.locator('#exit')).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.getByRole('button',{name:'退出',exact:true}).click();
// end
  await expect(form).toBeVisible();
  await expect(frame).toBeHidden();
  await expect(password).toHaveValue('');
  await expect(account).toBeFocused();
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
  await page.reload();
  await expect(form).toBeVisible();
  await expect(frame).toBeHidden();
// end
  assert.equal(loggedIn, false);
  assert.deepEqual(attempts, ['developer', 'viewer']);
  assert.deepEqual(errors, []);
});
// end
