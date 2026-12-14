// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { createHash, randomUUID } from 'node:crypto';
// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import {draftCapacityIssue, draftLimits} from './project-assets.mjs';
// end
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel, maxModelBytes, maxProjectModelBytes, readGlb } from './glb-model.mjs';
import { assetPrefix, assetType, imagePrefix, imageType, maxImageBytes, maxProjectImageBytes, validSourcePath } from './project-assets.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import {loginAppearancePath, resolveLoginAppearance} from './login-appearance.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import {isDefaultLoginPage, loginPagePath, loginPageSource} from './login-page.mjs';
// end
import {buildLoginPage} from './login-compiler.mjs';
// end
// end
// end
// end

const template = fileURLToPath(new URL('../template/', import.meta.url));
const revisionPattern = /^[a-f0-9]{32}$/;
// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
// Only immutable, published-to-draft directories. Never expose old grants or service configuration.
export function draftHistory(state, {revision, before} = {}) {
  if (state.deleted) throw new ClientError(404,'工程已删除。');
  const root = join(state.directory,'drafts');
  const head = state.revision;
  function readEntry(id) {
    const dir = join(root,revisionKey(id));
    if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return;
    const meta = join(dir,'project.json');
    if (!existsSync(meta) || !lstatSync(meta).isFile()) return;
    const project = readJson(meta);
    if (project.tenant !== state.project.tenant || project.projectId !== state.project.projectId ||
        project.template !== state.project.template || project.kind !== state.project.kind) return;
    const modifiedTime = project.modifiedTime || project.createTime || Math.floor(lstatSync(meta).mtimeMs);
    return {dir, project, item:{revision:id, modifiedTime, modifiedBy:project.modifiedBy ?? project.ownerId}};
  }
  if (revision !== null && revision !== undefined) {
    const entry = readEntry(revision);
    if (!entry) throw new ClientError(404,'找不到这份历史草稿。');
    const {project,dir,item} = entry;
    return {head, projectId:project.projectId, ...item, folders:project.folders || [], files:projectSources(dir,project)};
  }
  const entries = [];
  for (const file of readdirSync(root,{withFileTypes:true})) {
    if (!file.isDirectory() || file.name===head || !revisionPattern.test(file.name)) continue;
    const entry = readEntry(file.name);
    if (entry) entries.push(entry.item);
  }
  entries.sort((a,b)=>b.modifiedTime-a.modifiedTime || b.revision.localeCompare(a.revision));
  const cursor = before == null ? null : revisionKey(before);
  const start = cursor === null ? 0 : entries.findIndex(row=>row.revision===cursor)+1;
  if (cursor && !start) throw new ClientError(409,'草稿记录已更新，请重新打开。');
  const items = entries.slice(start,start+30);
  return {head, items, before:start+items.length<entries.length ? items.at(-1).revision : null};
}
// end
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const editableFiles = ['src/App.vue', 'src/main.js', 'src/client-data.js'];
const blankTemplate = fileURLToPath(new URL('../blank/', import.meta.url));

export function sourcePath(name) {
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  return validSourcePath(name);
// end
}

// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
export function projectSources(directory, project, sourceOnly = false) {
// end
  if (project.template !== 2) return Object.fromEntries(editableFiles.map(name => [name, readFileSync(join(directory, name), 'utf8')]));
  const files = {};
  function visit(folder) {
    for (const entry of readdirSync(join(directory, folder), {withFileTypes:true})) {
      const path = folder + '/' + entry.name;
      if (entry.isDirectory()) visit(path);
      // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      else if (entry.isFile() && sourcePath(path)) {
        if (sourceOnly && isModel(path)) {
          files[path] = null;
          continue;
        }
        files[path] = assetType(path)
          ? assetPrefix(path) + readFileSync(join(directory,path)).toString('base64')
          : readFileSync(join(directory,path),'utf8');
      }
// end
// end
      else throw new ClientError(422,'工程源码目录含有不支持的文件。');
    }
  }
  visit('src');
  return files;
}

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
function validContent(file, source) {
  if (typeof source !== 'string') return false;
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
  if (!assetType(file)) return Buffer.byteLength(source) <= draftLimits.source;
  // end
  const prefix = assetPrefix(file);
  const limit = isModel(file) ? maxModelBytes : maxImageBytes;
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  if (!source.startsWith(prefix) || source.length > prefix.length + Math.ceil(limit / 3) * 4) return false;
// end
  const data = source.slice(prefix.length);
  const bytes = Buffer.from(data, 'base64');
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  if (!bytes.length || bytes.length > limit || bytes.toString('base64') !== data) return false;
  if (isModel(file)) {
    try { readGlb(bytes); } catch (error) { throw new ClientError(400, file + '：' + error.message); }
  }
  return true;
// end
}

function validateSources(files) {
  const names = Object.keys(files);
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  try {
    resolveLoginAppearance(files);
    if (Object.hasOwn(files,loginPagePath)) buildLoginPage(files);
  }
  // end
  catch (error) { throw new ClientError(422,error.message); }
  // end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  const modelBytes = names.filter(isModel).reduce((total, path) =>
    total + Buffer.byteLength(files[path].slice(assetPrefix(path).length), 'base64'), 0);
  if (modelBytes > maxProjectModelBytes) throw new ClientError(422, '工程 GLB 模型总量超过 16 MiB。');
  // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
  const issue = draftCapacityIssue(files);
  if (issue) throw new ClientError(422,issue);
  if (new Set(names.map(name => name.normalize('NFC').toLowerCase())).size !== names.length)
    throw new ClientError(422,'工程文件重名。');
  // end
}
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
function validateTree(files, folders) {
  if (!Array.isArray(folders) || folders.length > 288 || !Object.hasOwn(files, 'src/main.js')) {
    throw new ClientError(400, '工程目录清单无效或缺少 src/main.js 入口。');
  }
  const seen = new Map();
  function register(path) {
    const key = path.normalize('NFC').toLowerCase();
    if (seen.has(key) && seen.get(key) !== path) throw new ClientError(400,'工程目录或文件重名。');
    seen.set(key, path);
  }
  for (const folder of folders) {
    if (typeof folder !== 'string' || folder.length > 180 || !/^src(?:\/[\p{L}0-9_-]+){0,6}$/u.test(folder)) {
      throw new ClientError(400,'工程目录路径无效。');
    }
  }
  for (const path of [...Object.keys(files), ...folders]) {
    const parts = path.split('/');
    for (let i = 1; i <= parts.length; i++) register(parts.slice(0,i).join('/'));
  }
  validateSources(files);
}
// end
// end

export class ClientError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const resourcePattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
export function resourceKey(value) {
  if (typeof value !== 'string' || !resourcePattern.test(value)) {
// end
    throw new ClientError(400, '工程、租户或实例标识无效。');
  }
  return value;
}

export function revisionKey(value) {
  if (typeof value !== 'string' || !revisionPattern.test(value)) throw new ClientError(400, '版本标识无效。');
  return value;
}

const newRevision = () => randomUUID().replaceAll('-', '');
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function atomicJson(path, value) {
  const temp = join(dirname(path), '.write-' + newRevision());
  try {
    writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) {
    throw new ClientError(400, '工程名称应为 1 至 80 个字符。');
  }
  return value.trim();
}

