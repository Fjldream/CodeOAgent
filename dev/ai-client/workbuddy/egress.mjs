// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {createServer, isIPv4, Socket} from 'node:net';
import {Duplex, Stream} from 'node:stream';
import {inspect} from 'node:util';

const loopback = '127.0.0.1';
const headerLimit = 8192, helloLimit = 65536;

function validAuthority(authority) {
  if (typeof authority !== 'string' || !authority.endsWith(':443') || authority.length > 257) return false;
  const labels = authority.slice(0,-4).split('.');
  return labels.length > 1 && /^[a-z]{2,63}$/.test(labels.at(-1)) &&
    !['localhost','local','internal','arpa','onion'].includes(labels.at(-1)) &&
    labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

// Accept only canonical, globally routable IPv4 candidates. Fail the entire
// lookup if any answer is special-use, local, non-canonical or IPv6.
function publicAddress(address) {
  if (typeof address !== 'string' || !isIPv4(address)) return false;
  const [a,b,c] = address.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || b === 0 && [0,2].includes(c) || b === 88 && c === 99)) return false;
  if (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) return false;
  return !(a === 203 && b === 0 && c === 113);
}

function readConnect(bytes, credential, allowed) {
  const [request,...lines] = bytes.toString('latin1').split('\r\n');
  const target = /^CONNECT ([a-z0-9.-]+:443) HTTP\/1\.1$/.exec(request)?.[1];
  if (!target) return 400;
  const headers = new Map();
  for (const line of lines) {
    const match = /^([a-zA-Z-]+): *([\x20-\x7e]+)$/.exec(line);
    const name = match?.[1].toLowerCase();
    if (!['host','proxy-authorization','proxy-connection','connection','user-agent'].includes(name) ||
        headers.has(name)) return 400;
    headers.set(name,match[2]);
  }
  const provided = Buffer.from(headers.get('proxy-authorization') || '');
  if (provided.length !== credential.length || !timingSafeEqual(provided,credential)) return 407;
  if (!allowed.has(target) || headers.get('host') !== target) return 403;
  return target.slice(0,-4);
}

function check(condition) {
  if (!condition) throw Error('Invalid tunnel');
}

// Require one complete, unambiguous TLS 1.2+ ClientHello before dialing.
// This prevents selecting a different SNI on a shared address. No TLS keys,
// encrypted payload, SDK request or user credential are inspected.
function checkHello(bytes, host) {
  let cursor = 0;
  function take(size) {
    check(cursor + size <= bytes.length);
    cursor += size;
    return bytes.subarray(cursor - size,cursor);
  }
  const length = () => take(2).readUInt16BE();
  check(length() === 0x0303);
  take(32);
  const session = take(1)[0];
  check(session <= 32);
  take(session);
  const ciphers = length();
  check(ciphers >= 2 && ciphers % 2 === 0);
  take(ciphers);
  check(length() === 0x0100); // One null compression method.
  check(length() === bytes.length - cursor);
  const seen = new Set();
  while (cursor < bytes.length) {
    const type = length();
    check(!seen.has(type) && type !== 0xfe0d && type !== 0xffce); // No encrypted server names.
    seen.add(type);
    const value = take(length());
    if (type !== 0) continue;
    check(value.length === 5 + host.length && value.readUInt16BE() === value.length - 2 &&
      value[2] === 0 && value.readUInt16BE(3) === host.length && value.subarray(5).equals(Buffer.from(host)));
  }
  check(seen.has(0));
}

function receivedHello(bytes, host) {
  let offset = 0;
  const parts = [];
  while (offset + 5 <= bytes.length) {
    check(bytes[offset] === 22 && bytes[offset+1] === 3 && [1,2,3].includes(bytes[offset+2]));
    const size = bytes.readUInt16BE(offset+3);
    check(size > 0 && size <= 16384 && parts.length < 16);
    offset += 5;
    if (offset + size > bytes.length) return false;
    parts.push(bytes.subarray(offset,offset + size));
    offset += size;
    const message = Buffer.concat(parts);
    if (message.length < 4) continue;
    const expected = message.readUIntBE(1,3) + 4;
    check(message[0] === 1 && expected <= helloLimit);
    if (message.length < expected) continue;
    check(message.length === expected && offset === bytes.length);
    checkHello(message.subarray(4),host);
    return true;
  }
  return false;
}

