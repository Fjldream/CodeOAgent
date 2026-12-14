// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ClientError, resourceKey, withInstanceLock } from './project-store.mjs';

const fail = (message) => {
  throw new ClientError(400, message);
};
const supportedEfforts = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const clean = (value, limit, label) => {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > limit ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    fail(label + '无效。');
  return value.trim();
};

// modified by jinlong.feng at 2026-12-04 局域网 Ollama 接入
function privateNetworkIP(hostname) {
  // URL has already parsed and canonicalized the IPv4 or bracketed IPv6 literal.
  if (/^\[f[cd][0-9a-f]{2}:/.test(hostname)) return true;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return false;
  const [first, second] = hostname.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}
// end

function baseURL(value) {
  let url;
  // modified by jinlong.feng at 2026-12-04 局域网 Ollama 接入
  const address = clean(value, 1024, '接口地址');
  const ipAndPort = /^(?:\d+(?:\.\d+){3}|\[[0-9a-f:]+\]):\d+(?:\/|$)/i.test(address);
  try {
    url = new URL(ipAndPort ? 'http://' + address : address);
  } catch {
    fail('请输入完整的模型接口地址。');
  }
  const privateIP = privateNetworkIP(url.hostname);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    /[?#]/.test(url.href) ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && (loopback || privateIP))
    )
  ) {
    fail('HTTP 接口须使用本机地址或私有 IP，其他地址请使用 HTTPS。地址不能包含凭据、查询参数或片段。');
  }
  if (url.protocol === 'http:' && privateIP && url.pathname === '/') url.pathname = '/v1';
  // end
  return url.href.replace(/\/+$/, '');
}

// modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
function outputLimit(value) {
  if (value == null || value === '') return null;
  if (!Number.isSafeInteger(value) || value < 1) fail('单次输出上限须为正整数，或留空沿用 OpenCode 默认值。');
  return value;
}
// end

