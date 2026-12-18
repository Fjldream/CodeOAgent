// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import { isUtf8 } from 'node:buffer';
import { constants } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isModel, maxModelBytes, maxProjectModelBytes, readGlb } from './glb-model.mjs';
import { resolveLoginAppearance } from './login-appearance.mjs';
import { assetPrefix, assetType, draftCapacityIssue, draftLimits, maxImageBytes,
  newApplicationFile, validSourcePath } from './project-assets.mjs';
import { ClientError } from './project-store.mjs';

function invalid(message) {
  throw new ClientError(422, message);
}

function fileMap(value) {
  if (!value || typeof value !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    invalid('工作区文件清单应为路径到文件内容的对象。');
  return value;
}

// The published tree must also work on case-insensitive filesystems.
function register(seen, path) {
  const key = path.normalize('NFC').toLowerCase();
  if (seen.has(key) && seen.get(key) !== path) invalid('工程目录或文件重名：' + path);
  seen.set(key, path);
}

function assetBytes(path, source) {
  const prefix = assetPrefix(path);
  const limit = isModel(path) ? maxModelBytes : maxImageBytes;
  if (!source.startsWith(prefix) || source.length > prefix.length + Math.ceil(limit / 3) * 4)
    invalid(path + ' 资源格式错误或超过单个文件上限。');
  const data = source.slice(prefix.length);
  const bytes = Buffer.from(data, 'base64');
  if (!bytes.length || bytes.length > limit || bytes.toString('base64') !== data)
    invalid(path + ' 资源内容无效。');
  return bytes;
}

// Compilation is a separate step. A broken import or unfinished Vue file can
// still be a valid working copy and must survive the next read.
export function validateRunFiles(files, baseFiles = files) {
  fileMap(files);
  fileMap(baseFiles);
  if (!Object.hasOwn(files, 'src/main.js')) invalid('工程缺少 src/main.js 入口。');
  const issue = draftCapacityIssue(files);
  if (issue) invalid(issue);
  const seen = new Map();
  let modelBytes = 0;
  for (const [path, source] of Object.entries(files)) {
    if (!validSourcePath(path) || typeof source !== 'string' || /[\ud800-\udfff]/u.test(source))
      invalid('工程文件路径或内容无效：' + path);
    for (let item = path; item !== '.'; item = dirname(item)) register(seen, item);
    if (!newApplicationFile(path) && (!Object.hasOwn(baseFiles, path) || source !== baseFiles[path]))
      invalid('工作区只读文件不允许新增或修改：' + path);
    if (!assetType(path)) continue;
    const bytes = assetBytes(path, source);
    if (isModel(path)) {
      modelBytes += bytes.length;
      if (modelBytes > maxProjectModelBytes) invalid('工程 GLB 模型总量超过 16 MiB。');
      try { readGlb(bytes); } catch (error) { invalid(path + '：' + error.message); }
    }
  }
  for (const path of Object.keys(baseFiles)) {
    if (!newApplicationFile(path) && !Object.hasOwn(files, path))
      invalid('工作区只读文件不允许删除：' + path);
  }
  try { resolveLoginAppearance(files); } catch (error) { invalid(error.message); }
  return files;
}

async function writeSources(root, files) {
  for (const [path, source] of Object.entries(files)) {
    const target = join(root, path);
    const data = assetType(path) ? Buffer.from(source.slice(assetPrefix(path).length), 'base64') : source;
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, data, { flag: 'wx', mode: newApplicationFile(path) ? 0o600 : 0o400 });
  }
}

const sameNode = (left, right) => left.dev === right.dev && left.ino === right.ino;
async function readSource(root, path) {
  const target = join(root, path);
  const entry = await lstat(target);
  if (!entry.isFile() || entry.nlink !== 1 || await realpath(target) !== target)
    invalid('工作区文件必须独立存放，禁止链接：' + path);
  const handle = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const actual = await handle.stat();
    if (!actual.isFile() || actual.nlink !== 1 || !sameNode(entry, actual))
      invalid('工作区文件已被替换或链接：' + path);
    const binary = assetType(path);
    if (binary && actual.size > (isModel(path) ? maxModelBytes : maxImageBytes))
      invalid(path + ' 超过资源大小上限。');
    const bytes = await handle.readFile();
    if (binary) return assetPrefix(path) + bytes.toString('base64');
    if (!isUtf8(bytes)) invalid('工作区源码需要使用 UTF-8 编码：' + path);
    return bytes.toString('utf8');
  } finally {
    await handle.close();
  }
}

