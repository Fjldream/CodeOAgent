// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ClientError } from './project-store.mjs';
import { body, json } from './http.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {configuredEditModel} from './chat.mjs';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {modelPause} from './model-progress.mjs';
// end
// end

// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
// Respect the assistant's explicit fast path for internal planning and verification.
// A manually selected reasoning level takes precedence over that default.
export function assistantBinding(binding, completion) {
  if (completion?.thinking?.type !== 'disabled' || binding.selection?.effort ||
    new URL(binding.baseURL).hostname !== 'api.deepseek.com') return binding;
  return { ...binding, effort: '' };
}

async function completion(binding, data, signal) {
// end
  let response;
  try {
    response = await fetch(binding.baseURL + '/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(binding.key && { Authorization: 'Bearer ' + binding.key }),
      },
      body: JSON.stringify({
        ...data,
        // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
        model: binding.modelId,
        ...(binding.maxOutputTokens && {
          max_tokens: Math.min(binding.maxOutputTokens, data.max_tokens ?? binding.maxOutputTokens),
        }),
        // end
        ...(binding.effort && { reasoning_effort: binding.effort }),
        ...(binding.effort &&
          new URL(binding.baseURL).hostname === 'api.deepseek.com' && { thinking: { type: 'enabled' } }),
      }),
    });
  } catch {
    if (signal.aborted) throw new ClientError(504, '模型请求已取消或超时。');
    throw new ClientError(502, '无法连接模型接口，请核对服务地址与网络。');
  }
  if (!response.ok) {
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    if (response.status === 402) {
      const details = await boundedText(response).catch(() => '');
      const requestId = /request_id:\s*([a-f0-9-]{36})/i.exec(details)?.[1];
      console.warn('模型上游返回 HTTP 402', new URL(binding.baseURL).hostname, binding.modelId, requestId || '');
      throw new ClientError(402, '所选模型的 API 账户余额不足（HTTP 402），请充值或切换模型。');
    }
    // end
    await response.body?.cancel();
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (response.status===429) throw modelPause({type:'error',error:{statusCode:429,headers:{
      'retry-after':response.headers.get('retry-after'),'retry-after-ms':response.headers.get('retry-after-ms'),
    }}});
    const message = {
      401: '模型认证失败，请核对 API Key。',
      403: '模型服务拒绝访问，请核对模型权限。',
      404: '找不到接口或模型，请核对地址和模型 ID。',
    }[response.status];
    // end
    throw new ClientError(502, message || '模型服务返回 HTTP ' + response.status + '，请核对协议与参数。');
  }
  return response;
}

async function boundedText(response) {
  const chunks = [];
  let length = 0;
  for await (const bytes of response.body) {
    length += bytes.length;
    if (length > 262144) throw new ClientError(502, '模型测试响应过大。');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString();
}

export async function probeModel(connection, model) {
  const binding = { ...connection, modelId: model.modelId };
  const signal = AbortSignal.timeout(120000);
  const prompt = { role: 'user', content: 'Reply with OK only.' };
  async function chat(data, effort) {
    const response = await completion({ ...binding, effort }, data, signal);
    const raw = await boundedText(response);
    try {
      return JSON.parse(raw).choices[0].message.content?.trim();
    } catch {
      throw new ClientError(502, '模型没有返回兼容的对话响应。');
    }
  }
  if (!(await chat({ messages: [prompt] }))) throw new ClientError(502, '模型没有返回对话正文。');
  const tool = {
    type: 'function',
    function: {
      name: 'check_connection',
      description: 'Confirm the connection',
      parameters: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'] },
    },
  };
  const stream = await completion(
    binding,
    {
      messages: [{ role: 'user', content: 'Call check_connection with result OK.' }],
      tools: [tool],
      stream: true,
    },
    signal,
  );
  const events = (await boundedText(stream)).split(/\r?\n/);
  let name = '',
    args = '',
    finished = false;
  for (const line of events) {
    if (!line.startsWith('data:')) continue;
    const value = line.slice(5).trim();
    if (!value || value === '[DONE]') continue;
    let choice;
    try {
      choice = JSON.parse(value).choices?.[0];
    } catch {
      throw new ClientError(502, '模型未返回有效流式数据。');
    }
    const call = choice?.delta?.tool_calls?.[0]?.function;
    name += call?.name || '';
    args += call?.arguments || '';
    if (choice?.finish_reason) finished = true;
  }
  let result;
  try {
    result = JSON.parse(args).result;
  } catch {
    /* The check below reports the missing tool result. */
  }
  if (!finished || name !== 'check_connection' || String(result).toUpperCase() !== 'OK') {
    throw new ClientError(502, '流式工具调用测试未通过，请检查模型是否支持 tools 和 stream。');
  }
  if (model.image) {
    // Fixed 24x24 red PNG. The text does not reveal the correct color.
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAIElEQVR4nGP4z8BAFUQdU0YNGjVo1KBRg0YNGjWIIgQABMo93z5bbNQAAAAASUVORK5CYII=';
    const answer = await chat({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What color is this image? Reply with one English word.' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,' + png } },
          ],
        },
      ],
      max_tokens: 128,
    });
    if (!/\bred\b/i.test(answer || ''))
      throw new ClientError(502, '模型未能识别测试图片，可关闭图片能力再测试。');
  }
  for (const effort of model.efforts) {
    if (!(await chat({ messages: [prompt] }, effort)))
      throw new ClientError(502, '模型未返回推理档位 ' + effort + ' 的测试结果。');
  }
}

