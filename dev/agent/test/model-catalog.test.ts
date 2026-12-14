// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createModelCatalog } from '../../ai-client/src/model-catalog.mjs';
import { createDevelopment } from '../../ai-client/src/services.mjs';
import { createStore } from '../../ai-client/src/project-store.mjs';
import { createNode } from '../../ai-client/src/node-app.mjs';
import { listen } from '../../ai-client/src/http.mjs';
import { Center } from '../src/center.ts';
import { bindModel } from '../src/model-connection.ts';
import { editSmartClient } from '../src/smart-client-edit.ts';
import { planningJson } from '../src/task-memory.ts';

// modified by jinlong.feng at 2026-12-04 局域网 Ollama 接入
test('局域网 Ollama 地址补全、网段边界与已配置的网关路径', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'kf-model-address-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const models = createModelCatalog(root);
  const draft = {
    id: 'ollama', name: 'Ollama', enabled: false,
    models: [{ id: 'qwen', name: 'Qwen', modelId: 'qwen2.5:3b', efforts: [] }],
  };
  function save(baseURL: string) {
    return models.save('site', {
      revision: models.admin('site').revision, defaultId: '', connections: [{ ...draft, baseURL }],
    }).connections[0].baseURL;
  }
  for (const host of ['10.0.0.1', '172.16.0.1', '172.31.255.254', '192.168.1.20', '[fd00::1]', '[fc00::1]']) {
    assert.equal(save(host + ':11434'), 'http://' + host + ':11434/v1');
  }
  assert.equal(save('http://192.168.1.20:11434/'), 'http://192.168.1.20:11434/v1');
  assert.equal(save('192.168.1.20:11434/proxy/v1/'), 'http://192.168.1.20:11434/proxy/v1');
  assert.equal(save('https://api.deepseek.com/'), 'https://api.deepseek.com');
  assert.equal(save('http://127.0.0.1:8080/'), 'http://127.0.0.1:8080');
  for (const host of ['172.15.255.255', '172.32.0.1', '169.254.169.254', '8.8.8.8', '[fe80::1]',
    '192.168.1.20.example.com', 'user@192.168.1.20']) {
    assert.throws(() => save('http://' + host + ':11434'), /HTTP/);
  }
  assert.throws(() => save('8.8.8.8:11434'), /HTTP/);
  assert.throws(() => save('http://192.168.1.20/v1?token=x'), /查询参数/);
  assert.throws(() => save('http://192.168.1.20/v1#x'), /片段/);
});
// end