export function withInstanceLock(directory, action) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lock = join(directory, '.operation');
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code === 'EEXIST') throw new ClientError(409, '另一个保存或部署正在进行，请刷新后重试。');
    throw error;
  }
  try {
    return action();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
// modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
function writeRevision(directory, revision, previous, project, files, bindings, folders) {
  // end
  // end
  const destination = join(directory, 'drafts', revision);
  const staging = join(directory, 'drafts', '.' + revision);
  mkdirSync(dirname(staging), { recursive: true });
  try {
    cpSync(previous ?? template, staging, { recursive: true, errorOnExist: true, force: false });
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
    if (!previous && project.template === 2) {
      // modified by jinlong.feng at 2026-12-03 智能客户端多页工程
      cpSync(join(blankTemplate,'application'), join(staging,'src'), {recursive:true});
      // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
      mkdirSync(dirname(join(staging,loginPagePath)),{recursive:true});
      writeFileSync(join(staging,loginPagePath),loginPageSource());
      // end
      for (const name of ['client-data.js','local-form.js','KfLocalForm.vue']) {
        copyFileSync(join(blankTemplate,'src',name), join(staging,'src',name));
      }
      project.folders = ['src/views','src/views/home','src/layouts','src/router','src/components','src/composables','src/styles','src/assets'];
      // end
      for (const folder of project.folders) mkdirSync(join(staging, folder), {recursive:true});
    }
    // end
    atomicJson(join(staging, 'project.json'), project);
    // end
    // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
    if (bindings !== undefined) {
      const required = { pressure: ['source','tag','alias','unit','label'], alarm: ['tag','tagId','serverId','alias'] };
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      if (project.template === 2 && bindings?.schema !== 2) throw new ClientError(400,'新工程需要按点位和报警分别确认绑定。');
      for (const [kind, fields] of Object.entries(required)) {
        if (project.template === 2 && bindings[kind] === null) continue;
      // end
      // end
        if (fields.some(field => typeof bindings?.[kind]?.[field] !== 'string' || !bindings[kind][field].trim() || bindings[kind][field].length > 256)) {
          throw new ClientError(400, '绑定缺少有效的点位、源或报警标识。');
        }
      }
      atomicJson(join(staging, 'bindings.json'), bindings);
    }
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
    if (folders !== undefined) {
      rmSync(join(staging,'src'), {recursive:true,force:true});
      for (const folder of folders) mkdirSync(join(staging,folder), {recursive:true});
    }
    // end
    for (const [name, source] of Object.entries(files)) {
      mkdirSync(dirname(join(staging,name)), {recursive:true});
      // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
writeFileSync(join(staging,name), assetType(name) ? Buffer.from(source.slice(assetPrefix(name).length), 'base64') : source);
// end
// end
    }
    // end
    renameSync(staging, destination);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
export function createStore(root, { resolveProject, sdbRoot } = {}) {
  const legacyProjects = tenant => join(resolve(root), 'tenants', resourceKey(tenant), 'projects');
  const nativeProjects = tenant => join(resolve(sdbRoot), resourceKey(tenant), 'kingaiclient');

  function projectPath(tenant, projectId, creatingNative = false) {
    resourceKey(tenant);
    resourceKey(projectId);
    const legacy = join(resolveProject?.(tenant, projectId) ?? join(legacyProjects(tenant), projectId), 'ai-client');
    if (!sdbRoot) return legacy;
    const native = join(nativeProjects(tenant), projectId, 'development');
    if (existsSync(join(native, 'head.json'))) return native;
    if (creatingNative && !existsSync(join(legacy, 'head.json'))) return native;
    return legacy;
  }
// end

  function open(tenant, projectId) {
    const directory = projectPath(tenant, projectId);
    if (!existsSync(join(directory, 'head.json'))) throw new ClientError(404, '找不到此 AI 客户端工程。');
    const { revision } = readJson(join(directory, 'head.json'));
    const draftPath = join(directory, 'drafts', revisionKey(revision));
    // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
    const deleted = existsSync(join(directory, 'deleted.json'));
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    const project = readJson(join(draftPath, 'project.json'));
    if (!project.lifecycle && existsSync(join(directory, 'native-adoption.json'))) project.lifecycle = 'native';
    return { directory, draftPath, revision, deleted, project };
    // end
    // end
  }

  return {
    open,
    // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
    // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    create(tenant, projectId, name, bindings, groupId = 'default', ownerId, templateVersion = 1, description = '', nativeLifecycle = false) {
// end
      const project = { kind: 'kf-ai-client', schema: 1, template: templateVersion, sdk: templateVersion, tenant, projectId, groupId: resourceKey(groupId), name: title(name) };
      if (typeof description !== 'string' || description.length > 1000) throw new ClientError(400, '工程描述最多 1000 个字符。');
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      if (description.trim()) project.description = description.trim();
      // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
      if (nativeLifecycle) {
        project.lifecycle = 'native';
        project.setpointAccess = {operators:[],point:null};
      }
      // end
// end
    // end
    // end
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
      if (templateVersion === 2) project.defaultMode = 'code';
      if (ownerId !== undefined) project.ownerId = resourceKey(ownerId);
      // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
      project.createTime = Date.now();
      project.modifiedTime = project.createTime;
      project.modifiedBy = project.ownerId;
      // end
// end
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      const directory = projectPath(tenant, projectId, nativeLifecycle);
// end
      return withInstanceLock(directory, () => {
        if (existsSync(join(directory, 'head.json'))) throw new ClientError(409, '工程已经存在。');
        const revision = newRevision();
        // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
        writeRevision(directory, revision, undefined, project, {}, bindings);
        // end
        atomicJson(join(directory, 'head.json'), { revision });
        return { ...project, revision };
      });
    },
    // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
    save(tenant, projectId, expectedRevision, changes = {}, operatorId) {
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      const {directory} = open(tenant, projectId);
// end
      return withInstanceLock(directory, () => {
        const current = open(tenant, projectId);
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        if (current.deleted) throw new ClientError(404, '工程已删除。');
        // end
        if (revisionKey(expectedRevision) !== current.revision) throw new ClientError(409, '草稿已更新，请重新打开。');
        const { name = current.project.name, files = {} } = changes;
        if (!files || typeof files !== 'object' || Array.isArray(files) || Object.entries(files).some(
          // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
          ([file, source]) => !(current.project.template === 2 ? sourcePath(file) : editableFiles.includes(file)) ||
            // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
!validContent(file, source),
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        )) throw new ClientError(400, '文件路径或内容无效，源码上限 128 KB，单张图片上限 2 MiB，单个 GLB 上限 8 MiB。');
// end
// end
        // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
        if (changes.folders !== undefined) {
          if (current.project.template !== 2) throw new ClientError(400,'此模板的源码结构固定。');
          validateTree(files, changes.folders);
        } else if (current.project.template === 2) validateSources({...projectSources(current.draftPath,current.project), ...files});
        // end
          // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        const project = { ...current.project, name: title(name) };
        // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
        project.modifiedTime = Date.now();
        project.modifiedBy = operatorId;
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        if (changes.description !== undefined) {
          if (typeof changes.description !== 'string' || changes.description.length > 1000) throw new ClientError(400,'工程描述最多 1000 个字符。');
          project.description = changes.description.trim();
        }
        // end
        // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
        if (changes.runtimeUsers !== undefined) project.runtimeUsers = [...changes.runtimeUsers];
        if (changes.setpointAccess !== undefined) project.setpointAccess = changes.setpointAccess;
        // end
// end
        const revision = newRevision();
        // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
        // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
        if (changes.folders !== undefined) project.folders = [...new Set(changes.folders)];
        writeRevision(directory, revision, current.draftPath, project, files, changes.bindings, changes.folders);
        // end
        // end
        atomicJson(join(directory, 'head.json'), { revision });
        return { ...project, revision };
      });
    },
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    read(tenant, projectId, {sourceOnly = false} = {}) {
// end
      const state = open(tenant, projectId);
      // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
      if (state.deleted) throw new ClientError(404, '工程已删除。');
      // end
      return {
        ...state.project, revision: state.revision, bindings: readJson(join(state.draftPath, 'bindings.json')),
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        files: projectSources(state.draftPath, state.project, sourceOnly),
// end
        // end
      };
    },
    // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
    remove(tenant, projectId, groupId, revision) {
      const {directory} = open(tenant, projectId);
      return withInstanceLock(directory, () => {
        const state = open(tenant, projectId);
        if ((state.project.groupId || 'default') !== resourceKey(groupId)) throw new ClientError(404, '当前工程组中找不到该工程。');
        if (state.revision !== revisionKey(revision)) throw new ClientError(409, '工程已更新，请刷新后重新确认删除。');
        if (!state.deleted) atomicJson(join(directory, 'deleted.json'), {revision, deletedAt: Date.now()});
        return {projectId, deleted: true};
      });
    },
    list(tenant, {includeDeleted = false} = {}) {
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      const directories = [legacyProjects(tenant)];
      if (sdbRoot) directories.push(nativeProjects(tenant));
      const ids = new Set();
      for (const directory of directories) {
        if (!existsSync(directory)) continue;
        for (const entry of readdirSync(directory, {withFileTypes: true})) {
          if (entry.isDirectory() && resourcePattern.test(entry.name)) ids.add(entry.name);
        }
      }
      return [...ids].filter(id => existsSync(join(projectPath(tenant, id), 'head.json'))).map(name => {
// end
        const state = open(tenant, name);
        return { ...state.project, revision: state.revision, ...(state.deleted && {deleted: true}) };
      }).filter(project => includeDeleted || !project.deleted);
    },
    // end
  };
}

export function fileHashes(root, dir = root) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return fileHashes(root, path);
    if (!entry.isFile()) throw new ClientError(409, '发布资源含有非普通文件。');
    return [[relative(root, path).split(sep).join('/'), createHash('sha256').update(readFileSync(path)).digest('hex')]];
  });
}

