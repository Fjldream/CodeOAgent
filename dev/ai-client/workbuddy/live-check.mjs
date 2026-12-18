// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy无提示词联调
import {constants} from 'node:fs';
import {lstat, open} from 'node:fs/promises';
import {request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {validModelId} from './protocol.mjs';

// Operator-only, one metadata refresh through the existing private KF worker.
// The unit exposes only the selected assignment file and its Unix socket.
// There is no SDK profile, alternate URL, prompt or generation code here.
const failed = stage => ({ok:false, stage, executable:false});
const safeProblems = new Set(['busy','login','owner','catalog','timeout','credits','cancel','failed']);
const privateMode = info => info.uid === process.getuid() && info.nlink === 1 && (info.mode & 0o7777) === 0o600;

function summarize({status, data}) {
  if (status !== 200 || data?.error || data?.problem) {
    const code = data?.error || data?.problem;
    return failed(safeProblems.has(code) ? code : 'response');
  }
  if (data?.busy || data?.pending) return failed('busy');
  if (data?.connected === false) return failed('login');
  if (data?.connected !== true || data.busy !== false || data.pending !== false ||
      typeof data.revision !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(data.revision))
    return failed('response');
  if (!Array.isArray(data.models) || !data.models.length) return failed('catalog');
  const ids = new Set();
  for (const row of data.models) {
    if (!validModelId(row?.id) || ids.has(row.id) || typeof row.name !== 'string' ||
        !row.name.trim() || /[\x00-\x1f\x7f]/.test(row.name)) return failed('catalog');
    ids.add(row.id);
  }
  // Only the worker checks the bound account. The SDK may cache metadata.
  // Do not claim an independent online token validation or a billing result.
  return {ok:true, operation:'refresh', boundIdentityMatched:true, modelCount:ids.size,
    uniqueModels:true, promptSubmitted:false, executable:false};
}

function exchange(socketPath, owner, signal) {
  return new Promise((resolve, reject) => {
    const req = request({socketPath, method:'POST', path:'/', agent:false, signal,
      headers:{'content-type':'application/json', connection:'close'}}, res => {
      const chunks = [];
      let bytes = 0;
      res.on('error', reject);
      res.on('aborted', () => reject(Error('closed')));
      res.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 4_000_000) res.destroy(Error('length'));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        try {
          if (!res.complete) throw Error('closed');
          resolve({status:res.statusCode, data:JSON.parse(Buffer.concat(chunks).toString('utf8'))});
        } catch { reject(Error('response')); }
      });
    });
    req.on('error', reject);
    req.end(JSON.stringify({owner, command:'refresh'}));
  });
}

// All paths are selected by the launcher. Tests supply their own short-lived
// Unix socket and a synthetic 0600 assignment. Never retry a timed-out refresh.
export async function checkLiveBinding(mapping, socketPath, signal) {
  let stage = 'mapping';
  try {
    signal.throwIfAborted();
    const file = await open(mapping, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
    const bytes = Buffer.alloc(65);
    try {
      const before = await file.stat({bigint:true});
      if (!before.isFile() || !privateMode(await file.stat()) || before.size !== 64n ||
          (await file.read(bytes,0,bytes.length,0)).bytesRead !== 64) return failed(stage);
      const after = await lstat(mapping,{bigint:true});
      if (before.ino !== after.ino || before.dev !== after.dev ||
          before.ctimeNs !== after.ctimeNs || !after.isFile()) return failed(stage);
    } finally { await file.close(); }
    const owner = bytes.toString('utf8',0,64);
    bytes.fill(0);
    if (!/^[a-f0-9]{64}$/.test(owner)) return failed(stage);
    stage = 'socket';
    const info = await lstat(socketPath);
    if (!info.isSocket() || !privateMode(info)) return failed(stage);
    signal.throwIfAborted();
    stage = 'transport';
    const receipt = await exchange(socketPath, owner, signal);
    signal.throwIfAborted();
    return summarize(receipt);
  } catch {
    return failed(signal?.aborted ? 'timeout' : stage);
  }
}

async function main(args) {
  if (args.length !== 2 || args[0] !== '--refresh-slot' || !/^(?:[1-9]|[1-5][0-9]|6[0-4])$/.test(args[1]))
    return failed('arguments');
  if (process.platform !== 'linux' || process.getuid() === 0 || process.getuid() !== process.geteuid() ||
      process.versions.node !== '24.12.0' || Object.keys(process.env).length) return failed('environment');
  // The worker's own inspect deadline is 150s and closing the HTTP client
  // cannot cancel an already running legacy inspector.
  return checkLiveBinding('/run/kf-p4c/owner', '/run/kf-workbuddy-' + args[1] + '.sock',
    AbortSignal.timeout(155000));
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  const receipt = await main(process.argv.slice(2));
  process.stdout.write(JSON.stringify(receipt) + '\n');
  if (!receipt.ok) process.exitCode = 1;
}
// end
