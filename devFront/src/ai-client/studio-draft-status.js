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
