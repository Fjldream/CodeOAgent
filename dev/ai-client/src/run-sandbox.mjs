// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {constants} from 'node:fs';
import {access, lstat, readdir, realpath} from 'node:fs/promises';
import {isAbsolute, join, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

// Parameters are passed separately. Paths, including quotes in directory names,
// must never become sandbox policy expressions or Node command-line switches.
const profile = `
(version 1)
(deny default)
(import "dyld-support.sb")
(allow process-exec (literal (param "NODE")))
(allow sysctl-read (sysctl-name-prefix "hw.") (sysctl-name-prefix "machdep.")
  (sysctl-name "kern.osrelease" "kern.osversion" "kern.ostype" "kern.version" "kern.hostname"))
(allow file-read* file-map-executable
  (literal (param "NODE"))
  (literal "/Library/Apple/usr/libexec/oah/libRosettaRuntime")
  (subpath "/usr/lib"))
(allow file-read* (literal (param "ENTRY")) (literal "/dev/urandom") (literal "/dev/random"))
(allow file-read* file-write-data (literal "/dev/null"))
(allow file-read* file-write* (subpath (param "WORK")) (subpath (param "HOME")))
`;

async function privateDirectory(path) {
  const directory = await realpath(path);
  const info = await lstat(path);
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077))
    throw Error('隔离目录须为当前服务独占的私有目录。');
  return directory;
}

// A bind mount or a path-based sandbox cannot distinguish a pre-existing hard
// link from an ordinary file. Only launch on a freshly materialized private tree.
async function checkTree(directory, device) {
  for (const name of await readdir(directory)) {
    const path = join(directory,name);
    const info = await lstat(path);
    if (info.dev !== device || (!info.isDirectory() && (!info.isFile() || info.nlink !== 1)))
      throw Error('隔离工作区不允许链接、挂载或特殊文件。');
    if (info.isDirectory()) await checkTree(path,device);
  }
}

// The service selects the trusted, standalone entry. Never expose this command
// builder through an API or mix request data into the arguments or environment.
export async function sandboxCommand({cwd,entry,home}) {
  if (!['darwin','linux'].includes(process.platform)) throw Error('当前系统不支持开发任务隔离。');
  if (![cwd,entry,home].every(path => typeof path === 'string' && isAbsolute(path)) ||
      !entry.endsWith('.mjs') || !(await lstat(entry)).isFile())
    throw Error('需要提供独立的模拟脚本与绝对路径。');
  const work = await privateDirectory(cwd);
  const scratch = await privateDirectory(home);
  const script = await realpath(entry);
  const node = await realpath(process.execPath);
  const within = (path,root) => path === root || path.startsWith(root + sep);
  if (work !== cwd || within(work,scratch) || within(scratch,work) ||
      [script,node].some(path => within(path,work) || within(path,scratch)) ||
      (await readdir(scratch)).length)
    throw Error('工作区、空白临时目录与程序文件必须相互隔离。');
  await checkTree(work,(await lstat(work)).dev);

  const env = {HOME:scratch,TMPDIR:scratch,LANG:'C',TZ:'UTC'};
  if (process.platform === 'darwin') {
    const file = '/usr/bin/sandbox-exec';
    await access(file,constants.X_OK);
    const args = ['-D','NODE=' + node,'-D','ENTRY=' + script,'-D','WORK=' + work,
      '-D','HOME=' + scratch,'-p',profile,node,'--no-addons','--no-global-search-paths',
      '--openssl-config=/dev/null','--preserve-symlinks-main',script];
    return {file,args,env};
  }
  const file = '/usr/bin/python3';
  const helper = fileURLToPath(new URL('./run-sandbox-linux.py',import.meta.url));
  await access(file,constants.X_OK);
  await access('/usr/bin/bwrap',constants.X_OK);
  await access(helper,constants.R_OK);
  return {file,args:['-I','-S','-B',helper,String(process.pid),node,script,work,scratch],env};
}
// end
