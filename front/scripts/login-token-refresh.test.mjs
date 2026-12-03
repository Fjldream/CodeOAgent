// modified by jinlong.feng at 2026-11-10 运维登录列表初始化修复
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createPinia, defineStore, setActivePinia, storeToRefs } from 'pinia';
import { ref, computed } from 'vue';
import { getVisibleApps } from '../src/utils/projectPermissionUtils.js';

function session(refreshTokenServer) {
  setActivePinia(createPinia());
  const userModule = { exports: {} };
  const source = readFileSync(new URL('../src/stores/userStore.js', import.meta.url), 'utf8')
    .replace(/^import .*;\s*$/gm, '').replace('export const useUserStore', 'const useUserStore');
  vm.runInNewContext(source + '\nmodule.exports = useUserStore;', {
    module: userModule, defineStore, ref, computed, sessionStorage: {},
    axiosRequest: { get: async url => url.endsWith('/permissions')
      ? { code: 0, data: { userType: '03', canOperateAllProjects: false } }
      : { code: 0, data: { projectResource: [{ projectList: [{ canOperate: true }] }] } } },
  });
  const user = userModule.exports();
  const mounted = [], timers = [], storage = new Map();
  let now = 1000000;
  const refreshModule = { exports: {} };
  const refreshSource = readFileSync(new URL('../src/composables/useRefreshToken.js', import.meta.url), 'utf8')
    .replace(/^import .*;\s*$/gm, '').replace('export const useRefreshToken', 'const useRefreshToken');
  vm.runInNewContext(refreshSource + '\nmodule.exports = useRefreshToken;', {
    module: refreshModule, useUserStore: () => user, refreshTokenServer, ref, storeToRefs,
    Date: { now: () => now }, localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    AbortController, onMounted: action => mounted.push(action), onUnmounted() {},
    setTimeout: action => { timers.push(action); return timers.length; }, clearTimeout() {},
  });
  refreshModule.exports();
  return { user, mount: () => mounted[0](), timers, advance: milliseconds => { now += milliseconds; } };
}
async function login(user, token = 'initial') {
  user.setLoginInfo({ access_token: token, refresh_token: 'refresh-' + token, userId: 7 });
  await user.setRoles();
}

test('first home mount renews tokens without hiding permitted apps or clearing initialized routes', async () => {
  const { user, mount } = session(async () => ({ code: 0, data: { access_token: 'renewed', refresh_token: 'next' } }));
  await login(user);
  const permissions = user.permissions;
  await mount();
  assert.equal(user.accessToken, 'renewed');
  assert.equal(user.permissions, permissions);
  assert.equal(user.isRouteAdded, true);
  assert.equal(user.canAddProject, true);
  assert.deepEqual(getVisibleApps([{ appId: 'allowed', canOperate: true }, { appId: 'denied', canOperate: false }], user.permissions?.userType).map(app => app.appId), ['allowed']);
});

test('failed token renewal retains the current login, permissions and future refresh timer', async () => {
  const { user, mount, timers } = session(async () => ({ code: 503 }));
  await login(user);
  const permissions = user.permissions;
  await mount();
  assert.equal(user.accessToken, 'initial');
  assert.equal(user.permissions, permissions);
  assert.equal(user.isRouteAdded, true);
  assert.equal(timers.length, 1);
});

test('late renewal cannot replace a different account that signed in while the request was pending', async () => {
  let finish;
  const { user, mount } = session(() => new Promise(resolve => { finish = resolve; }));
  await login(user);
  const pending = mount();
  await login(user, 'different-account');
  const permissions = user.permissions;
  finish({ code: 0, data: { access_token: 'old-account-renewed', refresh_token: 'old-refresh' } });
  await pending;
  assert.equal(user.accessToken, 'different-account');
  assert.equal(user.permissions, permissions);
});

test('late renewal after logout does not restore the previous session', async () => {
  let finish;
  const { user, mount } = session(() => new Promise(resolve => { finish = resolve; }));
  await login(user);
  const pending = mount();
  user.reset();
  finish({ code: 0, data: { access_token: 'old-account-renewed' } });
  await pending;
  assert.equal(user.accessToken, '');
  assert.equal(user.permissions, null);
});

test('scheduled token renewal preserves initialized permissions as well as first mount renewal', async () => {
  let sequence = 0;
  const { user, mount, timers, advance } = session(async () => ({ code: 0, data: { access_token: 'renewed-' + ++sequence } }));
  await login(user);
  const permissions = user.permissions;
  await mount();
  advance(30 * 60 * 1000);
  await timers.shift()();
  assert.equal(user.accessToken, 'renewed-2');
  assert.equal(user.permissions, permissions);
  assert.equal(user.isRouteAdded, true);
});
// end
// modified by jinlong.feng at 2026-11-10 运维登录列表初始化修复
test('renewal updates token fields while retaining the authenticated account identity', async () => {
  const { user, mount } = session(async () => ({ code: 0, data: {
    access_token: 'renewed', refresh_token: 'next', expires_in: 3600,
    userId: 999, userType: '02', userName: 'different-account',
  } }));
  await login(user);
  await mount();
  assert.equal(user.loginInfo.userId, 7);
  assert.equal(user.loginInfo.userName, undefined);
  assert.equal(user.loginInfo.userType, undefined);
  assert.equal(user.loginInfo.expires_in, 3600);
  assert.equal(user.permissions.userType, '03');
});
// end