export function verifiedRelease(directory) {
  for (const path of ['manifest.json', 'project.json', 'bindings.json', 'site']) {
    if (!existsSync(join(directory, path)) || lstatSync(join(directory, path)).isSymbolicLink()) {
      throw new ClientError(409, '发布包缺少清单、绑定或页面。');
    }
  }
  const release = readJson(join(directory, 'manifest.json'));
  const entries = fileHashes(directory).filter(([name]) => name !== 'manifest.json');
  if (release.schema !== 1 || !entries.some(([name]) => name === 'site/index.html') ||
      JSON.stringify(entries) !== JSON.stringify(release.files)) throw new ClientError(409, '发布包内容校验失败。');
  return release;
}

// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
export async function publish(store, tenant, projectId, expectedRevision, build, prepareRuntime, expectedReleaseId) {
// end
// end
  const draft = store.open(tenant, projectId);
  if (draft.revision !== revisionKey(expectedRevision)) throw new ClientError(409, '请发布当前打开的草稿版本。');
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  const initialRelease = projectReleases(store, tenant, projectId)[0]?.releaseId;
  if (expectedReleaseId !== undefined && initialRelease !== expectedReleaseId)
    throw new ClientError(409, '发布版本已变化，请刷新工程列表。');
  // end
  const releaseId = newRevision();
  const releases = join(draft.directory, 'releases');
  const staging = join(releases, '.' + releaseId);
  mkdirSync(staging, { recursive: true, mode: 0o700 });
  try {
    await build(draft.draftPath, join(staging, 'site'));
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    if (existsSync(join(draft.draftPath,loginAppearancePath))) {
      const appearance = resolveLoginAppearance(projectSources(draft.draftPath,draft.project,true));
      if (appearance) atomicJson(join(staging,'login-appearance.json'),appearance);
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    if (existsSync(join(draft.draftPath, loginPagePath))) {
      const files = projectSources(draft.draftPath,draft.project,true);
      // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
      if (!isDefaultLoginPage(files[loginPagePath])) {
        atomicJson(join(staging,'login-page.json'),buildLoginPage(files));
      }
      // end
    }
    // end
    // end
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    atomicJson(join(staging, 'project.json'), draft.project);
    copyFileSync(join(draft.draftPath, 'bindings.json'), join(staging, 'bindings.json'));
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (prepareRuntime) await prepareRuntime(staging, draft);
    // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
    // 同一毫秒内完成的两次发布也能按完成顺序找到最新内容。
    // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
    const previous = storedReleases(draft.directory)[0];
    if (draft.project.lifecycle !== 'native' && (store.open(tenant, projectId).revision !== expectedRevision ||
        projectReleases(store, tenant, projectId)[0]?.releaseId !== initialRelease))
      throw new ClientError(409, '草稿或发布版本已变化，请刷新工程列表。');
    // end
    const publishedAt = new Date(Math.max(Date.now(), previous ? Date.parse(previous.publishedAt) + 1 : 0)).toISOString();
    const release = {
      schema: 1, tenant, projectId, revision: draft.revision, releaseId, sdk: draft.project.sdk,
    // end
// end
      // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
      // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
      ...(expectedReleaseId !== undefined && {status: 'updated'}),
      // end
      publishedAt, files: fileHashes(staging),
      // end
    };
    atomicJson(join(staging, 'manifest.json'), release);
    verifiedRelease(staging);
    renameSync(staging, join(releases, releaseId));
    return release;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
export function latestPublishedId(store, tenant, projectId, requestedId) {
  const latest = projectReleases(store, tenant, projectId)[0];
  if (!latest) throw new ClientError(409, '请先发布工程，再部署。');
  if (requestedId !== undefined && requestedId !== latest.releaseId) {
    throw new ClientError(409, '请刷新后部署工程的最新发布内容。');
  }
  return latest.releaseId;
}
// end

export function publishedRelease(store, tenant, projectId, releaseId) {
  const directory = join(store.open(tenant, projectId).directory, 'releases', revisionKey(releaseId));
  if (!existsSync(directory)) throw new ClientError(404, '没有该发布版本。');
  const release = verifiedRelease(directory);
  if (release.tenant !== tenant || release.projectId !== projectId || release.releaseId !== releaseId) {
    throw new ClientError(409, '发布版本与工程不匹配。');
  }
  return { directory, release };
}

// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
export function withdrawProject(store, tenant, projectId, revision, expectedReleaseId) {
  const {directory} = store.open(tenant, projectId);
  return withInstanceLock(directory, () => {
    const current = store.open(tenant, projectId);
    if (current.deleted || current.project.lifecycle === 'native' || current.revision !== revisionKey(revision))
      throw new ClientError(409, '工程或草稿版本已变化。');
    const latest = projectReleases(store, tenant, projectId)[0];
    if (!latest || latest.releaseId !== revisionKey(expectedReleaseId))
      throw new ClientError(409, '发布版本已变化，请刷新工程列表。');
    atomicJson(join(directory, 'publication-withdrawn.json'), {through: latest.publishedAt});
    return {projectId, revision, withdrawnReleaseId: latest.releaseId};
  });
}

export function projectReleases(store, tenant, projectId) {
  const {directory} = store.open(tenant, projectId);
  const path = join(directory, 'publication-withdrawn.json');
  const through = existsSync(path) ? readJson(path).through : null;
  return storedReleases(directory).filter(item => !through || item.publishedAt > through);
}
function storedReleases(directory) {
  const root = join(directory, 'releases');
  // end
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && revisionPattern.test(entry.name))
    .map(({ name }) => {
      // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
      const { releaseId, revision, publishedAt, status } = readJson(join(root, name, 'manifest.json'));
      return { releaseId, revision, publishedAt, ...(status && {status}) };
      // end
    }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
// end
