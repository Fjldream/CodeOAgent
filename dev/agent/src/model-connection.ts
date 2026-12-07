// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import http from 'node:http';
import https from 'node:https';
import { randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import type { Center } from './center.ts';
import { HttpError } from './shared.ts';

const route = '/ai-client/model-catalog';
type Selection = { id: string; version?: string; effort?: string };
type Credentials = { url: string; model: string; key: string; deepseek?: boolean; effort?: string };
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
  legacy: Credentials | null,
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
  const key = randomBytes(32).toString('hex');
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
    const controller = new AbortController();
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
      const upstream = transport.request(endpoint, {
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
      res.writeHead(incoming.statusCode || 502, {
        'Content-Type': incoming.headers['content-type'] || 'application/json',
      });
      await pipeline(incoming, res, { signal: controller.signal });
    } catch {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    } finally {
      res.off('close', stop);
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
      effort: grant.selection?.effort,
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
