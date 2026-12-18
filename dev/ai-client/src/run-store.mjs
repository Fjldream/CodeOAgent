// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import {createHash, randomBytes} from 'node:crypto';
import {mkdir, open, readFile, rename, unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {ClientError} from './project-store.mjs';
import {optionalRecord, ownRoot} from './task-owner.mjs';

export const newId = () => randomBytes(16).toString('hex');
export const hash = value => createHash('sha256').update(value).digest('hex');
export const digest = value => hash(JSON.stringify(value));
export const ordered = files => Object.fromEntries(Object.keys(files).sort().map(path => [path, files[path]]));
export function requireId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) throw new ClientError(400, '无效的执行编号。');
  return id;
}
function version(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new ClientError(409, '版本引用无效。');
  return id;
}

// A server can restart with the same PID. On Linux also distinguish a reused
// PID belonging to another process. Never evict on an inconclusive OS read.
async function processStamp(pid) {
  if (process.platform === 'linux') {
    try {
      const stat = await readFile('/proc/' + pid + '/stat','utf8');
      const ticks = stat.slice(stat.lastIndexOf(')')+2).split(' ')[19];
      const boot = await readFile('/proc/sys/kernel/random/boot_id','utf8');
      if (ticks) return 'linux:' + boot.trim() + ':' + ticks;
    } catch { return null; }
  }
  return pid === process.pid ? 'node:' + performance.timeOrigin : null;
}

async function reusedPid(owner) {
  if (!owner?.taskId?.stamp || !Number.isSafeInteger(owner.pid) || owner.pid <= 0) return false;
  const actual = await processStamp(owner.pid);
  return actual !== null && actual !== owner.taskId.stamp;
}

async function atomicWrite(folder, name, bytes) {
  await mkdir(folder, {recursive:true, mode:0o700});
  const tmp = join(folder, newId());
  const handle = await open(tmp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally { await handle.close(); }
    await rename(tmp, join(folder, name));
    if (process.platform !== 'win32') {
      const dir = await open(folder, 'r');
      try { await dir.sync(); } finally { await dir.close(); }
    }
  } finally {
    await unlink(tmp).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

// A run has one writer. Its durable head is always published after the objects it references.
// A new attempt gets a fresh directory, so late native writes cannot modify a resumed run.
// modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
export function runStore({directory, tenant, userId, projectId, runMode}, runId) {
  if (![tenant,userId,projectId].every(value => typeof value === 'string' && value))
    throw new ClientError(403, '开发任务缺少工程归属。');
  const identity = [tenant,userId,projectId];
  if (runMode) identity.push(runMode);
  const root = join(directory, 'development-runs', digest(identity), requireId(runId));
  // end
  const objects = join(root, 'objects');
  const headPath = join(root, 'head.json');
  const ownerPath = join(root,'owner-' + runId);
  const written = new Set();
  async function put(text) {
    const key = hash(text);
    if (!written.has(key)) {
      await atomicWrite(objects, key, text);
      written.add(key);
    }
    return key;
  }
  async function get(key) {
    const text = await readFile(join(objects, version(key)), 'utf8');
    if (hash(text) !== key) throw new ClientError(409, '工程快照校验失败。');
    written.add(key);
    return text;
  }
  async function snapshot(files) {
    const sorted = ordered(files);
    const entries = [];
    for (const [path, source] of Object.entries(sorted)) entries.push([path, await put(source)]);
    const revision = digest(sorted);
    await atomicWrite(objects, 'tree-' + revision, JSON.stringify(entries));
    return revision;
  }
  async function sources(revision) {
    const tree = JSON.parse(await readFile(join(objects, 'tree-' + version(revision)), 'utf8'));
    const files = Object.fromEntries(await Promise.all(tree.map(async ([path,key]) => [path,await get(key)])));
    if (digest(files) !== revision) throw new ClientError(409, '工程目录校验失败。');
    return files;
  }
  async function read() {
    const head = await optionalRecord(headPath);
    if (head && (head.schema !== 1 || head.runId !== runId || !Number.isSafeInteger(head.seq)))
      throw new ClientError(409, '开发任务记录无效。');
    return head;
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
  // The owner serializes commits. A failed write can already have replaced
  // head.json. Never let a later callback reuse that published sequence.
  let fenced = false;
  async function commit(head, patch, type, onVisibleFailure) {
    if (fenced) throw new ClientError(503,'无法确认任务版本，已停止本轮写入。');
    const previous = await read();
    if (previous?.seq !== head?.seq || previous?.attempt !== head?.attempt)
      throw new ClientError(409,'任务版本已更新，拒绝覆盖新记录。');
    // end
    const next = {...head,...patch,runId,schema:1,seq:(head?.seq || 0)+1,updatedAt:Date.now()};
    const event = {type,seq:next.seq,at:next.updatedAt,attempt:next.attempt,state:next.state,
      revision:next.revision,execution:next.execution,build:next.build.status,runtime:next.runtime.status,
      verification:next.verification.status,lastRunnable:next.runnableDocument?.revision ?? null};
    next.events = [...(head?.events || []),event].slice(-256);
    // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
    const bytes = JSON.stringify(next);
    try {
      await atomicWrite(root,'head.json',bytes);
    } catch (error) {
      // Resolve both a directory fsync error and an ambiguous rename result.
      // A read-back proves visibility only. The caller must still fail the
      // operation and must never acknowledge the write to a waiting engine.
      fenced = true;
      const visible = await read();
      const actual = JSON.stringify(visible);
      if (actual === bytes) {
        onVisibleFailure?.(visible);
        fenced = false;
      } else if (actual === JSON.stringify(previous)) fenced = false;
      throw error;
    }
    // end
    return next;
  }
  async function alive() {
    const owner = await optionalRecord(ownerPath);
    if (!owner || await reusedPid(owner)) return false;
    if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0) throw new ClientError(409,'执行进程记录无效。');
    try { process.kill(owner.pid, 0); }
    catch (error) { if (error.code === 'ESRCH') return false; throw error; }
    return true;
  }
  async function claim(attempt) {
    const old = await optionalRecord(ownerPath);
    if (await reusedPid(old)) {
      const recovery = await ownRoot(root,'recover-' + runId,attempt);
      try {
        if ((await optionalRecord(ownerPath))?.token === old.token) await unlink(ownerPath);
      } finally { await recovery.release(); }
    }
    return ownRoot(root,runId,{attempt,stamp:await processStamp(process.pid)});
  }
  return {
    root, read, commit, alive, put, get, snapshot, sources, claim,
    workspace: attempt => join(root, 'work-' + requireId(attempt)),
    stop: attempt => atomicWrite(root, 'stop-' + requireId(attempt), '{}'),
    stopped: attempt => optionalRecord(join(root, 'stop-' + requireId(attempt))),
    // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
    // A rejected batch does not mutate the ledger, cursor or source revision.
    // Retain the conflict across restart to prevent a later zero-request claim.
    flagConflict:attempt => atomicWrite(root,'receipt-conflict-'+requireId(attempt),'{}'),
    hasConflict:attempt => optionalRecord(join(root,'receipt-conflict-'+requireId(attempt))),
    // end
  };
}
// end
