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
