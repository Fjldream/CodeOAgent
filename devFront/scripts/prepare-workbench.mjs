// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const directory = new URL('../../dev/ai-client/workbench/', import.meta.url);
const cwd = fileURLToPath(directory);
const vite = fileURLToPath(new URL('node_modules/vite/bin/vite.js', directory));
function run(args) {
  const result = spawnSync(process.execPath, args, {cwd, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync(vite)) run([process.env.npm_execpath, 'ci', '--include=dev', '--no-audit', '--no-fund']);
run([vite, 'build']);
// end
