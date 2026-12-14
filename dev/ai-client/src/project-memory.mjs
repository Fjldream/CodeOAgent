// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { atomicJson, ClientError, readJson, revisionKey, withInstanceLock } from './project-store.mjs';

const validId = value => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,96}$/.test(value);
const validRound = value => typeof value === 'string' && /^\d{13}-[a-f0-9]{32}$/.test(value);
const credentials = [
  /(?:password|passwd|pwd|口令|密码|令牌|密钥|凭证|authorization|cookie|access[_ -]?key|api[_ -]?key|token|secret)["']?\s*(?:[:=]|是|为)\s*\S/i,
  /\b(?:bearer|basic)\s+[a-z0-9._+/=-]+|\b(?:sk-|gh[pousr]_|github_pat_)[a-z0-9_-]{8,}/i,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+|-----BEGIN [\w ]*PRIVATE KEY-----|:\/\/[^/\s:]+:[^/\s]+@/i,
];

function validate(condition, message = '工程记忆格式无效。') {
  if (!condition) throw new ClientError(400, message);
}

function memoryItems(items) {
  validate(Array.isArray(items) && items.length <= 120, '工程记忆最多保存 120 条。');
  const ids = new Set();
  return items.map(item => {
    validate(validId(item?.id) && !ids.has(item.id));
    ids.add(item.id);
    const {id, kind, text, done, sourceId, sourceHash, revision, updatedAt} = item;
    validate(['requirement', 'todo', 'page', 'binding'].includes(kind));
    validate(typeof text === 'string' && text.length <= 500 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text),
      '每条工程记忆限 500 个字符以内的文本。');
    const entry = {id, kind, text:text.trim()};
    if (sourceId !== undefined || sourceHash !== undefined) {
      validate(validId(sourceId) && validId(sourceHash));
      entry.sourceId = sourceId;
      entry.sourceHash = sourceHash;
    }
    // An empty automatic entry only records the fingerprint the user elected to hide.
    validate(entry.text || entry.sourceId, '工程记忆内容不能为空。');
    if (done !== undefined) {
      validate(kind === 'todo' && typeof done === 'boolean');
      entry.done = done;
    }
    if (revision !== undefined) entry.revision = revisionKey(revision);
    if (updatedAt !== undefined) {
      validate(Number.isSafeInteger(updatedAt) && updatedAt >= 0);
      entry.updatedAt = updatedAt;
    }
    for (const value of [id, sourceId, sourceHash, entry.text]) {
      if (value && credentials.some(pattern => pattern.test(value.normalize('NFKC'))))
        throw new ClientError(400, '工程记忆中不能保存密码、密钥或访问令牌。');
    }
    return entry;
  });
}

export function projectMemory(state, userId) {
  if (typeof userId !== 'string' || !userId) throw new ClientError(401, '缺少用户身份。');
  const account = createHash('sha256').update(userId).digest('hex');
  const folder = join(state.directory, 'conversations', account);
  const file = join(folder, 'memory.json');

  function read() {
    try {
      const {version, items, cutoff} = readJson(file);
      validate(cutoff === undefined || validRound(cutoff));
      return {version:revisionKey(version), revision:state.revision, items:memoryItems(items), ...(cutoff && {cutoff})};
    } catch (error) {
      if (error.code === 'ENOENT') return {version:'0', revision:state.revision, items:[]};
      throw new ClientError(503, '暂时无法读取工程记忆，原记录已保留。');
    }
  }

  function replace(changes, reopen) {
    return withInstanceLock(state.directory, () => {
      const current = reopen();
      if (current.deleted) throw new ClientError(404, '工程已删除。');
      if (current.directory !== state.directory || changes.revision !== current.revision)
        throw new ClientError(409, '工程草稿已更新，请重新打开后再保存记忆。');
      const previous = read();
      if (changes.version !== previous.version)
        throw new ClientError(409, '工程记忆已更新，请刷新后再修改。');
      validate(changes.cutoff === undefined || validRound(changes.cutoff));
      // Older clients may omit cutoff. Never let previously discarded conversation rounds reappear.
      const cutoff = (changes.cutoff || '') > (previous.cutoff || '') ? changes.cutoff : previous.cutoff;
      const record = {version:randomUUID().replaceAll('-', ''), items:memoryItems(changes.items), ...(cutoff && {cutoff})};
      mkdirSync(folder, {recursive:true, mode:0o700});
      atomicJson(file, record);
      return {...record, revision:current.revision};
    });
  }

  return {read, replace};
}
// end