async function readSources(root, identity, base) {
  if (!sameNode(identity, await lstat(root)) || await realpath(root) !== root)
    invalid('工作区目录已被替换或链接。');
  const entries = await readdir(root, { withFileTypes: true });
  if (entries.length !== 1 || entries[0].name !== 'src' || !entries[0].isDirectory())
    invalid('工作区只能包含独立的 src 目录。');
  const seen = new Map();
  const files = {};
  let count = 0;
  async function visit(folder) {
    const target = join(root, folder);
    if (await realpath(target) !== target) invalid('工作区禁止目录链接：' + folder);
    for (const entry of await readdir(target, { withFileTypes: true })) {
      const path = folder + '/' + entry.name;
      register(seen, path);
      if (entry.isDirectory()) {
        if (path.length > 180 || !/^src(?:\/[\p{L}0-9_-]+){1,6}$/u.test(path))
          invalid('工作区目录路径无效：' + path);
        await visit(path);
      } else {
        if (!entry.isFile() || !validSourcePath(path))
          invalid('工作区禁止链接或不支持的文件：' + path);
        if (++count > draftLimits.files) invalid('工作区超过 ' + draftLimits.files + ' 个文件上限。');
        if (!newApplicationFile(path) && !Object.hasOwn(base, path))
          invalid('工作区禁止新增只读文件：' + path);
        files[path] = await readSource(root, path);
      }
    }
  }
  await visit('src');
  return validateRunFiles(files, base);
}

export async function createRunWorkspace(directory, files) {
  const base = { ...validateRunFiles(files) };
  const location = resolve(directory);
  const parent = dirname(location);
  if (!(await lstat(parent)).isDirectory()) invalid('工作区父路径必须是已有的独立目录。');
  const cwd = join(await realpath(parent), basename(location));
  // No recursive creation and no cleanup on EEXIST, including dangling links.
  await mkdir(cwd, { mode: 0o700 });
  const identity = await lstat(cwd);
  try {
    await writeSources(cwd, base);
  } catch (error) {
    await rm(cwd, { recursive: true, force: true });
    throw error;
  }

  const readCurrent = () => readSources(cwd, identity, base);
  let pending = Promise.resolve();
  function serialize(action) {
    const result = pending.then(action);
    pending = result.then(() => {}, () => {});
    return result;
  }

  async function apply(changes) {
    const edits = Object.entries(fileMap(changes));
    for (const [path, value] of edits) {
      if (!newApplicationFile(path) || (value !== null && typeof value !== 'string'))
        invalid('只能增删改 src 下的业务 Vue、JS、CSS 文件，禁止修改只读文件：' + path);
    }
    return serialize(async () => {
      const current = await readCurrent();
      const next = { ...current };
      for (const [path, value] of edits) {
        if (value === null) delete next[path];
        else next[path] = value;
      }
      validateRunFiles(next, base);
      if (isDeepStrictEqual(next, current)) return current;
      // Prepare in a private sibling, never write through a path supplied by
      // the engine. Recheck direct edits before switching the entire tree.
      const staging = await mkdtemp(join(dirname(cwd), '.run-write-'));
      const previous = join(staging, 'previous');
      const target = join(cwd, 'src');
      let restoring = false;
      try {
        await writeSources(staging, next);
        if (!isDeepStrictEqual(current, await readCurrent()))
          throw new ClientError(409, '工作区已变化，请读取最新文件后重试。');
        await rename(target, previous);
        try {
          await rename(join(staging, 'src'), target);
        } catch (error) {
          restoring = true;
          await rename(previous, target);
          restoring = false;
          throw error;
        }
        return next;
      } finally {
        // If restoration itself fails, retain the original source tree.
        if (!restoring) await rm(staging, { recursive: true, force: true });
      }
    });
  }
  return { cwd, read: () => serialize(readCurrent), apply };
}
// end