function disk(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function replace(path, data) {
  const temporary = path + '.' + randomUUID();
  writeFileSync(temporary, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
  renameSync(temporary, path);
}

export function createModelCatalog(directory, env = {}) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const signingPath = join(directory, 'receipts.key');
  try {
    writeFileSync(signingPath, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const signingKey = readFileSync(signingPath);
  const sign = (data) => createHmac('sha256', signingKey).update(JSON.stringify(data)).digest('hex');
  const file = (tenant) => join(directory, 'tenant-' + resourceKey(tenant) + '.json');
  const stamp = (tenant, c, m) => sign([tenant, c.id, c.baseURL, c.key, m.id, m.modelId, m.image, m.efforts]);
  const verified = (tenant, c, m) => m.receipt === stamp(tenant, c, m);
  const modelRef = (c, m) => c.id + ':' + m.id;
  function legacy(tenant, state, settings, label) {
    if (!settings?.baseURL || !settings.modelId) return;
    const url = baseURL(settings.baseURL);
    if (
      state.connections.some(
        (c) =>
          c.baseURL === url &&
          c.key === (settings.key || '') &&
          c.models.some((m) => m.modelId === settings.modelId),
      )
    )
      return;
    const deepseek = new URL(url).hostname === 'api.deepseek.com';
    const modelId = clean(settings.modelId, 160, '已有模型 ID');
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]*$/.test(modelId)) fail('已有模型 ID 格式无效。');
    const existingKey = settings.key ?? '';
    if (typeof existingKey !== 'string' || existingKey.length > 8192 || /[^\x21-\x7e]/.test(existingKey))
      fail('已有模型凭据格式无效。');
    const knownFlash = deepseek && modelId === 'deepseek-v4-flash';
    const model = {
      id: 'default',
      name: knownFlash ? 'DeepSeek Flash' : modelId,
      modelId,
      image: knownFlash,
      efforts: knownFlash ? ['high', 'low', 'max'] : [],
    };
    const connection = {
      id: state.connections.some((c) => c.id === label) ? randomUUID() : label,
      name: deepseek ? 'DeepSeek 官方' : '已有模型服务',
      baseURL: url,
      key: settings.key || '',
      enabled: true,
      models: [model],
    };
    if (state.connections.some((c) => c.name === connection.name)) connection.name += '（开发助手）';
    model.receipt = stamp(tenant, connection, model);
    state.connections.push(connection);
    state.defaultId ||= modelRef(connection, model);
  }
  function read(tenant) {
    const saved = disk(file(tenant), null);
    if (saved) return saved;
    const state = { revision: 0, defaultId: '', connections: [], assistantImported: false };
    if (env.KF_AI_ENABLE_CHAT === 'true' && (!env.KF_MODEL_TENANT || env.KF_MODEL_TENANT === tenant)) {
      legacy(
        tenant,
        state,
        { baseURL: env.KF_MODEL_BASE_URL, modelId: env.KF_MODEL_ID, key: env.KF_MODEL_API_KEY },
        'existing-center',
      );
    }
    return state;
  }
  function admin(tenant) {
    const state = read(tenant);
    return {
      ...state,
      connections: state.connections.map(({ key, ...connection }) => ({ ...connection, hasKey: !!key })),
    };
  }
  function catalog(tenant) {
    const state = read(tenant);
    return {
      revision: state.revision,
      defaultId: state.defaultId,
      models: state.connections
        .filter((c) => c.enabled)
        .flatMap((c) =>
          c.models
            .filter((m) => verified(tenant, c, m))
            .map((m) => ({
              id: modelRef(c, m),
              name: m.name,
              connection: c.name,
              modelId: m.modelId,
              image: m.image,
              efforts: m.efforts,
              // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
              version: m.receipt,
              maxOutputTokens: m.maxOutputTokens ?? null,
              // end
            })),
        ),
    };
  }
  function connection(input, previous) {
    const id = resourceKey(input?.id);
    const url = baseURL(input.baseURL);
    if (previous?.key && previous.baseURL !== url && !Object.hasOwn(input, 'key'))
      fail('地址已更改，请重新填写该地址的 API Key。');
    const key = Object.hasOwn(input, 'key') ? input.key : previous?.key || '';
    if (typeof key !== 'string' || key.length > 8192 || /[^\x21-\x7e]/.test(key)) fail('API Key 格式无效。');
    if (!Array.isArray(input.models) || input.models.length > 48 || !input.models.length)
      fail('每条连接须登记 1 至 48 个模型。');
    const models = input.models.map((m) => {
      const modelId = clean(m?.modelId, 160, '模型 ID');
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]*$/.test(modelId)) fail('模型 ID 格式无效。');
      if (!Array.isArray(m.efforts) || m.efforts.some((v) => !supportedEfforts.includes(v)))
        fail('推理档位无效。');
      return {
        id: resourceKey(m.id),
        modelId,
        // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
        name: clean(m.name, 80, '模型显示名称'),
        maxOutputTokens: outputLimit(Object.hasOwn(m, 'maxOutputTokens') ? m.maxOutputTokens :
          previous?.baseURL === url ? previous.models.find(old => old.id === m.id && old.modelId === modelId)?.maxOutputTokens : null),
        // end
        image: m.image === true,
        efforts: [...new Set(m.efforts)].sort(),
        receipt: typeof m.receipt === 'string' ? m.receipt : '',
      };
    });
    if (
      new Set(models.map((m) => m.id)).size !== models.length ||
      new Set(models.map((m) => m.modelId)).size !== models.length
    )
      fail('同一连接内的模型 ID 不能重复。');
    return {
      id,
      name: clean(input.name, 80, '连接名称'),
      baseURL: url,
      key,
      enabled: input.enabled === true,
      models,
    };
  }
  function save(tenant, input) {
    const state = read(tenant);
    if (input.revision !== state.revision) throw new ClientError(409, '配置已被其他管理员更新，请重新读取。');
    if (!Array.isArray(input.connections) || input.connections.length > 64) fail('连接数量无效。');
    const connections = input.connections.map((c) =>
      connection(
        c,
        state.connections.find((old) => old.id === c?.id),
      ),
    );
    if (new Set(connections.map((c) => c.id)).size !== connections.length) fail('连接标识重复。');
    const eligible = connections
      .filter((c) => c.enabled)
      .flatMap((c) =>
        c.models.map((m) => {
          if (!verified(tenant, c, m)) fail(c.name + ' / ' + m.name + ' 尚未通过测试，可先停用此连接。');
          return modelRef(c, m);
        }),
      );
    if (eligible.length ? !eligible.includes(input.defaultId) : !!input.defaultId)
      fail('请从已启用模型中指定新对话默认模型。');
    replace(file(tenant), {
      ...state,
      revision: state.revision + 1,
      connections,
      defaultId: input.defaultId || '',
    });
    return admin(tenant);
  }
  function importAssistant(tenant, settings) {
    const state = read(tenant);
    if (!state.assistantImported && settings?.modelId) {
      legacy(tenant, state, settings, 'existing-assistant');
      state.assistantImported = true;
      state.revision++;
      replace(file(tenant), state);
    }
    return { ok: true };
  }
  function resolve(tenant, selection, image) {
    const state = read(tenant);
    if (
      selection !== undefined &&
      (selection === null ||
        Array.isArray(selection) ||
        typeof selection !== 'object' ||
        typeof selection.id !== 'string' ||
        !selection.id ||
        (selection.effort !== undefined && typeof selection.effort !== 'string'))
    )
      fail('对话模型选择无效。');
    const id = selection?.id ?? state.defaultId;
    if (!id) throw new ClientError(503, '当前没有可用模型，请联系管理员添加或启用连接。');
    for (const c of state.connections.filter((c) => c.enabled)) {
      const m = c.models.find((m) => modelRef(c, m) === id);
      if (!m || !verified(tenant, c, m)) continue;
      if (selection?.version && selection.version !== m.receipt)
        throw new ClientError(409, '模型配置已变化，请重新选择后发送。');
      if (image && !m.image) throw new ClientError(409, '所选模型不支持图片，请更换模型或移除参考图。');
      const effort = selection?.effort || '';
      if (effort && !m.efforts.includes(effort)) throw new ClientError(409, '所选模型不支持该推理档位。');
      return {
        baseURL: c.baseURL,
        key: c.key,
        modelId: m.modelId,
        image: m.image,
        // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
        maxOutputTokens: m.maxOutputTokens ?? null,
        effort: effort || (new URL(c.baseURL).hostname === 'api.deepseek.com' &&
          m.modelId === 'deepseek-v4-flash' && m.efforts.includes('high') ? 'high' : ''),
        // end
        selection: { id, version: m.receipt, effort },
        name: m.name,
      };
    }
    throw new ClientError(409, '所选模型已停用或移除，请重新选择。');
  }
  async function test(tenant, input) {
    const old = read(tenant).connections.find((c) => c.id === input.connection?.id);
    const c = connection(input.connection, old);
    const m = c.models.find((m) => m.id === input.id);
    if (!m) fail('找不到需要测试的模型。');
    const { probeModel } = await import('./model-provider.mjs');
    await probeModel(c, m);
    return { id: m.id, receipt: stamp(tenant, c, m) };
  }
  function preference(tenant, actorId, scope, value) {
    const path = join(directory, 'pref-' + sign([tenant, actorId, clean(scope, 300, '对话范围')]) + '.json');
    if (value !== undefined) replace(path, resolve(tenant, value, false).selection);
    return disk(path, null);
  }
  const mutate = (tenant, operation) =>
    withInstanceLock(join(directory, 'locks', resourceKey(tenant)), operation);
  return {
    admin,
    catalog,
    resolve,
    test,
    preference,
    save: (tenant, input) => mutate(tenant, () => save(tenant, input)),
    importAssistant: (tenant, input) => mutate(tenant, () => importAssistant(tenant, input)),
  };
}
// end
