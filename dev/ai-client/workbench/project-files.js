// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';
import { Emitter, Event } from '@codingame/monaco-vscode-api/vscode/vs/base/common/event';
import {
  FileType, FileChangeType, FilePermission, FileSystemProviderCapabilities, FileSystemProviderError,
  FileSystemProviderErrorCode as Code, registerCustomProvider,
} from '@codingame/monaco-vscode-files-service-override';

// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
import {imageType} from '../src/project-assets.mjs';
const encoder = new TextEncoder();
// end
const decoder = new TextDecoder();
const scheme = 'kf-project';
export const folder = URI.from({scheme, path: '/工程'});
export const resource = path => URI.joinPath(folder, path);
export const projectPath = uri => uri?.scheme === scheme && uri.path.startsWith(folder.path + '/')
  ? uri.path.slice(folder.path.length + 1) : undefined;
const parentOf = path => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const nameOf = path => path.split('/').at(-1);
const fail = (message, code) => { throw FileSystemProviderError.create(message, code); };

export function mountFiles(host) {
  const changes = new Emitter();
  let nodes = new Map();
  function reconcile() {
    const next = new Map([['', FileType.Directory], ['bindings.json', FileType.File]]);
    const addFolder = path => {
      if (!path || next.has(path)) return;
      addFolder(parentOf(path));
      next.set(path, FileType.Directory);
    };
    host.folders().forEach(addFolder);
    for (const path of Object.keys(host.files())) {
      addFolder(parentOf(path));
      next.set(path, FileType.File);
    }
    const events = [];
    for (const path of nodes.keys()) if (!next.has(path)) events.push({resource: resource(path), type: FileChangeType.DELETED});
    for (const path of next.keys()) if (!nodes.has(path)) events.push({resource: resource(path), type: FileChangeType.ADDED});
    nodes = next;
    if (events.length) changes.fire(events);
  }
  function pathOf(uri) {
    const path = uri.toString() === folder.toString() ? '' : projectPath(uri);
    if (path === undefined) fail('不在当前工程中', Code.FileNotFound);
    return path;
  }
  function existing(uri) {
    const path = pathOf(uri);
    if (!nodes.has(path)) fail('工程路径不存在', Code.FileNotFound);
    return path;
  }
  function bytes(path) {
    if (path === 'bindings.json') return encoder.encode(JSON.stringify(host.bindings(), null, 2));
    const value = host.files()[path];
    if (!host.isAsset(path)) return encoder.encode(value);
    return Uint8Array.from(atob(value.slice(value.indexOf(',') + 1)), character => character.charCodeAt(0));
  }
  async function mutate(action, path, name, value) {
    if (host.locked()) fail('工程正在处理请求', Code.NoPermissions);
    await host.mutate(action, path, name, value);
    reconcile();
  }
  const createdAt = Date.now();
  const provider = {
    capabilities: FileSystemProviderCapabilities.FileReadWrite | FileSystemProviderCapabilities.PathCaseSensitive,
    onDidChangeCapabilities: Event.None, onDidChangeFile: changes.event, watch: () => ({dispose() {}}),
    async stat(uri) {
      const path = existing(uri), type = nodes.get(path);
      return {type, ctime: createdAt, mtime: createdAt, size: type === FileType.File ? bytes(path).length : 0,
        permissions: path === 'bindings.json' ? FilePermission.Readonly : undefined};
    },
    async readdir(uri) {
      const path = existing(uri);
      return [...nodes].filter(([child]) => child && parentOf(child) === path).map(([child, type]) => [nameOf(child), type]);
    },
    async readFile(uri) {
      const path = existing(uri);
      if (nodes.get(path) !== FileType.File) fail('请选择工程文件', Code.FileIsADirectory);
      return bytes(path);
    },
    async writeFile(uri, content, options) {
      const path = pathOf(uri);
      if (!nodes.has(path)) {
        if (!options.create) fail('工程路径不存在', Code.FileNotFound);
        // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
        const type = imageType(path);
        if (type) {
          if (host.locked()) fail('工程正在处理请求',Code.NoPermissions);
          await host.pasteImages([new File([content],nameOf(path),{type})],parentOf(path),false);
          reconcile();
          return;
        }
        return mutate('create', path, undefined, decoder.decode(content));
        // end
      }
      if (path === 'bindings.json' || host.isAsset(path) || nodes.get(path) !== FileType.File)
        fail('请使用 KF 工程操作修改此资源', Code.NoPermissions);
      if (!options.overwrite) fail('文件已存在', Code.FileExists);
      if (decoder.decode(content) !== host.files()[path]) fail('源码已变化，请重试', Code.Unavailable);
      if (host.dirty(path)) await host.save();
    },
    mkdir: uri => mutate('mkdir', parentOf(pathOf(uri)), nameOf(pathOf(uri))),
    delete: uri => mutate('delete', existing(uri)),
    async rename(from, to) {
      const path = existing(from), target = pathOf(to);
      if (parentOf(path) !== parentOf(target)) fail('请在原目录内重命名', Code.NoPermissions);
      await mutate('rename', path, nameOf(target));
    },
  };
  reconcile();
  registerCustomProvider(scheme, provider);
  return reconcile;
}
// end
