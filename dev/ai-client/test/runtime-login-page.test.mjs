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

test('独立运行页用键盘登录，拒绝后可重试，375 像素可操作并可退出', {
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
    project: {name: '冷站巡检'}, html: '<h1>冷站巡检已发布 V1</h1>',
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
  const host = createInstanceHost(instance, identity, {snapshot: async () => ({variables: {}})});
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
  const deniedLogin = page.waitForResponse(response => response.url() === origin + '/login');
  await password.press('Enter');
  assert.equal((await deniedLogin).status(), 403);
  await expect(page.getByText(denied, {exact: true})).toBeVisible();
  await expect(form).toBeVisible();
  await expect(frame).toBeHidden();
  await expect(password).toHaveValue('');
  await expect(password).toBeFocused();

  await page.setViewportSize({width: 375, height: 667});
  for (const control of [account, password, submit]) {
    await expect(control).toBeInViewport();
    const bounds = await control.boundingBox();
    assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 376);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await account.fill('viewer');
  await password.fill('input-for-fixture');
  const allowedLogin = page.waitForResponse(response => response.url() === origin + '/login');
  await submit.click();
  assert.equal((await allowedLogin).status(), 200);
  await expect(page.frameLocator('iframe').getByRole('heading', {name: '冷站巡检已发布 V1'})).toBeVisible();
  await expect(form).toBeHidden();
  await page.locator('#exit').click();
  await expect(form).toBeVisible();
  await expect(frame).toBeHidden();
  await expect(password).toHaveValue('');
  await expect(account).toBeFocused();
  assert.equal(loggedIn, false);
  assert.deepEqual(attempts, ['developer', 'viewer']);
  assert.deepEqual(errors, []);
});
// end
