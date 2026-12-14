// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import http from 'node:http';
import https from 'node:https';
import { randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import type { Center } from './center.ts';
import { HttpError } from './shared.ts';

// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import { catalogQueue, modelUsage } from './model-usage.ts';
const route = '/ai-client/model-catalog';
// end
type Selection = { id: string; version?: string; effort?: string };
// modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
type Credentials = { url: string; model: string; key: string; deepseek?: boolean; effort?: string; maxOutputTokens?: number | null };
// end
export function isDeepSeek(settings: { url: string; deepseek?: boolean }) {
  return settings.deepseek ?? new URL(settings.url).hostname === 'api.deepseek.com';
}
export type BoundModel = { settings: Credentials; selection?: Selection; close: () => void };

export async function listModels(center: Center, token: string, legacy: Credentials | null) {
  try {
    const data = await center.call(token, route);
    if (Array.isArray(data?.models) && (data.defaultId || data.revision || !legacy)) return data;
  } catch (error) {
    if (!(error instanceof HttpError && error.status === 404)) throw error;
  }
  return { legacy: true, models: [], defaultId: legacy ? 'existing-assistant:default' : '' };
}

export async function bindModel(
  center: Center,
  token: string,
  selection: Selection | undefined,
  image: boolean,
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  legacy: Credentials | null,
  onLimit?: (reason: HttpError) => void,
// end
): Promise<BoundModel | null> {
  let grant;
  try {
    grant = await center.call(token, route + '/lease', {}, { selection, image });
  } catch (error) {
    if (selection || !(error instanceof HttpError && error.status === 404)) throw error;
  }
  if (!grant?.ticket) {
    if (grant?.disabled) return null;
    if (selection) throw new HttpError(409, '无法核实本轮选择的模型。');
    return legacy && { settings: legacy, close() {} };
  }
  if (!/^[a-f0-9]{64}$/.test(grant.ticket) || !grant.modelId)
    throw new HttpError(502, '模型服务返回无效调用凭据。');
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  let terminalFailure: HttpError | undefined;
  const usage = modelUsage(undefined, onLimit);
  function checkTurn() {
    if (terminalFailure) throw terminalFailure;
  }
  const key = randomBytes(32).toString('hex');
// end
  const endpoint = new URL('/api' + route + '/completion', center.origin);
  const transport = endpoint.protocol === 'https:' ? https : http;
  // Only a turn-local credential enters the model subprocess. KF authentication stays on the pinned Center hop.
  const listener = http.createServer(async (req, res) => {
    if (
      req.method !== 'POST' ||
      req.url !== '/v1/chat/completions' ||
      req.headers.authorization !== 'Bearer ' + key
    ) {
      res.writeHead(403).end();
      return;
    }
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    let receipt: ReturnType<typeof usage.begin> | undefined;
    let releaseSlot: (() => void) | undefined;
    let responseStatus: number | undefined;
    const controller = new AbortController();
// end
    const stop = () => controller.abort();
    res.once('close', stop);
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 7_900_000) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      const completion = JSON.parse(Buffer.concat(chunks).toString('utf8'));
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      checkTurn();
      releaseSlot = await catalogQueue.acquire(controller.signal);
      controller.signal.throwIfAborted();
      checkTurn();
      receipt = usage.begin(completion.stream === true);
      if (completion.stream && grant.deepseek) {
        completion.stream_options = { ...completion.stream_options, include_usage: true };
      }
      const upstream = transport.request(endpoint, {
// end
        method: 'POST',
        agent: center.agent,
        signal: controller.signal,
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          Accept: completion.stream ? 'text/event-stream' : 'application/json',
        },
      });
      const response = new Promise<http.IncomingMessage>((resolve, reject) => {
        upstream.once('response', resolve);
        upstream.once('error', reject);
      });
      upstream.end(JSON.stringify({ ticket: grant.ticket, completion }));
      const incoming = await response;
      // modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      responseStatus = incoming.statusCode;
      if (responseStatus === 402) {
        // A payment refusal is terminal for this binding, including any queued tool calls.
        incoming.destroy();
        receipt.finish(false, responseStatus);
        if (!terminalFailure) {
          terminalFailure = new HttpError(402, '所选模型拒绝了本轮请求（HTTP 402）。请检查模型账户额度或切换模型后重试。');
          onLimit?.(terminalFailure);
        }
        throw terminalFailure;
      }
      // end
      res.writeHead(incoming.statusCode || 502, {
        'Content-Type': incoming.headers['content-type'] || 'application/json',
      });
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      // Capture usage before the caller can submit its next planning request.
      incoming.on('data', receipt.write);
      incoming.once('end', () => receipt?.finish(responseStatus === 200 && incoming.complete, responseStatus));
      await pipeline(incoming, res, { signal: controller.signal });
    } catch (error) {
      if (!res.headersSent && error instanceof HttpError && [402, 429].includes(error.status)) {
        res.writeHead(error.status, {'Content-Type': 'application/json'}).end(JSON.stringify({error:{message:error.message}}));
        return;
      }
      if (!res.headersSent) res.writeHead(502);
// end
      res.end();
    } finally {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      receipt?.finish(false, responseStatus);
      releaseSlot?.();
      res.off('close', stop);
// end
    }
  });
  const release = () => {
    void center.call(token, route + '/release', {}, { ticket: grant.ticket }).catch(() => {});
  };
  try {
    await new Promise<void>((done, fail) => {
      listener.once('error', fail);
      listener.listen(0, '127.0.0.1', done);
    });
  } catch (error) {
    release();
    throw error;
  }
  const address = listener.address() as { port: number };
  return {
    settings: {
      url: 'http://127.0.0.1:' + address.port + '/v1/chat/completions',
      model: grant.modelId,
      key,
      deepseek: grant.deepseek,
      // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
      effort: grant.effort ?? grant.selection?.effort,
      maxOutputTokens: grant.maxOutputTokens,
      // end
    },
    selection: grant.selection,
    close() {
      listener.close();
      listener.closeAllConnections();
      release();
    },
  };
}
// end
