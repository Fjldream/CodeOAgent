// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createProjectAccess } from '../center/project-access.mjs';
import { createNativePublication } from '../center/native-publication.mjs';
import { createDevelopment } from '../src/services.mjs';
import { ClientError, createStore } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { listen } from '../src/http.mjs';

test('原生工程组、双账号共享/撤权与原生工程权限文件保持一致', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'kf-ai-engineering-'));
  const store = createStore(join(root, 'projects'));
  const users = {
    admin: { userId: '1', userType: '02', tenant: 'one', admin: true },
    owner: { userId: '2', userType: '03', tenant: 'one', roleIds: ['6'] },
    shared: { userId: '3', userType: '03', tenant: 'one', roleIds: ['6'] },
    outsider: { userId: '4', userType: '03', tenant: 'one', roleIds: ['7'] },
    external: { userId: '5', userType: '03', tenant: 'two', roleIds: ['6'] },
  };
  const directory = async () =>
    Object.entries(users).map(([userName, row]) => ({ ...row, userName, tenantId: row.tenant }));
  const access = createProjectAccess(join(root, 'sdb'), store, directory);
  const registered = [];
  const publisher = createNativePublication({
    sdbRoot: join(root, 'sdb'),
    solution: { GUID: 'unit', solutionName: '测试' },
    sources: async () => ({ variables: [] }),
    register: async (_actor, record) => registered.push(record),
    groupName: access.groupName,
  });
  const service = createDevelopment({
    store,
    node: createNode(join(root, 'apps')),
    build: async (_draft, site) => {
      await mkdir(site);
      await writeFile(join(site, 'index.html'), '测试页面');
    },
    authorize: (req) => {
      const actor = users[req.headers.authorization];
      if (!actor) throw new ClientError(401, '需要登录');
      return actor;
    },
    center: { projectAccess: access, nativePublication: publisher, serveShell: () => false, bindingCatalog: {} },
  });
  const origin = await listen(service, 0);
  t.after(async () => {
    await new Promise((resolve) => {
      service.close(resolve);
      service.closeAllConnections();
    });
    await rm(root, { recursive: true, force: true });
  });
  const request = (actor, path, method = 'GET', data) =>
    fetch(origin + '/api/ai-client/' + path, {
      method,
      headers: { authorization: actor, 'content-type': 'application/json' },
      body: data && JSON.stringify(data),
    });
  const groupApi = async (actor, path, method, data) =>
    (await request(actor, 'native/' + path, method, data)).json();
  assert.equal((await groupApi('owner', 'group', 'POST', { name: '检修组' })).errorCode, 403);
  const { data: group } = await groupApi('admin', 'group', 'POST', { name: '检修组' });
  assert.ok(group.guid);
  assert.deepEqual(
    (await groupApi('owner', 'group')).data.map((row) => row.guid),
    ['default'],
  );
  assert.equal((await groupApi('admin', 'groupRoles', 'POST', { guid: group.guid, roleIds: [6] })).errorCode, 0);
  assert.equal((await groupApi('admin', 'group', 'PUT', { guid: group.guid, name: '仪表组' })).errorCode, 0);
  assert.ok((await groupApi('shared', 'group')).data.some((row) => row.name === '仪表组'));
  assert.equal(
    (await request('outsider', 'projects', 'POST', { name: '不可建', groupId: group.guid, template: 'blank' }))
      .status,
    403,
  );
  const project = await (
    await request('owner', 'projects', 'POST', { name: '仪表面板', groupId: group.guid, template: 'blank' })
  ).json();
  assert.ok(project.projectId);
  const path = 'projects/' + project.projectId;
  const file = join(root, 'sdb', 'one', 'kingaiclient', project.projectId, 'project.json');
  const header = async () => JSON.parse(await readFile(file, 'utf8'));
  assert.equal((await header()).guid, project.projectId);
  assert.equal((await header()).createBy, 2);
  assert.equal((await header()).projectGroupId, group.guid);
  assert.equal((await groupApi('admin', 'group', 'DELETE', { guid: group.guid })).errorCode, 409);
  assert.equal((await request('shared', path)).status, 404);
  const list = await (await request('owner', path + '/sharing')).json();
  assert.deepEqual(
    list.users.map((user) => user.userId),
    [1, 3],
  );
  const share = (expected, userIds) => request('owner', path + '/sharing', 'PUT', { expected, userIds });
  assert.equal((await share([], [4])).status, 403);
  assert.equal((await share([], [5])).status, 403);
  assert.equal((await share([], [3])).status, 200);
  assert.deepEqual((await header()).shareUserIds, [3]);
  assert.equal((await share([], [])).status, 409);
  assert.equal((await (await request('shared', 'projects')).json())[0].canManage, false);
  const draft = await (await request('shared', path)).json();
  assert.equal((await request('shared', path, 'PUT', { name: '仪表草稿', revision: draft.revision })).status, 200);
  assert.equal((await header()).name, '仪表草稿');
  const editInfo = (actor, revision, name, description) =>
    request(actor, path + '/information', 'PUT', { revision, name, description });
  const current = (await (await request('owner', path)).json()).revision;
  assert.equal((await editInfo('shared', draft.revision, '旧标题', '旧版本编辑')).status, 409);
  assert.equal((await editInfo('admin', current, '跳过共享', '管理员直接编辑')).status, 403);
  assert.equal(
    (
      await request('shared', path, 'PUT', {
        revision: current,
        name: '失败操作',
        files: { '../invalid': 'input' },
      })
    ).status,
    400,
  );
  assert.equal((await header()).name, '仪表草稿');
  const saved = await (await editInfo('shared', current, '仪表运行', '首版说明')).json();
  assert.ok(saved.revision);
  assert.equal((await header()).name, '仪表运行');
  assert.equal((await header()).description, '首版说明');
  assert.deepEqual((await header()).shareUserIds, [3]);
  assert.equal(
    (await request('owner', 'projects', 'POST', { name: '仪表运行', groupId: group.guid, template: 'blank' }))
      .status,
    409,
  );
  assert.equal((await request('owner', path + '/publish', 'POST', { revision: saved.revision })).status, 201);
  assert.equal(registered[0].projectName, '仪表运行');
  assert.equal(registered[0].projectGroupName, '仪表组');
  assert.equal(registered[0].projectDescription, '首版说明');
  assert.equal((await editInfo('shared', saved.revision, '已发后改名', '描述')).status, 409);
  assert.equal(
    (await request('shared', path, 'PUT', { name: '从其他入口改名', revision: saved.revision })).status,
    409,
  );
  assert.equal((await groupApi('admin', 'group', 'PUT', { guid: group.guid, name: '运维组' })).errorCode, 0);
  const updated = await (await editInfo('owner', saved.revision, '仪表运行', '第二版说明')).json();
  assert.equal((await request('owner', path + '/publish', 'POST', { revision: updated.revision })).status, 201);
  assert.equal(registered[1].projectGroupName, '运维组');
  assert.equal(registered[1].projectDescription, '第二版说明');
  assert.equal((await request('shared', path + '/sharing')).status, 403);
  assert.equal(
    (await request('shared', path, 'DELETE', { groupId: group.guid, confirm: true, revision: draft.revision }))
      .status,
    403,
  );
  assert.equal((await request('shared', path + '/deploy', 'POST', {})).status, 404);
  assert.equal((await request('external', path)).status, 404);
  assert.equal((await share([3], [])).status, 200);
  assert.deepEqual((await header()).shareUserIds, []);
  assert.deepEqual(await (await request('shared', 'projects')).json(), []);
  assert.equal(
    (await request('shared', path, 'PUT', { name: '撤权后保存', revision: draft.revision })).status,
    404,
  );
  assert.equal((await groupApi('admin', 'groupRoles', 'DELETE', { guid: group.guid, roleIds: [6] })).errorCode, 0);
  assert.deepEqual(
    (await groupApi('shared', 'group')).data.map((row) => row.guid),
    ['default'],
  );
});
// end
