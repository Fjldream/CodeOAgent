// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createProjectAccess } from '../center/project-access.mjs';
import { listen } from '../src/http.mjs';
import { createModelCatalog } from '../src/model-catalog.mjs';
import { projectMemory } from '../src/project-memory.mjs';
import { createStore, publish, withInstanceLock } from '../src/project-store.mjs';
import { createDevelopment } from '../src/services.mjs';

const cutoff = '1800000000000-' + 'a'.repeat(32);
const requirement = {kind:'requirement', id:'rule-1', text:'保留首页的底部导航'};
const todo = {kind:'todo', id:'todo-1', text:'补齐月报导出', done:false};
const page = {kind:'page', id:'page-1', text:'首页可跳转至能耗月报', sourceId:'home', sourceHash:'ab123456'};
const binding = {kind:'binding', id:'bind-1', text:'总功率绑定到 p1，单位为 kW'};

async function fixture(t, {withModels = false} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'kf-project-memory-'));
  const sdbRoot = join(root, 'sdb');
  const store = createStore(root, {sdbRoot});
  const tenant = 'tenant1', id = 'project1', owner = '101';
  const create = (tenant, id) => store.create(tenant, id, '工程记忆模拟测试',
    {schema:2, pressure:null, alarm:null, variables:[], dataSources:[]}, 'default', owner, 2, '', true);
  const {revision} = create(tenant, id);
  const access = createProjectAccess(sdbRoot, store, async () => [{userId:102, userType:'03', userName:'共享开发者'}]);
  let models;
  if (withModels) {
    const baseURL = 'http://127.0.0.1:1';
    models = createModelCatalog(join(root, 'model-preferences'), {
      KF_AI_ENABLE_CHAT:'true', KF_MODEL_BASE_URL:baseURL, KF_MODEL_ID:'fixture-one',
    });
    models.importAssistant(tenant, {baseURL, modelId:'fixture-two'});
  }
  const server = createDevelopment({
    store, models, node:{read:() => null}, center:{serveShell:() => false, projectAccess:access},
    authorize:req => ({tenant:req.headers['x-tenant'], userId:req.headers['x-actor']}),
  });
  t.after(async () => {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    rmSync(root, {recursive:true, force:true});
  });
  const origin = await listen(server, 0);
  async function request(body, {actor = owner, tenantId = tenant, project = id, path = '/memory', status = 200,
    method = body ? 'PUT' : 'GET'} = {}) {
    const endpoint = path.startsWith('/model-catalog') ? path : '/projects/' + project + path;
    const response = await fetch(origin + '/api/ai-client' + endpoint, {
      method, body:body && JSON.stringify(body),
      headers:{'content-type':'application/json', 'x-actor':actor, 'x-tenant':tenantId},
    });
    const data = await response.json();
    if (status === null) return {status:response.status, data};
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  }
  return {store, tenant, id, owner, revision, request, create, access};
}

test('记忆按租户、工程及开发者隔离，撤销编辑权、删除工程后拒绝读写', async t => {
  const {request, create, store, tenant, id, owner, revision, access} = await fixture(t);
  create('tenant2', id);
  create(tenant, 'project2');
  const base = await request();
  assert.deepEqual(base, {revision, version:'0', items:[]});
  const saved = await request({...base, userId:'102', tenant:'tenant2', items:[requirement, todo, {...page, revision}, binding]});
  assert.deepEqual(saved.items, [requirement, todo, {...page, revision}, binding]);
  assert.deepEqual(await request(), saved);
  await request(undefined, {actor:'102', status:404});
  await request({expected:[], userIds:['102']}, {path:'/sharing'});
  for (const options of [{actor:'102'}, {tenantId:'tenant2'}, {project:'project2'}]) {
    const empty = await request(undefined, options);
    assert.deepEqual(empty.items, []);
    await request({...empty, items:[todo]}, options);
    assert.deepEqual(await request(), saved);
  }
  await request({expected:['102'], userIds:[]}, {path:'/sharing'});
  await request(undefined, {actor:'102', status:404});
  await request(saved, {actor:'102', status:404});
  let checks = 0;
  access.canEdit = () => ++checks === 1;
  await request({...saved, items:[]}, {status:404});
  assert.equal(checks, 2);
  access.canEdit = () => true;
  assert.deepEqual(projectMemory(store.open(tenant, id), owner).read(), saved);
  store.remove(tenant, id, 'default', revision);
  await request(undefined, {status:404});
  await request(saved, {status:404});
});

test('记忆与进行中的会话并行保存，切换模型、另起话题与清空记忆不会互相改写', async t => {
  const {request, id} = await fixture(t, {withModels:true});
  const {models} = await request(undefined, {path:'/model-catalog'});
  assert.deepEqual(models.map(item => item.modelId), ['fixture-one', 'fixture-two']);
  const modelPath = '/model-catalog/preference?scope=' + id;
  const choose = model => request({selection:{id:model.id, version:model.version}}, {path:modelPath, method:'POST'});
  const conversation = record => request(record, {path:'/conversation'});
  const first = await choose(models[0]);
  const round = {id:cutoff, kind:'round', topicId:'initial', question:'保留底部导航',
    answer:{role:'assistant', status:'active', text:'正在修改', created:new Date().toISOString(), steps:[]}};
  const empty = await request();
  const [saved] = await Promise.all([request({...empty, items:[requirement, todo]}), conversation(round)]);
  assert.deepEqual((await conversation()).records, [round]);
  assert.deepEqual(await request(undefined, {path:modelPath}), first);
  round.answer = {...round.answer, status:'completed', completedAt:Date.now(), text:'已保留底部导航'};
  await conversation(round);
  const topicId = '1800000000001-' + 'b'.repeat(32);
  const topic = {kind:'topic', id:topicId, topicId};
  const [second] = await Promise.all([choose(models[1]), conversation(topic)]);
  assert.notDeepEqual(second, first);
  assert.deepEqual(await request(), saved);
  await request({...saved, items:[], cutoff});
  assert.deepEqual((await conversation()).records, [round, topic]);
  assert.deepEqual(await request(undefined, {path:modelPath}), second);
  assert.deepEqual((await request()).items, []);
});