export function modelRouting(catalog, env = process.env) {
  const leases = new Map();
  const owner = (actor) => JSON.stringify([actor.tenant, actor.userId]);
  function issue(actor, input) {
    const binding = catalog.resolve(actor.tenant, input.selection, !!input.image);
    const now = Date.now();
    for (const [id, entry] of leases) if (entry.expires <= now) leases.delete(id);
    if (leases.size >= 4096 || [...leases.values()].filter((e) => e.owner === owner(actor)).length >= 128) {
      throw new ClientError(429, '当前模型请求过多，请稍后重试。');
    }
    const id = randomBytes(32).toString('hex');
    leases.set(id, { binding, owner: owner(actor), expires: now + 30 * 60000 });
    return {
      ticket: id,
      modelId: binding.modelId,
      name: binding.name,
      deepseek: new URL(binding.baseURL).hostname === 'api.deepseek.com',
      // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
      selection: binding.selection,
      maxOutputTokens: binding.maxOutputTokens,
      effort: binding.effort,
      // end
    };
  }
  function release(ticket, actor) {
    if (leases.get(ticket)?.owner === owner(actor)) leases.delete(ticket);
  }
  async function relay(req, res, id, actor, externalBody) {
    const entry = leases.get(id);
    if (!entry || entry.expires <= Date.now() || (actor && owner(actor) !== entry.owner))
      throw new ClientError(403, '模型调用凭据已失效。');
    entry.expires = Date.now() + 30 * 60000;
    const data = externalBody || (await body(req, 8_000_000));
    if (!Array.isArray(data.messages) || data.model !== entry.binding.modelId)
      throw new ClientError(400, '模型请求与本轮选择不匹配。');
    if (
      !entry.binding.image &&
      data.messages.some((m) => Array.isArray(m?.content) && m.content.some((p) => p?.type === 'image_url'))
    ) {
      throw new ClientError(409, '所选模型不支持图片。');
    }
    const controller = new AbortController();
    const stop = () => controller.abort();
    res.once('close', stop);
    try {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      const binding = externalBody ? assistantBinding(entry.binding, data) : entry.binding;
      const response = await completion(binding, data, controller.signal);
// end
      res.writeHead(200, {
        'Content-Type': data.stream ? 'text/event-stream' : 'application/json',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      });
      await pipeline(Readable.fromWeb(response.body), res, { signal: controller.signal });
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    } catch (error) {
      if (error.status!==429 || res.headersSent) throw error;
      // The assistant proxy may omit response headers. Keep the sanitized wait hint in the JSON too.
      const seconds = error.retryAfterSeconds;
      res.writeHead(429,{'Content-Type':'application/json','Retry-After':String(seconds),'Cache-Control':'no-store'});
      res.end(JSON.stringify({error:{type:'rate_limit_exceeded',message:'HTTP 429 Retry-After '+seconds}}));
    // end
    } finally {
      res.off('close', stop);
    }
  }
  function generator(actor, input, port) {
    const grant = issue(actor, { selection: input.modelSelection, image: !!input.referenceId });
    // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
    const generate = configuredEditModel(env,{
      baseURL:'http://127.0.0.1:'+port+'/internal/model',
      model:grant.modelId,key:grant.ticket,deepseek:grant.deepseek,
      effort:grant.effort,maxOutputTokens:grant.maxOutputTokens,
    });
    // end
    return {
      generate,
      model: grant.modelId,
      selection: grant.selection,
      close: () => release(grant.ticket, actor),
    };
  }
  async function route(req, res, url, actor) {
    const path = url.pathname.slice('/api/ai-client/model-catalog'.length);
    if (path === '' && req.method === 'GET') return json(res, catalog.catalog(actor.tenant));
    if (path === '/preference') {
      const scope = url.searchParams.get('scope');
      if (req.method === 'GET')
        return json(res, { selection: catalog.preference(actor.tenant, actor.userId, scope) });
      if (req.method === 'POST')
        return json(res, {
          selection: catalog.preference(actor.tenant, actor.userId, scope, (await body(req)).selection),
        });
    }
    if (path === '/lease' && req.method === 'POST') {
      const input = await body(req);
      if (!input.selection) {
        const available = catalog.catalog(actor.tenant);
        if (!available.defaultId)
          return json(res, { disabled: available.revision > 0, unconfigured: available.revision === 0 });
      }
      return json(res, issue(actor, input));
    }
    if (path === '/release' && req.method === 'POST') {
      release((await body(req)).ticket, actor);
      return json(res, { ok: true });
    }
    if (path === '/completion' && req.method === 'POST') {
      const data = await body(req, 8_000_000);
      return relay(req, res, data.ticket, actor, data.completion);
    }
    if (!['01', '02'].includes(actor.userType)) throw new ClientError(403, '需要系统配置管理权限。');
    if (path === '/admin' && req.method === 'GET') return json(res, catalog.admin(actor.tenant));
    if (path === '/admin' && req.method === 'POST')
      return json(res, catalog.save(actor.tenant, await body(req)));
    if (path === '/test' && req.method === 'POST')
      return json(res, await catalog.test(actor.tenant, await body(req)));
    if (path === '/import-assistant' && req.method === 'POST')
      return json(res, catalog.importAssistant(actor.tenant, await body(req)));
    throw new ClientError(404, '模型配置接口不存在。');
  }
  return { route, generator, relay };
}
// end
