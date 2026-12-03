// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { ClientError } from './project-store.mjs';

const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
};

export function tokenGate(expected) {
  if (typeof expected !== 'string' || expected.length < 12) throw Error('请分别设置开发和运行测试令牌（至少 12 字符）。');
  const digest = (token) => createHash('sha256').update(token).digest();
  const expectedDigest = digest(expected);
  return (req) => {
    const token = /^Bearer ([^\s]+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token || !timingSafeEqual(digest(token), expectedDigest)) throw new ClientError(401, '请使用当前环境的访问令牌。');
    return token;
  };
}

export function json(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
export async function body(req, limit = 520_000) {
// end
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new ClientError(415, '需要 JSON 请求。');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new ClientError(413, '请求内容过大。');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw Error();
    return value;
  } catch {
    throw new ClientError(400, '请求 JSON 格式无效。');
  }
}

export function serveFile(res, root, name) {
  const base = resolve(root);
  if (!name || name.split('/').some((segment) => !/^[\w][\w.-]*$/.test(segment))) throw new ClientError(404, '资源不存在。');
  const path = resolve(base, name);
  if (!path.startsWith(base + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new ClientError(404, '资源不存在。');
  }
  res.writeHead(200, { 'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  const stream = createReadStream(path);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
export function http(handler, frameParent) {
  if (frameParent && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(frameParent)) throw Error('预览父页面需使用本机 DevCenter 地址。');
  const frameSources = frameParent ? `'self' ${frameParent}` : "'self'";
  return createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors ${frameSources}; object-src 'none'; base-uri 'none'`);
      const url = new URL(req.url, 'http://127.0.0.1');
      await handler(req, res, url);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (!(error instanceof ClientError)) console.error(error);
      json(res, { error: error instanceof ClientError ? error.message : 'AI 客户端服务暂不可用。' },
        error instanceof ClientError ? error.status : 500);
    }
  });
}
// end

export async function listen(server, port) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return `http://127.0.0.1:${server.address().port}`;
}
// end