test('跨窗口提交整表只有一次成功，草稿保存与记忆写入分别校验版本', async t => {
  const {request, store, tenant, id, revision, owner} = await fixture(t);
  const before = await request();
  const results = await Promise.all([[requirement], [page, todo]].map(items =>
    request({...before, items}, {status:null})));
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const saved = results.find(response => response.status === 200).data;
  assert.notEqual(saved.version, before.version);
  assert.deepEqual(await request(), saved);
  const state = store.open(tenant, id);
  withInstanceLock(state.directory, () => {
    assert.throws(() => projectMemory(state, owner).replace(saved, () => state), {status:409});
  });
  const next = store.save(tenant, id, revision, {name:'工程另存测试'});
  await request({...saved, items:[]}, {status:409});
  const latest = await request();
  assert.deepEqual(latest, {...saved, revision:next.revision});
  const updated = await request({...latest, items:[{...todo, done:true}]});
  assert.equal(updated.items[0].done, true);
  assert.equal(store.open(tenant, id).revision, next.revision);
});

test('记忆不改变草稿、不进入源码或发布包，隐藏和删除后只保留必要指纹及历史截点', async t => {
  const {request, store, tenant, id, revision} = await fixture(t);
  const original = store.read(tenant, id);
  const saved = await request({...await request(), items:[page, requirement]});
  assert.deepEqual(store.read(tenant, id), original);
  for (const path of ['', '?view=source']) {
    const project = await request(undefined, {path});
    assert.equal(project.capabilities.projectMemory, true);
    assert.equal(JSON.stringify(project).includes(requirement.text), false);
  }
  const release = await publish(store, tenant, id, revision, async (directory, site) => {
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), '<main>模拟页面</main>');
  });
  assert.doesNotMatch(JSON.stringify(release.files), /memory|conversations/);
  const hidden = await request({...saved, cutoff, items:[{...page, text:'', original:page.text}]});
  assert.deepEqual(hidden.items, [{...page, text:''}]);
  assert.deepEqual(await request(), hidden);
  const folder = join(store.open(tenant, id).directory, 'conversations');
  const account = join(folder, readdirSync(folder)[0]);
  assert.deepEqual(readdirSync(account), ['memory.json']);
  const disk = readFileSync(join(account, 'memory.json'), 'utf8');
  for (const removed of [page.text, requirement.text]) assert.equal(disk.includes(removed), false);
  const empty = await request({revision, version:hidden.version, items:[]});
  assert.equal(empty.cutoff, cutoff);
  assert.deepEqual((await request()).items, []);
  assert.equal(store.read(tenant, id).revision, revision);
});

test('已损坏的记忆文件不被空表覆盖，工程与对话读写仍然可用', async t => {
  const {request, store, tenant, id, revision} = await fixture(t);
  const saved = await request({...await request(), items:[requirement]});
  const folder = join(store.open(tenant, id).directory, 'conversations');
  const file = join(folder, readdirSync(folder)[0], 'memory.json');
  const damaged = '{"version":';
  writeFileSync(file, damaged);
  await request(undefined, {status:503});
  await request({...saved, items:[]}, {status:503});
  assert.equal(readFileSync(file, 'utf8'), damaged);
  assert.equal((await request(undefined, {path:'?view=source'})).revision, revision);
  const topic = {kind:'topic', id:cutoff, topicId:cutoff};
  await request(topic, {path:'/conversation'});
  assert.deepEqual((await request(undefined, {path:'/conversation'})).records, [topic]);
});

test('仅接收有限结构的记录，拒绝明文凭据与超限内容，非法请求不破坏现有记录', async t => {
  const {request} = await fixture(t);
  const items = Array.from({length:120}, (_, index) => ({...todo, id:'task-' + index, text:'项'.repeat(500)}));
  const saved = await request({...await request(), items, arbitrary:'剔除未知字段'});
  assert.deepEqual(saved.items, items);
  assert.equal(saved.arbitrary, undefined);
  for (const bad of [
    [requirement, requirement], [...items, requirement], [null], [{...page, sourceId:'../'}],
    [{...page, sourceHash:undefined}], [{...todo, done:1}], [{...todo, id:'../'}],
    [{...todo, kind:'unknown'}], [{...todo, revision:'custom'}], [{...todo, updatedAt:'x'}],
    ...['', ' ', '项'.repeat(501), '密码：test', 'API_KEY = sample', '令牌为 abc',
      'Bearer fake-token', '{"refreshToken":"test"}', 'sk-testid1234567890', 'https://user:demo@example.com/']
      .map(text => [{...requirement, text}]),
  ]) await request({...saved, items:bad}, {status:400});
  await request({...saved, cutoff:'invalid'}, {status:400});
  assert.deepEqual(await request(), saved);
});
// end
