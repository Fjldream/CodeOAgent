// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createNativePublication } from '../center/native-publication.mjs';
import { createProjectAccess } from '../center/project-access.mjs';
import { createStore, readJson, verifiedRelease } from '../src/project-store.mjs';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'kf-engineering-drafts-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const legacy = join(root, 'private');
  const sdbRoot = join(root, 'sdb');
  return {legacy, sdbRoot, store: createStore(legacy, {sdbRoot})};
}

const actor = {tenant: 'one', userId: '41'};
const bindings = {schema: 2, pressure: null, alarm: null};
const createDraft = (store, id, native) =>
  store.create(actor.tenant, id, id, bindings, 'default', actor.userId, 2, '', native);

test('新原生工程就地保存 Vue 和草稿版本，工程锁、共享与冻结发布分别核对', async t => {
  const {legacy, sdbRoot, store} = setup(t);
  const id = 'native-new';
  const directory = join(sdbRoot, actor.tenant, 'kingaiclient', id);
  const access = createProjectAccess(sdbRoot, store, async () => [
    {userId: 42, userType: '03', userName: 'viewer', tenantId: actor.tenant},
  ]);
  const initial = access.create(actor, {tenant: actor.tenant, projectId: id, name: id,
    ownerId: actor.userId, groupId: 'default', lifecycle: 'native'}, () => createDraft(store, id, true));
  const initialDraft = store.open(actor.tenant, id);
  assert.equal(initialDraft.directory, join(directory, 'development'));
  assert.equal(initialDraft.draftPath, join(directory, 'development', 'drafts', initial.revision));
  const original = readFileSync(join(initialDraft.draftPath, 'src/App.vue'), 'utf8');
  const updated = '<template><p>新版页面</p></template>';
  const saved = access.saveInfo(actor, id, initial.revision, {
    name: '新版名称', description: '开发源目录验收', files: {'src/App.vue': updated},
  }, () => false);
  assert.throws(() => store.save(actor.tenant, id, initial.revision, {}), {status: 409});
  assert.equal(readJson(join(directory, 'development', 'head.json')).revision, saved.revision);
  assert.equal(readFileSync(join(initialDraft.draftPath, 'src/App.vue'), 'utf8'), original);
  const reopened = createStore(legacy, {sdbRoot}).read(actor.tenant, id);
  assert.equal(reopened.files['src/App.vue'], updated);
  assert.deepEqual(reopened.bindings, bindings);
  await access.sharing(actor, reopened, {expected: [], userIds: ['42']});
  assert.equal(readJson(join(directory, 'project.json')).name, '新版名称');
  assert.deepEqual(readJson(join(directory, 'project.json')).shareUserIds, [42]);
  const registered = [];
  const publication = createNativePublication({sdbRoot, solution: {GUID: 'test', solutionName: '测试'},
    register: async (_actor, row) => registered.push(row), sources: async () => ({schema: 1, variables: []})});
  const release = await publication.publish(store, actor, id, saved.revision, async (draftPath, site) => {
    assert.equal(readFileSync(join(draftPath, 'src/App.vue'), 'utf8'), updated);
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), '新版页面');
  }, async () => {});
  assert.equal(registered[0].projectDir, ['sdb', actor.tenant, 'kingaiclient', id, release.releaseId].join('/'));
  assert.equal(verifiedRelease(join(directory, release.releaseId, 'project', 'release')).revision, saved.revision);
  assert.equal(existsSync(join(directory, release.releaseId, 'development')), false);
  assert.equal(existsSync(legacy), false);
  store.remove(actor.tenant, id, 'default', saved.revision);
  assert.deepEqual(store.list(actor.tenant), []);
  assert.equal(store.list(actor.tenant, {includeDeleted: true})[0].deleted, true);
  assert.equal(existsSync(join(directory, release.releaseId, 'project', 'release', 'manifest.json')), true);
});

test('升级前草稿及已登记的原生工程继续就地读写，同租户列表去重并隔离其他租户', t => {
  const {legacy, sdbRoot, store} = setup(t);
  const previousStore = createStore(legacy);
  for (const id of ['legacy-client', 'earlier-native']) {
    const previous = createDraft(previousStore, id, id === 'earlier-native');
    const directory = join(sdbRoot, actor.tenant, 'kingaiclient', id);
    if (id === 'earlier-native') {
      mkdirSync(directory, {recursive: true});
      writeFileSync(join(directory, 'project.json'), JSON.stringify({guid: id, createBy: 41, shareUserIds: []}));
    }
    const saved = store.save(actor.tenant, id, previous.revision, {files: {'src/App.vue': '<template>接手</template>'}});
    assert.equal(store.open(actor.tenant, id).directory, previousStore.open(actor.tenant, id).directory);
    assert.equal(previousStore.read(actor.tenant, id).revision, saved.revision);
    assert.equal(existsSync(join(directory, 'development')), false);
    assert.throws(() => createDraft(store, id, true), {status: 409});
  }
  createDraft(store, 'native-new', true);
  const unused = join(sdbRoot, actor.tenant, 'kingaiclient', 'only-header');
  mkdirSync(unused);
  writeFileSync(join(unused, 'project.json'), '{}');
  assert.deepEqual(store.list(actor.tenant).map(project => project.projectId).sort(),
    ['earlier-native', 'legacy-client', 'native-new']);
  assert.deepEqual(store.list('another-tenant'), []);
  assert.throws(() => store.read('another-tenant', 'native-new'), {status: 404});
  assert.throws(() => store.save(actor.tenant, 'missing', '0'.repeat(32), {}), {status: 404});
  assert.equal(existsSync(join(legacy, 'tenants', actor.tenant, 'projects', 'missing')), false);
});
// end

// modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
test('旧草稿首次登记排除独立包，文件服务确认后才可见，重试复用同一冻结版本', async t => {
  const {sdbRoot, store} = setup(t);
  const {publish} = await import('../src/project-store.mjs');
  const id = 'legacy-energy';
  const draft = createDraft(store, id, false);
  const build = async (_draft, site) => {
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), '能源管理');
  };
  const standalone = await publish(store, actor.tenant, id, draft.revision, build);
  const access = createProjectAccess(sdbRoot, store, async () => []);
  const adopt = (user, revision) => access.adoptForPublication(user, id, revision, standalone);
  assert.throws(() => adopt({...actor, userId:'99'}, draft.revision), {status:409});
  assert.throws(() => adopt(actor, 'outdated'), {status:409});
  adopt(actor, draft.revision);
  const attempts = [];
  const publication = createNativePublication({
    sdbRoot, solution:{GUID:'unit', solutionName:'测试'}, sources:async () => ({variables:[]}),
    register:async (_actor, row) => {
      attempts.push(row.projectVersion);
      if (attempts.length === 1) throw Error('文件服务暂不可用');
    },
  });
  const register = () => publication.publish(store, actor, id, draft.revision, build, () => {});
  await assert.rejects(register(), /暂不可用/);
  assert.deepEqual(publication.list(store, actor.tenant, id), []);
  const release = await register();
  assert.deepEqual(attempts, [release.releaseId, release.releaseId]);
  assert.notEqual(release.releaseId, standalone.releaseId);
  assert.equal(release.revision, draft.revision);
  const frozen = join(sdbRoot, actor.tenant, 'kingaiclient', id, release.releaseId, 'project', 'release');
  assert.equal(readJson(join(frozen, 'project.json')).lifecycle, 'native');
  assert.ok(existsSync(join(frozen, 'authManager.json')));
  assert.ok(existsSync(join(frozen, 'runtime-sources.json')));
  assert.deepEqual(publication.list(store, actor.tenant, id).map(row => row.releaseId), [release.releaseId]);
});
// end

// modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
test('共享服务发布旧工程时让运维可选，同时保留已有独立实例的版本和运行入口', async t => {
  const {sdbRoot, store} = setup(t);
  const {createDevelopment} = await import('../src/services.mjs');
  const {listen} = await import('../src/http.mjs');
  const {publish} = await import('../src/project-store.mjs');
  const id = 'active-legacy-energy';
  const draft = createDraft(store, id, false);
  const build = async (_draft, site) => {
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), '能源管理');
  };
  const previous = await publish(store, actor.tenant, id, draft.revision, build);
  const registered = [];
  const nativePublication = createNativePublication({
    sdbRoot, solution:{GUID:'test', solutionName:'测试'}, sources:async () => ({}),
    register:async (_actor, row) => registered.push(row),
  });
  const service = createDevelopment({
    store, build, authorize:() => actor,
    node:{read:() => ({deployment:{status:'running',releaseId:previous.releaseId}})},
    center:{projectAccess:createProjectAccess(sdbRoot, store, async () => []), nativePublication,
      serveShell:() => false, redeployment:{runningVersions:async () => [],deployedProjects:async () => new Map()}},
  });
  const origin = await listen(service, 0);
  t.after(() => new Promise(resolve => { service.close(resolve); service.closeAllConnections(); }));
  const url = origin + '/api/ai-client/projects/' + id;
  const detail = await (await fetch(url)).json();
  assert.equal(detail.publishToCenter, true);
  assert.deepEqual(detail.releases, []);
  const published = await fetch(url + '/publish', {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:draft.revision})});
  assert.equal(published.status, 201);
  const receipt = await published.json();
  assert.equal(registered[0].projectVersion, receipt.releaseId);
  const status = await (await fetch(url + '/version-status')).json();
  assert.equal(status.release.releaseId, receipt.releaseId);
  assert.equal(status.nodes[0].releaseId, previous.releaseId);
  const rows = await (await fetch(origin + '/api/ai-client/projects')).json();
  assert.equal(rows[0].runtimeInstances[0].status, 'running');
  assert.ok(rows[0].runtimeInstances[0].runtimeUrl);
});
// end