function tunnel(client, {allowed, credential, lookup, dial, timeoutMs, active}) {
  const controller = new AbortController();
  const {signal} = controller;
  const deadline = setTimeout(() => close(504),timeoutMs);
  let acknowledged = false, dialing = false, host, address, upstream, pending = Buffer.alloc(0);
  active.add(close);
  function close(status) {
    if (signal.aborted) return;
    clearTimeout(deadline);
    controller.abort();
    active.delete(close);
    upstream?.destroy();
    if (status && !acknowledged && client.writable && !client.destroyed) {
      const challenge = status === 407 ? 'Proxy-Authenticate: Basic realm="local"\r\n' : '';
      client.end('HTTP/1.1 ' + status + ' Rejected\r\n' + challenge + 'Content-Length: 0\r\nConnection: close\r\n\r\n');
      client.destroySoon();
    } else client.destroy();
  }
  async function resolveTarget() {
    // Copy the complete answer, validate it once, then pass only the pinned
    // numeric address to the service transport. Never perform a second lookup.
    const answers = await lookup(host,{signal});
    if (signal.aborted) return;
    check(Array.isArray(answers) && answers.length && answers.length <= 64);
    const candidates = [...answers];
    check(candidates.every(publicAddress));
    address = candidates[0];
    acknowledged = true;
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    receive(Buffer.alloc(0));
  }
  async function connect() {
    const channel = await dial({address,port:443,signal});
    if (signal.aborted || !(channel instanceof Duplex)) {
      if (channel instanceof Stream) channel.on('error',() => {}).destroy?.();
      close();
      return;
    }
    upstream = channel;
    upstream.on('error',() => close());
    upstream.once('close',() => close());
    check(upstream.readable && upstream.writable && !upstream.destroyed);
    if (upstream instanceof Socket)
      check(!upstream.connecting && upstream.remoteAddress === address && upstream.remotePort === 443);
    clearTimeout(deadline);
    client.pause();
    client.off('data',receive);
    client.setTimeout(timeoutMs,() => close());
    upstream.pipe(client);
    client.unshift(pending);
    pending = null;
    client.pipe(upstream);
  }
  function receive(chunk) {
    if (signal.aborted) return;
    try {
      check(!dialing && pending.length + chunk.length <= headerLimit + helloLimit + 80);
      pending = Buffer.concat([pending,chunk]);
      if (!host) {
        const end = pending.indexOf('\r\n\r\n');
        if (end < 0) return pending.length > headerLimit ? close(400) : undefined;
        if (end > headerLimit) return close(400);
        const result = readConnect(pending.subarray(0,end),credential,allowed);
        if (typeof result !== 'string') return close(result);
        host = result;
        pending = pending.subarray(end+4);
        void resolveTarget().catch(() => close(502));
      } else if (acknowledged && receivedHello(pending,host)) {
        dialing = true;
        void connect().catch(() => close(502));
      }
    } catch { close(400); }
  }
  client.on('error',() => close());
  client.once('close',() => close());
  client.once('end',() => close());
  client.on('data',receive);
}

// The trusted caller supplies both transports. There is deliberately no DNS,
// Internet dialer or host proxy fallback. Use one instance per isolated run.
export async function startWorkBuddyEgress({authorities,lookup,dial,signal,timeoutMs = 30000} = {}) {
  if (!Array.isArray(authorities) || !authorities.length || authorities.length > 64 ||
      ![...authorities].every(validAuthority) || new Set(authorities).size !== authorities.length ||
      typeof lookup !== 'function' || typeof dial !== 'function' ||
      (signal != null && !(signal instanceof AbortSignal)) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647)
    throw new TypeError('WorkBuddy 网络通道配置无效。');
  if (signal?.aborted) throw Error('WorkBuddy 网络通道已取消。');
  const secret = 'kf:' + randomBytes(32).toString('hex');
  const policy = {allowed:new Set(authorities),lookup,dial,timeoutMs,active:new Set(),
    credential:Buffer.from('Basic ' + Buffer.from(secret).toString('base64'))};
  let closing;
  const server = createServer(client => {
    if (closing || client.remoteAddress !== loopback) return client.destroy();
    tunnel(client,policy);
  });
  server.maxConnections = 16;
  function close() {
    if (!closing) {
      signal?.removeEventListener('abort',close);
      closing = new Promise(resolve => server.close(() => resolve()));
      for (const stop of policy.active) stop();
    }
    return closing;
  }
  try {
    await new Promise((resolve,reject) => {
      server.once('error',reject);
      server.listen({host:loopback,port:0,exclusive:true},() => {
        server.off('error',reject);
        resolve();
      });
    });
    server.on('error',close);
    if (signal?.aborted) throw Error();
    signal?.addEventListener('abort',close,{once:true});
    const url = 'http://' + secret + '@' + loopback + ':' + server.address().port;
    const env = {HTTPS_PROXY:url,HTTP_PROXY:url,https_proxy:url,http_proxy:url,NO_PROXY:'',no_proxy:'',
      CODEBUDDY_DISABLE_PROXY_CONFIG_FILE:'1'};
    const redact = () => '[WorkBuddy proxy environment]';
    Object.defineProperties(env,{toJSON:{value:redact},[inspect.custom]:{value:redact}});
    return Object.freeze(Object.defineProperty({close},'env',{value:Object.freeze(env)}));
  } catch {
    await close();
    throw Error('WorkBuddy 本地网络通道启动失败。');
  }
}
// end