test('租户模型目录、两条供模路径、模型切换与两端会话隔离', { timeout: 120000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'kf-model-catalog-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const priorHome = process.env.KF_AGENT_DATA_DIR;
  process.env.KF_AGENT_DATA_DIR = root;
  t.after(() => {
    if (priorHome) process.env.KF_AGENT_DATA_DIR = priorHome;
    else delete process.env.KF_AGENT_DATA_DIR;
  });
  const received: any[] = [];
  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const input = JSON.parse(Buffer.concat(chunks).toString());
    received.push({ path: req.url, auth: req.headers.authorization, input });
    const probe = input.tools?.some((tool: any) => tool.function?.name === 'check_connection');
    const stream = (delta: any, finish_reason: any = null) =>
      'data: ' +
      JSON.stringify({
        id: 'mock',
        object: 'chat.completion.chunk',
        model: input.model,
        choices: [{ index: 0, delta, finish_reason }],
      }) +
      '\n\n';
    if (input.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(
        stream(
          probe
            ? {
                role: 'assistant',
                tool_calls: [
                  {
                    index: 0,
                    id: 'call',
                    type: 'function',
                    function: { name: 'check_connection', arguments: '{"result":"OK"}' },
                  },
                ],
              }
            : { role: 'assistant', content: '模型 ' + input.model + ' 已回答。' },
        ),
      );
      res.end(stream({}, probe ? 'tool_calls' : 'stop') + 'data: [DONE]\n\n');
      return;
    }
    const content = Array.isArray(input.messages.at(-1)?.content)
      ? 'red'
      : input.messages[0].role === 'system'
        ? JSON.stringify({ actual: input.model })
        : 'OK';
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }));
  });
  const endpoint = await listen(provider, 0);
  t.after(() => {
    provider.closeAllConnections();
    provider.close();
  });
  const catalog = createModelCatalog(join(root, 'catalog'), {
    KF_AI_ENABLE_CHAT: 'true',
    KF_MODEL_BASE_URL: endpoint + '/legacy',
    KF_MODEL_ID: 'first',
    KF_MODEL_API_KEY: 'private-first',
    KF_MODEL_TENANT: 'one',
  });
  const store = createStore(join(root, 'projects'));
  const projectId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  store.create('one', projectId, '试验工程', { schema: 2, pressure: null, alarm: null }, 'default', '2', 2);
  const dev = createDevelopment({
    models: catalog,
    store,
    node: createNode(join(root, 'node')),
    authorize: (req) => ({
      userType: req.headers.authorization === 'Bearer admin' ? '02' : '03',
      tenant: req.headers.authorization === 'Bearer other' ? 'two' : 'one',
      userId: '2',
    }),
    center: { serveShell: () => false },
  });
  const site = await listen(dev, 0);
  t.after(() => {
    dev.closeAllConnections();
    dev.close();
  });
  async function request(path: string, payload?: unknown, token = 'admin') {
    const r = await fetch(site + '/api/ai-client/' + path, {
      method: payload ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: payload && JSON.stringify(payload),
    });
    return { status: r.status, data: await r.json() };
  }
  const path = 'model-catalog';
  const initial = (await request(path + '/admin')).data;
  assert.equal(initial.defaultId, 'existing-center:default');
  assert.equal(initial.connections[0].hasKey, true);
  assert.ok(!JSON.stringify(initial).includes('private-first'));
  assert.equal((await request(path + '/admin', undefined, 'ordinary')).status, 403);
  assert.deepEqual((await request(path, undefined, 'other')).data.models, []);
  const connection = {
    id: 'gateway',
    name: '企业网关',
    baseURL: endpoint + '/second',
    key: 'private-second',
    enabled: true,
    models: [
      // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
      { id: 'pro', modelId: 'second', name: '通用助手', image: true, efforts: ['high'], receipt: '', maxOutputTokens: 128000 },
      // end
      { id: 'fast', modelId: 'fast', name: '快速问答', image: false, efforts: [], receipt: '' },
    ],
  };
  const update = { ...initial, connections: [...initial.connections, connection] };
  assert.equal((await request(path + '/admin', update)).status, 400);
  connection.models[0].receipt = (await request(path + '/test', { connection, id: 'pro' })).data.receipt;
  connection.models[1].receipt = (await request(path + '/test', { connection, id: 'fast' })).data.receipt;
  assert.ok(connection.models.every((m) => m.receipt));
  const saved = await request(path + '/admin', update);
  assert.equal(saved.status, 200);
  assert.ok(!JSON.stringify(saved).includes('private-second'));
  assert.equal((await request(path + '/admin', update)).status, 409);
  assert.equal(
    (
      await request(path + '/test', {
        connection: { ...initial.connections[0], baseURL: endpoint + '/changed' },
        id: 'default',
      })
    ).status,
    400,
  );
  assert.equal((await request(path)).data.models.length, 3);
  assert.equal(
    (await request(path + '/lease', { selection: { id: 'gateway:fast' }, image: true }, 'ordinary')).status,
    409,
  );
  const selection = { id: 'gateway:pro', version: connection.models[0].receipt, effort: 'high' };
  await request(path + '/preference?scope=assistant%2Ftest', { selection }, 'ordinary');
  assert.equal(
    (await request(path + '/preference?scope=assistant%2Ftest', undefined, 'ordinary')).data.selection.id,
    selection.id,
  );
  assert.equal(
    (await request(path + '/preference?scope=assistant%2Ftest', undefined, 'other')).data.selection,
    null,
  );
  const center = new Center(site);
  const first = await bindModel(center, 'ordinary', undefined, false, null);
  const second = await bindModel(center, 'ordinary', selection, true, null);
  t.after(() => {
    first?.close();
    second?.close();
  });
  assert.ok(first && second);
  assert.equal(first.settings.model, 'first');
  assert.equal(second.settings.model, 'second');
  // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
  assert.equal(first.settings.maxOutputTokens, null);
  assert.equal(second.settings.maxOutputTokens, 128000);
  // end
  const result = await Promise.all(
    [first, second].map((m) => planningJson(m.settings, AbortSignal.timeout(10000), 'answer', {})),
  );
  assert.deepEqual(result, [{ actual: 'first' }, { actual: 'second' }]);
  const project = (await request('projects/' + projectId, undefined, 'ordinary')).data;
  const file = 'src/App.vue',
    input = {
      file,
      revision: project.revision,
      source: project.files[file],
      message: '检查页面',
      history: [],
      selection: '',
      conversation: { topic: 'initial', text: '检查页面' },
      modelSelection: selection,
    };
  function verifyTurn(start: number, path: string, model: string, credential: string) {
    const calls = received.slice(start);
    assert.ok(calls.length > 0);
    // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
    assert.ok(calls.every(call => call.input.max_tokens === (model === 'second' ? 128000 : 32000)));
    // end
    assert.ok(calls.every(call => call.path === path && call.input.model === model && call.auth === 'Bearer '+credential));
  }
  const beforeDirect = received.length;
  const direct = await request('projects/' + projectId + '/chat', input, 'ordinary');
  assert.equal(direct.status, 200, JSON.stringify(direct.data));
  assert.match(direct.data.message, /second/);
  verifyTurn(beforeDirect, '/second/chat/completions', 'second', 'private-second');
  const beforeSwitch = received.length;
  const switched = await request(
    'projects/' + projectId + '/chat',
    { ...input, modelSelection: first.selection },
    'ordinary',
  );
  assert.match(switched.data.message, /first/);
  verifyTurn(beforeSwitch, '/legacy/chat/completions', 'first', 'private-first');
  assert.ok(
    received.some(
      (r) => r.input.model === 'first' && JSON.stringify(r.input.messages).includes('模型 second 已回答'),
    ),
  );
  const beforeShared = received.length;
  const shared = await editSmartClient(
    center,
    'ordinary',
    '["one","2"]',
    projectId,
    input,
    second.settings.model,
    undefined,
    undefined,
    undefined,
    second.settings,
  );
  assert.match(shared.message, /second/);
  verifyTurn(beforeShared, '/second/chat/completions', 'second', 'private-second');
  const sharedSwitch = received.length;
  const next = await editSmartClient(center, 'ordinary', '["one","2"]', projectId,
    {...input,modelSelection:first.selection}, first.settings.model, undefined, undefined, undefined, first.settings);
  assert.match(next.message, /first/);
  verifyTurn(sharedSwitch, '/legacy/chat/completions', 'first', 'private-first');
  assert.ok(
    received.some(
      (r) =>
        r.path === '/second/chat/completions' &&
        r.auth === 'Bearer private-second' &&
        r.input.reasoning_effort === 'high' &&
        r.input.stream,
    ),
  );
  assert.ok(received.some((r) => r.path === '/legacy/chat/completions' && r.auth === 'Bearer private-first'));
  assert.ok(received.every((r) => !['Bearer ordinary', 'Bearer admin'].includes(r.auth)));
  const disabled = saved.data;
  disabled.connections[1].enabled = false;
  assert.equal((await request(path + '/admin', disabled)).status, 200);
  assert.equal((await request(path + '/lease', { selection }, 'ordinary')).status, 409);
  assert.equal((await planningJson(second.settings, AbortSignal.timeout(5000), 'finish', {})).actual, 'second');
});
// end

// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
test('已有配置只导入一次，取消默认项、移除连接与重启后保持一致', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'kf-model-migration-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const existing = {
    baseURL: 'https://api.deepseek.com/v1',
    modelId: 'deepseek-v4-flash',
    key: 'private-example',
  };
  const env = {
    KF_AI_ENABLE_CHAT: 'true',
    KF_MODEL_BASE_URL: existing.baseURL,
    KF_MODEL_ID: existing.modelId,
    KF_MODEL_API_KEY: existing.key,
    KF_MODEL_TENANT: 'site',
  };
  const models = createModelCatalog(root, env);
  models.importAssistant('site', existing);
  assert.equal(models.admin('site').connections.length, 1);
  const prior = models.admin('site');
  const inherited = models.resolve('site');
  assert.equal(inherited.key, existing.key);
  assert.throws(() => models.resolve('site', { id: inherited.selection.id, effort: 'unknown' }), /推理档位/);
  assert.throws(() => models.save('site', { ...prior, connections: [] }), /默认/);
  models.save('site', { ...prior, connections: [], defaultId: '' });
  const restored = createModelCatalog(root, env);
  restored.importAssistant('site', existing);
  assert.deepEqual(restored.catalog('site').models, []);
  assert.throws(() => restored.resolve('site', inherited.selection), /停用/);
  assert.deepEqual(restored.catalog('different').models, []);
});
// end

// modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
test('单次输出上限可以单独保存、清空，旧版配置提交沿用原值', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'kf-model-output-limit-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const catalog = createModelCatalog(directory);
  catalog.importAssistant('site', { baseURL: 'https://api.deepseek.com/v1', modelId: 'deepseek-v4-flash' });
  function save(value: unknown) {
    const data = catalog.admin('site');
    const model = data.connections[0].models[0];
    if (value === undefined) delete model.maxOutputTokens;
    else model.maxOutputTokens = value;
    return catalog.save('site', data);
  }
  const original = catalog.resolve('site');
  assert.equal(original.maxOutputTokens, null);
  save(128000);
  save(undefined);
  assert.equal(catalog.resolve('site', original.selection).maxOutputTokens, 128000);
  assert.equal(catalog.resolve('site', original.selection).effort, 'high');
  assert.equal(catalog.resolve('site', { ...original.selection, effort: 'max' }).effort, 'max');
  for (const value of [0, -1, 1.5, 'abc', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => save(value), /正整数/);
  }
  save(null);
  assert.equal(createModelCatalog(directory).resolve('site').maxOutputTokens, null);
});
// end
