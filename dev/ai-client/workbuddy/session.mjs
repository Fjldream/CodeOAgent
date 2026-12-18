// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
import {createHash, createHmac, timingSafeEqual} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat, mkdir, open, realpath} from 'node:fs/promises';
import {isAbsolute, join, resolve} from 'node:path';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const indexDirectory = 'kf-session-index';
const invalid = () => new Error('无法安全确认 WorkBuddy 会话归属。');

function check(condition) {
  if (!condition) throw invalid();
}

function checkPath(path) {
  check(typeof path === 'string' && isAbsolute(path) && path !== '/' && resolve(path) === path &&
    !/[\u0000-\u001f\u007f]/.test(path));
}

function checkKey(key) {
  check(typeof key === 'string' && key && key !== '.' && key !== '..' && Buffer.byteLength(key) <= 255 &&
    !/[/\\:\u0000-\u001f\u007f]/.test(key));
}

// CodeBuddy CLI 2.191.1 compressWorkspacePathName, on the canonical SDK cwd.
// The suffix for a long name hashes the complete normalized UTF-8 byte string.
export function workBuddyProjectKey(cwd) {
  checkPath(cwd);
  const base = cwd.replace(/[/\\:]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (Buffer.byteLength(base) <= 255) {
    checkKey(base);
    return base;
  }
  let prefix = '', hash = 5381;
  for (const point of base) {
    if (Buffer.byteLength(prefix + point) > 180) break;
    prefix += point;
  }
  for (const byte of Buffer.from(base)) hash = (hash * 33) ^ byte;
  return prefix + '-' + (hash >>> 0).toString(36);
}

function scope({home, sessionId, runId, preflight}) {
  checkPath(home);
  check(typeof sessionId === 'string' && uuid.test(sessionId) &&
    typeof runId === 'string' && /^[a-f0-9]{32}$/.test(runId) &&
    preflight?.executable === false && hex(preflight.fingerprint));
  // The server fingerprint already binds the slot, SDK subject, KF identity,
  // project and signed model. Never store it, or any account data, in the index.
  const key = Buffer.from(preflight.fingerprint, 'hex');
  const seal = fields => createHmac('sha256', key).update(JSON.stringify([
    'kf-workbuddy-session-v1', home, runId, sessionId, ...fields,
  ])).digest('hex');
  return {home, sessionId, seal};
}

function identity(info) {
  return digest([String(info.dev), String(info.ino), String(info.birthtimeNs)]);
}

function privateFile(info) {
  check(info.uid === BigInt(process.getuid()) && info.isFile() && info.nlink === 1n &&
    (info.mode & 0o7777n) === 0o600n);
  return identity(info);
}

async function directory(path) {
  const info = await lstat(path, {bigint:true});
  check(info.uid === BigInt(process.getuid()) && info.isDirectory() &&
    (info.mode & 0o7777n) === 0o700n && await realpath(path) === path);
  return identity(info);
}

async function projectTree(home, project) {
  const sdk = join(home, '.codebuddy');
  const projects = join(sdk, 'projects');
  const folder = join(projects, project);
  const tree = digest([await directory(home), await directory(sdk),
    await directory(projects), await directory(folder)]);
  return {folder, tree};
}

// Only lstat the exact main transcript. Never open it, parse its messages,
// enumerate neighbouring projects or use a hook-provided transcript path.
async function observe({home, sessionId}, project, expected) {
  const {folder, tree} = await projectTree(home, project);
  if (expected) check(tree === expected);
  const path = join(folder, sessionId + '.jsonl');
  async function inspect() {
    let info;
    try { info = await lstat(path, {bigint:true}); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    check(info.size > 0n);
    return privateFile(info);
  }
  const file = await inspect();
  check((await projectTree(home, project)).tree === tree && file === await inspect());
  return {tree, file};
}

async function capture(owner, cwd) {
  const project = workBuddyProjectKey(cwd);
  const original = await directory(cwd);
  const {tree, file} = await observe(owner, project);
  check(file && await directory(cwd) === original);
  return Object.freeze({project, tree, file, proof:owner.seal([project, tree, file])});
}

async function verify(owner, {project, tree, file, proof}) {
  checkKey(project);
  check(hex(tree) && hex(file) && hex(proof) &&
    timingSafeEqual(Buffer.from(proof), Buffer.from(owner.seal([project, tree, file]))));
  const current = await observe(owner, project, tree);
  if (current.file === null) return false;
  check(current.file === file);
  return true;
}

// These two helpers accept private server state only. An index proves where
// the history lives, not that --resume can locate it under a different cwd.
export async function indexWorkBuddySession(input) {
  try { return await capture(scope(input), input.cwd); }
  catch { throw invalid(); }
}

export async function hasWorkBuddySession(input) {
  try { return await verify(scope(input), input.index); }
  catch { return null; }
}

async function storage(owner, create) {
  const {home, sessionId} = owner;
  const root = await directory(home);
  const folder = join(home, indexDirectory);
  if (create) {
    try { await mkdir(folder, {mode:0o700}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  const stamp = await directory(folder);
  const path = join(folder, digest(sessionId) + '.json');
  const stable = async () => check(await directory(home) === root && await directory(folder) === stamp);
  return {path, stable, stamp};
}

// The worker owns a private, write-once mapping per SDK UUID. Replacing the
// folder or copying an index to another inode invalidates the envelope.
async function load(owner) {
  const {path, stable, stamp} = await storage(owner, false);
  const file = privateFile(await lstat(path, {bigint:true}));
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await handle.stat({bigint:true});
    check(privateFile(before) === file && before.size > 0n && before.size <= 2048n);
    const bytes = Buffer.alloc(Number(before.size));
    check((await handle.read(bytes, 0, bytes.length, 0)).bytesRead === bytes.length);
    const {index, tag} = JSON.parse(bytes.toString('utf8'));
    check(hex(tag) && timingSafeEqual(Buffer.from(tag), Buffer.from(owner.seal([stamp, file, index]))));
    const available = await verify(owner, index);
    await stable();
    const after = await lstat(path, {bigint:true});
    check(privateFile(after) === file && before.ctimeNs === after.ctimeNs);
    return {available, index};
  } finally { await handle.close(); }
}

export async function saveWorkBuddySession(input) {
  try {
    const owner = scope(input);
    const index = await capture(owner, input.cwd);
    const {path, stable, stamp} = await storage(owner, true);
    let handle;
    try { handle = await open(path, 'wx', 0o600); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (handle) {
      try {
        const file = privateFile(await handle.stat({bigint:true}));
        const tag = owner.seal([stamp, file, index]);
        await handle.writeFile(JSON.stringify({index, tag}));
        await handle.sync();
      } finally { await handle.close(); }
    }
    await stable();
    const stored = await load(owner);
    check(stored.available && stored.index.proof === index.proof);
    return true;
  } catch { throw invalid(); }
}

// Only a confirmed ENOENT at the bound leaf may trigger the core's fallback.
// Missing metadata, uncertain ownership or changed directories never replay.
export async function lookupWorkBuddySession(input) {
  try { return (await load(scope(input))).available; }
  catch { return null; }
}

// Bind these callbacks inside the worker, once per task, after the current KF
// permission check. Only an indexed UUID may be reused by the adapter.
export function workBuddySessionHooks({home, preflight, runId}) {
  checkPath(home);
  check(typeof runId === 'string' && /^[a-f0-9]{32}$/.test(runId) && preflight?.executable === false &&
    hex(preflight.fingerprint));
  const authorization = Object.freeze({fingerprint:preflight.fingerprint, executable:false});
  const state = sessionId => ({home, preflight:authorization, runId, sessionId});
  return Object.freeze({
    sessionRunId:runId,
    async hasSession(sessionId, signal) {
      signal.throwIfAborted();
      const present = await lookupWorkBuddySession(state(sessionId));
      signal.throwIfAborted();
      return present;
    },
    async rememberSession(input) {
      check(input.runId === runId);
      input.signal.throwIfAborted();
      return saveWorkBuddySession({...state(input.sessionId), cwd:input.cwd});
    },
  });
}
// end
