// modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
export function directories(files, explicit = []) {
  const directories = new Set(['src']);
  const parents = Object.keys(files).map(path => path.slice(0,path.lastIndexOf('/')));
  for (const directory of [...parents,...explicit]) {
    const parts = directory.split('/');
    for (let depth = 1; depth <= parts.length; depth++) directories.add(parts.slice(0,depth).join('/'));
  }
  return [...directories];
}

export function draftSnapshot(files, bindings, folders) {
  return {
    files:{...files},
    bindings:JSON.stringify(bindings),
    folders:directories(files,folders).sort().join('\n'),
  };
}

export function unsavedFiles(files, bindings, saved) {
  const paths = new Set();
  for (const [path,source] of Object.entries(files)) {
    if (source !== saved.files[path]) paths.add(path);
  }
  if (JSON.stringify(bindings) !== saved.bindings) paths.add('bindings.json');
  return paths;
}
// end

// modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
export function mergeStudioDraft(base, localFiles, localBindings, latest) {
  const merged = {...latest.files};
  for (const path of new Set([...Object.keys(base.files), ...Object.keys(localFiles)])) {
    const local = localFiles[path], saved = base.files[path], remote = latest.files[path];
    if (local === saved || local === remote) continue;
    if (remote !== saved) throw Error('本地和已保存草稿都修改了 '+path+'。请先在代码编辑中保留本地改动，再重新打开工程核对。');
    if (local === undefined) delete merged[path];
    else merged[path] = local;
  }
  const names = new Set();
  for (const path of [...Object.keys(merged), ...directories(merged,latest.folders)]) {
    const key = path.normalize('NFC').toLowerCase();
    if (names.has(key)) throw Error('本地和已保存草稿的路径重名：'+path+'。请先调整本地名称。');
    names.add(key);
  }
  const remoteBindings = JSON.stringify(latest.bindings), local = JSON.stringify(localBindings);
  if (local !== base.bindings && remoteBindings !== base.bindings && local !== remoteBindings)
    throw Error('本地和已保存草稿都修改了工程绑定，请先核对本地配置。');
  return {files:merged,bindings:local === base.bindings ? latest.bindings : localBindings};
}
// end
